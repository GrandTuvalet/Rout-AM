/* testO: geniş ileri/geri sarma çizgisi ve animasyonda zoom kilidi */
const {boot, sleep} = require('./harness');
const store = () => JSON.stringify({current:'tB', trips:[{v:4, id:'tB', title:'Bologna', stops:[
  {id:'s1', name:'A', lat:44.4939, lng:11.3426, note:'', media:[], out:{mode:'walk', vias:[], free:false}},
  {id:'s2', name:'B', lat:44.4943, lng:11.3465, note:'', media:[], out:{mode:'walk', vias:[], free:false}},
  {id:'s3', name:'C', lat:44.4970, lng:11.3500, note:'', media:[]}]}]});
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  const {d, w, $, errs} = boot({store:store()}); await sleep(900);
  $('hmLast').querySelector('[data-open]').click(); await sleep(40);
  ok('Sarma çizgisi ve zoom düğmesi var', !!$('scrub') && !!$('zoomBtn'));
  ok('CSS: oynarken geniş çizgi görünür, küçük çubuk gizli', /body\.anim-on \.scrub\{display:block\}/.test(d.documentElement.outerHTML) && /body\.anim-on \.track \.bar\{display:none\}/.test(d.documentElement.outerHTML));
  $('playBtn').click(); await sleep(200);
  ok('Durak noktaları çizgide', $('scTicks').querySelectorAll('span').length === 1, $('scTicks').innerHTML.length + '');
  ok('Zoom başta kilitli', $('zoomBtn').getAttribute('aria-pressed') === 'false' && /kilitli/.test($('zoomLbl').textContent));
  $('zoomBtn').click(); await sleep(30);
  ok('Zoom serbest olur', $('zoomBtn').getAttribute('aria-pressed') === 'true' && /serbest/.test($('zoomLbl').textContent));
  ok('Oynatma sürüyor', d.body.classList.contains('anim-on'));
  /* sarma: çizgiye basıp bırakınca o ana atlar, zoom serbest kalır */
  const sc = $('scrub'); sc.getBoundingClientRect = () => ({left:0, top:0, width:200, height:30, right:200, bottom:30});
  sc.dispatchEvent(new w.MouseEvent('pointerdown', {clientX:150, bubbles:true}));
  sc.dispatchEvent(new w.MouseEvent('pointerup', {clientX:150, bubbles:true})); await sleep(80);
  ok('Sarma sonrası ilerleme ~%75 ve zoom serbest kaldı', +sc.getAttribute('aria-valuenow') >= 70 && $('zoomBtn').getAttribute('aria-pressed') === 'true', sc.getAttribute('aria-valuenow'));
  $('zoomBtn').click(); await sleep(30);
  ok('Tekrar basınca kilitlenir', $('zoomBtn').getAttribute('aria-pressed') === 'false');
  $('stopBtn').click(); await sleep(60);
  ok('Durunca sarma sıfırlanır', $('scFill').style.width === '0%');
  ok('Konsol hatası yok', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  const bad = R.filter(r => r[0] === 'FAIL').length;
  console.log('TOPLAM', R.length, 'başarısız', bad);
  process.exit(bad ? 1 : 0);
})();
