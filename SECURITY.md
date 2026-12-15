# Güvenlik / Security

Bir güvenlik açığı bulduysan lütfen herkese açık issue açma. GitHub'daki
**Security → Report a vulnerability** (özel bildirim) bölümünden bildir.

If you found a vulnerability, please do not open a public issue. Report it
privately via **Security → Report a vulnerability** on GitHub.

## Uygulamadaki korumalar
- İçerik Güvenlik Politikası (CSP): yalnızca listelenen sunuculara bağlanılır; satır içi scriptler parmak iziyle izinli (`node tests/csp.js`).
- Dış kütüphaneler bütünlük kontrolüyle (SRI) yüklenir; değiştirilmiş dosya çalışmaz.
- İçe aktarılan `.routan` dosyalarındaki kimlikler ve türler temizlenir (testY).
- Veriler yalnızca cihazda tutulur; sunucuya gönderilmez.
