require('fake-indexeddb/auto');
const fs = require('fs'); const {JSDOM, VirtualConsole} = require('jsdom');
const lf = fs.readFileSync(__dirname + '/node_modules/leaflet/dist/leaflet.js', 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const state = {routeFail:false, searchFail:false, blobs:[]};
/* I18N_SCAN=1: tüm testleri İngilizce açıp ekranda Türkçe kalan metinleri /tmp/i18n-left.txt'ye toplar (geliştirme aracı) */
const TRX = /[çğıöşüÇĞİÖŞÜ]|\b(ve|ya da|için|durak|rota|gezi|bir|bu|ekle|sil|kayıt|harita|konum|yol|dk|sn|adım|yaklaşık|sırada)\b/i;
const LEFT = new Set();
function scanI18n(w){
  const d = w.document, run = () => {
    try { const tw = d.createTreeWalker(d.body, 4); let n;
      while ((n = tw.nextNode())){ const p = n.parentNode; if (!p || /^(SCRIPT|STYLE)$/.test(p.nodeName) || (p.closest && p.closest('svg'))) continue; const v = n.nodeValue.trim(); if (v && TRX.test(v)) LEFT.add(v.slice(0, 300)); }
      d.body.querySelectorAll('[title],[aria-label],[placeholder]').forEach(e => ['title', 'aria-label', 'placeholder'].forEach(a => { const v = (e.getAttribute(a) || '').trim(); if (v && TRX.test(v)) LEFT.add('@' + a + ': ' + v.slice(0, 300)); }));
    } catch(e){}
  };
  setInterval(run, 15).unref();
}
process.on('exit', () => { if (process.env.I18N_SCAN && LEFT.size) fs.appendFileSync('/tmp/i18n-left.txt', [...LEFT].join('\n') + '\n'); });
function boot({mobile = false, store = null, file = require('path').join(__dirname, '..', 'index.html'), geo = null, fastTimers = true, pre = null, lang = process.env.I18N_SCAN ? 'en-US' : 'tr-TR'} = {}){
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<script src="https:\/\/[^"]+\/leaflet(\.min)?\.js"[^>]*><\/script>/, () => '<script>' + lf + '</script>').replace(/<link[^>]+>/g, '');
  const errs = []; const vc = new VirtualConsole();
  vc.on('jsdomError', e => { const m = e.detail && e.detail.message || e.message; if (!/Not implemented: HTMLMediaElement/.test(m)) errs.push((e.detail && e.detail.stack) || m); });
  let T = 0;
  const dom = new JSDOM(html, {runScripts:'dangerously', pretendToBeVisual:true, virtualConsole:vc, url:'https://localhost/',
    beforeParse(w){
      if (store) w.localStorage.setItem('routan-trips-v1', store);
      w.matchMedia = q => ({matches: mobile && /max-width:\s*760px/.test(q), media:q, addEventListener(){}, removeEventListener(){}});
      w.fetch = async (u) => { u = String(u);
        if (u.includes('route/v1')){ if (state.routeFail) throw new Error('net'); return {ok:true, json:async () => ({code:'Ok', routes:[{distance:1500, geometry:{coordinates:[[12.30,45.43],[12.31,45.435],[12.32,45.44]]}}]})}; }
        if (u.includes('/reverse')) return {ok:true, json:async () => ({features:[{properties:{name:'Ters Kodlanmış Yer', city:'Bologna'}, geometry:{coordinates:[11.34,44.49]}}]})};
        if (state.searchFail) throw new Error('net');
        return {ok:true, json:async () => ({features:[{properties:{name:'Piazza Maggiore', city:'Bologna', country:'Italia'}, geometry:{coordinates:[11.3426,44.4939]}}]})};
      };
      w.indexedDB = indexedDB; w.IDBKeyRange = IDBKeyRange;
      w.SVGSVGElement.prototype.createSVGRect = () => ({}); w.SVGElement.prototype.getBBox = () => ({x:0,y:0,width:0,height:0});
      w.performance.now = () => T; w.requestAnimationFrame = cb => setTimeout(() => { T += 80; cb(T); }, 1);
      w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {get:(o, k) => k === 'canvas' ? {} : (() => {})});
      w.URL.createObjectURL = b => { state.blobs.push(b); return 'blob:x' + state.blobs.length; }; w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function(){ this._clicked = true; };
      w.Element.prototype.animate = function(){ const a = {finished:Promise.resolve(), cancel(){}, onfinish:null, play(){}, pause(){}}; return a; };
      Object.defineProperty(w.navigator, 'language', {value:lang, configurable:true}); Object.defineProperty(w.navigator, 'languages', {value:[lang], configurable:true});
      if (geo) Object.defineProperty(w.navigator, 'geolocation', {value:geo, configurable:true});
      if (fastTimers){ const st = w.setTimeout.bind(w); w.setTimeout = (f, ms, ...a) => st(f, Math.min(ms || 0, 40), ...a); }
      w.__advance = ms => { T += ms; };
      if (pre) pre(w);
    }});
  if (process.env.I18N_SCAN) scanI18n(dom.window);
  return {dom, d:dom.window.document, w:dom.window, errs, $: id => dom.window.document.getElementById(id)};
}
module.exports = {boot, sleep, state};
