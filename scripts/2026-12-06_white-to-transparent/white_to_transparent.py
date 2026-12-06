#!/usr/bin/env python3
"""Make white pixels transparent in static PNG, WebP and TIFF images.

Run in the target folder: py white_to_transparent.py
Install Pillow first: py -m pip install Pillow

Subfolders are included. Changed files are overwritten without backups
and their metadata is not copied. Use --dry-run to preview changes.
Animated, multipage and high bit-depth images, and symbolic links, are skipped.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from itertools import islice
import os
from pathlib import Path
import stat
import tempfile

from PIL import Image, ImageChops, ImageOps


EXTENSIONS = {".png", ".webp", ".tif", ".tiff"}
SAVE_OPTIONS = {
    "PNG": {"compress_level": 1},
    "WEBP": {"lossless": True, "exact": True},
    "TIFF": {"compression": "tiff_deflate"},
}


def convert(path, threshold, dry_run):
    temporary = None
    try:
        before = path.lstat()
        if not stat.S_ISREG(before.st_mode):
            return "skipped", None
        with path.open("rb") as stream, Image.open(stream) as source:
            fmt = source.format
            if fmt not in SAVE_OPTIONS or getattr(source, "n_frames", 1) != 1:
                return "skipped", None
            if fmt == "PNG":
                position = stream.tell()
                stream.seek(24)  # Bit-depth byte in the PNG IHDR chunk.
                depth = stream.read(1)
                stream.seek(position)
                if depth == b"\x10":
                    return "skipped", None
            elif fmt == "TIFF":
                bits = source.tag_v2.get(258, (1,))
                if isinstance(bits, int):
                    bits = (bits,)
                if any(value > 8 for value in bits):
                    return "skipped", None
            rgba = ImageOps.exif_transpose(source).convert("RGBA")
        red, green, blue, old_alpha = rgba.split()
        minimum_channel = ImageChops.darker(ImageChops.darker(red, green), blue)
        keep_mask = minimum_channel.point([255 if v < threshold else 0 for v in range(256)])
        new_alpha = ImageChops.multiply(old_alpha, keep_mask)
        if ImageChops.difference(old_alpha, new_alpha).getbbox() is None:
            return "skipped", None
        if dry_run:
            return "would change", None
        output = Image.merge("RGBA", (red, green, blue, new_alpha))
        with tempfile.NamedTemporaryFile(
            dir=path.parent, prefix=".transparent_", suffix=".tmp", delete=False
        ) as stream:
            temporary = Path(stream.name)
            output.save(stream, format=fmt, **SAVE_OPTIONS[fmt])
            stream.flush()
            os.fsync(stream.fileno())
        after = path.lstat()
        if (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns) != (
            before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns
        ) or not stat.S_ISREG(after.st_mode):
            raise RuntimeError("source changed during processing")
        os.chmod(temporary, stat.S_IMODE(before.st_mode))
        os.replace(temporary, path)
        temporary = None
        return "changed", None
    except Exception as exc:
        return "errors", str(exc)
    finally:
        if temporary is not None:
            try:
                temporary.unlink(missing_ok=True)
            except OSError:
                pass


def iter_images(root, onerror):
    for folder, dirs, names in os.walk(root, followlinks=False, onerror=onerror):
        base = Path(folder)
        dirs[:] = [name for name in dirs if not (base / name).is_symlink()]
        for name in names:
            path = base / name
            if path.suffix.lower() in EXTENSIONS and not path.is_symlink():
                yield path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, nargs="?", default=Path.cwd())
    parser.add_argument("--threshold", type=int, default=255,
                        help="Make pixels transparent if all RGB channels are at least this value (default: 255).")
    parser.add_argument("--workers", type=int, default=min(4, os.cpu_count() or 1))
    parser.add_argument("--dry-run", action="store_true", help="Do not write files.")
    args = parser.parse_args()
    if not 0 <= args.threshold <= 255:
        parser.error("--threshold must be between 0 and 255")
    if args.workers < 1:
        parser.error("--workers must be at least 1")
    if args.folder.is_symlink() or not args.folder.is_dir():
        parser.error("folder must be an existing directory, not a symbolic link")

    changed_label = "would change" if args.dry_run else "changed"
    counts = {changed_label: 0, "skipped": 0, "errors": 0}

    def walk_error(exc):
        counts["errors"] += 1
        print(f"Error: {exc}", flush=True)

    paths = iter_images(args.folder, walk_error)
    done = 0
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        while batch := list(islice(paths, args.workers * 2)):
            futures = {pool.submit(convert, path, args.threshold, args.dry_run): path
                       for path in batch}
            for future in as_completed(futures):
                status, error = future.result()
                counts[status] += 1
                done += 1
                if error is not None:
                    print(f"Error: {futures[future]}: {error}", flush=True)
                elif args.dry_run and status == changed_label:
                    print(f"Would change: {futures[future]}", flush=True)
                if done % 100 == 0:
                    print(f"Checked: {done}", flush=True)
    print(", ".join(f"{label}: {count}" for label, count in counts.items()))
    return int(counts["errors"] > 0)


if __name__ == "__main__":
    raise SystemExit(main())
