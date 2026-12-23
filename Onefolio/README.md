# Onefolio 1.3.8

[Android APK](./Onefolio-1.3.8-release.apk) · [변경 내역과 사용법](./Onefolio-1.3.8-KO.md) · [패치 및 테스트](./Onefolio-1.3.8-patch.zip)

The current patch sources are in updates/1.3.8 and in the patch ZIP. Previous builds are retained in the project history. Use the exact signed 1.3.7 APK as the input for 1.3.8. The ZIP excludes APKs and signing credentials.

## Verify and test

Use Python 3.12 with cryptography and IANA time zone data, Node.js 24 and unzip. From the extracted patch directory, put both release APKs in that directory and run

```sh
sha256sum -c --ignore-missing SHA256SUMS
python sign.py verify Onefolio-1.3.8-release.apk Onefolio-1.3.7-release.apk
unzip -p Onefolio-1.3.8-release.apk assets/www/app.js > test.js
unzip -p Onefolio-1.3.8-release.apk assets/www/app.css > test.css
for test in *test*.mjs; do node "$test" test.js test.css || exit 1; done
```

## Rebuild

```sh
python build.py Onefolio-1.3.7-release.apk
python sign.py sign unsigned.apk local.apk /path/to/private-signing.p12
python sign.py verify local.apk
```

Only the original signing identity can produce an in-place update. Keep all keys outside the repository. This version changes only the WebView assets and release metadata. Tests use synthetic accounts and offline responses. Device installation and live broker connections remain unverified.
