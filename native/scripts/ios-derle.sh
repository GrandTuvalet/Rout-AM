#!/usr/bin/env bash
# macOS'ta imzasız RoutAN-dev.ipa üretir (GitHub Actions ve Codemagic ortak).
# Kullanım: scripts/ios-derle.sh <derleme-no>
set -euo pipefail
cd "$(dirname "$0")/.."
BUILD="${1:-1}"
xcodebuild -version
npm ci || npm install
node scripts/copy-web.mjs
rm -rf ios build Payload RoutAN-dev.ipa
npx cap add ios
VER=$(grep -o 'RoutAN v[0-9][0-9.]*' ../index.html | head -1 | sed 's/RoutAN v//')
scripts/ios-hazirla.sh "${VER:-0.3}" "$BUILD"
npx cap sync ios
# Kilit ekranı kartı: kayıt eklentisi + Live Activity widget hedefi
cp ios-ek/App/*.swift ios/App/App/
mkdir -p ios/App/RoutanLive
cp ios-ek/RoutanLive/* ios/App/RoutanLive/
cp ios-ek/App/RoutanLiveShared.swift ios/App/RoutanLive/
node -e "const f='ios/App/App/capacitor.config.json',fs=require('fs'),c=JSON.parse(fs.readFileSync(f));c.packageClassList=[...new Set([...(c.packageClassList||[]),'RoutanRecorderPlugin'])];fs.writeFileSync(f,JSON.stringify(c,null,2))"
ruby -e "require 'xcodeproj'" 2>/dev/null || gem install --user-install xcodeproj --no-document
ruby -e "require 'xcodeproj'" 2>/dev/null || export GEM_HOME="$HOME/.gem" PATH="$HOME/.gem/bin:$PATH"
APPID=$(node -p "require('./capacitor.config.json').appId")
ruby scripts/ios-live-ekle.rb "$APPID" "${VER:-0.3}" "$BUILD"
set -o pipefail
xcodebuild -project ios/App/App.xcodeproj -scheme App \
  -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' \
  -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  build > build.log 2>&1 || { grep -E "error:|fatal" build.log | head -40; tail -30 build.log; exit 1; }
grep -E "warning: .*Routan|BUILD SUCCEEDED" build.log | head -20
test -d build/Build/Products/Release-iphoneos/App.app
mkdir -p Payload
cp -R build/Build/Products/Release-iphoneos/App.app Payload/
zip -qry RoutAN-dev.ipa Payload
ls -la RoutAN-dev.ipa
