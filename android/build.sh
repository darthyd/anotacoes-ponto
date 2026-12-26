#!/usr/bin/env bash
# Build manual do APK (sem Gradle/AGP): aapt2 -> javac -> d8 -> zipalign -> apksigner
set -euo pipefail
cd "$(dirname "$0")"

JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/jdk17}"
ANDROID_HOME="${ANDROID_HOME:-$HOME/workspace/tools/android-sdk}"
BT="$ANDROID_HOME/build-tools/34.0.0"
ANDROID_JAR="$ANDROID_HOME/platforms/android-34/android.jar"
OUT="${1:-$HOME/workspace/your_files/anotacoes-do-ponto.apk}"
BUILD=build

export JAVA_HOME ANDROID_HOME
export PATH="$JAVA_HOME/bin:$PATH"

# Sincroniza o núcleo compartilhado (fonte única em ../shared) para os
# assets gerados do Android (ignorados pelo git).
rm -rf assets "$BUILD"
mkdir -p assets/www/fonts assets/documentos "$BUILD/res-compiled" "$BUILD/classes" "$BUILD/dex" "$BUILD/gen"
cp ../shared/www/index.html ../shared/www/themes.css ../shared/www/app.css \
   ../shared/www/logic.js ../shared/www/app.js assets/www/
cp ../shared/www/splash.png assets/www/
cp ../shared/www/fonts/*.woff2 ../shared/www/fonts/OFL.txt assets/www/fonts/
cp ../shared/documentos/*.pdf assets/documentos/

echo "== aapt2 compile =="
"$BT/aapt2" compile --dir res -o "$BUILD/res-compiled"

echo "== aapt2 link =="
"$BT/aapt2" link \
  -I "$ANDROID_JAR" \
  --manifest AndroidManifest.xml \
  -A assets \
  --min-sdk-version 26 \
  --target-sdk-version 34 \
  --version-code 22 \
  --version-name 0.3.12 \
  --java "$BUILD/gen" \
  -o "$BUILD/unsigned.apk" \
  "$BUILD"/res-compiled/*.flat

echo "== javac =="
find src "$BUILD/gen" -name '*.java' > "$BUILD/sources.txt"
javac -source 17 -target 17 -encoding UTF-8 \
  -classpath "$ANDROID_JAR" \
  -d "$BUILD/classes" @"$BUILD/sources.txt"

echo "== d8 =="
"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 \
  --output "$BUILD/dex" $(find "$BUILD/classes" -name '*.class')

echo "== empacotar dex =="
(cd "$BUILD/dex" && zip -q ../unsigned.apk classes.dex)

echo "== zipalign =="
"$BT/zipalign" -f 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"

echo "== apksigner =="
mkdir -p "$(dirname "$OUT")"
# apksigner lê uma linha do arquivo para cada senha (keystore e chave)
umask 077
cat ../signing/password.txt ../signing/password.txt > ../signing/passwords-apksigner.txt
"$BT/apksigner" sign \
  --ks ../signing/anotacoes-do-ponto.keystore \
  --ks-key-alias anotacoes-do-ponto \
  --ks-pass file:../signing/passwords-apksigner.txt \
  --key-pass file:../signing/passwords-apksigner.txt \
  --out "$OUT" \
  "$BUILD/aligned.apk"

echo "== verificar =="
"$BT/apksigner" verify --verbose "$OUT" | head -n 6
ls -lh "$OUT"
sha256sum "$OUT"
