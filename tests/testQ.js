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
  ok('Seçim kaydedilir', JSON.parse(w.localStorage.getItem('routan-settings')).unit === 'mi');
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

  /* harita stili rota ekranında; ayarlarda harita grubu yok */
  ok('Harita stili seçicisi üst çubukta (sayfada, harita köşesinde değil)', !!A.$('tileSel') && A.$('tileSel').closest('.mapctl').parentElement === d.body);
  ok('Ayarlarda harita stili satırı yok', !A.$('spBody').querySelector('select[data-set="tile"]'));
  const tm = A.$('spBody').querySelector('select[data-set="trackMap"]');
  ok('Eskimiş ayarlar yok (kayıtta harita, ekranı açık tut)', !tm && !A.$('spBody').querySelector('[data-set="keepAwake"]'));
  ok('Harita stili ana ekranda/ayarlarda gizli, rota ekranında görünür', /body\.v-home \.mapctl,body\.takip \.mapctl[^{]*\{opacity:0;pointer-events:none\}/.test(html));

  /* renkli harita / uydu: cam paneller koyulaşır */
  { const t = A.$('tileSel'); t.value = 'vrenk'; t.dispatchEvent(new A.w.Event('change', {bubbles:true})); await sleep(30);
    ok('Renkli haritada camlar koyulaşır (okunur yazı)', d.documentElement.dataset.busyMap === '1' && /@media \(prefers-color-scheme: dark\)\{:root\[data-busy-map\]:not\(\[data-theme="light"\]\)\{--glass:rgba\(14,16,20,\.9\)/.test(html));
    t.value = 'vsade'; t.dispatchEvent(new A.w.Event('change', {bubbles:true})); await sleep(30);
    ok('Sade haritada normal cam', !d.documentElement.dataset.busyMap); }

  /* arşivlenen stiller: listede yok, kodda duruyor; eski seçim en yakın stile taşınır */
  ok('Arşivlenen stiller kodda duruyor', ['sade', 'renk', 'osm', 'topo'].every(id => A.w.__routan.TILE_SOURCES.some(t => t.id === id && t.arch)));
  { const T = boot({pre:w => w.localStorage.setItem('routan-tiles2', 'topo')}); await sleep(500);
    ok('Kayıtlı Topografik seçimi Renkli (vektör) olarak açılır', T.$('tileSel').value === 'vrenk' && T.w.localStorage.getItem('routan-tiles2') === 'vrenk', T.$('tileSel').value);
    ok('Konsol hatası yok (arşiv)', T.errs.length === 0, T.errs.slice(0, 2).join(' | ').slice(0, 300)); }

  /* Venedik örneği: karışık ulaşım; eski dokunulmamış örnek yükseltilir, elle değiştirilen geziye dokunulmaz */
  const X = A.w.__routan;
  const VEN = ['Tronchetto','San Giorgio Maggiore','San Zaccaria','Arsenale','Libreria Acqua Alta','Palazzo Bembo','Campo Santo Stefano','Santa Maria della Salute','Zattere','Ponte degli Scalzi','Piazzale Roma','Tronchetto'];
  const oldTrip = (id, modes) => ({v:4, id, title:'Venedik, 12 Ekim', stops:VEN.map((n, i) => ({id:id + i, name:n, lat:45.43 + i * .001, lng:12.33, note:'', media:[], out:i < 11 ? {mode:modes[i], vias:[], free:false} : undefined}))});
  const oldModes = VEN.slice(1).map((_, i) => i < 2 ? 'vaporetto' : 'walk');
  const mine = oldModes.slice(); mine[3] = 'bike';
  const store = JSON.stringify({current:'o1', trips:[oldTrip('o1', oldModes), oldTrip('o2', mine)]});
  const B = boot({store}); await sleep(700);
  await sleep(800); const db = () => JSON.parse(B.w.localStorage.getItem('routan-trips-v1'));
  const tr = id => db().trips.find(t => t.id === id);
  const ms = t => t.stops.slice(0, 11).map(s => s.out.mode);
  ok('Eski dokunulmamış Venedik örneği karışık ulaşıma yükselir', ms(tr('o1')).includes('gondola') && ms(tr('o1')).includes('traghetto') && ms(tr('o1')).includes('cable') && ms(tr('o1'))[0] === 'vaporetto', ms(tr('o1')).join(','));
  ok('Kullanıcının değiştirdiği geziye dokunulmaz', ms(tr('o2')).join() === mine.join(), ms(tr('o2')).join(','));
  const C = boot({store:B.w.localStorage.getItem('routan-trips-v1')}); await sleep(700);
  await sleep(800); const mc = JSON.parse(C.w.localStorage.getItem('routan-trips-v1')).trips.map(t => t.stops.slice(0, 11).map(s => s.out.mode).join());
  ok('Yeniden açılışta ulaşım şekilleri aynen kalır (yürüyüşe dönmez)', mc[0] === ms(tr('o1')).join() && mc[1] === mine.join());
  ok('Konsol hatası yok (örnek)', B.errs.length === 0 && C.errs.length === 0, B.errs.concat(C.errs).slice(0, 2).join(' | ').slice(0, 300));

  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  const bad = R.filter(r => r[0] === 'FAIL').length;
  console.log('TOPLAM', R.length, 'başarısız', bad);
  process.exit(bad ? 1 : 0);
})();
