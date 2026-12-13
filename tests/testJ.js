/* testJ: canlı kayıtta "Burayı durak olarak ekle?" sorusu, bildirimler, yoksayılan duraklar */
const {boot, sleep} = require('./harness');
const fs = require('fs'), path = require('path');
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
  // ---- saf ----
  {
    const {w, errs} = boot({}); await sleep(500);
    const X = w.__routan, P = synth();
    const st = X.detectStays(P, {diam:100, minMs:5 * 60000});
    const a = {lat:st[0].lat, lng:st[0].lng, t0:st[0].t0 + 20000};
    ok('sameStay: aynı duraklama eşleşir', X.sameStay(a, st[0], 100, 5 * 60000));
    ok('sameStay: başka duraklama eşleşmez', !X.sameStay(a, st[1], 100, 5 * 60000) && !X.sameStay(a, st[2], 100, 5 * 60000));
    const b = X.buildFromTrack(P, {diam:100, minMs:5 * 60000, skip:[a]});
    ok('Yoksayılan duraklama rotaya girmez (5 → 4 durak)', b.stops.length === 4, b.stops.length + '');
    ok('Konsol hatası yok (saf)', errs.length === 0, errs.join('|').slice(0, 300));
  }
  // ---- canlı akış ----
  {
    let cb = null; const notes = [], vib = [];
    const geo = {watchPosition(s){ cb = s; return 3; }, clearWatch(){}, getCurrentPosition(){}};
    let sw = null;
    const {d, w, $, errs} = boot({mobile:true, geo, pre: w => {
      function N(title, o){ notes.push({title, ...(o || {})}); }
      N.permission = 'default'; N.requestPermission = async () => (N.permission = 'granted');
      w.Notification = N;
      sw = new w.EventTarget(); sw.controller = null; sw.register = async () => ({});
      Object.defineProperty(w.navigator, 'serviceWorker', {value:sw, configurable:true});
      Object.defineProperty(w.navigator, 'vibrate', {value:p => { vib.push(p); return true; }, configurable:true});
    }});
    await sleep(600);
    Object.defineProperty(w, 'isSecureContext', {value:true});
    $('trackBtn').click(); await sleep(60);
    const dl = $('dlg');
    ok('Varsayılan kural 100 m / 10 dk', dl.querySelector('select[name=diam]').value === '100' && dl.querySelector('select[name=min]').value === '10');
    ok('Bildirim seçeneği var ve işaretli', !!dl.querySelector('input[name=notify]') && dl.querySelector('input[name=notify]').checked);
    dl.querySelector('select[name=min]').value = '5';
    { const nw = dl.querySelector('input[name=target][value=new]'); if (nw) nw.checked = true; }
    dl.querySelector('.btn-p').click(); await sleep(80);
    ok('Bildirim izni istendi ve verildi', w.Notification.permission === 'granted');
    ok('Kilit ekranı durum bildirimi gönderildi', notes.some(n => n.tag === 'routan-rec' && /Yoldasın/.test(n.body)), JSON.stringify(notes.map(n => n.body)));
    const P = synth();
    const feed = (a, b) => P.slice(a, b).forEach(p => cb({coords:{latitude:p[0], longitude:p[1], accuracy:8}, timestamp:p[2]}));
    // 1. duraklama (kafe): 61..108
    feed(0, 100); await sleep(40);
    ok('Durak sorusu ekranda', !$('rhAsk').hidden && /durak olarak ekleyelim mi/.test($('rhAskT').textContent), $('rhAskT').textContent);
    const sn = notes.filter(n => n.tag === 'routan-stay');
    ok('Sistem bildirimi: "Burayı durak olarak ekle?"', sn.length === 1 && sn[0].title === 'Burayı durak olarak ekle?', JSON.stringify(sn));
    ok('Telefon titredi', vib.length >= 1);
    ok('Durum bildirimi "2. duraktasın"', notes.filter(n => n.tag === 'routan-rec').pop().body.startsWith('2. duraktasın'), notes.filter(n => n.tag === 'routan-rec').pop().body);
    feed(100, 105); await sleep(20);
    ok('Aynı yer için tekrar sorulmaz', notes.filter(n => n.tag === 'routan-stay').length === 1);
    const n0 = +$('rhN').textContent;
    $('rhAskNo').click(); await sleep(20);
    ok('Yoksay: soru kapanır, durak sayısı düşer', $('rhAsk').hidden && +$('rhN').textContent === n0 - 1, n0 + '→' + $('rhN').textContent);
    ok('Yoksayılan yer HUD\'da sayılmıyor yazar', /durak sayılmıyor/.test($('rhStay').textContent), $('rhStay').textContent);
    feed(105, 260); await sleep(40);
    ok('2. duraklamada yeniden sorar', !$('rhAsk').hidden && notes.filter(n => n.tag === 'routan-stay').length === 2);
    $('rhAskYes').click(); await sleep(20);
    ok('Ekle: soru kapanır, "Durak eklendi"', $('rhAsk').hidden && /Durak eklendi/.test($('toast').textContent), $('toast').textContent);
    feed(260, 400); await sleep(40);
    ok('3. duraklamada sorar', !$('rhAsk').hidden && notes.filter(n => n.tag === 'routan-stay').length === 3);
    // bildirim düğmesinden gelen cevap (service worker mesajı)
    const t0 = notes.filter(n => n.tag === 'routan-stay').pop().data.t0;
    sw.dispatchEvent(Object.assign(new w.Event('message'), {data:{type:'routan-stay', action:'add', t0}})); await sleep(20);
    ok('Bildirimdeki "Ekle" düğmesi cevabı iletir', $('rhAsk').hidden && /Durak eklendi/.test($('toast').textContent));
    feed(400); await sleep(1700);
    const saved = JSON.parse(w.localStorage.getItem('routan-rec'));
    ok('Cevaplar yerelde saklanır', saved.asked.length === 3 && saved.asked.map(a => a.ans).join() === 'skip,add,add', JSON.stringify(saved.asked.map(a => a.ans)));
    $('rhEnd').click(); await sleep(60);
    ok('Bitir özeti yoksayılanı saymaz (4 durak)', /4 durak/.test($('dlg').textContent), $('dlg').querySelector('p').textContent);
    [...$('dlg').querySelectorAll('button')].find(b => /rotaya/i.test(b.textContent)).click(); await sleep(400);
    ok('Rota 4 durakla oluştu', d.querySelectorAll('.station').length === 4, d.querySelectorAll('.station').length + '');
    ok('Kayıt bitince soru gizli', $('rhAsk').hidden && $('recHud').hidden);
    ok('Konsol hatası yok (canlı)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- bildirim desteği yoksa ----
  {
    let cb = null;
    const {d, w, $, errs} = boot({mobile:true, geo:{watchPosition(s){ cb = s; return 1; }, clearWatch(){}}}); await sleep(500);
    Object.defineProperty(w, 'isSecureContext', {value:true});
    $('trackBtn').click(); await sleep(60);
    ok('Bildirim yoksa ana ekran ipucu', !$('dlg').querySelector('input[name=notify]') && /ana ekrana ekleyip/.test($('dlg').textContent));
    $('dlg').querySelector('select[name=min]').value = '5';
    { const nw = $('dlg').querySelector('input[name=target][value=new]'); if (nw) nw.checked = true; }
    $('dlg').querySelector('.btn-p').click(); await sleep(60);
    synth().slice(0, 100).forEach(p => cb({coords:{latitude:p[0], longitude:p[1], accuracy:8}, timestamp:p[2]})); await sleep(40);
    ok('Bildirim olmadan da ekranda sorar', !$('rhAsk').hidden);
    ok('Konsol hatası yok (bildirimsiz)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- service worker ----
  {
    const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
    ok('SW: bildirim tıklaması işlenir ve sürüm yenilendi', /notificationclick/.test(sw) && /postMessage/.test(sw) && /routan-v([2-9]|\d{2,})'/.test(sw));
  }
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  console.log('TOPLAM', R.length, 'başarısız', R.filter(r => r[0] === 'FAIL').length);
  process.exit(R.some(r => r[0] === 'FAIL') ? 1 : 0);
})();
