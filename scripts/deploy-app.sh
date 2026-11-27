#!/usr/bin/env bash
# Compila la app nueva (Ionic) y la sube al servidor, en /home/alva/teti-app/app/.
# Uso (desde la carpeta teti-app):   ./scripts/deploy-app.sh
#   - Compila en modo producción con base /app/ (la dirección donde vive).
#   - La sube a una carpeta nueva y recién al final la cambia por la anterior,
#     así nunca queda una app a medio copiar. La anterior queda en app.old para volver atrás:
#       ssh alva@192.168.1.50 'cd ~/teti-app && mv app app.bad && mv app.old app'
set -euo pipefail

SERVER="${SERVER:-alva@192.168.1.50}"
REMOTE="${REMOTE:-/home/alva/teti-app}"
cd "$(dirname "$0")/../teti-ionic"

echo "==> Pruebas"
npx ng test --watch=false

echo "==> Compilando (producción, base /app/)"
npx ng build --configuration production --base-href /app/

# Con el compilador nuevo de Angular la salida puede estar en www/ o en www/browser/.
OUT=www
[ -f www/browser/index.html ] && OUT=www/browser
[ -f "$OUT/index.html" ] || { echo "No encuentro index.html en www/"; exit 1; }
[ -f "$OUT/ngsw-worker.js" ] || { echo "Falta ngsw-worker.js: ¿se compiló en modo producción?"; exit 1; }

echo "==> Subiendo $OUT/ al servidor (te va a pedir la contraseña de SSH)"
ssh "$SERVER" "rm -rf '$REMOTE/app.new'"
scp -rq "$OUT" "$SERVER:$REMOTE/app.new"
ssh "$SERVER" "cd '$REMOTE' && rm -rf app.old && { [ -d app ] && mv app app.old || true; } && mv app.new app && ls app | head"

echo "==> Listo: abrí https://access-server-01.tailb2cc78.ts.net/app/"
