"""Local Android v2 + v3 APK signing for a single unrotated RSA signer.

Use a zip-aligned unsigned APK with no existing signing block. Supports normal,
single-disk ZIP archives below 4 GiB. The validator intentionally accepts only
the format used by this release, not arbitrary APKs.
"""
from argparse import ArgumentParser
from hashlib import sha512
from io import BytesIO
from pathlib import Path
from struct import pack, unpack_from
from zipfile import ZipFile, ZIP_STORED
import getpass
import os

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.serialization import pkcs12

MAGIC = b"APK Sig Block 42"
V2 = 0x7109871A
V3 = 0xF05368C0
PADDING = 0x42726577
ALGORITHM = 0x0104  # RSA PKCS#1 v1.5, SHA-512
RANGE = pack("<II", 24, 0x7fffffff)
V2_ATTR = pack("<III", 8, 0xbeeff00d, 3)
DER = serialization.Encoding.DER
SPKI = serialization.PublicFormat.SubjectPublicKeyInfo


def require(test, reason):
    if not test:
        raise ValueError(reason)


def u32(i):
    return pack("<I", i)


def lp(b):
    return u32(len(b)) + b


def split_lp(b):
    require(len(b) >= 4, "Missing length")
    end = 4 + unpack_from("<I", b)[0]
    require(end <= len(b), "Truncated field")
    return b[4:end], b[end:]


def single(b):
    v, extra = split_lp(b)
    require(not extra, "Expected exactly one item")
    return v


def zip_sections(data):
    end = data.rfind(b"PK\x05\x06", max(len(data) - 65557, 0))
    require(end >= 0 and len(data) >= end + 22, "Missing ZIP end record")
    a, b, n, total, size, offset, comment = unpack_from("<HHHHIIH", data, end + 4)
    require(a == b == 0 and n == total < 65535 and offset + size == end
            and end + 22 + comment == len(data), "Unsupported ZIP structure")
    require(data[offset:offset + 4] == b"PK\x01\x02", "Invalid central directory")
    with ZipFile(BytesIO(data)) as z:
        require(z.testzip() is None and len(z.infolist()) == n, "ZIP checksum mismatch")
        require(len(set(z.namelist())) == n, "Duplicate ZIP path")
        for entry in z.infolist():
            if entry.compress_type == ZIP_STORED:
                name, extra = unpack_from("<HH", data, entry.header_offset + 26)
                require((entry.header_offset + 30 + name + extra) % 4 == 0,
                        f"Unaligned ZIP entry: {entry.filename}")
            elif entry.filename == "resources.arsc":
                raise ValueError("resources.arsc must be uncompressed")
    return data[:offset], data[offset:end], data[end:]


def set_offset(eocd, offset):
    return eocd[:16] + u32(offset) + eocd[20:]


def digest(prefix, directory, eocd):
    # Chunk boundaries restart at each section. The end record is hashed
    # as if the signing block were absent.
    parts = []
    for data in (prefix, directory, set_offset(eocd, len(prefix))):
        for pos in range(0, len(data), 1048576):
            chunk = data[pos:pos + 1048576]
            parts.append(sha512(b"\xa5" + lp(chunk)).digest())
    return sha512(b"\x5a" + u32(len(parts)) + b"".join(parts)).digest()


def pair(tag, data):
    return pack("<QI", len(data) + 4, tag) + data


def sign_apk(unsigned_bytes, key, cert):
    require(isinstance(key, rsa.RSAPrivateKey) and key.key_size >= 2048, "RSA key required")
    public = key.public_key().public_bytes(DER, SPKI)
    require(public == cert.public_key().public_bytes(DER, SPKI), "Signer and certificate differ")
    prefix, directory, eocd = zip_sections(unsigned_bytes)
    require(not prefix.endswith(MAGIC), "Rebuild an unsigned APK first")
    prefix += bytes(-len(prefix) % 4096)
    content = digest(prefix, directory, eocd)
    base = lp(lp(u32(ALGORITHM) + lp(content))) + lp(lp(cert.public_bytes(DER)))
    pairs = b""
    for scheme in (V2, V3):
        sdk = RANGE if scheme == V3 else b""
        signed = base + sdk + (lp(V2_ATTR) + lp(b"") if scheme == V2 else lp(b""))
        sig = key.sign(signed, padding.PKCS1v15(), hashes.SHA512())
        signatures = lp(lp(u32(ALGORITHM) + lp(sig)))
        signer = lp(signed) + sdk + signatures + lp(public)
        pairs += pair(scheme, lp(lp(signer)))
    pairs += pair(PADDING, bytes(-(len(pairs) + 32 + 12) % 4096))
    size = pack("<Q", len(pairs) + 24)
    block = size + pairs + size + MAGIC
    result = prefix + block + directory + set_offset(eocd, len(prefix) + len(block))
    require(verify_apk(result).public_bytes(DER) == cert.public_bytes(DER), "Signer check failed")
    return result


def verify_apk(data):
    prefix, directory, eocd = zip_sections(data)
    require(prefix.endswith(MAGIC), "Missing APK signing block")
    size = unpack_from("<Q", prefix, len(prefix) - 24)[0]
    start = len(prefix) - size - 8
    require(0 <= start and size >= 24 and unpack_from("<Q", prefix, start)[0] == size,
            "Inconsistent block size")
    expected = digest(prefix[:start], directory, eocd)
    pos, end = start + 8, len(prefix) - 24
    records = {}
    while pos < end:
        length, tag = unpack_from("<QI", prefix, pos)
        require(4 <= length <= end - pos - 8 and tag not in records, "Invalid pair")
        records[tag] = prefix[pos + 12:pos + 8 + length]
        pos += 8 + length
    require({V2, V3} <= set(records) <= {V2, V3, PADDING}, "Expected v2 + v3 signatures")
    require(not any(records.get(PADDING, b"")), "Non-zero alignment padding")
    cert_der = None
    for scheme in (V2, V3):
        signed, rest = split_lp(single(single(records[scheme])))
        if scheme == V3:
            require(rest[:8] == RANGE, "Unexpected SDK range")
            rest = rest[8:]
        signatures, rest = split_lp(rest)
        public = single(rest)
        signature = single(signatures)
        require(signature[:4] == u32(ALGORITHM), "Unexpected signature algorithm")
        sig = single(signature[4:])
        key = serialization.load_der_public_key(public)
        require(isinstance(key, rsa.RSAPublicKey), "Expected RSA key")
        key.verify(sig, signed, padding.PKCS1v15(), hashes.SHA512())
        digests, rest = split_lp(signed)
        entry = single(digests)
        require(entry[:4] == u32(ALGORITHM) and single(entry[4:]) == expected, "Content mismatch")
        certificates, rest = split_lp(rest)
        raw = single(certificates)
        require(cert_der is None or cert_der == raw, "v2 and v3 signers differ")
        cert_der = raw
        cert = x509.load_der_x509_certificate(raw)
        require(cert.public_key().public_bytes(DER, SPKI) == public, "Certificate mismatch")
        if scheme == V2:
            attr, tail = split_lp(rest)
            require(attr == V2_ATTR and tail in (b"", lp(b"")), "Unexpected v2 attributes")
        else:
            require(rest[:8] == RANGE and single(rest[8:]) == b"", "Unexpected v3 attributes")
    return cert


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("sign")
    s.add_argument("unsigned", type=Path)
    s.add_argument("output", type=Path)
    s.add_argument("keystore", type=Path)
    v = sub.add_parser("verify")
    v.add_argument("apk", type=Path)
    v.add_argument("original", type=Path, nargs="?")
    args = parser.parse_args()
    if args.cmd == "sign":
        pw = os.environ.get("APK_STORE_PASSWORD") or getpass.getpass("PKCS12 password: ")
        key, cert, _ = pkcs12.load_key_and_certificates(args.keystore.read_bytes(), pw.encode())
        args.output.write_bytes(sign_apk(args.unsigned.read_bytes(), key, cert))
    else:
        cert = verify_apk(args.apk.read_bytes())
        if args.original:
            original = verify_apk(args.original.read_bytes())
            require(original.public_bytes(DER) == cert.public_bytes(DER), "Wrong signing identity")
    print("APK v2 and v3 verified. Certificate SHA256:", cert.fingerprint(hashes.SHA256()).hex())
