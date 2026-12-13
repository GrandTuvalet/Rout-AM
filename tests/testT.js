/* testT: ad değişikliği Rotam -> RoutAN. Eski kayıtlar (localStorage 'rotam-*', IndexedDB 'rotam-media') taşınır, eski .rotam dosyaları açılır, ekranda eski ad kalmaz */
const {boot, sleep} = require('./harness');
const fs = require('fs'), path = require('path'), os = require('os'), {execFileSync} = require('child_process');
const ROOT = path.join(__dirname, '..');
const sc0 = global.structuredClone; global.structuredClone = (v, o) => v && v.constructor && /^(Blob|File)$/.test(v.constructor.name) ? v : sc0(v, o);
const env = more => w => { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; if (more) more(w); };
const OLD = 'rot' + 'am';   /* eski ad; bu testte yalnızca eski veriyi taklit etmek için */
const trip = (id, title, media) => ({v:4, id, title, stops:[
  {id:id + 'a', name:'Piazza Maggiore', lat:44.4939, lng:11.3426, note:'', media:media ? [{id:media, kind:'photo', name:'a.jpg', type:'image/jpeg'}] : [], out:{mode:'walk', vias:[], free:false}},
  {id:id + 'b', name:'Due Torri', lat:44.4943, lng:11.3465, note:'', media:[]}]});
const idbPut = (name, key, val) => new Promise((res, rej) => { const q = indexedDB.open(name, 1); q.onupgradeneeded = () => q.result.createObjectStore('files');
  q.onsuccess = () => { const t = q.result.transaction('files', 'readwrite'); t.objectStore('files').put(val, key); t.oncomplete = () => { q.result.close(); res(); }; t.onerror = rej; }; q.onerror = rej; });
const idbGet = (name, key) => new Promise(res => { const q = indexedDB.open(name); q.onupgradeneeded = () => { q.transaction.abort(); };
  q.onerror = e => { e.preventDefault && e.preventDefault(); res(undefined); };
  q.onsuccess = () => { const db = q.result; if (!db.objectStoreNames.contains('files')){ db.close(); res(undefined); return; } const r = db.transaction('files').objectStore('files').get(key); r.onsuccess = () => { db.close(); res(r.result); }; }; });
async function importFile(w, $, file){
  const inp = $('importFile'); Object.defineProperty(inp, 'files', {value:[file], configurable:true});
  inp.dispatchEvent(new w.Event('change', {bubbles:true})); await sleep(400);
}
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  // ---- eski sürümden kalan veriler taşınır ----
  await idbPut(OLD + '-media', 'mOld', new Blob(['eski-foto']));
  {
    const {d, w, $, errs} = boot({pre:env(w => {
      w.localStorage.setItem(OLD + '-trips-v1', JSON.stringify({current:'tOld', trips:[trip('tOld', 'Eski gezi', 'mOld')]}));
      w.localStorage.setItem(OLD + '-settings', JSON.stringify({unit:'mi'}));
      w.localStorage.setItem(OLD + '-theme', 'dark');
      w.localStorage.setItem('routan-theme', 'light');   /* yeni anahtar varsa eskisi üstüne yazmaz */
    })}); await sleep(900);
    const keys = Object.keys(w.localStorage);
    ok('Eski anahtarlar kalmadı', !keys.some(k => k.startsWith(OLD)), keys.join(','));
    ok('Geziler taşındı', /Eski gezi/.test(w.localStorage.getItem('routan-trips-v1') || ''));
    ok('Ayarlar taşındı', JSON.parse(w.localStorage.getItem('routan-settings')).unit === 'mi');
    ok('Yeni anahtar korunur', w.localStorage.getItem('routan-theme') === 'light');
    ok('Gezi ekranda açılır', /Eski gezi/.test(d.body.textContent));
    const b = await idbGet('routan-media', 'mOld');
    ok('Foto yeni veritabanına kopyalandı', !!b && b.size === 9, b && b.size);
    const dbs = (await indexedDB.databases()).map(x => x.name);
    ok('Eski veritabanı kopyadan sonra silindi', !dbs.includes(OLD + '-media'), dbs.join(','));
    ok('Taşıma bir kez yapılır', w.localStorage.getItem('routan-media-tasindi') === '1');
    ok('Başlık ve ana ekran RoutAN', d.title === 'RoutAN' && /RoutAN/.test($('appVer').textContent) && /RoutAN/.test(d.querySelector('.hm-logo').textContent));
    const vis = n => { let s = ''; n.childNodes.forEach(c => { if (c.nodeType === 3) s += c.nodeValue + ' '; else if (c.nodeType === 1 && !/^(SCRIPT|STYLE)$/.test(c.nodeName)) s += vis(c); }); return s; };
    const txt = vis(d.body) + ' ' + [...d.querySelectorAll('[title],[aria-label],[alt],[placeholder]')].map(e => ['title', 'aria-label', 'alt', 'placeholder'].map(a => e.getAttribute(a) || '').join(' ')).join(' ');
    ok('Ekranda eski ad yok', !new RegExp(OLD, 'i').test(txt));
    ok('Hata yok', !errs.length, errs[0]);
  }
  // ---- eski veri yokken taşıma sessizce geçer, boş eski veritabanı oluşmaz ----
  {
    const {w, errs} = boot({pre:env()}); await sleep(700);
    const dbs = (await indexedDB.databases()).map(x => x.name);
    ok('Eski veri yoksa boş veritabanı açılmaz', !dbs.includes(OLD + '-media') && dbs.includes('routan-media'), dbs.join(','));
    ok('Hata yok (boş)', !errs.length, errs[0]);
  }
  // ---- eski .rotam dosyaları açılır ----
  {
    const {d, w, $, errs} = boot({pre:env()}); await sleep(700);
    ok('İçe aktar eski ve yeni uzantıyı kabul eder', /\.routan/.test($('importFile').getAttribute('accept')) && $('importFile').getAttribute('accept').includes('.' + OLD));
    const json = JSON.stringify({format:OLD, v:1, kind:'trip', trips:[trip('tJ', 'Eski JSON gezi')], media:[]});
    const tmp = path.join(os.tmpdir(), 'eski-' + process.pid + '.zip');
    execFileSync('python3', ['-I', '-c', 'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_STORED);z.writestr(sys.argv[2]+".json",sys.argv[3]);z.writestr("media/mZ.jpg",b"zipfoto");z.close()', tmp, OLD,
      JSON.stringify({format:OLD, v:1, kind:'trip', trips:[trip('tZ', 'Eski ZIP gezi', 'mZ')], media:{mZ:{path:'media/mZ.jpg', mime:'image/jpeg'}}})]);
    const zipBytes = fs.readFileSync(tmp); fs.unlinkSync(tmp);
    await importFile(w, $, new w.File([zipBytes], 'gezi.' + OLD));
    ok('Eski ZIP (.rotam) açıldı', /Eski ZIP gezi/.test(w.localStorage.getItem('routan-trips-v1') || ''));
    const zt = JSON.parse(w.localStorage.getItem('routan-trips-v1')).trips.find(x => x.title === 'Eski ZIP gezi'), zm = zt && zt.stops[0].media[0];
    const zb = zm && await idbGet('routan-media', zm.id); ok('Eski ZIP içindeki foto alındı', !!zb && zb.size === 7, zb && zb.size);
    await importFile(w, $, new w.File([json], 'gezi.' + OLD));
    ok('Eski biçimli JSON açıldı', /Eski JSON gezi/.test(w.localStorage.getItem('routan-trips-v1') || ''));
    ok('Hata yok (içe aktarma)', !errs.length, errs[0]);
  }
  // ---- dosyalar ----
  {
    const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
    ok('Manifest adı RoutAN', man.name === 'RoutAN' && man.short_name === 'RoutAN');
    const acc = Object.values(man.file_handlers[0].accept)[0];
    ok('Manifest yeni ve eski uzantıyı açar', acc.includes('.routan') && acc.includes('.' + OLD));
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    ok('SW önbelleği yeni adla', /const V = 'routan-v\d+'/.test(sw) && !new RegExp(OLD, 'i').test(sw));
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const left = html.split('\n').filter(l => new RegExp(OLD, 'i').test(l) && !/uyumlulu|eski ad/i.test(l) && !/'rotam-media'|rotam\.json|'rotam'|\.rotam,|\(routan\|rotam\)/.test(l));
    ok('Kodda eski ad yalnızca uyumluluk satırlarında', !left.length, left.map(l => l.trim().slice(0, 90)).join(' | '));
    ok('Repo adresi Rout-AN', /github\.io\/Rout-AN\//.test(html) && !/Rout-AM/.test(html));
  }
  R.forEach(r => console.log(r[0], r[1], r[2] ? '— ' + r[2] : ''));
  const f = R.filter(r => r[0] === 'FAIL').length; console.log(`\n${R.length - f}/${R.length} geçti`); process.exit(f ? 1 : 0);
})();
