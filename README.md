# Rout-AN

**RoutAN** (kısaca RAN): gezdiğin rotayı haritada çiz, yürüyüş ve ulaşım bölümlerini ayır, fotoğraflarla birlikte animasyon olarak oynat ve video olarak dışa aktar.

- Canlı: https://grandtuvalet.github.io/Rout-AN/
- Tek dosya uygulama: `index.html` (Leaflet + MapLibre, OSRM, Photon/Nominatim). Veriler cihazda kalır; paylaşım ve yedek `.routan` dosyasıyla.
- Testler: `cd tests && npm install && npm test`
- Lisans: tüm hakları saklıdır, bkz. `LICENSE`. Güvenlik bildirimi: `SECURITY.md`.
- Kütüphane sürümü yükseltilince `index.html`'deki `SRI` parmak izlerini, satır içi script değişince `node tests/csp.js` ile CSP'yi güncelle.
