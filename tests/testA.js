const {boot, sleep} = require('./harness');
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  for (const mobile of [false, true]){
    const {d, w, $, errs} = boot({mobile}); await sleep(700);
    const tag = mobile ? '[mobil] ' : '[masaüstü] ';
    ok(tag + 'Durdur/Baştan düğmeleri başta gizli', !d.body.classList.contains('anim-on'));
    $('playBtn').click(); await sleep(60);
    ok(tag + 'Oynatınca anim-on', d.body.classList.contains('anim-on'));
    // let it run a bit, record zooms
    const zooms = []; const mapPane = () => d.querySelector('.leaflet-map-pane');
    for (let k = 0; k < 40; k++){ await sleep(4); }
    $('playBtn').click(); await sleep(20);
    ok(tag + 'Duraklat', $('playBtn').getAttribute('aria-label') === 'Devam et');
    // seek to 50% while paused
    const track = d.querySelector('.player .track'); const bar = d.querySelector('.player .bar');
    bar.getBoundingClientRect = () => ({left:0, width:200, top:0, height:3});
    track.dispatchEvent(new w.MouseEvent('click', {bubbles:true, clientX:100}));
    await sleep(80);
    const pct = parseFloat($('progBar').style.width);
    ok(tag + 'Sarma: duraklatılmış halde %50 civarına gider', pct > 40 && pct < 60 && $('playBtn').getAttribute('aria-label') === 'Devam et', pct.toFixed(1) + '%');
    ok(tag + 'Sarma: geçilen duraklar işaretli', d.querySelectorAll('.leaflet-marker-pane .pin.sel').length >= 3, d.querySelectorAll('.leaflet-marker-pane .pin.sel').length + ' durak');
    $('restartBtn').click(); await sleep(60);
    ok(tag + 'Baştan: ilerleme sıfırlanır ve oynar', parseFloat($('progBar').style.width) < 10 && $('playBtn').getAttribute('aria-label') === 'Duraklat', $('progBar').style.width);
    $('stopBtn').click(); await sleep(60);
    ok(tag + 'Durdur: düzenlemeye döner', !d.body.classList.contains('anim-on') && $('caption').hidden && !d.querySelector('.mv'));
    // full run to the end
    $('playBtn').click(); let n = 0; while ($('playBtn').getAttribute('aria-label') !== 'Tekrar oynat' && n++ < 800) await sleep(3);
    ok(tag + 'Sonuna kadar oynar', $('playBtn').getAttribute('aria-label') === 'Tekrar oynat', n + ' adım');
    ok(tag + 'Sonda Durdur/Baştan görünür kalır', d.body.classList.contains('anim-on'));
    // Esc stops
    d.dispatchEvent(new w.KeyboardEvent('keydown', {key:'Escape', bubbles:true})); await sleep(30);
    ok(tag + 'Esc ile durur', !d.body.classList.contains('anim-on'));
    ok(tag + 'Konsol hatası yok', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  console.log('TOPLAM', R.length, 'başarısız', R.filter(r => r[0] === 'FAIL').length);
  process.exit(R.some(r => r[0] === 'FAIL') ? 1 : 0);
})();
