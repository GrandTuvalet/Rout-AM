/* testE: hesap ve bulut kayıt (Supabase). Sunucu bellekte sahte: auth, trips tablosu ve media kovası. */
const {boot, sleep} = require('./harness');

function server(){
  return {rows:new Map(), files:new Map(), otp:[], uid:'u-1', email:'a@b.co', upserts:0, loaded:0};
}
function fakeSb(srv, opt = {}){
  return w => {
    const subs = []; let session = opt.session ? {user:{id:srv.uid, email:srv.email}} : null;
    if (opt.session) w.localStorage.setItem('sb-atdvvyyzdfvgjxlbvhak-auth-token', '{}');
    const emit = (ev) => subs.forEach(f => f(ev, session));
    w.__srv = srv;
    w.supabase = {createClient(url, key){
      srv.loaded++; srv.url = url; srv.key = key;
      return {
        auth:{
          onAuthStateChange(f){ subs.push(f); return {data:{subscription:{unsubscribe(){}}}}; },
          async getSession(){ return {data:{session}}; },
          async signInWithOtp(o){ srv.otp.push(o); return {error:null}; },
          async verifyOtp({email, token}){ if (token !== '123456') return {data:{session:null}, error:{message:'bad'}}; session = {user:{id:srv.uid, email}}; emit('SIGNED_IN'); return {data:{session}, error:null}; },
          async signOut(){ session = null; emit('SIGNED_OUT'); return {error:null}; }
        },
        from(tbl){ return {
          async select(){ return {data:[...srv.rows.values()].map(r => JSON.parse(JSON.stringify(r))), error:null}; },
          async upsert(list, o){ srv.upserts++; srv.lastConflict = o && o.onConflict; list.forEach(r => srv.rows.set(r.id, JSON.parse(JSON.stringify(r)))); return {error:null}; }
        }; },
        storage:{from(b){ return {
          async upload(p, blob, o){ srv.files.set(p, blob); return {error:null}; },
          async download(p){ return srv.files.has(p) ? {data:srv.files.get(p), error:null} : {data:null, error:{message:'404'}}; },
          async remove(ps){ ps.forEach(p => srv.files.delete(p)); return {error:null}; }
        }; }}
      };
    }};
  };
}
const row = (id, title, ms, extra = {}) => ({user_id:'u-1', id, title, deleted:false, updated_at:new Date(ms).toISOString(),
  data:{v:4, id, title, stops:[{id:'s' + id, name:'Durak ' + id, lat:45.43, lng:12.33, media:[], out:{mode:'walk', vias:[], free:false}}]}, ...extra});
const LS = w => JSON.parse(w.localStorage.getItem('rotam-trips-v1'));
const waitFor = async (f, n = 300) => { while (n-- > 0 && !f()) await sleep(10); return f(); };

(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);

  /* 1) Girişsiz kullanım: kütüphane yüklenmez, düğme "Giriş yap" */
  {
    const {d, w, $, errs} = boot(); await sleep(500);
    ok('Hesap düğmesi var, "Giriş yap" yazar', $('cloudTxt') && $('cloudTxt').textContent === 'Giriş yap');
    ok('Girişsiz açılışta Supabase kütüphanesi yüklenmez', !d.querySelector('script[data-cloud]'));
    $('tripTitle').value = 'Yerel'; $('tripTitle').dispatchEvent(new w.Event('input')); await sleep(400);
    const db = LS(w);
    ok('Yerel kayıt çalışır ve updatedAt damgalanır', db.trips[0].title === 'Yerel' && db.trips[0].updatedAt > 0);
    ok('Düzenlenen örnek artık "auto" değil', !db.trips[0].auto);
    ok('Konsol hatası yok (girişsiz)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }

  /* 2) Giriş akışı + ilk eşitleme: yerel gezi yüklenir, kendiliğinden gelen örnek yüklenmez */
  {
    const srv = server();
    const {d, w, $, errs} = boot({pre:fakeSb(srv)}); await sleep(500);
    ok('İlk açılıştaki örnek "auto" işaretli', LS(w) === null || LS(w).trips[0].auto === true);
    $('cloudBtn').click(); await sleep(60);
    ok('Giriş penceresi açılır', $('dlgT').textContent === 'Giriş yap' && !!d.querySelector('#dlg [name=email]'));
    d.querySelector('#dlg [name=email]').value = 'kotu'; d.querySelector('#dlg .btn-p').click(); await sleep(60);
    ok('Geçersiz e-posta reddedilir', srv.otp.length === 0 && $('dlgT').textContent === 'Giriş yap');
    d.querySelector('#dlg [name=email]').value = 'a@b.co'; d.querySelector('#dlg .btn-p').click(); await sleep(80);
    ok('Kod gönderildi (OTP) ve yönlendirme adresi verildi', srv.otp.length === 1 && srv.otp[0].email === 'a@b.co' && /^https:\/\/localhost\//.test(srv.otp[0].options.emailRedirectTo));
    ok('Doğru proje ve publishable anahtar', srv.url === 'https://atdvvyyzdfvgjxlbvhak.supabase.co' && /^sb_publishable_/.test(srv.key));
    ok('Kod penceresi açılır', $('dlgT').textContent === 'Kodu yaz');
    d.querySelector('#dlg [name=code]').value = '000000'; d.querySelector('#dlg .btn-p').click(); await sleep(80);
    ok('Yanlış kod reddedilir', $('dlgT').textContent === 'Kodu yaz' && $('cloudTxt').textContent === 'Giriş yap');
    d.querySelector('#dlg [name=code]').value = '123 456'; d.querySelector('#dlg .btn-p').click();
    await waitFor(() => $('cloudBtn').classList.contains('on') && !$('cloudBtn').classList.contains('busy'));
    ok('Doğru kodla giriş yapılır', $('cloudTxt').textContent === 'Bulut' && $('dlg').hidden);
    ok('Dokunulmamış örnek buluta gönderilmez', srv.rows.size === 0, srv.rows.size + '');
    $('tripTitle').value = 'Roma'; $('tripTitle').dispatchEvent(new w.Event('input'));
    await waitFor(() => srv.rows.size === 1);
    const r = [...srv.rows.values()][0];
    ok('Düzenleme birkaç saniyede buluta gider', r && r.title === 'Roma' && r.data.title === 'Roma' && !r.deleted, JSON.stringify(r || {}).slice(0, 120));
    ok('Yüklenen veride türetilmiş alanlar yok', r && !('segs' in r.data) && !('auto' in r.data));
    ok('upsert (user_id,id) çakışmasıyla', srv.lastConflict === 'user_id,id' && r.user_id === 'u-1');
    $('cloudBtn').click(); await sleep(40);
    ok('Hesap penceresi e-postayı gösterir', $('dlgT').textContent === 'Hesabın' && /a@b\.co/.test(d.querySelector('#dlg').textContent));
    d.querySelector('#dlg .btn-l').click(); await waitFor(() => $('cloudTxt').textContent === 'Giriş yap');
    ok('Çıkış yapılır, geziler cihazda kalır', $('cloudTxt').textContent === 'Giriş yap' && LS(w).trips.some(t => t.title === 'Roma'));
    ok('Konsol hatası yok (giriş)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }

  /* 3) Kayıtlı oturumla açılış: buluttaki geziler gelir, örnek kalkar */
  {
    const srv = server(); const now = Date.now();
    srv.rows.set('tA', row('tA', 'Paris', now - 5000)); srv.rows.set('tB', row('tB', 'Silinmiş', now - 4000, {deleted:true, data:{}}));
    const {d, w, $, errs} = boot({pre:fakeSb(srv, {session:true})});
    await waitFor(() => $('cloudBtn').classList.contains('on') && !$('cloudBtn').classList.contains('busy')); await sleep(400);
    const db = LS(w);
    ok('Oturum varsa kütüphane açılışta yüklenir', srv.loaded === 1);
    ok('Buluttaki gezi indirilir', db.trips.some(t => t.id === 'tA' && t.title === 'Paris'));
    ok('Silinmiş gezi gelmez', !db.trips.some(t => t.id === 'tB'));
    ok('Kendiliğinden gelen örnek kaldırılır', db.trips.length === 1 && !db.trips.some(t => t.auto), db.trips.map(t => t.title).join(','));
    ok('Açık gezi buluttaki olur', $('tripTitle').value === 'Paris');
    ok('İndirilen gezi geri yüklenmez', srv.upserts === 0, srv.upserts + '');
    ok('Konsol hatası yok (oturum)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }

  /* 4) Çakışma: yeni olan kazanır; silme mezar taşıyla gider */
  {
    const srv = server(); const now = Date.now();
    const store = JSON.stringify({current:'t1', trips:[
      {v:4, id:'t1', title:'Yerel yeni', updatedAt:now, stops:[]},
      {v:4, id:'t2', title:'Yerel eski', updatedAt:now - 100000, stops:[]},
      {v:4, id:'t3', title:'Sadece yerel', updatedAt:now - 1000, stops:[]},
      {v:4, id:'t4', title:'Silinecek', updatedAt:now - 1000, stops:[]}], tomb:{}});
    srv.rows.set('t1', row('t1', 'Bulut eski', now - 50000));
    srv.rows.set('t2', row('t2', 'Bulut yeni', now - 10));
    srv.rows.set('t4', row('t4', 'Silinecek', now - 2000));
    srv.rows.set('t9', row('t9', 'Başka cihazda silindi', now - 9000));
    const {d, w, $, errs} = boot({store, pre:fakeSb(srv, {session:true})});
    await waitFor(() => $('cloudBtn').classList.contains('on') && !$('cloudBtn').classList.contains('busy')); await sleep(400);
    let db = LS(w);
    ok('Yerelde yeni olan buluta yazılır', srv.rows.get('t1').title === 'Yerel yeni');
    ok('Bulutta yeni olan yerele gelir', db.trips.find(t => t.id === 't2').title === 'Bulut yeni');
    ok('Sadece yerelde olan yüklenir', srv.rows.get('t3') && srv.rows.get('t3').title === 'Sadece yerel');
    ok('Bulutta olan yeni gezi yerele eklenir', db.trips.some(t => t.id === 't9'));
    /* t4'ü sil */
    $('tripSel').value = 't4'; $('tripSel').dispatchEvent(new w.Event('change')); await sleep(50);
    $('delTrip').click(); $('delTrip').click();
    await waitFor(() => srv.rows.get('t4').deleted);
    ok('Silinen gezi bulutta silindi olarak işaretlenir', srv.rows.get('t4').deleted === true);
    ok('Mezar taşı yerelde saklanır', LS(w).tomb && LS(w).tomb.t4 > 0);
    /* Başka cihaz t9'u sildi → yeniden eşitle */
    srv.rows.set('t9', {...srv.rows.get('t9'), deleted:true, data:{}, updated_at:new Date(Date.now() + 1000).toISOString()});
    $('cloudBtn').click(); await sleep(30); d.querySelector('#dlg .btn-p').click();
    await waitFor(() => !LS(w).trips.some(t => t.id === 't9'));
    ok('Başka cihazda silinen gezi buradan da kalkar', !LS(w).trips.some(t => t.id === 't9'));
    ok('Konsol hatası yok (çakışma)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }

  /* 5) Medya: yerel medya yüklenir; yerelde olmayan buluttan indirilir */
  {
    const srv = server(); const now = Date.now();
    const store = JSON.stringify({current:'m1', trips:[{v:4, id:'m1', title:'Medyalı', updatedAt:now, stops:[
      {id:'sa', name:'A', lat:45.43, lng:12.33, media:[{id:'img1', type:'image', name:'a.jpg'}, {id:'img2', type:'image', name:'b.jpg'}], out:{mode:'walk', vias:[], free:false}},
      {id:'sb', name:'B', lat:45.44, lng:12.34, media:[], out:{mode:'walk', vias:[], free:false}}]}]});
    let IDBref = null;
    const {d, w, $, errs} = boot({store, pre:win => { fakeSb(srv, {session:true})(win); }});
    /* img1 yerelde var, img2 sadece bulutta */
    await sleep(30);
    const put = (id, b) => new Promise((res, rej) => { const rq = w.indexedDB.open('rotam-media', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('files'); rq.onsuccess = () => { const t = rq.result.transaction('files', 'readwrite'); t.objectStore('files').put(b, id); t.oncomplete = () => { rq.result.close(); res(); }; t.onerror = rej; }; });
    await put('img1', new w.Blob(['x'], {type:'image/jpeg'}));
    srv.files.set('u-1/img2', new w.Blob(['yy'], {type:'image/jpeg'}));
    $('cloudBtn').click(); await sleep(30); if (d.querySelector('#dlg .btn-p')) d.querySelector('#dlg .btn-p').click();
    await waitFor(() => srv.files.has('u-1/img1'));
    ok('Yerel medya kullanıcı klasörüne yüklenir', srv.files.has('u-1/img1'));
    ok('Yüklenenler hatırlanır', JSON.parse(w.localStorage.getItem('rotam-cloud-media:u-1') || '[]').includes('img1'));
    const blobs = [];
    const s = w.document.createElement('script'); s.textContent = '__rotam.mediaBlob("img2").then(b => window.__b2 = b)'; w.document.body.appendChild(s);
    await waitFor(() => w.__b2 !== undefined);
    ok('Yerelde olmayan medya buluttan indirilir', w.__b2 && w.__b2.size === 2);
    ok('Konsol hatası yok (medya)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }

  R.forEach(r => console.log(r[0], '|', r[1], r[2] ? '→ ' + r[2] : ''));
  const f = R.filter(r => r[0] === 'FAIL').length;
  console.log('TOPLAM', R.length, 'başarısız', f); process.exit(f ? 1 : 0);
})();
