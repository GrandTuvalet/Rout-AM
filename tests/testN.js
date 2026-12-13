/* testN: gerçekçi süre (yol bulucunun süresi, mesafeye göre hız), GPS sıçraması, klavye açıkken panel */
const {boot, sleep} = require('./harness');
const store = mode => JSON.stringify({current:'tB', trips:[{v:4, id:'tB', title:'Bologna → Milano', stops:[
  {id:'s1', name:'Bologna', lat:44.4939, lng:11.3426, note:'', media:[], out:{mode, vias:[], free:false}},
  {id:'s2', name:'Milano', lat:45.4642, lng:9.19, note:'', media:[]}]}]});
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  const minOf = w => JSON.parse(w.localStorage.getItem('routan-trips-v1')).trips[0].stops[0].out.min;
  {
    const {w, errs} = boot({store:store('car'), pre:w => { const f = w.fetch; w.fetch = async u => String(u).includes('route/v1')
      ? {ok:true, json:async () => ({code:'Ok', routes:[{distance:215000, duration:7900, geometry:{coordinates:[[11.34,44.49],[10.3,44.8],[9.19,45.46]]}}]})} : f(u); }});
    await sleep(1500);
    const m = minOf(w);
    ok('Araba Bologna→Milano: süre yol bulucudan (~2 sa 12 dk, 5 sa değil)', Math.abs(m - 7900 / 60) < 1, Math.round(m) + ' dk');
    ok('Konsol hatası yok (süre)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }
  {
    const {w} = boot({store:store('car'), pre:w => { w.fetch = async () => ({ok:false}); }});
    await sleep(1500);
    const m = minOf(w);
    ok('Yol bulunamazsa uzun yolda şehirlerarası hız (≈2 sa)', m > 90 && m < 150, Math.round(m) + ' dk');
  }
  {
    const {w} = boot({store:store('train')}); await sleep(1500);
    const m = minOf(w);
    ok('Tren Bologna→Milano ≈1,5 sa (80 km/sa ile 2,5 sa değil)', m > 60 && m < 110, Math.round(m) + ' dk');
  }
  {
    const old = JSON.parse(store('car')); old.trips[0].stops[0].out = {...old.trips[0].stops[0].out, geom:[[44.49, 11.34], [45.46, 9.19]], dist:215000, min:322};
    const {w} = boot({store:JSON.stringify(old), pre:w => { const f = w.fetch; w.fetch = async u => String(u).includes('route/v1')
      ? {ok:true, json:async () => ({code:'Ok', routes:[{distance:215000, duration:7900, geometry:{coordinates:[[11.34,44.49],[9.19,45.46]]}}]})} : f(u); }});
    await sleep(1500);
    ok('Eski kayıtlı 5 saatlik süre bir kez yeniden hesaplanır', Math.abs(minOf(w) - 7900 / 60) < 1, Math.round(minOf(w)) + ' dk');
  }
  {
    const vv = {height:812, offsetTop:0, _l:{}, addEventListener(t, f){ (this._l[t] = this._l[t] || []).push(f); }};
    const {d, w, $, errs} = boot({mobile:true, store:store('walk'), pre:w => { w.visualViewport = vv; }});
    await sleep(600);
    $('hmLast').querySelector('[data-open]').click(); await sleep(40);
    vv.height = 812 - 336; (vv._l.resize || []).forEach(f => f()); await sleep(150);
    ok('Klavye açılınca panel klavyenin üstüne çıkar', d.documentElement.style.getPropertyValue('--kb') === (w.innerHeight - vv.height) + 'px' && d.body.classList.contains('kb-open'), d.documentElement.style.getPropertyValue('--kb'));
    ok('CSS: panel altı klavye kadar yukarıda', /#panel\{bottom:calc\(var\(--sheet-b\) \+ var\(--kb, 0px\)\)\}/.test(d.documentElement.outerHTML));
    $('q').dispatchEvent(new w.FocusEvent('focusin', {bubbles:true})); await sleep(400);
    ok('Aramaya dokununca panel tam açılır', d.body.classList.contains('sheet-full'));
    vv.height = 812; (vv._l.resize || []).forEach(f => f()); await sleep(150);
    ok('Klavye kapanınca panel yerine döner', d.documentElement.style.getPropertyValue('--kb') === '0px' && !d.body.classList.contains('kb-open'));
    ok('Konsol hatası yok (klavye)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  const bad = R.filter(r => r[0] === 'FAIL').length;
  console.log('TOPLAM', R.length, 'başarısız', bad);
  process.exit(bad ? 1 : 0);
})();
