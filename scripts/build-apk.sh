#!/usr/bin/env bash
# Compila la APK release FIRMADA de Teti App, lista para subir a Drive.
# Correr desde la raíz del repo: ./scripts/build-apk.sh
#
# Pasos: tests → web con la configuración "native" → copia al proyecto Android (cap sync)
#        → Gradle compila y firma → verifica la firma → deja la APK en apk/.
#
# Necesita:
#   - ~/teti-keys/keystore.properties y la keystore (ver README, sección APK).
#   - JDK 21 (Gradle 8.14 no anda con el Java 25 de Android Studio).
#   - Android SDK en ~/Android/Sdk.
# Antes de cada APK nueva para tu hermana: subí la versión (cd teti-ionic && npm version patch).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/teti-ionic"
export JAVA_HOME="${JAVA_HOME_21:-$HOME/.local/share/jdk-21}"
export PATH="$JAVA_HOME/bin:$PATH"   # apksigner busca "java" en el PATH
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
PROPS="${TETI_KEYSTORE_PROPS:-$HOME/teti-keys/keystore.properties}"

[ -x "$JAVA_HOME/bin/java" ] || { echo "No encuentro el JDK 21 en $JAVA_HOME"; exit 1; }
[ -f "$PROPS" ] || { echo "No encuentro $PROPS: sin eso la APK no se puede firmar."; exit 1; }

cd "$APP"
VERSION=$(node -p "require('./package.json').version")
echo "== Teti App $VERSION"

echo "== 1/4 Tests"
npx ng test --watch=false

echo "== 2/4 Web para la APK (sin service worker, API absoluto) y copia a android/"
rm -rf www
npm run build:native

echo "== 3/4 Gradle: compilar y firmar (la primera vez tarda un par de minutos)"
rm -f "$APP/android/app/build/outputs/apk/release/app-release.apk"   # que no quede una vieja si falla
(cd android && ./gradlew --console=plain assembleRelease)

APK="$APP/android/app/build/outputs/apk/release/app-release.apk"
[ -f "$APK" ] || { echo "Gradle no generó $APK (¿falta la firma?)"; exit 1; }

echo "== 4/4 Verificar firma"
APKSIGNER="$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)apksigner"
"$APKSIGNER" verify --print-certs "$APK" | grep -E "Signer #1 certificate (DN|SHA-256)"

OUT="$ROOT/apk/teti-app-$VERSION.apk"
mkdir -p "$ROOT/apk"
cp "$APK" "$OUT"
echo
echo "Listo: $OUT ($(du -h "$OUT" | cut -f1))"
echo "Subila a Drive. Para la próxima versión: cd teti-ionic && npm version patch"
