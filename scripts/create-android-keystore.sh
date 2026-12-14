#!/usr/bin/env bash
# Creates the Android upload keystore ONCE and stores it as GitHub secrets.
# Keep the backup in ~/.cam9b safe: losing it means members must reinstall the app.
set -euo pipefail
DIR="$HOME/.cam9b"
KS="$DIR/cam9b-upload.jks"
mkdir -p "$DIR" && chmod 700 "$DIR"
if [ -f "$KS" ]; then echo "Keystore already exists at $KS"; exit 1; fi
read -r -s -p "Choose a keystore password (min 6 chars): " PASS; echo
keytool -genkeypair -v -keystore "$KS" -alias cam9b -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass "$PASS" -keypass "$PASS" -dname "CN=CAM 9B, O=Centre d'Activitats de Muntanya 9 Barris, C=ES"
base64 < "$KS" | gh secret set ANDROID_KEYSTORE_BASE64 --repo adrys-code/cam9b
printf '%s' "$PASS" | gh secret set ANDROID_KEYSTORE_PASSWORD --repo adrys-code/cam9b
echo "Done. Keystore saved at $KS and uploaded as GitHub secrets."
