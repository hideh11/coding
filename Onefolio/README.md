# Onefolio 1.1.3

[Android APK](./Onefolio-1.1.3-release.apk) · [업데이트 및 이전 방법](./Onefolio-1.1.3-KO.md)

## Check the download

Download the APK and SHA256SUMS into the same directory and run `sha256sum -c SHA256SUMS` there. The [patch ZIP](./Onefolio-1.1.3-patch.zip) contains code, tests, documentation and the checksum. Neither APK is included. Extract the ZIP before following the build instructions.

## Rebuild the Android update

These patches target the exact Onefolio 1.1.2 release APK. They retain the native Android bridge and change the bundled JavaScript and version metadata. The source package contains the update scripts and tests. Supply the original APK separately. Its expected SHA-256 is in build.py. Use Python 3.12, cryptography and Node.js 24.

```sh
python build.py Onefolio-1.1.2-release.apk
python sign.py sign unsigned.apk release.apk /path/to/private-signing.p12
python sign.py verify release.apk Onefolio-1.1.2-release.apk
unzip -p release.apk assets/www/app.js > app.js
node vault-tests.mjs app.js
node token-tests.mjs app.js
node integration.mjs app.js
```

Keep private keys outside the repository. Only the original signer can produce an in-place update. Anyone can run the verification command with the two official releases. If you build with your own key, omit the original APK argument in the verification command to check the new signature alone. Your signing certificate will differ from the official certificate. The Node tests mock storage, React hooks and broker responses.
## Optional offline browser test

Install Playwright and its browser before running the mock test.

```sh
python -m pip install playwright
python -m playwright install chromium
python test_restart.py Onefolio-1.1.2-release.apk release.apk
```

To use an existing Chromium installation, skip the browser installation command and set `CHROMIUM_PATH` to the full path of the browser executable. The browser test could not run in the build environment because Chromium was unavailable.

The WebView stores non-extractable Web Crypto keys in IndexedDB. This design relies on device access control. It does not require a separate app password after migration or provide a hardware-backed Android Keystore guarantee.
