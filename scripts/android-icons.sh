#!/usr/bin/env bash
# Genera el ícono y la pantalla de inicio (splash) de la APK a partir del ícono de la PWA
# (teti-ionic/public/icons/icon.svg). Correr desde la raíz del repo: ./scripts/android-icons.sh
# Necesita rsvg-convert (paquete librsvg2-bin).
#
# Android usa "íconos adaptativos": dos capas (fondo + figura) que cada marca recorta con su
# forma (círculo, gota, cuadrado...). Solo el círculo central de 66 de 108 unidades se ve
# siempre, por eso la gota va más chica que en el ícono de la PWA.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/teti-ionic/public/icons/icon.svg"
RES="$ROOT/teti-ionic/android/app/src/main/res"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

command -v rsvg-convert >/dev/null || { echo "Falta rsvg-convert (sudo apt install librsvg2-bin)"; exit 1; }
[ -d "$RES" ] || { echo "No existe $RES (¿corriste npx cap add android?)"; exit 1; }

# La gota del ícono original (todo lo que está dentro de <g transform=...>...</g>)
DROP="$(sed -n '/<g transform/,/<\/g>/p' "$SRC")"
[ -n "$DROP" ] || { echo "No encontré la gota en $SRC"; exit 1; }

# 1) Capa de adelante: solo la gota, achicada al 72 % para que entre en la zona segura.
cat > "$TMP/fg.svg" <<EOF
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <g transform="translate(256,256) scale(0.72) translate(-256,-256)">$DROP</g>
</svg>
EOF

# 2) Ícono "clásico" (Android 7 y anteriores): el SVG completo, cuadrado y redondo.
cat > "$TMP/round.svg" <<EOF
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><clipPath id="c"><circle cx="256" cy="256" r="256"/></clipPath></defs>
  <g clip-path="url(#c)">$(sed -n '/<defs>/,$p' "$SRC" | sed '$d')</g>
</svg>
EOF

# Tamaños por densidad de pantalla: ícono de 48 dp y capas adaptativas de 108 dp.
declare -A SCALE=([mdpi]=1 [hdpi]=1.5 [xhdpi]=2 [xxhdpi]=3 [xxxhdpi]=4)
for d in "${!SCALE[@]}"; do
  s=${SCALE[$d]}
  icon=$(awk "BEGIN{print int(48*$s)}")
  layer=$(awk "BEGIN{print int(108*$s)}")
  rsvg-convert -w "$icon" -h "$icon" "$SRC" -o "$RES/mipmap-$d/ic_launcher.png"
  rsvg-convert -w "$icon" -h "$icon" "$TMP/round.svg" -o "$RES/mipmap-$d/ic_launcher_round.png"
  rsvg-convert -w "$layer" -h "$layer" "$TMP/fg.svg" -o "$RES/mipmap-$d/ic_launcher_foreground.png"
done

# 3) Splash: fondo crema de la app con el ícono al centro (30 % del lado más corto).
splash() {  # $1 = archivo, $2 = ancho, $3 = alto
  local w=$2 h=$3 side size x y
  side=$(( w < h ? w : h )); size=$(( side * 30 / 100 ))
  x=$(( (w - size) / 2 )); y=$(( (h - size) / 2 ))
  cat > "$TMP/splash.svg" <<EOF
<svg xmlns="http://www.w3.org/2000/svg" width="$w" height="$h" viewBox="0 0 $w $h">
  <rect width="$w" height="$h" fill="#fdf6ec"/>
  <svg x="$x" y="$y" width="$size" height="$size" viewBox="0 0 512 512">
    <defs><clipPath id="r"><rect width="512" height="512" rx="112"/></clipPath></defs>
    <g clip-path="url(#r)">$(sed -n '/<defs>/,$p' "$SRC" | sed '$d')</g>
  </svg>
</svg>
EOF
  rsvg-convert "$TMP/splash.svg" -o "$1"
}
for f in "$RES"/drawable/splash.png "$RES"/drawable-*/splash.png; do
  read -r w h < <(file "$f" | grep -oE '[0-9]+ x [0-9]+' | tr -d 'x' | tr -s ' ')
  splash "$f" "$w" "$h"
done

echo "Íconos y splash generados en $RES"
