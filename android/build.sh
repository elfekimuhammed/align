#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
: "${ANDROID_JAR:?Provide path to android.jar (API 35)}"
: "${BUILD_TOOLS:?Provide path to Android build-tools 35}"
npm run build
out=$(mktemp -d)
mkdir -p "$out/classes" "$out/assets"
cp dist/index.html "$out/assets/"
"$BUILD_TOOLS/aapt" package -f -M android/AndroidManifest.xml -S android/res -A "$out/assets" -I "$ANDROID_JAR" -F "$out/base.apk"
if [[ -n "${ECJ:-}" ]]; then
  java -jar "$ECJ" -1.8 -proc:none -bootclasspath "$ANDROID_JAR:$BUILD_TOOLS/core-lambda-stubs.jar" -d "$out/classes" android/*.java
else
  javac -source 8 -target 8 -bootclasspath "$ANDROID_JAR:$BUILD_TOOLS/core-lambda-stubs.jar" -d "$out/classes" android/*.java
fi
"$BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$out" "$out"/classes/com/elfekimuhammed/align/*.class
(cd "$out" && zip -q base.apk classes.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
key="${ALIGN_KEY:-$PWD/android/test.p12}"
if [[ ! -f "$key" ]]; then
 keytool -genkeypair -keystore "$key" -alias align -storepass android -keypass android -dname "CN=ALIGN Test" -keyalg RSA -keysize 2048 -validity 10000
fi
"$BUILD_TOOLS/apksigner" sign --ks "$key" --ks-pass pass:android --out dist/ALIGN.apk "$out/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose dist/ALIGN.apk
