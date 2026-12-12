/* testK: sade mobil arayüz (yumuşak menü, gizlenen düğmeler, alttaki atıflar) ve "Beni takip et" (son duraktan sonra takip) */
const {boot, sleep} = require('./harness');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
/* Son elle eklenen durağın (San Luca) yanında başlayan iz: yürüyüş, 12 dk kafe, yürüyüş, 7 dk park (10 dk kuralında durak değil), yürüyüş */
function synth(lat0, lng0){
  let lat = lat0, lng = lng0, t = Date.UTC(2026, 11, 11, 9, 0, 0); const P = [];
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5;
  const mLat = 110540, mLng = 111320 * Math.cos(lat * Math.PI / 180);
  const move = (kmh, min, dir) => { for (let k = 0; k < Math.round(min * 6); k++){ t += 10000; const d = kmh / 3.6 * 10; lat += Math.sin(dir) * d / mLat; lng += Math.cos(dir) * d / mLng; P.push([lat + rnd() * 8 / mLat, lng + rnd() * 8 / mLng, t]); } };
  const stay = min => { for (let k = 0; k < Math.round(min * 6); k++){ t += 10000; P.push([lat + rnd() * 20 / mLat, lng + rnd() * 20 / mLng, t]); } };
  P.push([lat, lng, t]);
  stay(1); move(4.5, 10, 0); stay(12); move(4.5, 10, Math.PI / 2); stay(7); move(4.5, 6, Math.PI);
  return P;
}
const store = () => JSON.stringify({current:'tB', trips:[{v:4, id:'tB', title:'Bologna', stops:[
  {id:'s1', name:'Piazza Maggiore', lat:44.4939, lng:11.3426, note:'', media:[], out:{mode:'walk', vias:[], free:false}},
  {id:'s2', name:'Due Torri', lat:44.4943, lng:11.3465, note:'', media:[], out:{mode:'bus', vias:[], free:false}},
  {id:'s3', name:'San Luca', lat:44.4794, lng:11.2980, note:'', media:[]}]}]});
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  // ---- CSS: mobilde gizlenenler, atıf en altta ----
  {
    const mob = html.slice(html.indexOf('/* ---------- Telefon ---------- */'));
    ok('Mobilde "mobil görünüm" (Sunum) düğmesi gizli', /#presentBtn\{display:none!important\}|#presentBtn\{display:none/.test(mob) || /,#presentBtn\{display:none!important\}/.test(mob));
    ok('Mobilde alt çubuk, harita seçici ve ipucu gizli', /\.mapctl,\.foot,\.find-acts label,\.drag-hint/.test(mob));
    ok('Atıf ekranın en altında (leaflet-bottom 0)', /\.leaflet-bottom\{bottom:0\}/.test(mob) && !/leaflet-bottom\{bottom:calc\(var\(--sheet-h\)/.test(html));
    ok('Menü yaylanarak açılır, öğeler sırayla belirir', /\.dropm\.open\{opacity:1;transform:none/.test(html) && /var\(--k,0\) \* 28ms/.test(html) && !/ladSwing/.test(html));
  }
  // ---- yumuşak menü (mobil) ----
  {
    const {d, w, $, errs} = boot({mobile:true, store:store()}); await sleep(600);
    $('home').querySelector('[data-open]').click(); await sleep(40);
    const dm = $('dropm'), btn = $('menuBtn');
    ok('Menü düğmesi ve menü var, başta kapalı', !!btn && !!dm && !dm.classList.contains('open') && btn.getAttribute('aria-expanded') === 'false');
    ok('Telefonda dolu gezide panel küçük (peek) açılır', d.documentElement.style.getPropertyValue('--sheet-h') !== '' && !d.body.classList.contains('sheet-full'));
    btn.click(); await sleep(30);
    ok('Düğmeye basınca menü açılır', dm.classList.contains('open') && btn.getAttribute('aria-expanded') === 'true');
    ok('Harita stilleri menüde, seçili olan işaretli', dm.querySelectorAll('[data-tile]').length > 3 && dm.querySelector(`[data-tile="${$('tileSel').value}"]`).getAttribute('aria-pressed') === 'true');
    ok('Paylaş, Ayarlar, Rotayı sil', ['share', 'settings', 'del'].every(g => dm.querySelector(`[data-go="${g}"]`)));
    d.body.dispatchEvent(new w.Event('pointerdown', {bubbles:true})); await sleep(20);
    ok('Dışarı dokununca kapanır', !dm.classList.contains('open'));
    btn.click(); await sleep(20);
    d.dispatchEvent(new w.KeyboardEvent('keydown', {key:'Escape', bubbles:true})); await sleep(20);
    ok('Esc ile kapanır', !dm.classList.contains('open'));
    btn.click(); await sleep(20);
    dm.querySelector('[data-tile="sat"]').click(); await sleep(40);
    ok('Menüden harita stili değişir', $('tileSel').value === 'sat' && dm.querySelector('[data-tile="sat"]').getAttribute('aria-pressed') === 'true');
    $('exportBtn').classList.add('due'); await sleep(20);
    ok('Yedek hatırlatıcısı menü düğmesinde de görünür', btn.classList.contains('due'));
    ok('Konsol hatası yok (menü)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- Beni takip et: son duraktan sonra devam ----
  {
    let cb = null, cleared = false;
    const geo = {watchPosition(s){ cb = s; return 5; }, clearWatch(){ cleared = true; }, getCurrentPosition(){}};
    const {d, w, $, errs} = boot({mobile:true, store:store(), geo}); await sleep(600);
    Object.defineProperty(w, 'isSecureContext', {value:true});
    ok('Arama yanında "Beni takip et" düğmesi', /Beni takip et/.test($('trackBtn').textContent));
    $('trackBtn').click(); await sleep(60);
    const dl = $('dlg');
    ok('"Beni takip et" iletişim kutusunu açar', !dl.hidden && /Beni takip et/.test(dl.querySelector('h3').textContent));
    const ap = dl.querySelector('input[name=target][value=append]');
    ok('Varsayılan: son duraktan sonra devam et', !!ap && ap.checked && /San Luca/.test(ap.parentNode.textContent) && /3 durak kalır/.test(ap.parentNode.textContent));
    ok('Yeni gezi seçeneği de var', !!dl.querySelector('input[name=target][value=new]'));
    ok('Kural 100 m / 10 dk (önerilen), 5 dk seçilebilir', dl.querySelector('select[name=diam]').value === '100' && dl.querySelector('select[name=min]').value === '10'
      && /önerilen/.test(dl.querySelector('select[name=min] option[value="10"]').textContent) && !!dl.querySelector('select[name=min] option[value="5"]'));
    ok('Öneri açıklaması', /10 dk öneririm/.test(dl.textContent) && /5 dk seç/.test(dl.textContent));
    dl.querySelector('.btn-p').click(); await sleep(60);
    ok('Takip başlar, bilgi notu', !$('recHud').hidden && typeof cb === 'function' && /son durağından sonra/.test($('toast').textContent), $('toast').textContent);
    ok('Düğme "Takibi bitir" olur', $('trackBtn').getAttribute('aria-pressed') === 'true');
    const P = synth(44.4796, 11.2983);
    P.forEach(p => cb({coords:{latitude:p[0], longitude:p[1], accuracy:8}, timestamp:p[2]})); await sleep(80);
    ok('Duraklamada "Burayı durak olarak ekle?" sorulur', !$('rhAsk').hidden || /durak/.test($('rhAskT').textContent));
    $('rhEnd').click(); await sleep(60);
    [...$('dlg').querySelectorAll('button')].find(b => /rotaya/i.test(b.textContent)).click(); await sleep(400);
    const names = [...d.querySelectorAll('.st-name')].map(i => i.value);
    ok('Takip kapandı', $('recHud').hidden && cleared);
    ok('Elle eklenen 3 durak yerinde, yenileri sonra geldi', names[0] === 'Piazza Maggiore' && names[1] === 'Due Torri' && names[2] === 'San Luca' && names.length >= 5, names.join(' | '));
    ok('San Luca yanında başlayan takip ayrı "Başlangıç" durağı açmaz', names.length === 5 && !names.includes('Başlangıç'), names.length + ': ' + names.join(' | '));
    const T = JSON.parse(w.localStorage.getItem('rotam-trips-v1') || '{}');
    const trip = (T.trips || []).find(t => t.id === 'tB');
    ok('Aynı gezide kaldı, yeni gezi açılmadı', !!trip && T.trips.length === 1 && trip.stops.length === 5, T.trips && T.trips.length + ' gezi');
    ok('San Luca\'dan çıkan yol kayıttan gelir', !!trip && trip.stops[2].out && trip.stops[2].out.recorded === true);
    ok('Konsol hatası yok (takip)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- Boş gezide takip o geziyi doldurur; yeni gezi bildirimi takibi önerir ----
  {
    let cb = null;
    const geo = {watchPosition(s){ cb = s; return 5; }, clearWatch(){}, getCurrentPosition(){}};
    const {d, w, $, errs} = boot({mobile:true, store:store(), geo}); await sleep(600);
    Object.defineProperty(w, 'isSecureContext', {value:true});
    $('newTrip').click(); await sleep(30);
    const tb = $('toast').querySelector('button');
    ok('Yeni gezi bildiriminde "Beni takip et"', !!tb && tb.textContent === 'Beni takip et');
    tb.click(); await sleep(60);
    ok('Boş gezide hedef sorulmaz', !$('dlg').hidden && !$('dlg').querySelector('input[name=target]'));
    $('dlg').querySelector('.btn-p').click(); await sleep(60);
    synth(44.4939, 11.3426).forEach(p => cb({coords:{latitude:p[0], longitude:p[1], accuracy:8}, timestamp:p[2]})); await sleep(60);
    $('rhEnd').click(); await sleep(60);
    [...$('dlg').querySelectorAll('button')].find(b => /rotaya/i.test(b.textContent)).click(); await sleep(400);
    const T = JSON.parse(w.localStorage.getItem('rotam-trips-v1') || '{}');
    ok('Boş yeni gezi kayıtla doldu (fazladan gezi yok)', T.trips.length === 2 && T.trips[0].stops.length >= 3 && T.trips[1].id === 'tB', T.trips.map(t => t.stops.length).join(','));
    ok('Konsol hatası yok (boş gezi)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  const bad = R.filter(r => r[0] === 'FAIL').length;
  console.log('TOPLAM', R.length, 'başarısız', bad);
  process.exit(bad ? 1 : 0);
})();
