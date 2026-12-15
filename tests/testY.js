/* testY: güvenlik. Dışarıdan gelen .routan dosyasındaki kimlikler (gezi/durak/medya) ve medya türü HTML'e kod sızdıramaz */
const {boot, sleep} = require('./harness');
const env = w => { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; };
const BAD = '"><b class="pwn">x</b><x y="';
const evil = {format:'routan', v:1, kind:'share', trips:[{v:4, id:'t' + BAD, title:'Kötü gezi', stops:[
  {id:'s' + BAD, name:'A', lat:44.4939, lng:11.3426, note:'', media:[{id:'m1', type:'photo' + BAD}], out:{mode:'walk', vias:[], free:false}},
  {id:'s2' + BAD, name:'B', lat:44.4943, lng:11.3465, note:'', media:[]}]}], media:{}};
async function importJSON(w, $, obj, name = 'x.routan'){
  const f = new w.File([JSON.stringify(obj)], name, {type:'application/octet-stream'});
  const inp = $('importFile'); Object.defineProperty(inp, 'files', {value:[f], configurable:true});
  inp.dispatchEvent(new w.Event('change', {bubbles:true})); await sleep(500);
}
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  for (const mobile of [false, true]){
    const {d, w, $, errs} = boot({mobile, pre:env}); await sleep(700);
    await importJSON(w, $, evil);
    const tag = mobile ? ' (telefon)' : ' (masaüstü)';
    ok('Gezi yine de içe aktarıldı' + tag, /Kötü gezi/.test(w.localStorage.getItem('routan-trips-v1') || '') || /Kötü gezi/.test(d.body.innerHTML));
    if (mobile && w.go) try { w.go('home'); } catch(e){}
    if (w.renderAll) try { w.renderAll(); } catch(e){}
    await sleep(200);
    ok('Kod sızmadı' + tag, !d.querySelector('.pwn'), d.querySelectorAll('.pwn').length);
    const T = JSON.parse(w.localStorage.getItem('routan-trips-v1') || '{}').trips || [];
    const t = T.find(x => x.title === 'Kötü gezi');
    ok('Kimlikler temizlendi' + tag, t && /^[\w-]+$/.test(t.id) && t.stops.every(s => /^[\w-]+$/.test(s.id)), t && t.id);
    ok('Hata yok' + tag, !errs.length, errs[0]);
    w.close();
  }
  // normal dosya bozulmaz: kimlikler aynen korunur (yinelenen içe aktarma tanınır)
  {
    const {w, $, errs} = boot({pre:env}); await sleep(700);
    const good = {format:'routan', v:1, trips:[{v:4, id:'tGood_1', title:'İyi gezi', stops:[
      {id:'sG1', name:'A', lat:44.49, lng:11.34, note:'', media:[], out:{mode:'walk', vias:[], free:false}}, {id:'sG2', name:'B', lat:44.495, lng:11.35, note:'', media:[]}]}], media:{}};
    await importJSON(w, $, good);
    const t = (JSON.parse(w.localStorage.getItem('routan-trips-v1')).trips || []).find(x => x.title === 'İyi gezi');
    ok('Temiz kimlikler değişmedi', t && t.id === 'tGood_1' && t.stops[0].id === 'sG1', t && t.id);
    ok('Hata yok (temiz)', !errs.length, errs[0]);
    w.close();
  }
  // CSP ve SRI yerinde
  {
    const fs = require('fs'), path = require('path'), {apply} = require('./csp');
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    ok('CSP satırı var', /<meta http-equiv="Content-Security-Policy"/.test(html));
    ok('CSP satır içi parmak izleri güncel (node tests/csp.js)', apply(html) === html);
    ok("CSP 'unsafe-eval' ve satır içi script serbestliği yok", !/script-src[^;]*'unsafe-(eval|inline)'/.test(html));
    ok('object-src none, base-uri self', /object-src 'none'/.test(html) && /base-uri 'self'/.test(html));
    const ext = [...html.matchAll(/<script src="(https:[^"]+)"([^>]*)>/g)];
    ok('Dış scriptlerde integrity + crossorigin', ext.length > 0 && ext.every(m => /integrity="sha384-/.test(m[2]) && /crossorigin="anonymous"/.test(m[2])), ext.length);
    const urls = [...html.matchAll(/'(https:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com)\/[^']+)'/g)].map(m => m[1]);
    const sri = JSON.parse(html.match(/const SRI = (\{[^\n]*\});/)[1]);
    const key = u => u.replace(/^https:\/\/[^/]+\/(npm\/)?/, '');
    ok('Dinamik yüklenen her kütüphanenin parmak izi var', urls.length >= 6 && urls.every(u => sri[key(u)]), urls.filter(u => !sri[key(u)]).join(' '));
    ok('Uygulama kodunda eval/new Function yok', !/\beval\(|new Function\(/.test(html));
  }
  R.forEach(r => console.log(r[0], r[1], r[2] !== '' && r[2] !== undefined ? '· ' + r[2] : ''));
  const f = R.filter(r => r[0] === 'FAIL').length; console.log(`testY: ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
})();
