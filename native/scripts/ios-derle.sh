#!/usr/bin/env bash
# macOS'ta imzasız Rotam-dev.ipa üretir (GitHub Actions ve Codemagic ortak).
# Kullanım: scripts/ios-derle.sh <derleme-no>
set -euo pipefail
cd "$(dirname "$0")/.."
BUILD="${1:-1}"
xcodebuild -version
npm ci || npm install
node scripts/copy-web.mjs
rm -rf ios build Payload Rotam-dev.ipa
npx cap add ios
VER=$(grep -o 'Rotam v[0-9][0-9.]*' ../index.html | head -1 | sed 's/Rotam v//')
scripts/ios-hazirla.sh "${VER:-0.3}" "$BUILD"
npx cap sync ios
set -o pipefail
xcodebuild -project ios/App/App.xcodeproj -scheme App \
  -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' \
  -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  build 2>&1 | tail -60
test -d build/Build/Products/Release-iphoneos/App.app
mkdir -p Payload
cp -R build/Build/Products/Release-iphoneos/App.app Payload/
zip -qry Rotam-dev.ipa Payload
ls -la Rotam-dev.ipa
