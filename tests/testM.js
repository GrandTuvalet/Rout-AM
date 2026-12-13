/* testM: uçak titremesi, ana ekran önizlemesinde harita, panel renginin haritaya uyması */
const {boot, sleep} = require('./harness');
const store = () => JSON.stringify({current:'tB', trips:[{v:4, id:'tB', title:'Bologna', stops:[
  {id:'s1', name:'A', lat:44.4939, lng:11.3426, note:'', media:[], out:{mode:'plane', vias:[], free:false}},
  {id:'s2', name:'B', lat:41.89, lng:12.49, note:'', media:[]}]}]});
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  const {d, w, $, errs} = boot({mobile:true, store:store()}); await sleep(600);
  const X = w.__routan;
  /* düz bir uçuş yolu: 100 nokta, küçük kıvrımlarla (kamera / örnekleme gürültüsü) */
  const g = [], cum = [0];
  for (let k = 0; k <= 100; k++){ g.push([44.49 - k * 0.026 + (k % 2 ? 0.0004 : -0.0004), 11.34 + k * 0.0115]); if (k) cum.push(cum[k - 1] + 3000); }
  const s = {i:0, g, cum};
  const o = {heading:0}; const hs = [];
  for (let k = 0; k < 300; k++){ X.planeTurn(o, s, k * 1000, 16); if (k > 30) hs.push(o.heading); }
  const mx = Math.max(...hs), mn = Math.min(...hs);
  ok('Uçağın yönü titremez (sapma < 2°)', mx - mn < 2, (mx - mn).toFixed(2) + '°');
  ok('Uçak ilk karede doğru yöne bakar', (() => { const p = {heading:0}; X.planeTurn(p, s, 0, 16); return Math.abs(p.heading - hs[0]) < 3; })(), '');
  ok('Önizlemede harita karoları var', /<image href="https:\/\/server\.arcgisonline\.com/.test($('hmLast').innerHTML) && /<polyline/.test($('hmLast').innerHTML));
  const tile = v => { const t = $('tileSel'); t.value = v; t.dispatchEvent(new w.Event('change', {bubbles:true})); };
  tile('vrenk'); await sleep(30);
  ok('Varsayılan: panel sistem temasında kalır (haritaya göre değişmez)', !d.documentElement.dataset.theme);
  $('hmSet').click(); await sleep(30);
  { const u = $('spBody').querySelector('[data-set="uiAuto"]'); ok('"Panel rengi haritaya uysun" varsayılan kapalı', u && !u.checked); u.checked = true; u.dispatchEvent(new w.Event('change', {bubbles:true})); await sleep(20); }
  ok('Ayarlar sayfası haritaya uymaz (temada kalır)', !d.documentElement.dataset.theme);
  w.dispatchEvent(new w.PopStateEvent('popstate', {state:{rv:'editor'}})); await sleep(30);
  tile('vsade'); await sleep(20); tile('vrenk'); await sleep(30);
  ok('Renkli (açık) haritada panel koyu', d.documentElement.dataset.theme === 'dark');
  tile('sat'); await sleep(30);
  ok('Uyduda panel açık', d.documentElement.dataset.theme === 'light');
  tile('vsade'); await sleep(30);
  ok('Sade haritada seçili tema (otomatik)', !d.documentElement.dataset.theme);
  ok('Tema tercihi değişmedi', !w.localStorage.getItem('routan-theme'));
  $('hmSet').click(); await sleep(30);
  const u = $('spBody').querySelector('[data-set="uiAuto"]'); u.checked = false; u.dispatchEvent(new w.Event('change', {bubbles:true})); await sleep(20);
  tile('vrenk'); await sleep(30);
  ok('Ayar kapalıyken panel haritaya uymaz', !d.documentElement.dataset.theme && JSON.parse(w.localStorage.getItem('routan-settings')).uiAuto === false);
  ok('Konsol hatası yok', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  const bad = R.filter(r => r[0] === 'FAIL').length;
  console.log('TOPLAM', R.length, 'başarısız', bad);
  process.exit(bad ? 1 : 0);
})();
