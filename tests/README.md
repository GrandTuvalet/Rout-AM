# RoutAN testleri

`index.html` dosyasını jsdom içinde açıp gerçek tıklamalarla dener. Ağ istekleri (yol bulma, arama, ters kodlama), zamanlayıcılar ve konum sahte verilerle çalışır.

```
cd tests
npm install
npm test
```

- `testA.js`: oynatıcı (oynat/duraklat, sarma, baştan, durdur, Esc), masaüstü ve mobil
- `testB.js`: medya ekleme, Polaroid ve Sinema animasyonları, baloncuktan önizleme
- `testC.js`: durak bulma, iz sadeleştirme, ulaşım tahmini, GPX, canlı kayıt akışı, yarım kalan kayda devam
- `testD.js`: doğrudan video dışa aktarma (sahte kodlayıcı ve muxer)
- `testE.js`: `.routan` yedek/paylaşım dosyası (ZIP geçerliliği, geri yükleme, kopya önleme, eski .json), yedek hatırlatıcısı, PWA dosyaları
- `testF.js`: akıcı kamera yakınlığı (yumuşatılmış zoom eğrisi), araç yönünde sağ-sol titremesinin olmaması, yeni ikonlar, galeriye kaydet düğmesi
- `testK.js`: sade mobil arayüz (merdiven menü, mobilde gizlenen düğmeler, en alttaki harita atfı), "Beni takip et" (son duraktan sonra GPS takibi, boş geziyi doldurma)
- `harness.js`: ortak kurulum. `boot({mobile, store, geo, pre})` ile sayfayı açar.

Her test PASS/FAIL listesi yazar; bir tanesi bile başarısızsa çıkış kodu 1 olur.
