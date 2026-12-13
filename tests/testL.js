/* testL: ana ekran (telefon ve bilgisayar), görünüm geçişleri (geçmiş), + menüsü, tam ekran takip, ayarlar, eski GPS kayıtlarının taşınması */
const {boot, sleep} = require('./harness');
const store = () => JSON.stringify({current:'tB', trips:[
  {v:4, id:'tB', title:'Bologna', stops:[
    {id:'s1', name:'Piazza Maggiore', lat:44.4939, lng:11.3426, note:'', media:[], out:{mode:'walk', vias:[], free:false}},
    {id:'s2', name:'Due Torri', lat:44.4943, lng:11.3465, note:'', media:[]}]},
  {v:4, id:'tR', title:'Roma', stops:[{id:'r1', name:'Kolezyum', lat:41.89, lng:12.49, note:'', media:[]}]}]});
function walk(cb, n, lat0 = 44.4943, lng0 = 11.3465){ let t = Date.now(); for (let k = 0; k < n; k++){ t += 10000; cb({coords:{latitude:lat0 + k * 0.0002, longitude:lng0, accuracy:8, speed:1.4}, timestamp:t}); } }
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  // ---- ana ekran ve görünümler ----
  {
    const {d, w, $, errs} = boot({mobile:true, store:store()}); await sleep(600);
    ok('Telefonda ana ekranla açılır', d.body.classList.contains('v-home') && w.history.state && w.history.state.rv === 'home');
    ok('Son rota kartı ve önizleme', /Bologna/.test($('hmLast').textContent) && !!$('hmLast').querySelector('svg polyline') && /2 durak/.test($('hmLast').textContent), $('hmLast').textContent);
    ok('Diğer rotalar listede', $('hmList').querySelectorAll('.hm-card').length === 1 && /Roma/.test($('hmList').textContent));
    ok('Kayıt şeridi gizli', $('hmRec').hidden);
    $('hmList').querySelector('[data-open="tR"]').click(); await sleep(40);
    ok('Karta dokununca o rota açılır (geçmişe yazılır)', !d.body.classList.contains('v-home') && $('tripTitle').value === 'Roma' && w.history.state.rv === 'editor');
    ok('Panelde üst satır ve eski düğmeler gizli (CSS)', /\.toprow,\.find-acts\{display:none!important\}/.test(d.documentElement.outerHTML));
    ok('Durakların altında büyük +', !!$('addTile') && $('list').lastElementChild === $('addTile'));
    $('addTile').click(); await sleep(30);
    const items = [...$('asItems').querySelectorAll('.as-it b')].map(b => b.textContent);
    ok('+ menüsü: ara, haritadan, konumum, GPS ile devam, GPX', !$('asWrap').hidden && items.join('|') === 'Yer ara|Haritadan ekle|Konumumu ekle|Buradan GPS ile devam et|GPX içe aktar', items.join('|'));
    $('asItems').querySelectorAll('.as-it')[1].click(); await sleep(120);
    ok('"Haritadan ekle" ekleme modunu açar, "Bitti" görünür', $('clickAdd').getAttribute('aria-pressed') === 'true' && d.body.classList.contains('adding'));
    $('doneAdd').click(); await sleep(20);
    ok('"Bitti" ekleme modunu kapatır', !d.body.classList.contains('adding'));
    $('homeBtn').click(); await sleep(80);
    ok('Geri düğmesi ana ekrana döner', d.body.classList.contains('v-home') && /Roma/.test($('hmLast').textContent), w.history.state && w.history.state.rv);
    $('hmSet').click(); await sleep(30);
    ok('Ayarlar açılır', d.body.classList.contains('v-settings') && $('spBody').querySelectorAll('.sp-box').length === 6, $('spBody').querySelectorAll('.sp-box').length + ' grup');
    const sb = $('spBody');
    const set = (k, v) => { const x = sb.querySelector(`[data-set="${k}"]`); if (x.type === 'checkbox') x.checked = v; else x.value = v; x.dispatchEvent(new w.Event('change', {bubbles:true})); };
    set('unit', 'mi'); await sleep(20);
    ok('Birim mil olur: etiketler ve mesafe', [...d.querySelectorAll('.u-km')].every(e => e.textContent === 'mil') && /mil/.test($('hmList').textContent + $('hmLast').textContent));
    set('unit', 'km');
    set('theme', 'dark'); await sleep(20);
    ok('Tema ayarı uygulanır ve saklanır', d.documentElement.dataset.theme === 'dark' && w.localStorage.getItem('routan-theme') === 'dark');
    set('theme', 'auto'); await sleep(20);
    ok('Otomatik tema', !d.documentElement.dataset.theme && !w.localStorage.getItem('routan-theme'));
    set('min', '5'); await sleep(20);
    ok('GPS kuralı saklanır', JSON.parse(w.localStorage.getItem('routan-rec-rule')).min === 5);
    set('defMode', 'bike'); set('open', 'last'); set('keepAwake', false); set('bkDays', '0'); await sleep(20);
    const S = JSON.parse(w.localStorage.getItem('routan-settings'));
    ok('Ayarlar saklanır', S.defMode === 'bike' && S.open === 'last' && S.keepAwake === false && S.bkDays === 0, JSON.stringify(S));
    set('dur', '60'); await sleep(20);
    ok('Hareket süresi animasyona geçer ve saklanır', $('dur').value === '60' && S && JSON.parse(w.localStorage.getItem('routan-settings')).anim.dur === 60);
    set('vq', '720'); await sleep(20);
    ok('Video kalitesi saklanır', JSON.parse(w.localStorage.getItem('routan-export')).q === '720');
    ok('Satır seçilen değeri gösterir', /720/.test(sb.querySelector('[data-set="vq"]').closest('.sp-row').querySelector('.val').textContent));
    $('spBack').click(); await sleep(80);
    ok('Ayarlardan geri', !d.body.classList.contains('v-settings') && d.body.classList.contains('v-home'));
    ok('Konsol hatası yok (ana ekran)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- ayar: açılışta son rota, varsayılan ulaşım ----
  {
    const {d, w, $, errs} = boot({mobile:true, store:store(), pre:w => w.localStorage.setItem('routan-settings', JSON.stringify({open:'last', defMode:'bike'}))}); await sleep(600);
    ok('"Son rota" ayarıyla doğrudan rota açılır', !d.body.classList.contains('v-home') && w.history.state.rv === 'editor');
    $('hmNew').click(); await sleep(20);
    ok('Yeni rota: planla veya GPS', [...$('asItems').querySelectorAll('b')].map(b => b.textContent).join('|') === 'Haritada planla|GPS ile kaydederek başla');
    $('asItems').querySelector('.as-it').click(); await sleep(100);
    ok('Planla: boş yeni rota açılır, + görünür', $('tripTitle').value === '' && !!$('addTile') && d.querySelectorAll('.station').length === 0);
    ok('Konsol hatası yok (son rota)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- tam ekran takip: + menüsünden GPS ile devam ----
  {
    let cb = null, cleared = false;
    const geo = {watchPosition(s){ cb = s; return 5; }, clearWatch(){ cleared = true; }, getCurrentPosition(){}};
    const {d, w, $, errs} = boot({mobile:true, store:store(), geo}); await sleep(600);
    Object.defineProperty(w, 'isSecureContext', {value:true});
    $('hmLast').querySelector('[data-open]').click(); await sleep(40);
    $('addTile').click(); await sleep(20);
    $('asItems').querySelectorAll('.as-it')[3].click(); await sleep(150);
    ok('GPS ile devam: soru sormadan kayıt başlar ve takip ekranı açılır', typeof cb === 'function' && d.body.classList.contains('takip') && w.history.state.rv === 'takip' && $('dlg').hidden);
    ok('Takipte harita koyu sade', d.documentElement.dataset.theme === 'dark' && $('tileSel').value === 'vsade', $('tileSel').value);
    walk(cb, 40); await sleep(60);
    ok('Büyük göstergeler dolar', parseFloat($('rhbKm').textContent) > 0.5 && /\d/.test($('rhbV').textContent) && $('rhbT').textContent.length >= 5, $('rhbKm').textContent + ' / ' + $('rhbV').textContent);
    $('rhMin').click(); await sleep(80);
    ok('Küçült: mini kayıt kutusu, harita eski haline', !d.body.classList.contains('takip') && !$('recHud').hidden && !d.documentElement.dataset.theme);
    $('homeBtn').click(); await sleep(80);
    ok('Ana ekranda kayıt şeridi', !$('hmRec').hidden && /0\.\d\d/.test($('hmRecKm').textContent), $('hmRecKm').textContent);
    $('hmRec').click(); await sleep(80);
    ok('Şeritten takip ekranına', d.body.classList.contains('takip'));
    $('rhbMark').click(); await sleep(20);
    ok('Burayı durak yap', /işaretlendi/.test($('toast').textContent));
    $('rhbEnd').click(); await sleep(60);
    const sv = [...$('dlg').querySelectorAll('button')].find(b => /Kaydet ve rotaya ekle/.test(b.textContent));
    ok('Bitir: kaydet / devam / sil seçenekleri', !!sv && /Kayda devam/.test($('dlg').textContent) && /Sil/.test($('dlg').textContent));
    sv.click(); await sleep(400);
    const names = [...d.querySelectorAll('.st-name')].map(i => i.value);
    ok('Kayıt rotaya eklendi, takip kapandı', cleared && $('recHud').hidden && !d.body.classList.contains('takip') && names[0] === 'Piazza Maggiore' && names.length >= 3, names.join(' | '));
    ok('Konsol hatası yok (takip)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- yenilenince süren kayıt doğrudan takip ekranında; eski ayrı sayfa kayıtları taşınır ----
  {
    let cb = null;
    const geo = {watchPosition(s){ cb = s; return 5; }, clearWatch(){}, getCurrentPosition(){}};
    const old = [{id:'g1', name:'Sabah yürüyüşü', start:1, elapsed:600000, dist:800, segs:[[[44.49, 11.34, 1000, 10], [44.491, 11.34, 61000, 10], [44.495, 11.34, 400000, 10]]]}];
    const {d, w, $, errs} = boot({mobile:true, store:store(), geo, pre:w => {
      w.localStorage.setItem('routan-rec', JSON.stringify({id:'rX', start:Date.now() - 60000, marks:[], rule:{diam:100, min:10}, target:'append', tripId:'tR', asked:[], n:0}));
      w.localStorage.setItem('routan-gps-kayitlar', JSON.stringify(old)); }});
    await sleep(900);
    ok('Yarım kalan kayıt soru sormadan takip ekranında sürer', d.body.classList.contains('takip') && typeof cb === 'function' && $('dlg').hidden && $('tripTitle').value === 'Roma');
    const T = JSON.parse(w.localStorage.getItem('routan-trips-v1'));
    ok('Eski GPS sayfası kayıtları rotalara eklendi', T.trips.some(t => t.title === 'Sabah yürüyüşü' && t.stops.length >= 2) && !w.localStorage.getItem('routan-gps-kayitlar'), T.trips.map(t => t.title).join(','));
    ok('Konsol hatası yok (açılış)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- bilgisayarda da aynı akış ----
  {
    const {d, w, $, errs} = boot({store:store()}); await sleep(600);
    ok('Bilgisayarda da ana ekranla açılır', d.body.classList.contains('v-home') && !!$('home') && !!$('setPg'));
    $('hmLast').querySelector('[data-open]').click(); await sleep(40);
    ok('Bilgisayarda da + ve menü', !!$('addTile') && !!$('menuBtn') && w.history.state.rv === 'editor');
    ok('Alt düğme satırı (taşan) gizli', /\.foot\{display:none!important\}/.test(d.documentElement.outerHTML));
    ok('Konsol hatası yok (bilgisayar)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  const bad = R.filter(r => r[0] === 'FAIL').length;
  console.log('TOPLAM', R.length, 'başarısız', bad);
  process.exit(bad ? 1 : 0);
})();
