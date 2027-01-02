#!/usr/bin/env bash
# Signs MyClub, the fans' Android app, for Google Play, on the club's own server.
#
#   bash tools/android-sign.sh                 sign the newest build and give a download link (for Google Play)
#   bash tools/android-sign.sh apk             sign the newest APK and put it on the site at /download/myclub.apk
#   bash tools/android-sign.sh add-play-key    add Google Play's app signing fingerprint to the site's link file
#
# The first run makes the club's upload key in ~/myclub-android-key (outside the website folder).
# Keep a copy of that folder somewhere safe. Google Play keeps the real app signing key; if the upload key
# is ever lost, Google Play can reset it from the Play Console (App integrity), so the app is never stuck.
set -euo pipefail
cd "$(dirname "$0")/.."
SITE=$(pwd)
KEYDIR="$HOME/myclub-android-key"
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
if [ "${1:-}" = "apk" ] && ! command -v apksigner >/dev/null 2>&1; then
  echo "The APK signing tool is not on this server yet. Install it with this line, then run the APK line again:"
  echo "  sudo apt-get update && sudo apt-get install -y apksigner zipalign"
  exit 1
fi
mkdir -p "$KEYDIR"; chmod 700 "$KEYDIR"
if [ ! -f "$KS" ]; then
  PW=$(head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)
  keytool -genkeypair -keystore "$KS" -storetype PKCS12 -alias upload -keyalg RSA -keysize 4096 -validity 10000 \
    -storepass "$PW" -keypass "$PW" -dname "CN=MyClub, O=MyClub, C=KE" >/dev/null 2>&1
  printf '%s\n' "$PW" > "$PWF"; chmod 600 "$KS" "$PWF"
  echo "Made the club's upload key in $KEYDIR (upload.jks and password.txt). Keep a copy of this folder somewhere safe."
fi
PW=$(head -n 1 "$PWF")

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT

# MyClub as an APK that fans download from the site. Signed with the same upload key, so the site's link file
# (assetlinks.json) already trusts it and it opens full screen. Each run replaces the file at /download/myclub.apk.
if [ "${1:-}" = "apk" ]; then
  curl -fsSL -o "$TMP/unsigned.apk" "$REL/myclub-unsigned.apk"
  VC=$(curl -fsSL "$REL/version-code.txt" 2>/dev/null | tr -dc '0-9'); VC=${VC:-0}
  IN="$TMP/unsigned.apk"
  if command -v zipalign >/dev/null 2>&1 && ! zipalign -c -p 4 "$IN" >/dev/null 2>&1; then zipalign -f -p 4 "$IN" "$TMP/aligned.apk"; IN="$TMP/aligned.apk"; fi
  MYCLUB_PW=$(head -n 1 "$PWF") apksigner sign --ks "$KS" --ks-key-alias upload --ks-pass env:MYCLUB_PW --key-pass env:MYCLUB_PW --out "$TMP/signed.apk" "$IN"
  apksigner verify "$TMP/signed.apk" >/dev/null
  mkdir -p apk
  cp "$TMP/signed.apk" apk/myclub.apk.tmp && mv apk/myclub.apk.tmp apk/myclub.apk
  printf '{"version":%s,"at":"%s"}\n' "$VC" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > apk/myclub.json
  FP=$(keytool -list -v -keystore "$KS" -storepass "$(head -n 1 "$PWF")" -alias upload 2>/dev/null | sed -n 's/^[[:space:]]*SHA256: //p' | head -1)
  add_fp "$FP"
  echo "MyClub version $VC is on the site ($(du -k apk/myclub.apk | cut -f1) KB):"
  echo "  https://mathaithi.tukosoko.com/download"
  exit 0
fi

curl -fsSL -o "$TMP/app.aab" "$REL/myclub-unsigned.aab"
VC=$(curl -fsSL "$REL/version-code.txt" 2>/dev/null | tr -dc '0-9'); VC=${VC:-0}

mkdir -p uploads
rm -f uploads/myclub-*.aab
NAME="myclub-v$VC-$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n' | head -c 16).aab"
jarsigner -keystore "$KS" -storepass "$PW" -sigalg SHA256withRSA -digestalg SHA-256 -signedjar "uploads/$NAME" "$TMP/app.aab" upload >/dev/null
jarsigner -verify "uploads/$NAME" >/dev/null && echo "Signed: version $VC"

FP=$(keytool -list -v -keystore "$KS" -storepass "$PW" -alias upload 2>/dev/null | sed -n 's/^[[:space:]]*SHA256: //p' | head -1)
add_fp "$FP"

echo
echo "Download the signed app bundle on your phone, then upload it in the Play Console:"
echo "  https://mathaithi.tukosoko.com/uploads/$NAME"
echo "When it is uploaded, remove the download with:  rm $SITE/uploads/$NAME"
