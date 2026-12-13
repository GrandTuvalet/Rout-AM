/* testR: Türkçe / İngilizce dil desteği: cihaz diline göre varsayılan, Ayarlar'dan değişim, İngilizcede Türkçe metin kalmaması */
const {boot, sleep} = require('./harness');
const store = () => JSON.stringify({current:'tB', trips:[
  {v:4, id:'tB', title:'Bologna', stops:[
    {id:'s1', name:'Piazza Maggiore', lat:44.4939, lng:11.3426, note:'', media:[], out:{mode:'walk', vias:[], free:false}},
    {id:'s2', name:'Due Torri', lat:44.4943, lng:11.3465, note:'', media:[], out:{mode:'bike', vias:[], free:false}},
    {id:'s3', name:'San Luca', lat:44.4794, lng:11.2981, note:'', media:[], hidden:true}]},
  {v:4, id:'tR', title:'Roma', stops:[{id:'r1', name:'Colosseo', lat:41.89, lng:12.49, note:'', media:[]}]}]});
/* Türkçe kalmış metni yakala: Türkçe harfler ya da sık Türkçe kelimeler */
const TR_RX = /[çğıöşüÇĞİÖŞÜ]|\b(ve|ya da|için|durak|durağı|rota|rotan|gezi|bir|bu|ekle|sil|kayıt|harita|haritada|konum|yol|dk|sn|adım|sade|renkli|yeni|tamam|kapat|aç|devam|geri|bitti|yaklaşık|sırada|son)\b/i;
const ALLOW = /^(RoutAN|ROUTAN|Türkçe|English|Bologna|Roma|Piazza Maggiore|Due Torri|San Luca|Colosseo|Traghetto|Vaporetto|OpenStreetMap)$/;
function leftovers(d){
  const out = new Set();
  const w = d.createTreeWalker(d.body, 4); let n;
  while ((n = w.nextNode())){
    const p = n.parentNode; if (!p || /^(SCRIPT|STYLE)$/.test(p.nodeName) || p.closest('svg')) continue;
    const s = n.nodeValue.trim(); if (s && !ALLOW.test(s) && TR_RX.test(s)) out.add(s);
  }
  d.body.querySelectorAll('[title],[aria-label],[placeholder],[alt]').forEach(e => ['title', 'aria-label', 'placeholder', 'alt'].forEach(a => {
    const v = (e.getAttribute(a) || '').trim(); if (v && !ALLOW.test(v) && TR_RX.test(v)) out.add(a + '=' + v);
  }));
  return [...out];
}
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  // ---- varsayılan dil: cihaz dili ----
  {
    const {d, $, errs} = boot({mobile:true, store:store()}); await sleep(500);
    ok('Türkçe cihazda Türkçe açılır', d.documentElement.lang === 'tr' && $('hmNew').querySelector('b').textContent === 'Yeni rota');
    ok('Türkçede hata yok', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }
  {
    const {d, $} = boot({mobile:true, store:store(), lang:'it-IT'}); await sleep(500);
    ok('Türkçe olmayan cihazda İngilizce açılır', d.documentElement.lang === 'en' && $('hmNew').querySelector('b').textContent === 'New route', $('hmNew').textContent);
  }
  {
    const {d, $} = boot({mobile:true, store:store(), lang:'en-US', pre:w => w.localStorage.setItem('routan-lang', 'tr')}); await sleep(500);
    ok('Kaydedilen dil cihaz dilinden önce gelir', d.documentElement.lang === 'tr' && $('hmNew').querySelector('b').textContent === 'Yeni rota');
  }
  // ---- İngilizce: tüm ekranlar ----
  for (const mobile of [true, false]){
    const tag = mobile ? '[telefon]' : '[masaüstü]';
    const {d, w, $, errs} = boot({mobile, store:store(), lang:'en-GB'}); await sleep(600);
    const all = new Set(); const scan = () => leftovers(d).forEach(x => all.add(x));
    scan();
    ok(tag + ' Ana ekran İngilizce', /Continue your last route/.test($('home').textContent) && /2 stops/.test($('hmLast').textContent), $('hmLast').textContent);
    $('hmLast').querySelector('[data-open]').click(); await sleep(60); scan();
    ok(tag + ' İstatistik etiketleri İngilizce', /steps/.test($('panel').textContent) && /walking/.test($('panel').textContent));
    ok(tag + ' Ulaşım şekli seçenekleri İngilizce', [...d.querySelectorAll('select[data-seg] option')].some(o => o.textContent === 'Bike'));
    ok(tag + ' Gizli adım satırı İngilizce', /1 hidden step/.test($('list').textContent), $('list').textContent.slice(0, 300));
    if ($('addTile')){ $('addTile').click(); await sleep(40); scan();
      ok(tag + ' + menüsü İngilizce', /Search for a place/.test($('asItems').textContent) && /Add from map/.test($('asItems').textContent));
      $('asWrap').click(); await sleep(40); }
    $('menuBtn').click(); await sleep(40); scan();
    ok(tag + ' ⋯ menüsü İngilizce', /Share this route/.test($('dropm').textContent) && /Settings/.test($('dropm').textContent));
    $('menuBtn').click(); await sleep(40);
    d.querySelectorAll('.edit[data-edit]')[0].click(); await sleep(40); scan();
    ok(tag + ' Yol düzenleme yardımı İngilizce', /Tap the map where you passed/.test($('list').textContent));
    d.querySelectorAll('.edit[data-edit]')[0].click(); await sleep(40);
    $('recBtn').click(); await sleep(80); scan();
    ok(tag + ' Video dışa aktarma penceresi İngilizce', /Export video/.test($('dlg').textContent) && /Frame rate/.test($('dlg').textContent) && /Output/.test($('dlg').textContent), $('dlg').textContent.slice(0, 200));
    const cancel = [...$('dlg').querySelectorAll('button')].find(b => b.textContent === 'Cancel'); if (cancel) cancel.click(); await sleep(60);
    $('playBtn').click(); await sleep(400); scan();
    ok(tag + ' Animasyon yazıları İngilizce', !$('caption').hidden && !TR_RX.test($('caption').textContent.replace(/Piazza Maggiore|Due Torri/g, '')), $('caption').textContent);
    $('stopBtn').click(); await sleep(60);
    w.__routan.tt && ok(tag + ' tt(): çoğul ve şablon', w.__routan.tt('{n} durak', {n:1}) === '1 stop' && w.__routan.tt('{n} durak', {n:3}) === '3 stops' && w.__routan.tt('Burada 5 dk · durak sayıldı') === 'Here for 5 min · counted as a stop');
    // ayarlar
    w.history.pushState && $('homeBtn').click(); await sleep(80);
    $('hmSet').click(); await sleep(60); scan();
    ok(tag + ' Ayarlar İngilizce', /General/.test($('spBody').textContent) && /Start screen/.test($('spBody').textContent) && /Backup reminder/.test($('spBody').textContent));
    const langSel = $('spBody').querySelector('[data-set="lang"]');
    ok(tag + ' Ayarlarda dil seçimi var', !!langSel && langSel.value === 'en');
    ok(tag + ' İngilizcede Türkçe metin kalmadı', all.size === 0, [...all].slice(0, 12).join(' | '));
    // Türkçeye geç, sonra geri
    let fired = null; w.addEventListener('routan-lang', e => fired = e.detail);
    langSel.value = 'tr'; langSel.dispatchEvent(new w.Event('change', {bubbles:true})); await sleep(60);
    ok(tag + ' Ayarlardan Türkçeye geçer (yenilemeden)', d.documentElement.lang === 'tr' && /Genel/.test($('spBody').textContent) && $('hmNew').querySelector('b').textContent === 'Yeni rota' && $('q').placeholder === 'Durak ekle: yer, adres, kafe' && fired === 'tr', $('hmNew').textContent);
    ok(tag + ' Dil saklanır', w.localStorage.getItem('routan-lang') === 'tr');
    ok(tag + ' Panel Türkçeye döner', /adım/.test($('panel').textContent) && /Haritada planla ya da GPS ile kaydet/.test($('home').textContent));
    const l2 = $('spBody').querySelector('[data-set="lang"]'); l2.value = 'en'; l2.dispatchEvent(new w.Event('change', {bubbles:true})); await sleep(60);
    ok(tag + ' Tekrar İngilizceye geçer', d.documentElement.lang === 'en' && /General/.test($('spBody').textContent) && $('q').placeholder === 'Add a stop: place, address, café' && leftovers(d).length === 0, leftovers(d).slice(0, 5).join(' | '));
    ok(tag + ' Konsol hatası yok', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- İngilizcede yeni örnek, GPS takibi ve kayıt bitirme pencereleri ----
  {
    let cb = null; const geo = {watchPosition:f => { cb = f; return 1; }, clearWatch(){}, getCurrentPosition(){}};
    const {d, w, $, errs} = boot({store:store(), lang:'en-US', geo, pre:w => Object.defineProperty(w, 'isSecureContext', {value:true})}); await sleep(500);
    $('sampleBtn').click(); await sleep(80);
    const titles = JSON.parse(w.localStorage.getItem('routan-trips-v1')).trips.map(t => t.title);
    ok('Örnek gezi İngilizce oluşur', $('tripTitle').value === 'Venice, October 12' && /Off the bus/.test(JSON.stringify(titles) + d.querySelector('.st-note').value), $('tripTitle').value);
    $('trackBtn').click(); await sleep(80);
    ok('Takip penceresi İngilizce', /Track me/.test($('dlg').textContent) && /Stop radius/.test($('dlg').textContent) && leftovers(d).length === 0, leftovers(d).slice(0, 6).join(' | ') || $('dlg').textContent.slice(0, 200));
    const go = [...$('dlg').querySelectorAll('button')].find(b => /Start tracking/.test(b.textContent)); go && go.click(); await sleep(120);
    let t = Date.now(); for (let k = 0; k < 40; k++){ t += 10000; cb && cb({coords:{latitude:44.49 + (k < 20 ? 0 : (k - 20) * 0.0004), longitude:11.34, accuracy:8, speed:1.4}, timestamp:t}); }
    await sleep(80);
    ok('Kayıt göstergesi İngilizce', /Rec/.test($('recHud').textContent) && leftovers(d).length === 0, leftovers(d).slice(0, 6).join(' | '));
    $('trackBtn').click(); await sleep(120);
    ok('Kaydı bitir penceresi İngilizce', /Finish recording/.test($('dlg').textContent) && /stops<\/b> found|stops found/.test($('dlg').textContent + $('dlg').innerHTML) && leftovers(d).length === 0, leftovers(d).slice(0, 6).join(' | ') || $('dlg').textContent.slice(0, 300));
    ok('Konsol hatası yok (örnek ve takip)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  R.forEach(r => console.log(r[0] + ' | ' + r[1] + (r[2] ? ' → ' + String(r[2]).slice(0, 600) : '')));
  console.log('TOPLAM', R.length, 'başarısız', R.filter(r => r[0] === 'FAIL').length);
  process.exit(R.some(r => r[0] === 'FAIL') ? 1 : 0);
})();
