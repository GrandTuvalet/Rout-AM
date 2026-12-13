/* testQ: Audiowide + Sora yazı tipleri ve cam açılır menüler (select yerine özel liste) */
const {boot, sleep} = require('./harness');
const fs = require('fs'), path = require('path');
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  ok('Google Fonts: Audiowide ve Sora yüklenir', /family=Audiowide&family=Sora:wght@300\.\.800/.test(html));
  ok('Archivo tamamen kaldırıldı', !/Archivo/.test(html));
  ok('Başlık fontu Audiowide, metin fontu Sora', /--display:"Audiowide"/.test(html) && /--body:"Sora"/.test(html));
  ok('Sahte kalın kapalı (Audiowide tek kalınlık)', /html\{font-synthesis-weight:none\}/.test(html));
  ok('Videoda başlıklar Audiowide, metinler Sora', /VXF = \{D:'"Audiowide"[^}]*B:'"Sora"/.test(html) && /fam === VXF\.D\)\{ w = 400/.test(html));
  ok('Video öncesi yeni fontlar yüklenir', /'400 30px Audiowide'/.test(html) && /'700 12px Sora'/.test(html));

  const A = boot(); await sleep(700);
  const d = A.d, w = A.w;
  A.$('hmSet').click(); await sleep(40);
  const us = A.$('spBody').querySelector('select[data-set="unit"]');
  ok('Ayarlarda birim seçicisi var', !!us && us.value === 'km');
  let changed = 0; us.addEventListener('change', () => changed++);
  us.dispatchEvent(new w.MouseEvent('click', {bubbles:true, cancelable:true, detail:1}));
  await sleep(60);
  let m = d.querySelector('.csm');
  ok('Seçiciye tıklayınca cam menü açılır', !!m && m.getAttribute('role') === 'listbox');
  ok('Menüde tüm seçenekler var', m && m.querySelectorAll('.cso').length === us.options.length);
  ok('Seçili seçenek işaretli', m && m.querySelector('.cso[aria-selected="true"]') && m.querySelector('.cso[aria-selected="true"]').textContent.trim() === 'Kilometre');
  ok('Menü açılış animasyonuyla görünür', m && m.classList.contains('on'));
  [...m.querySelectorAll('.cso')].find(b => b.textContent.trim() === 'Mil').click();
  await sleep(300);
  ok('Seçim değeri günceller ve change olayı gelir', us.value === 'mi' && changed === 1);
  ok('Seçim kaydedilir', JSON.parse(w.localStorage.getItem('rotam-settings')).unit === 'mi');
  ok('Seçimden sonra menü kapanır ve DOMdan kalkar', !d.querySelector('.csm'));

  const ts = A.$('spBody').querySelector('select[data-set="theme"]');
  ts.dispatchEvent(new w.MouseEvent('click', {bubbles:true, cancelable:true, detail:1})); await sleep(40);
  ok('Tema menüsü açılır', !!d.querySelector('.csm'));
  d.dispatchEvent(new w.KeyboardEvent('keydown', {key:'Escape', bubbles:true})); await sleep(260);
  ok('Escape menüyü kapatır, değer değişmez', !d.querySelector('.csm') && ts.value === 'auto');

  ts.dispatchEvent(new w.MouseEvent('click', {bubbles:true, cancelable:true, detail:1})); await sleep(40);
  d.body.dispatchEvent(new w.MouseEvent('pointerdown', {bubbles:true})); await sleep(260);
  ok('Dışarı dokununca menü kapanır', !d.querySelector('.csm'));

  ts.focus(); ts.dispatchEvent(new w.KeyboardEvent('keydown', {key:'Enter', bubbles:true, cancelable:true})); await sleep(40);
  m = d.querySelector('.csm');
  ok('Klavyeyle (Enter) açılır ve seçili satıra odaklanır', !!m && d.activeElement && d.activeElement.classList.contains('cso'));
  d.dispatchEvent(new w.KeyboardEvent('keydown', {key:'ArrowDown', bubbles:true})); await sleep(10);
  d.activeElement.click(); await sleep(260);
  ok('Ok tuşu + Enter ile seçim yapılır', ts.value === 'light');

  const bad0 = d.createElement('select'); bad0.disabled = true; bad0.innerHTML = '<option>a</option>'; d.body.appendChild(bad0);
  bad0.dispatchEvent(new w.MouseEvent('click', {bubbles:true, cancelable:true, detail:1})); await sleep(30);
  ok('Pasif seçici menü açmaz', !d.querySelector('.csm'));
  ok('Konsol hatası yok', A.errs.length === 0, A.errs.slice(0, 2).join(' | ').slice(0, 300));

  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  const bad = R.filter(r => r[0] === 'FAIL').length;
  console.log('TOPLAM', R.length, 'başarısız', bad);
  process.exit(bad ? 1 : 0);
})();
