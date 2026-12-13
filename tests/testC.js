const {boot, sleep} = require('./harness');
// --- sentetik iz ---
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
  // ---- saf fonksiyonlar ----
  {
    const {w, errs} = boot({}); await sleep(500);
    const X = w.__routan, P = synth();
    const st = X.detectStays(P, {diam:100, minMs:5 * 60000});
    ok('3 duraklama bulunur (2 dk mola sayılmaz, sapan nokta kümeyi bölmez)', st.length === 3, st.map(s => Math.round((s.t1 - s.t0) / 60000) + 'dk').join(', '));
    const st1 = X.detectStays(P, {diam:100, minMs:60000});
    ok('1 dk kuralıyla kısa mola da durak olur', st1.length === 4, st1.length + '');
    const b = X.buildFromTrack(P, {diam:100, minMs:5 * 60000});
    ok('Başlangıç + 3 durak + bitiş = 5 durak', b.stops.length === 5, b.stops.map(s => s.name).join(' | '));
    const modes = b.stops.slice(0, -1).map(s => s.out.mode).join(',');
    ok('Ulaşım tahmini: yürüyüş, yürüyüş, bisiklet, yürüyüş', modes === 'walk,walk,bike,walk', modes);
    ok('Her yolda iz, süre ve tahmin işareti var', b.stops.slice(0, -1).every(s => s.out.track.length >= 2 && s.out.durMs > 0 && s.out.guessed && s.out.recorded));
    ok('İz sadeleştirildi', b.stops[0].out.track.length < 61, b.stops[0].out.track.length + ' nokta');
    ok('Varış/ayrılış saatleri', b.stops[1].dep - b.stops[1].arr >= 7 * 60000, Math.round((b.stops[1].dep - b.stops[1].arr) / 60000) + ' dk');
    const mk = X.buildFromTrack(P, {diam:100, minMs:5 * 60000, marks:[{lat:P[120][0], lng:P[120][1], t:P[120][2]}, {lat:P[70][0], lng:P[70][1], t:P[70][2]}]});
    ok('Elle işaret: duraklamanın içindeki atlanır, yoldaki eklenir', mk.stops.length === 6, mk.stops.length + '');
    const gpx = `<?xml version="1.0"?><gpx version="1.1"><metadata><name>Sabah yürüyüşü</name></metadata><trk><trkseg>${P.map(p => `<trkpt lat="${p[0]}" lon="${p[1]}"><time>${new Date(p[2]).toISOString()}</time></trkpt>`).join('')}</trkseg></trk></gpx>`;
    const g = X.parseGPX(gpx);
    ok('GPX: noktalar, zaman ve ad okunur', g.pts.length === P.length && g.timed && g.name === 'Sabah yürüyüşü');
    const g2 = X.parseGPX(`<gpx><wpt lat="44.495" lon="11.35"><name>Kule</name></wpt><rte><rtept lat="44.49" lon="11.34"/><rtept lat="44.495" lon="11.35"/><rtept lat="44.50" lon="11.36"/></rte></gpx>`);
    const b2 = X.buildFromTrack(g2.pts, {marks:g2.marks, noStays:true});
    ok('Zamansız GPX: başlangıç, işaret, bitiş', !g2.timed && b2.stops.length === 3 && b2.stops[1].name === 'Kule', b2.stops.map(s => s.name).join(' | '));
    let bad = false; try { X.parseGPX('<gpx><trk'); } catch(e){ bad = true; } ok('Bozuk GPX hata verir', bad);
    ok('Konsol hatası yok (saf)', errs.length === 0, errs.join('|').slice(0, 300));
  }
  // ---- canlı kayıt akışı (mobil) ----
  {
    let cb = null, cleared = false;
    const geo = {watchPosition(s){ cb = s; return 7; }, clearWatch(){ cleared = true; }, getCurrentPosition(){}};
    const {d, w, $, errs} = boot({mobile:true, geo}); await sleep(600);
    Object.defineProperty(w, 'isSecureContext', {value:true});
    const trips0 = JSON.parse(w.localStorage.getItem('routan-trips-v1') || '{"trips":[1]}').trips.length;
    $('trackBtn').click(); await sleep(60);
    ok('Başlat iletişim kutusu açılır', !$('dlg').hidden && /Rotanı kaydet/.test($('dlg').textContent));
    $('dlg').querySelector('select[name=min]').value = '5';
    { const nw = $('dlg').querySelector('input[name=target][value=new]'); if (nw) nw.checked = true; }
    $('dlg').querySelector('.btn-p').click(); await sleep(60);
    ok('Kayıt başlar: HUD görünür, oynatıcı gizli', !$('recHud').hidden && d.body.classList.contains('tracking') && typeof cb === 'function');
    const P = synth();
    P.slice(0, 150).forEach((p, k) => cb({coords:{latitude:p[0], longitude:p[1], accuracy:k === 40 ? 200 : 8}, timestamp:p[2]}));
    await sleep(60);
    ok('HUD mesafe ve durak sayısı', parseFloat($('rhKm').textContent) > 0.5 && +$('rhN').textContent >= 1, $('rhKm').textContent + ' km, ' + $('rhN').textContent + ' durak');
    ok('Canlı iz çizildi', !!d.querySelector('path.recline'));
    $('rhMark').click(); await sleep(20);
    ok('Elle durak işareti', +$('rhN').textContent >= 2, $('rhN').textContent);
    $('playBtn').click(); await sleep(30);
    ok('Kayıtta oynatma engellenir', !d.body.classList.contains('anim-on') && /kaydı sürerken/.test($('toast').textContent), $('toast').textContent);
    P.slice(150).forEach(p => cb({coords:{latitude:p[0], longitude:p[1], accuracy:8}, timestamp:p[2]}));
    await sleep(1700);
    ok('Kayıt yerelde saklanır', !!w.localStorage.getItem('routan-rec'));
    $('rhEnd').click(); await sleep(60);
    ok('Bitir özeti durak sayısı gösterir', /durak bulduk/.test($('dlg').textContent) && /gözden geçir/.test($('dlg').textContent), $('dlg').querySelector('p').textContent);
    [...$('dlg').querySelectorAll('button')].find(b => b.textContent === 'Hayır').click(); await sleep(400);
    ok('Kayıt kapandı', $('recHud').hidden && !d.body.classList.contains('tracking') && cleared && !w.localStorage.getItem('routan-rec'));
    const rows = d.querySelectorAll('.station');
    ok('Yeni gezi duraklarla açıldı', rows.length >= 5, rows.length + ' durak');
    ok('Panelde saatler', d.querySelectorAll('.st-time').length >= 5);
    ok('Tahmin etiketi', d.querySelectorAll('.seg .meta .gs').length >= 1);
    await sleep(2500);
    ok('Durak adları ters kodlamayla doldu', [...d.querySelectorAll('.st-name')].some(i => i.value === 'Ters Kodlanmış Yer'));
    const g0 = d.querySelectorAll('.seg .meta .gs').length;
    const sel = d.querySelector('select[data-seg="0"]'); sel.value = 'bus'; sel.dispatchEvent(new w.Event('change', {bubbles:true})); await sleep(80);
    ok('Şekil değişince tahmin kalkar, iz korunur', d.querySelectorAll('.seg .meta .gs').length === g0 - 1 && /Ters|Durak|Başlangıç/.test(d.querySelector('.st-name').value), g0 + '→' + d.querySelectorAll('.seg .meta .gs').length);
    $('playBtn').click(); let n = 0; while ($('playBtn').getAttribute('aria-label') !== 'Tekrar oynat' && n++ < 1500) await sleep(3);
    ok('Kayıttan oluşan gezi oynar', $('playBtn').getAttribute('aria-label') === 'Tekrar oynat', n + ' adım');
    $('stopBtn').click(); await sleep(50);
    $('exportBtn').click(); await sleep(50);
    ok('Konsol hatası yok (canlı)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- yarım kalan kayıt: yeniden açılınca soru sormadan takip ekranında sürer ----
  {
    let cb = null;
    const P = synth().slice(0, 120);
    /* izi IDB'ye koy (önceki oturumdan kalmış gibi) */
    await new Promise(r => { const q = indexedDB.open('routan-media', 1); q.onupgradeneeded = () => q.result.createObjectStore('files'); q.onsuccess = () => { const tx = q.result.transaction('files', 'readwrite'); tx.objectStore('files').put(P, 'track:rX'); tx.oncomplete = () => { q.result.close(); r(); }; }; });
    const {d, w, $, errs} = boot({mobile:false, geo:{watchPosition(s){ cb = s; return 1; }, clearWatch(){}}, pre: w => {
      w.localStorage.setItem('routan-rec', JSON.stringify({id:'rX', start:P[0][2], marks:[], rule:{diam:100, min:5}, target:'new'}));
    }});
    await sleep(900);
    ok('Yeniden açılışta soru yok, doğrudan takip ekranı', $('dlg').hidden && d.body.classList.contains('takip'));
    ok('Devam: önceki iz yüklenir ve kayıt sürer', d.body.classList.contains('tracking') && parseFloat($('rhKm').textContent) > 0.5 && typeof cb === 'function', $('rhKm').textContent + ' km');
    ok('Konsol hatası yok (devam)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  console.log('TOPLAM', R.length, 'başarısız', R.filter(r => r[0] === 'FAIL').length);
  process.exit(R.some(r => r[0] === 'FAIL') ? 1 : 0);
})();
