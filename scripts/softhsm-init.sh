#!/usr/bin/env bash
# Creates a SoftHSM v2 token for the pilot, outside the repository.
#   bash scripts/softhsm-init.sh
# Writes, under ~/.config/crypto-shredding-erasure (owner-only permissions):
#   softhsm2.conf, tokens/, user.pin, so.pin
# PINs are random and are never printed. Run once per machine.
set -euo pipefail
umask 077

LABEL="${PKCS11_TOKEN_LABEL:-cse-pilot}"
DIR="$HOME/.config/crypto-shredding-erasure"
REPO="$(cd "$(dirname "$0")/.." && pwd)"

command -v softhsm2-util >/dev/null || { echo "softhsm2-util not found. macOS: brew install softhsm. Debian/Ubuntu: sudo apt install softhsm2"; exit 1; }
for m in /opt/homebrew/lib/softhsm/libsofthsm2.so /usr/local/lib/softhsm/libsofthsm2.so /usr/lib/softhsm/libsofthsm2.so; do
  [ -f "$m" ] && MODULE="$m" && break
done
[ -n "${MODULE:-}" ] || { echo "libsofthsm2.so not found"; exit 1; }

mkdir -p "$DIR/tokens"
if [ -f "$DIR/user.pin" ]; then echo "A token already exists in $DIR. Nothing done."; exit 1; fi

printf 'directories.tokendir = %s/tokens\nobjectstore.backend = file\nlog.level = ERROR\nslots.removable = false\n' "$DIR" > "$DIR/softhsm2.conf"
openssl rand -hex 16 > "$DIR/user.pin"
openssl rand -hex 16 > "$DIR/so.pin"
chmod 600 "$DIR/user.pin" "$DIR/so.pin" "$DIR/softhsm2.conf"
# A backup of the token folder would defeat shredding (README, Known limitations).
if command -v tmutil >/dev/null; then tmutil addexclusion "$DIR" && echo "Excluded from Time Machine: $DIR"; fi

export SOFTHSM2_CONF="$DIR/softhsm2.conf"
softhsm2-util --init-token --free --label "$LABEL" --pin "$(cat "$DIR/user.pin")" --so-pin "$(cat "$DIR/so.pin")" >/dev/null
echo "Token \"$LABEL\" created in $DIR/tokens"

ENVBLOCK="KEYSTORE_BACKEND=pkcs11
SOFTHSM2_CONF=$DIR/softhsm2.conf
PKCS11_MODULE_PATH=$MODULE
PKCS11_TOKEN_LABEL=$LABEL
PKCS11_PIN_FILE=$DIR/user.pin"

if [ -f "$REPO/.env" ]; then
  echo "A .env already exists. Add or update these lines in it:"; echo "$ENVBLOCK"
else
  printf '# Written by scripts/softhsm-init.sh. Paths only, no secret.\n%s\n' "$ENVBLOCK" > "$REPO/.env"
  echo ".env written (paths only, no secret)."
fi
echo "Next: npm install, then npm run test:pkcs11"
