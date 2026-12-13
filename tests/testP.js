/* testP: logo dosyaları, manifest simgeleri, Mavi/Mor logo seçimi ve video filigranı */
const {boot, sleep} = require('./harness');
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const png = f => { try { const b = fs.readFileSync(path.join(ROOT, f)); return b.slice(1, 4).toString() === 'PNG' ? {w:b.readUInt32BE(16), h:b.readUInt32BE(20), ct:b[25]} : null; } catch(e){ return null; } };
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  ok('Manifest: any, maskable ve monochrome simgeler var', ['any', 'maskable', 'monochrome'].every(p => man.icons.some(i => i.purpose === p)));
  ok('Manifest simgeleri doğru boyutta', man.icons.every(i => { const p = png(i.src), [w, h] = i.sizes.split('x').map(Number); return p && p.w === w && p.h === h; }));
  const at = png('icons/apple-touch-icon.png'), atm = png('icons/apple-touch-icon-mor.png');
  ok('iPhone simgeleri 180 px ve şeffaf köşesiz (iOS siyah köşe yapmaz)', at && atm && at.w === 180 && atm.w === 180 && at.ct === 2 && atm.ct === 2);
  ok('Logo dosyaları var', ['logo-mavi.png', 'logo-mor.png', 'logo-tek-renk.png', 'favicon.ico', 'favicon-64-mor.png', 'og-image.png'].every(f => fs.existsSync(path.join(ROOT, 'icons', f))));
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  ok('Çevrimdışı önbellekte logolar var', /logo-mavi\.png/.test(sw) && /logo-tek-renk\.png/.test(sw));
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok('Paylaşım önizlemesi (og:image) bağlı', /property="og:image" content="https:\/\/grandtuvalet\.github\.io\/Rout-AN\/icons\/og-image\.png"/.test(html));

  /* varsayılan: Mavi */
  /* düzenek <link> etiketlerini siler: sekme/iPhone simgesi bağlantılarını geri koy */
  const addLinks = A => { ['favIc', 'touchIc'].forEach(id => { const l = A.d.createElement('link'); l.id = id; l.href = 'x'; A.d.head.appendChild(l); }); A.w.__routan.applyLogo(true); };
  let A = boot(); await sleep(700); addLinks(A);
  ok('Ana ekranda mavi logo', A.$('hmBrand') && /logo-mavi\.png$/.test(A.$('hmBrand').getAttribute('src')));
  ok('Sekme simgesi mavi', /favicon-64\.png$/.test(A.$('favIc').getAttribute('href')));
  A.$('hmSet').click(); await sleep(30);
  const ls = A.$('spBody').querySelector('select[data-set="logo"]');
  ok('Ayarlarda logo seçimi var', !!ls && ls.value === 'mavi');
  ok('Hakkında bölümünde logo', !!A.$('spBody').querySelector('.sp-logo'));
  ls.value = 'mor'; ls.dispatchEvent(new A.w.Event('change', {bubbles:true})); await sleep(250);
  ok('Mor seçilince ana ekran logosu mor', /logo-mor\.png$/.test(A.$('hmBrand').getAttribute('src')));
  ok('Mor seçilince sekme ve iPhone simgesi mor', /favicon-64-mor\.png$/.test(A.$('favIc').getAttribute('href')) && /apple-touch-icon-mor\.png$/.test(A.$('touchIc').getAttribute('href')));
  ok('Seçim kaydedilir', JSON.parse(A.w.localStorage.getItem('routan-settings')).logo === 'mor');
  ok('Konsol hatası yok (seçim)', A.errs.length === 0, A.errs.slice(0, 2).join(' | ').slice(0, 300));

  /* kayıtlı Mor: açılışta hemen mor */
  const B = boot({pre:w => w.localStorage.setItem('routan-settings', JSON.stringify({logo:'mor'}))}); await sleep(500); addLinks(B);
  ok('Açılışta kayıtlı mor logo hemen gelir', /logo-mor\.png$/.test(B.$('hmBrand').getAttribute('src')) && /favicon-64-mor\.png$/.test(B.$('favIc').getAttribute('href')));
  ok('Konsol hatası yok (açılış)', B.errs.length === 0, B.errs.slice(0, 2).join(' | ').slice(0, 300));

  /* filigran: tek renkli logo */
  ok('Video filigranı tek renk logoyu kullanır', /VX_LOGO\.src = 'icons\/logo-tek-renk\.png'/.test(html) && typeof A.w.__routan.vxMark === 'function');
  let threw = null; try { A.w.__routan.vxMark(new Proxy({}, {get:(o, k) => k === 'canvas' ? {} : (() => ({width:40}))}), {Wl:1280, Hl:720, k:1, TH:{ink:'#111', glass:'#fff'}}); } catch(e){ threw = e.message; }
  ok('Filigran çizimi hata vermez', !threw, threw || '');
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  const bad = R.filter(r => r[0] === 'FAIL').length;
  console.log('TOPLAM', R.length, 'başarısız', bad);
  process.exit(bad ? 1 : 0);
})();
