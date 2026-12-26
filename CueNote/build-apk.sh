#!/usr/bin/env bash
# Standalone Linux build, without Gradle. Keep the signing material outside this tree.
set -euo pipefail
cd "$(dirname "$0")"
: "${BUILD_TOOLS:?Set BUILD_TOOLS to the Android SDK build-tools 35.0.0 directory.}"
: "${ANDROID_JAR:?Set ANDROID_JAR to the API 35 android.jar path.}"
: "${ECJ_JAR:?Set ECJ_JAR to org.eclipse.jdt:ecj:3.39.0.}"
: "${KEYSTORE:?Provide an external PKCS12 keystore.}"
: "${STOREPASS_FILE:?Provide a file containing the keystore password.}"
export LD_LIBRARY_PATH="$BUILD_TOOLS/lib64:${LD_LIBRARY_PATH:-}"
OUT="$PWD/build/apk"
mkdir -p "$OUT"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/classes" "$TMP/dex"
src=app/src/main
sed 's|<manifest |<manifest package="io.hideh11.cuenote" |' "$src/AndroidManifest.xml" > "$TMP/AndroidManifest.xml"
"$BUILD_TOOLS/aapt2" compile --dir "$src/res" -o "$TMP/res.zip"
"$BUILD_TOOLS/aapt2" link -o "$TMP/base.apk" -I "$ANDROID_JAR" --manifest "$TMP/AndroidManifest.xml" \
   --min-sdk-version 26 --target-sdk-version 35 --version-code 1 --version-name 1.0.0 -A "$src/assets" "$TMP/res.zip"
find "$src/java" -type f -name '*.java' -print > "$TMP/list"
java -jar "$ECJ_JAR" -proc:none -encoding UTF-8 -1.8 -bootclasspath "$ANDROID_JAR:$BUILD_TOOLS/core-lambda-stubs.jar" -d "$TMP/classes" @"$TMP/list"
(cd "$TMP/classes"; zip -qr "$TMP/classes.jar" .)
"$BUILD_TOOLS/d8" --release --min-api 26 --lib "$ANDROID_JAR" --output "$TMP/dex" "$TMP/classes.jar"
(cd "$TMP/dex"; zip -q "$TMP/base.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$TMP/base.apk" "$TMP/aligned.apk"
file="$OUT/CueNote-1.0.0.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass "file:$STOREPASS_FILE" --ks-key-alias "${KEY_ALIAS:-cuenote}" \
    --v4-signing-enabled false --out "$file" "$TMP/aligned.apk"
"$BUILD_TOOLS/zipalign" -c 4 "$file"
"$BUILD_TOOLS/apksigner" verify --verbose --print-certs "$file"
"$BUILD_TOOLS/aapt2" dump badging "$file"
