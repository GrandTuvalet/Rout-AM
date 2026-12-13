/* testS: uygulama hissi (yakınlaştırma, metin seçme, bağlam menüsü kapalı) ve videoyu telefonda Film Rulosuna kaydetme / paylaşma */
const {boot, sleep} = require('./harness');
const store = () => JSON.stringify({current:'tB', trips:[{v:4, id:'tB', title:'Bologna', stops:[
  {id:'s1', name:'Piazza Maggiore', lat:44.4939, lng:11.3426, note:'', media:[], out:{mode:'walk', vias:[], free:false}},
  {id:'s2', name:'Due Torri', lat:44.4943, lng:11.3465, note:'', media:[]}]}]});
const fakeOut = w => ({blob:new w.Blob(['x'], {type:'video/mp4'}), q:'1080', ext:'mp4', W:1080, H:1920, fps:30, ms:20000, mode:'wc', br:9e6, map:'vsade'});
const ev = (w, el, type, init = {}) => { const e = new w.Event(type, {bubbles:true, cancelable:true}); Object.assign(e, init); el.dispatchEvent(e); return e.defaultPrevented; };
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  // ---- uygulama hissi ----
  {
    const {d, w, $, errs} = boot({mobile:true, store:store()}); await sleep(500);
    const vp = d.querySelector('meta[name=viewport]').content;
    ok('Viewport yakınlaştırmayı kapatır', /maximum-scale=1/.test(vp) && /user-scalable=no/.test(vp), vp);
    ok('Telefon numarası/tarih otomatik bağlantı olmaz', /telephone=no/.test((d.querySelector('meta[name=format-detection]') || {}).content || ''));
    const css = d.documentElement.outerHTML;
    ok('Arayüz yazıları seçilemez, yazı alanları seçilebilir (CSS)', /body\{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none\}/.test(css) && /input,textarea,\[contenteditable="true"\],\.selectable\{-webkit-user-select:text/.test(css));
    ok('Çift dokunma yakınlaştırmaz (touch-action)', /html\{[^}]*touch-action:manipulation/.test(css));
    ok('Safari iki parmak yakınlaştırma engellenir', ev(w, d.body, 'gesturestart'));
    ok('Ana ekranda bağlam menüsü açılmaz', ev(w, $('home'), 'contextmenu'));
    ok('Yazı alanında bağlam menüsü (kopyala/yapıştır) açık', !ev(w, $('tripTitle'), 'contextmenu'));
    ok('Arayüzde metin seçimi başlamaz', ev(w, $('hmNew'), 'selectstart'));
    ok('Yazı alanında metin seçilebilir', !ev(w, $('q'), 'selectstart'));
    ok('Ctrl+tekerlek sayfayı büyütmez', ev(w, $('home'), 'wheel', {ctrlKey:true}));
    ok('Logo sürüklenemez', ev(w, $('hmBrand'), 'dragstart'));
    ok('Konsol hatası yok (uygulama hissi)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }
  // ---- telefonda tarayıcı: Film Rulosuna kaydet = paylaşım sayfası ----
  {
    let shared = null;
    const pre = w => { w.navigator.canShare = () => true; w.navigator.share = o => { shared = o; return Promise.resolve(); }; };
    const {d, w, $, errs} = boot({mobile:true, store:store(), pre}); await sleep(500);
    w.__routan.vxDone(fakeOut(w)); await sleep(20);
    const btns = [...$('dlg').querySelectorAll('button')].map(b => b.textContent);
    ok('Telefonda İndir yok: Film Rulosuna kaydet + Paylaş', btns.includes('Film Rulosuna kaydet') && btns.includes('Paylaş') && !btns.some(b => /İndir/.test(b)), btns.join('|'));
    ok('Kaydetme ipucu gösterilir', /Videoyu Kaydet/.test($('dlg').textContent));
    $('dlg').querySelector('.btn-p').click(); await sleep(20);
    ok('Film Rulosuna kaydet paylaşım sayfasını açar (Videoyu Kaydet)', shared && shared.files && shared.files[0].name.endsWith('.mp4') && /Videoyu Kaydet/.test($('toast').textContent), $('toast').textContent);
    ok('Konsol hatası yok (paylaşım)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }
  // ---- uygulama içinde: yerel köprü varsa doğrudan Fotoğraflar'a ----
  {
    let saved = null, sh = null;
    const pre = w => { w.RoutanNative = {saveVideo:(b, n) => { saved = n; return Promise.resolve(); }, shareVideo:(b, n) => { sh = n; return Promise.resolve(); }}; };
    const {d, w, $, errs} = boot({mobile:true, store:store(), pre, lang:'en-US'}); await sleep(500);
    w.__routan.vxDone(fakeOut(w)); await sleep(20);
    const btns = [...$('dlg').querySelectorAll('button')].map(b => b.textContent);
    ok('Uygulamada (İngilizce) Save to Camera Roll + Share', btns.includes('Save to Camera Roll') && btns.includes('Share'), btns.join('|'));
    $('dlg').querySelector('.btn-p').click(); await sleep(30);
    ok('Yerel köprü ile Fotoğraflar\'a kaydedilir', /\.mp4$/.test(saved || '') && /Camera Roll/.test($('toast').textContent), $('toast').textContent);
    $('dlg').querySelector('[data-a=share]').click(); await sleep(20);
    ok('Paylaş yerel paylaşım sayfasını açar', /\.mp4$/.test(sh || ''));
    let sf = null; w.RoutanNative.shareFile = (b, n) => { sf = n; return Promise.resolve(); };
    $('dlg').hidden = true; w.__routan.exportRoutan && 0;
    w.__routan.deliverFile(new w.Blob(['x']), 'yedek.routan'); await sleep(20);
    const fb = [...$('dlg').querySelectorAll('button')].map(b => b.textContent);
    ok('Uygulamada .routan: Save to Files + Share, otomatik indirme yok', fb.includes('Save to Files') && fb.includes('Share') && $('dlgT').textContent === 'File ready', fb.join('|') + ' ' + $('dlgT').textContent);
    $('dlg').querySelector('.btn-p').click(); await sleep(20);
    ok('Dosyalar\'a kaydet yerel paylaşım sayfasını açar', sf === 'yedek.routan');
    ok('Konsol hatası yok (yerel)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }
  // ---- bilgisayar: otomatik kaydedilir ----
  {
    const {d, w, $} = boot({store:store()}); await sleep(500);
    w.__routan.vxDone(fakeOut(w)); await sleep(20);
    ok('Bilgisayarda video kendiliğinden kaydedilir', $('dlgT').textContent === 'Video kaydedildi' && $('dlg').querySelector('.btn-p').textContent === 'Tekrar kaydet');
  }
  R.forEach(r => console.log(r[0] + ' | ' + r[1] + (r[2] ? ' → ' + String(r[2]).slice(0, 400) : '')));
  console.log('TOPLAM', R.length, 'başarısız', R.filter(r => r[0] === 'FAIL').length);
  process.exit(R.some(r => r[0] === 'FAIL') ? 1 : 0);
})();
