#!/usr/bin/env bash
# Signs the Mathaithi United Android app for Google Play, on the club's own server.
#
#   bash tools/android-sign.sh                 sign the newest build and give a download link
#   bash tools/android-sign.sh add-play-key    add Google Play's app signing fingerprint to the site's link file
#
# The first run makes the club's upload key in ~/mathaithi-android-key (outside the website folder).
# Keep a copy of that folder somewhere safe. Google Play keeps the real app signing key; if the upload key
# is ever lost, Google Play can reset it from the Play Console (App integrity), so the app is never stuck.
set -euo pipefail
cd "$(dirname "$0")/.."
SITE=$(pwd)
KEYDIR="$HOME/mathaithi-android-key"
KS="$KEYDIR/upload.jks"
PWF="$KEYDIR/password.txt"
REL="https://github.com/noid254/Mathaithi-/releases/download/android-build"

need_java() {
  if ! command -v keytool >/dev/null 2>&1 || ! command -v jarsigner >/dev/null 2>&1; then
    echo "Java is not on this server yet. Install it with this line, then run the signing line again:"
    echo "  sudo apt-get update && sudo apt-get install -y openjdk-17-jdk-headless"
    exit 1
  fi
}

# Adds one SHA-256 fingerprint to ANDROID_SHA256 in .env (keeps the ones already there) and restarts the site.
add_fp() {
  local fp; fp=$(echo "$1" | tr 'a-f' 'A-F' | tr -d ' ')
  if ! [[ "$fp" =~ ^([0-9A-F]{2}:){31}[0-9A-F]{2}$ ]]; then echo "That does not look like a SHA-256 fingerprint (32 pairs like AB:CD:...)."; exit 1; fi
  touch .env; chmod 600 .env
  local cur; cur=$(sed -n 's/^ANDROID_SHA256=//p' .env | tail -1)
  if [[ ",$cur," == *",$fp,"* ]]; then echo "The site's link file already has that fingerprint."; return; fi
  sed -i '/^ANDROID_SHA256=/d' .env
  echo "ANDROID_SHA256=${cur:+$cur,}$fp" >> .env
  pm2 restart mathaithi-api >/dev/null && echo "Added to the site's link file: https://mathaithi.tukosoko.com/.well-known/assetlinks.json"
}

if [ "${1:-}" = "add-play-key" ]; then
  echo "In the Play Console open Test and release > App integrity > App signing, and copy the SHA-256 certificate fingerprint."
  read -r -p "Paste it here: " FP
  add_fp "$FP"; exit 0
fi

need_java
mkdir -p "$KEYDIR"; chmod 700 "$KEYDIR"
if [ ! -f "$KS" ]; then
  PW=$(head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)
  keytool -genkeypair -keystore "$KS" -storetype PKCS12 -alias upload -keyalg RSA -keysize 4096 -validity 10000 \
    -storepass "$PW" -keypass "$PW" -dname "CN=Mathaithi United, O=Mathaithi United FC, C=KE" >/dev/null 2>&1
  printf '%s\n' "$PW" > "$PWF"; chmod 600 "$KS" "$PWF"
  echo "Made the club's upload key in $KEYDIR (upload.jks and password.txt). Keep a copy of this folder somewhere safe."
fi
PW=$(head -n 1 "$PWF")

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
curl -fsSL -o "$TMP/app.aab" "$REL/mathaithi-united-unsigned.aab"
VC=$(curl -fsSL "$REL/version-code.txt" 2>/dev/null | tr -dc '0-9'); VC=${VC:-0}

mkdir -p uploads
rm -f uploads/mathaithi-united-*.aab
NAME="mathaithi-united-v$VC-$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n' | head -c 16).aab"
jarsigner -keystore "$KS" -storepass "$PW" -sigalg SHA256withRSA -digestalg SHA-256 -signedjar "uploads/$NAME" "$TMP/app.aab" upload >/dev/null
jarsigner -verify "uploads/$NAME" >/dev/null && echo "Signed: version $VC"

FP=$(keytool -list -v -keystore "$KS" -storepass "$PW" -alias upload 2>/dev/null | sed -n 's/^[[:space:]]*SHA256: //p' | head -1)
add_fp "$FP"

echo
echo "Download the signed app bundle on your phone, then upload it in the Play Console:"
echo "  https://mathaithi.tukosoko.com/uploads/$NAME"
echo "When it is uploaded, remove the download with:  rm $SITE/uploads/$NAME"
