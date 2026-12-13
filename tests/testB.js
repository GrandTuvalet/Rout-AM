const {boot, sleep} = require('./harness');
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  for (const [mobile, style] of [[false,'polaroid'],[true,'polaroid'],[true,'cinema'],[false,'cinema']]){
    const {d, w, $, errs} = boot({mobile}); await sleep(700);
    const tag = (mobile ? '[mobil ' : '[masaüstü ') + style + '] ';
    const sel = $('mediaStyleSel'); sel.value = style; sel.dispatchEvent(new w.Event('change', {bubbles:true}));
    ok(tag + 'Stil kaydedildi', w.localStorage.getItem('routan-media-style') === style);
    // add 2 photos + 1 video to stop 1
    d.querySelectorAll('.stop')[1] && d.querySelectorAll('.stop')[1].click(); await sleep(50);
    let inp = d.querySelector('input[data-add="1"]');
    if (!inp){ const b = d.querySelectorAll('.icb input[type=file]')[1]; inp = b; }
    const files = [new w.File(['a'], 'a.jpg', {type:'image/jpeg'}), new w.File(['b'], 'b.jpg', {type:'image/jpeg'}), new w.File(['c'], 'c.mp4', {type:'video/mp4'})];
    Object.defineProperty(inp, 'files', {value:files}); inp.dispatchEvent(new w.Event('change', {bubbles:true}));
    await sleep(300);
    ok(tag + 'Medya eklendi (3)', d.querySelectorAll('.thumb').length >= 3, d.querySelectorAll('.thumb').length + '');
    $('playBtn').click();
    let sawCards = 0, sawStyle = '', n = 0;
    while ($('playBtn').getAttribute('aria-label') !== 'Tekrar oynat' && n++ < 1500){
      await sleep(3);
      const c = d.querySelectorAll('#mdeck .mc').length; if (c > sawCards){ sawCards = c; sawStyle = $('mediastage').dataset.style; }
      if ($('mediastage').classList.contains('interactive')) $('mediastage').click();
    }
    ok(tag + 'Oynatma bitti', $('playBtn').getAttribute('aria-label') === 'Tekrar oynat', n + ' adım');
    ok(tag + 'Kartlar gösterildi', sawCards >= 1, sawCards + ' kart');
    ok(tag + 'Doğru stil uygulandı', sawStyle === style, sawStyle);
    ok(tag + 'Deste sonunda boşaltıldı', d.querySelectorAll('#mdeck .mc').length === 0 && !$('mediastage').classList.contains('on'));
    ok(tag + 'Balon durakta kaldı', d.querySelectorAll('.bub').length >= 1);
    // preview from bubble when idle
    d.dispatchEvent(new w.KeyboardEvent('keydown', {key:'Escape', bubbles:true})); await sleep(60);
    const bub = d.querySelector('.bub'); if (bub){ bub.click(); await sleep(120); }
    ok(tag + 'Balondan önizleme açılır', !!bub && (d.querySelectorAll('#mdeck .mc').length >= 1 || $('mediastage').classList.contains('on')));
    $('mediastage').click(); await sleep(400);
    ok(tag + 'Konsol hatası yok', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  console.log('TOPLAM', R.length, 'başarısız', R.filter(r => r[0] === 'FAIL').length);
  process.exit(R.some(r => r[0] === 'FAIL') ? 1 : 0);
})();
