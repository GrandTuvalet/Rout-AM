/* testU: sade ayarlar, tema geri dönüşü, marka renkleri, kayıt bitince "Durakları gözden geçir?" tek kararı */
const {boot, sleep} = require('./harness');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function synth(){
  let lat = 44.4939, lng = 11.3426, t = Date.UTC(2026, 11, 6, 9, 0, 0); const P = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5;
  const mPerDegLat = 110540, mPerDegLng = 111320 * Math.cos(lat * Math.PI / 180);
  const move = (kmh, min, dir, noise = 5) => { const n = Math.round(min * 6); for (let k = 0; k < n; k++){ t += 10000; const d = kmh / 3.6 * 10; lat += Math.sin(dir) * d / mPerDegLat; lng += Math.cos(dir) * d / mPerDegLng; P.push([lat + rnd() * 2 * noise / mPerDegLat, lng + rnd() * 2 * noise / mPerDegLng, t]); } };
  const stay = (min, noise = 12, outlier = false) => { const n = Math.round(min * 6); for (let k = 0; k < n; k++){ t += 10000; const o = outlier && k === Math.floor(n / 2) ? 90 : 0; P.push([lat + (rnd() * 2 * noise + o) / mPerDegLat, lng + rnd() * 2 * noise / mPerDegLng, t]); } };
  P.push([lat, lng, t]);
  move(4.5, 10, 0);            // yürüyüş
  stay(8, 12, true);           // kafe (bir sapan nokta ile)
  move(4.5, 10, Math.PI / 2); stay(2, 8); move(4.5, 5, Math.PI / 2); // kısa duraklama: durak değil
  stay(6);                     // müze
  move(16, 15, 0.3);           // bisiklet
  stay(7);                     // park
  move(4.5, 5, Math.PI);       // yürüyüş
  return P;
}
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  // ---- ayarlar, tema, marka ----
  {
    const {d, w, $, errs} = boot({mobile:true}); await sleep(600);
    const de = d.documentElement;
    $('hmSet').click(); await sleep(30);
    const sp = $('spBody');
    ok('Eskimiş ayarlar kaldırıldı (ekranı açık tut, kayıtta harita)', !sp.querySelector('[data-set="keepAwake"]') && !sp.querySelector('[data-set="trackMap"]'));
    ok('Kalan GPS ayarları: durak çapı, en az bekleme, durak bildirimi, birim', ['diam', 'min', 'notify', 'unit'].every(k => sp.querySelector(`[data-set="${k}"]`)));
    const set = (id, v) => { const x = sp.querySelector(`[data-set="${id}"]`); if (x.type === 'checkbox') x.checked = v; else x.value = v; x.dispatchEvent(new w.Event('change', {bubbles:true})); };
    set('uiAuto', true); await sleep(20);
    const tile = v => { const t = $('tileSel'); t.value = v; t.dispatchEvent(new w.Event('change', {bubbles:true})); };
    tile('sat'); await sleep(30);
    ok('Ayarlar sayfası uydu haritasına uymaz', !de.dataset.theme);
    set('theme', 'light'); await sleep(20);
    ok('Açık tema seçilir', de.dataset.theme === 'light');
    set('theme', 'dark'); await sleep(20);
    ok('Açık temadan koyuya geri dönülür (takılmaz)', de.dataset.theme === 'dark' && w.localStorage.getItem('routan-theme') === 'dark');
    w.dispatchEvent(new w.PopStateEvent('popstate', {state:{rv:'home'}})); await sleep(30);
    ok('Ana ekran da seçili temada kalır', de.dataset.theme === 'dark');
    w.dispatchEvent(new w.PopStateEvent('popstate', {state:{rv:'editor'}})); await sleep(30);
    ok('Rota ekranında panel uyduya uyar', de.dataset.theme === 'light');
    w.dispatchEvent(new w.PopStateEvent('popstate', {state:{rv:'settings'}})); await sleep(30);
    ok('Ayarlara dönünce yine seçili tema', de.dataset.theme === 'dark');
    ok('Marka rengi: mavi logo', de.dataset.logo === 'mavi');
    set('logo', 'mor'); await sleep(20);
    ok('Marka rengi: mor logo seçilince vurgu renkleri değişir', de.dataset.logo === 'mor');
    ok('Ana düğmeler logo renklerinde (düz siyah/beyaz değil)', /\.hm-new,\.hm-go,\.dlg-a \.btn-p[^{]*\{background:var\(--brand\)/.test(html) && /:root\[data-logo="mor"\]\{--b1:/.test(html));
    ok('Venedik örneği ayarlarda yok', !sp.querySelector('[data-act="sample"]') && !/Venedik|Venice/.test(sp.textContent));
    w.dispatchEvent(new w.PopStateEvent('popstate', {state:{rv:'home'}})); await sleep(30);
    const hs = $('hmSample'), n0 = JSON.parse(w.localStorage.getItem('routan-trips-v1') || '{"trips":[]}').trips.length;
    ok('Ana ekranda "Venedik örneğini dene"', !!hs && !hs.hidden && /Venedik örneğini dene|Try the Venice example/.test(hs.textContent));
    hs.click(); await sleep(60);
    w.dispatchEvent(new w.PopStateEvent('popstate', {state:{rv:'home'}})); await sleep(30);
    $('hmSample').click(); await sleep(60);
    { const T = JSON.parse(w.localStorage.getItem('routan-trips-v1')).trips; ok('Örnek bir kez eklenir, tekrar dokununca aynısı açılır', T.filter(t => t.sampleV).length === 1, T.length + ''); }
    ok('Konsol hatası yok (ayarlar)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }
  // ---- kayıt bitince tek karar ----
  for (const review of [false, true]){
    let cb = null;
    const geo = {watchPosition(s){ cb = s; return 3; }, clearWatch(){}, getCurrentPosition(){}};
    const {d, w, $, errs} = boot({mobile:true, geo}); await sleep(600);
    Object.defineProperty(w, 'isSecureContext', {value:true});
    $('trackBtn').click(); await sleep(60);
    { const dl = $('dlg'); dl.querySelector('select[name=min]').value = '5'; const nw = dl.querySelector('input[name=target][value=new]'); if (nw) nw.checked = true; dl.querySelector('.btn-p').click(); await sleep(80); }
    const P = synth();
    P.forEach(p => cb({coords:{latitude:p[0], longitude:p[1], accuracy:8}, timestamp:p[2]})); await sleep(60);
    if (!$('rhAsk').hidden) $('rhAskYes').click();
    $('rhEnd').click(); await sleep(60);
    const dl = $('dlg'), tag = review ? '(gözden geçir) ' : '(hayır) ';
    ok(tag + 'Bitir: kural alanları yok, tek soru', !dl.querySelector('select[name=diam]') && /5 durak bulduk/.test(dl.textContent) && /gözden geçirmek ister misin/.test(dl.textContent), dl.textContent.slice(0, 200));
    if (!review){
      [...dl.querySelectorAll('button')].find(b => b.textContent === 'Hayır').click(); await sleep(400);
      ok(tag + 'Hayır: doğrudan 5 durakla rota', d.querySelectorAll('.station').length === 5, d.querySelectorAll('.station').length + '');
    } else {
      dl.querySelector('.btn-p').click(); await sleep(60);
      const rows = [...dl.querySelectorAll('.rv-row')];
      ok(tag + 'Liste: 5 durak, saatleriyle', rows.length === 5 && rows.every(r => /\d\d:\d\d/.test(r.textContent)), rows.map(r => r.textContent).join(' | '));
      const geri = [...dl.querySelectorAll('button')].find(b => b.textContent === 'Geri'); geri.click(); await sleep(60);
      ok(tag + 'Geri: ilk soruya döner', /durak bulduk/.test($('dlg').textContent) && !$('dlg').hidden);
      $('dlg').querySelector('.btn-p').click(); await sleep(60);
      const cb2 = $('dlg').querySelectorAll('.rv-row input')[2]; cb2.checked = false;
      $('dlg').querySelector('.btn-p').click(); await sleep(400);
      ok(tag + 'İşareti kaldırılan durak rotaya girmez (5 → 4)', d.querySelectorAll('.station').length === 4, d.querySelectorAll('.station').length + '');
    }
    ok(tag + 'Kayıt kapandı', $('recHud').hidden);
    ok(tag + 'Konsol hatası yok', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  const bad = R.filter(r => r[0] === 'FAIL').length;
  console.log('TOPLAM', R.length, 'başarısız', bad);
  process.exit(bad ? 1 : 0);
})();
