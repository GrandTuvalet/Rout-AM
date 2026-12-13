/* testE: .routan dosyası (rota + duraklar + medya), yedek hatırlatıcısı, PWA dosyaları */
const {boot, sleep, state} = require('./harness');
const fs = require('fs'), path = require('path'), {execFileSync} = require('child_process');
const ROOT = path.join(__dirname, '..');
/* jsdom'da olmayan tarayıcı parçaları: IndexedDB Blob'u korusun, TextEncoder/Decoder olsun */
const sc0 = global.structuredClone; global.structuredClone = (v, o) => v && v.constructor && /^(Blob|File)$/.test(v.constructor.name) ? v : sc0(v, o);
const env = more => w => { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; if (more) more(w); };
const readBlob = (w, b) => new Promise((res, rej) => { const fr = new w.FileReader(); fr.onload = () => res(new Uint8Array(fr.result)); fr.onerror = rej; fr.readAsArrayBuffer(b); });
const lastZip = () => state.blobs.filter(b => b.type === 'application/zip').pop();
const btn = (d, txt) => [...d.querySelectorAll('#dlg button')].find(b => b.textContent.trim() === txt);
const own = () => JSON.stringify({current:'tB', trips:[{v:4, id:'tB', title:'Bologna', stops:[
  {id:'s1', name:'Piazza Maggiore', lat:44.4939, lng:11.3426, note:'kahve', media:[], out:{mode:'walk', vias:[], free:false}},
  {id:'s2', name:'Due Torri', lat:44.4943, lng:11.3465, note:'', media:[], out:{mode:'bus', vias:[], free:false}},
  {id:'s3', name:'San Luca', lat:44.4794, lng:11.2980, note:'', media:[]}]}]});
async function addMedia(d, w, i = 0){
  const inp = d.querySelector(`input[data-add="${i}"]`) || d.querySelectorAll('.icb input[type=file]')[i];
  const files = [new w.File(['foto-A'], 'a.jpg', {type:'image/jpeg'}), new w.File(['video-C'], 'c.mp4', {type:'video/mp4'})];
  Object.defineProperty(inp, 'files', {value:files, configurable:true}); inp.dispatchEvent(new w.Event('change', {bubbles:true}));
  await sleep(300);
}
async function importFile(w, $, file){
  const inp = $('importFile'); Object.defineProperty(inp, 'files', {value:[file], configurable:true});
  inp.dispatchEvent(new w.Event('change', {bubbles:true})); await sleep(400);
}
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  let backupBytes = null, tripBytes = null;
  // ---- yedek al ----
  {
    const {d, w, $, errs} = boot({store:own(), pre:env()}); await sleep(700);
    ok('Hatırlatıcı gösterildi (Yedekle düğmesi)', /yalnızca bu cihazda/.test($('toast').textContent) && $('toast').querySelector('button') && $('toast').querySelector('button').textContent === 'Yedekle', $('toast').textContent);
    await addMedia(d, w, 0);
    ok('Medya eklendi', d.querySelectorAll('.thumb').length >= 2, d.querySelectorAll('.thumb').length + '');
    await sleep(400);
    ok('Yedek gerekli: Dışa aktar üzerinde nokta', $('exportBtn').classList.contains('due'));
    ok('Hatırlatma zamanı kaydedildi', +w.localStorage.getItem('routan-backup-nag') > 0);
    $('exportBtn').click(); await sleep(60);
    ok('Dışa aktar diyaloğu açıldı', !$('dlg').hidden && /hiç alınmadı/.test($('dlg').textContent) && btn(d, 'Tümünü yedekle') && btn(d, 'Bu geziyi paylaş'), $('dlg').textContent.slice(0, 120));
    btn(d, 'Tümünü yedekle').click(); await sleep(300);
    const z = lastZip();
    ok('Yedek .routan üretildi', z && z.size > 100, z && z.size);
    const a = [...d.querySelectorAll('a')].pop();
    ok('Masaüstünde otomatik indirildi', !$('dlg').hidden && /Dosya kaydedildi/.test($('dlg').textContent) && /routan-yedek-\d{4}-\d\d-\d\d\.routan/.test($('dlg').textContent));
    const bk = JSON.parse(w.localStorage.getItem('routan-backup') || '{}');
    ok('Yedek zamanı ve imzası kaydedildi', bk.at > 0 && bk.sig, JSON.stringify(bk));
    ok('Yedek sonrası nokta kalktı', !$('exportBtn').classList.contains('due'));
    ok('Toast: gezi ve medya sayısı', /1 gezi ve 2 foto\/video yedeklendi/.test($('toast').textContent), $('toast').textContent);
    backupBytes = await readBlob(w, z);
    d.dispatchEvent(new w.KeyboardEvent('keydown', {key:'Escape', bubbles:true})); await sleep(40);
    ok('Esc dosya diyaloğunu kapatır', $('dlg').hidden);
    // değişiklik yap: yedek eskimez ama imza değişir (7 gün dolmadığı için nokta yok)
    $('tripTitle').value = 'Bologna 2'; $('tripTitle').dispatchEvent(new w.Event('input')); await sleep(400);
    ok('Yeni yedek 7 gün içinde: nokta yok', !$('exportBtn').classList.contains('due'));
    // tek gezi paylaş
    $('exportBtn').click(); await sleep(60);
    ok('Diyalog son yedeği gösterir', /Son yedek: bugün/.test($('dlg').textContent), $('dlg').textContent.slice(0, 160));
    btn(d, 'Bu geziyi paylaş').click(); await sleep(300);
    tripBytes = await readBlob(w, lastZip());
    ok('Gezi dosyası adı', /bologna-2\.routan/.test($('dlg').textContent), $('dlg').textContent.slice(0, 80));
    ok('Tek gezi yedek sayılmaz', JSON.parse(w.localStorage.getItem('routan-backup')).at === bk.at);
    ok('Konsol hatası yok (yedek)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- ZIP standarda uygun mu (python zipfile) ----
  {
    const tmp = path.join(require('os').tmpdir(), 'routan-test-' + process.pid + '.routan');
    fs.writeFileSync(tmp, backupBytes);
    let out = '';
    try { out = execFileSync('python3', ['-I', '-c', 'import zipfile,sys,json;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;j=json.loads(z.read("routan.json"));print(len(z.namelist()),j["format"],j["kind"],len(j["trips"]),len(j["media"]),sorted(n.split(".")[-1] for n in z.namelist()))', tmp]).toString().trim(); } catch(e){ out = 'HATA ' + e.message; }
    ok('ZIP geçerli, routan.json + 2 medya', /^3 routan backup 1 2 \['jpg', 'json', 'mp4'\]$/.test(out), out);
    try { out = execFileSync('unzip', ['-p', tmp, 'routan.json']).toString(); ok('unzip ile okunur', /"format":"routan"/.test(out)); } catch(e){ ok('unzip ile okunur', /ENOENT/.test(e.message), 'unzip yok'); }
    fs.unlinkSync(tmp);
  }
  // ---- geri yükle (başka cihaz gibi) ----
  {
    const {d, w, $, errs} = boot({pre:env()}); await sleep(700);
    const n0 = d.querySelectorAll('#tripSel option').length;
    await importFile(w, $, new w.File([backupBytes], 'routan-yedek.routan', {type:''}));
    ok('Yedek içe aktarıldı', d.querySelectorAll('#tripSel option').length === n0 + 1 && $('tripTitle').value === 'Bologna', $('tripTitle').value);
    ok('Toast: gezi ve medya', /Gezi eklendi, 2 foto\/video/.test($('toast').textContent), $('toast').textContent);
    ok('Duraklar ve not korundu', d.querySelectorAll('.st-name').length === 3 && d.querySelector('.st-note').value === 'kahve');
    ok('Ulaşım şekli korundu', d.querySelector('select[data-seg="1"]') ? d.querySelector('select[data-seg="1"]').value === 'bus' : true);
    await sleep(200);
    ok('Medya küçük resimleri geldi', d.querySelectorAll('.thumb').length >= 2, d.querySelectorAll('.thumb').length + '');
    const DB = JSON.parse(w.localStorage.getItem('routan-trips-v1'));
    const t = DB.trips.find(x => x.title === 'Bologna'), m = t.stops[0].media;
    const blobs = await new Promise(res => { const rq = w.indexedDB.open('routan-media', 1); rq.onsuccess = () => { const tx = rq.result.transaction('files'); const st = tx.objectStore('files'); const out = []; m.forEach(x => { const g = st.get(x.id); g.onsuccess = () => out.push(g.result); }); tx.oncomplete = () => res(out); }; });
    const txt = await Promise.all(blobs.map(b => readBlob(w, b).then(u => Buffer.from(u).toString())));
    ok('Medya içeriği ve türü aynı', txt.join(',') === 'foto-A,video-C' && blobs[0].type === 'image/jpeg' && blobs[1].type === 'video/mp4', txt.join(',') + ' ' + blobs.map(b => b.type));
    ok('Medya türleri korundu', m.map(x => x.type).join() === 'image,video');
    // aynı yedeği tekrar: kopya oluşmaz
    const n1 = d.querySelectorAll('#tripSel option').length;
    await importFile(w, $, new w.File([backupBytes], 'routan-yedek.routan'));
    ok('Aynı yedek ikinci kez: kopya yok', d.querySelectorAll('#tripSel option').length === n1 && /zaten vardı/.test($('toast').textContent), $('toast').textContent);
    // farklı içerikli aynı gezi: kopya olarak eklenir
    await importFile(w, $, new w.File([tripBytes], 'bologna-2.routan'));
    ok('Değişmiş gezi ayrı gezi olarak eklendi', d.querySelectorAll('#tripSel option').length === n1 + 1 && $('tripTitle').value === 'Bologna 2');
    const ids = JSON.parse(w.localStorage.getItem('routan-trips-v1')).trips.map(x => x.id);
    ok('Gezi kimlikleri benzersiz', new Set(ids).size === ids.length, ids.join());
    // kopyayı silmek diğerinin medyasını silmez
    $('delTrip').click(); $('delTrip').click(); await sleep(200);
    const left = await new Promise(res => { const rq = w.indexedDB.open('routan-media', 1); rq.onsuccess = () => { const g = rq.result.transaction('files').objectStore('files').get(m[0].id); g.onsuccess = () => res(g.result); }; });
    ok('Kopya silinince asıl medyası durur', !!left);
    // eski .json
    const legacy = JSON.stringify({v:5, title:'Eski', stops:[{id:'a', name:'A', lat:45.43, lng:12.33, note:'', out:{mode:'walk', vias:[], free:false}}, {id:'b', name:'B', lat:45.44, lng:12.34, note:''}], segs:[{mode:'walk', vias:[], free:false}]});
    await importFile(w, $, new w.File([legacy], 'eski.json', {type:'application/json'}));
    ok('Eski .json hâlâ içe aktarılır', $('tripTitle').value === 'Eski' && d.querySelectorAll('.st-name').length === 2);
    // bozuk dosya
    const n2 = d.querySelectorAll('#tripSel option').length;
    await importFile(w, $, new w.File(['PK bozuk'], 'x.routan'));
    ok('Bozuk dosya: uyarı, gezi eklenmez', /okunamadı/.test($('toast').textContent) && d.querySelectorAll('#tripSel option').length === n2, $('toast').textContent);
    await importFile(w, $, new w.File(['{"a":1}'], 'x.json'));
    ok('Yanlış JSON: uyarı', /okunamadı/.test($('toast').textContent));
    ok('Konsol hatası yok (geri yükle)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- hatırlatıcı kuralları ----
  {
    const {$, errs} = boot({pre:env()}); await sleep(500);
    ok('Sadece örnek gezi: hatırlatma yok', !$('exportBtn').classList.contains('due') && !/yalnızca bu cihazda/.test($('toast').textContent));
  }
  {
    const {$} = boot({store:own(), pre:env(w => w.localStorage.setItem('routan-backup-nag', Date.now() - 3600e3))}); await sleep(500);
    ok('Yakın zamanda hatırlatıldı: tekrar yok, nokta var', $('exportBtn').classList.contains('due') && !/yalnızca bu cihazda/.test($('toast').textContent));
  }
  {
    const {$} = boot({store:own(), pre:env(w => w.localStorage.setItem('routan-backup', JSON.stringify({at:Date.now() - 10 * 864e5, sig:'eski'})))}); await sleep(500);
    ok('Yedek 10 gün önce: hatırlatma', /Son yedeğin 10 gün önce/.test($('toast').textContent), $('toast').textContent);
  }
  // ---- telefon: otomatik indirmez, düğme sunar; iOS'ta accept kalkar ----
  {
    const {d, w, $, errs} = boot({mobile:true, store:own(), pre:env(w => Object.defineProperty(w.navigator, 'userAgent', {value:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', configurable:true}))}); await sleep(600);
    ok('iOS: dosya seçicide uzantı kısıtı yok', !$('importFile').hasAttribute('accept'));
    $('exportBtn').click(); await sleep(60); btn(d, 'Tümünü yedekle').click(); await sleep(300);
    ok('Telefonda “Dosya hazır” + Cihaza kaydet', /Dosya hazır/.test($('dlg').textContent) && btn(d, 'Cihaza kaydet'));
    ok('İndirmeden yedek sayılmaz', !w.localStorage.getItem('routan-backup'));
    btn(d, 'Cihaza kaydet').click(); await sleep(30);
    ok('İndir sonrası yedek kaydedildi', !!w.localStorage.getItem('routan-backup'));
    ok('Konsol hatası yok (telefon)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  {
    const {$} = boot({pre:env()}); await sleep(300);
    ok('Masaüstü: .routan kabul edilir', /\.routan/.test($('importFile').getAttribute('accept')) && $('importFile').multiple);
  }
  // ---- PWA dosyaları ----
  {
    let man = null; try { man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8')); } catch(e){}
    ok('Manifest geçerli JSON', !!man);
    ok('Manifest: standalone, start_url, simgeler', man && man.display === 'standalone' && man.start_url && man.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable') && man.icons.some(i => i.sizes === '192x192'));
    ok('Simge dosyaları var', man && man.icons.every(i => fs.existsSync(path.join(ROOT, i.src))) && fs.existsSync(path.join(ROOT, 'icons/apple-touch-icon.png')));
    let chk = true; try { execFileSync(process.execPath, ['--check', path.join(ROOT, 'sw.js')]); } catch(e){ chk = false; }
    ok('sw.js sözdizimi geçerli', chk);
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    ok('sw.js kabuk dosyaları mevcut', [...sw.match(/SHELL = \[([^\]]+)\]/)[1].matchAll(/'\.\/([^']*)'/g)].every(m => !m[1] || fs.existsSync(path.join(ROOT, m[1]))));
    ok('sw.js harita karolarını önbelleğe almaz', !/arcgisonline|openstreetmap|router\.project-osrm/.test(sw));
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    ok('index.html manifest ve apple-touch-icon bağlı', /rel="manifest" href="manifest.webmanifest"/.test(html) && /rel="apple-touch-icon"/.test(html));
  }
  // ---- service worker kaydı ----
  {
    let reg = null;
    const {w, errs} = boot({pre: w => { Object.defineProperty(w.navigator, 'serviceWorker', {value:{register:u => { reg = u; return Promise.resolve({}); }}, configurable:true}); Object.defineProperty(w, 'isSecureContext', {value:true}); }});
    await sleep(300); w.dispatchEvent(new w.Event('load')); await sleep(20);
    ok('HTTPS’te service worker kaydedilir', reg === 'sw.js', String(reg));
    ok('Konsol hatası yok (sw)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  R.forEach(r => console.log(r[0], '|', r[1], r[2] !== '' ? '→ ' + r[2] : ''));
  console.log('TOPLAM', R.length, 'başarısız', R.filter(r => r[0] === 'FAIL').length);
  process.exit(R.some(r => r[0] === 'FAIL') ? 1 : 0);
})();
