#!/usr/bin/env bash
# macOS'ta (GitHub Actions) çalışır: `npx cap add ios` sonrası projeyi RoutAN'a göre ayarlar.
# Kullanım: scripts/ios-hazirla.sh <sürüm> <derleme-no>
set -euo pipefail
cd "$(dirname "$0")/.."
VER="${1:-0.3}"; BUILD="${2:-1}"
APP=ios/App/App
PL="$APP/Info.plist"
pb() { /usr/libexec/PlistBuddy -c "$1" "$PL"; }
set_str() { plutil -replace "$1" -string "$2" "$PL"; }   # plutil: kesme işaretli metinlerde sorun çıkmaz

# Simge ve açılış ekranı
cp resources/icon-1024.png "$APP/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"
for f in splash-2732x2732.png splash-2732x2732-1.png splash-2732x2732-2.png; do
  cp resources/splash-2732.png "$APP/Assets.xcassets/Splash.imageset/$f"
done

# Görünen ad, sürüm
set_str CFBundleDisplayName "RoutAN Dev"
set_str CFBundleShortVersionString "$VER"
set_str CFBundleVersion "$BUILD"
set_str CFBundleDevelopmentRegion "tr"

# İzin açıklamaları (eksik olursa iOS uygulamayı kapatır)
set_str NSLocationWhenInUseUsageDescription "RoutAN, yolculuğunu kaydetmek ve haritada nerede olduğunu göstermek için konumunu kullanır."
set_str NSLocationAlwaysAndWhenInUseUsageDescription "RoutAN, telefon kilitliyken de yolculuğunu kaydetmeye devam edebilmek için konumunu kullanır."
set_str NSCameraUsageDescription "RoutAN, durağa fotoğraf eklemek için kamerayı kullanır."
set_str NSMicrophoneUsageDescription "RoutAN, kamera ile video çekerken mikrofonu kullanır."
set_str NSPhotoLibraryUsageDescription "RoutAN, duraklara fotoğraf eklemek için fotoğraflarını kullanır."
set_str NSPhotoLibraryAddUsageDescription "RoutAN, dışa aktardığın videoyu Fotoğraflar'a kaydedebilmek için izin ister."
pb "Delete :ITSAppUsesNonExemptEncryption" 2>/dev/null || true
pb "Add :ITSAppUsesNonExemptEncryption bool false"

# Arka planda konum (kilitliyken kayıt sürsün)
pb "Delete :UIBackgroundModes" 2>/dev/null || true
pb "Add :UIBackgroundModes array"
pb "Add :UIBackgroundModes:0 string location"

# Kilit ekranı kartı (Live Activity)
pb "Delete :NSSupportsLiveActivities" 2>/dev/null || true
pb "Add :NSSupportsLiveActivities bool true"

# Dosyalar uygulamasında görünsün (yedekler için)
pb "Delete :UIFileSharingEnabled" 2>/dev/null || true
pb "Add :UIFileSharingEnabled bool true"
pb "Delete :LSSupportsOpeningDocumentsInPlace" 2>/dev/null || true
pb "Add :LSSupportsOpeningDocumentsInPlace bool false"

echo "Info.plist hazır:"; plutil -p "$PL"
