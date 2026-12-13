/* testX: kayıtta duraklat/devam + iPhone (Capacitor) köprüsü: arka plan GPS, kilit ekranı bildirimi ve düğmeleri, açılış ekranı */
const {boot, sleep} = require('./harness');
function track(){
  let lat = 44.4939, lng = 11.3426, t = Date.UTC(2026, 11, 6, 9, 0, 0); const P = [];
  const mLat = 110540, mLng = 111320 * Math.cos(lat * Math.PI / 180);
  const move = (kmh, min) => { for (let k = 0; k < min * 6; k++){ t += 10000; lng += kmh / 3.6 * 10 / mLng; P.push([lat, lng, t]); } };
  const stay = min => { for (let k = 0; k < min * 6; k++){ t += 10000; P.push([lat + (k % 3 - 1) * 3 / mLat, lng, t]); } };
  P.push([lat, lng, t]); move(4.5, 8); stay(12); move(4.5, 6);
  return P;
}
function capMock(w, log){
  const L = {}; let wcb = null, wid = 0;
  const plugins = {
    BackgroundGeolocation:{addWatcher(o, cb){ log.push(['addWatcher', o]); wcb = cb; return 'w' + (++wid); }, removeWatcher(o){ log.push(['removeWatcher', o.id]); return Promise.resolve(); }},
    LocalNotifications:{
      registerActionTypes(o){ log.push(['types', o.types]); return Promise.resolve(); },
      checkPermissions(){ return Promise.resolve({display:'prompt'}); }, requestPermissions(){ log.push(['perm']); return Promise.resolve({display:'granted'}); },
      schedule(o){ log.push(['schedule', o.notifications[0]]); return Promise.resolve(); },
      cancel(o){ log.push(['cancel', o.notifications.map(x => x.id)]); return Promise.resolve(); },
      removeDeliveredNotifications(){ return Promise.resolve(); },
      addListener(ev, cb){ L[ev] = cb; return Promise.resolve({remove(){}}); }},
    SplashScreen:{hide(o){ log.push(['splashHide', o]); return Promise.resolve(); }},
    Filesystem:{writeFile(o){ log.push(['write', o.path, o.data.length]); return Promise.resolve(); }, appendFile(o){ log.push(['append', o.path, o.data.length]); return Promise.resolve(); }, getUri(o){ return Promise.resolve({uri:'file:///cache/' + o.path}); }},
    Share:{share(o){ log.push(['share', o.files[0]]); return Promise.resolve({}); }},
    RoutanPhotos:{saveVideo(o){ log.push(['saveVideo', o.path]); return Promise.resolve({saved:true}); }}
  };
  w.Capacitor = {isNativePlatform:() => true, getPlatform:() => 'ios', Plugins:plugins};
  return {fix:p => wcb && wcb({latitude:p[0], longitude:p[1], accuracy:8, speed:1.2, time:p[2]}), deny:() => wcb && wcb(null, {code:'NOT_AUTHORIZED'}), act:(actionId, extra = {}) => L.localNotificationActionPerformed({actionId, notification:{id:1, extra}})};
}
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  // ---- Web: duraklat/devam ----
  {
    let cb = null; const geo = {watchPosition(s){ cb = s; return 3; }, clearWatch(){}, getCurrentPosition(){}};
    const {w, $, errs} = boot({mobile:true, geo}); await sleep(600);
    Object.defineProperty(w, 'isSecureContext', {value:true});
    ok('Web: native köprü kapalı', !w.document.documentElement.classList.contains('native'));
    $('trackBtn').click(); await sleep(60);
    { const nw = $('dlg').querySelector('input[name=target][value=new]'); if (nw) nw.checked = true; }
    $('dlg').querySelector('.btn-p').click(); await sleep(80);
    ok('Duraklat düğmesi var', !!$('rhPause') && $('rhPause').getAttribute('aria-label') === 'Duraklat');
    const P = track(); const feed = (a, b) => P.slice(a, b).forEach(p => cb({coords:{latitude:p[0], longitude:p[1], accuracy:8}, timestamp:p[2]}));
    feed(0, 20); await sleep(20);
    const km1 = $('rhKm').textContent;
    $('rhPause').click(); await sleep(20);
    ok('Duraklatınca düğme "Devam et" olur', $('rhPause').getAttribute('aria-label') === 'Devam et' && $('rhPause').getAttribute('aria-pressed') === 'true');
    ok('Duraklatınca HUD "Duraklatıldı" der', $('rhAcc').textContent === 'Duraklatıldı' && $('recHud').classList.contains('paused'));
    feed(20, 49); await sleep(20);
    ok('Duraklatılmışken konum kaydedilmez', $('rhKm').textContent === km1, km1 + ' → ' + $('rhKm').textContent);
    const st = JSON.parse(w.localStorage.getItem('routan-rec') || '{}');
    ok('Duraklatma durumu saklanır', st.paused > 0);
    $('rhPause').click(); await sleep(20);
    feed(121, 141); await sleep(20);
    ok('Devam edince kayıt sürer, aradaki boşluk mesafeye eklenmez', $('rhKm').textContent !== km1 && parseFloat($('rhKm').textContent) < 0.6, km1 + ' → ' + $('rhKm').textContent);
    $('rhMark').click(); await sleep(10);
    ok('Elle durak ekleme çalışır', $('rhN').textContent === '1');
    ok('Konsol hatası yok (web)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  {
    const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
    const q = src.slice(src.indexOf('async function quickTrack('), src.indexOf('async function quickTrack(') + 900);
    ok('Hızlı başlatta (ana ekran / + menü) uygulama bildirim izni alır', /if \(NAT\) notify = .*natNotifyPerm\(\)/.test(q));
  }
  // ---- iPhone (Capacitor) ----
  for (const lang of ['tr', 'en']){
    const log = []; let M = null;
    const {w, $, errs} = boot({mobile:true, pre: w => { M = capMock(w, log); if (lang === 'en') w.localStorage.setItem('routan-lang', 'en'); }});
    await sleep(700);
    const tag = `(${lang}) `;
    ok(tag + 'Native sınıfı eklendi', w.document.documentElement.classList.contains('native'));
    ok(tag + 'Açılış ekranı yok (logo/mavi flaş gösterilmez)', !log.some(l => l[0] === 'splashHide') && !/SplashScreen/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8')));
    const types = (log.find(l => l[0] === 'types') || [])[1] || [];
    const run = types.find(t => t.id === 'REC_RUN');
    ok(tag + 'Kilit ekranı düğmeleri: Duraklat, Durak ekle, Durdur', run && run.actions.map(a => a.id).join() === 'pause,mark,stop');
    ok(tag + 'Düğme adları dile göre', run && run.actions[0].title === (lang === 'en' ? 'Pause' : 'Duraklat') && run.actions[1].title === (lang === 'en' ? 'Add stop' : 'Durak ekle'));
    ok(tag + 'Durdur uygulamayı açar (bitirme sorusu için)', run && run.actions[2].foreground === true);
    ok(tag + 'Durak sorusu düğmeleri: Ekle, Yoksay', (types.find(t => t.id === 'STAY') || {actions:[]}).actions.map(a => a.id).join() === 'add,skip');
    $('trackBtn').click(); await sleep(60);
    const dl = $('dlg');
    ok(tag + 'Bildirim seçeneği native uygulamada da var', !!dl.querySelector('input[name=notify]'));
    ok(tag + 'Kilitliyken kayıt açıklaması gösterilir', /kilitliyken de kayıt sürer|while your phone is locked/.test(dl.textContent));
    { const nw = dl.querySelector('input[name=target][value=new]'); if (nw) nw.checked = true; }
    dl.querySelector('select[name=min]').value = '10';
    dl.querySelector('.btn-p').click(); await sleep(80);
    ok(tag + 'Bildirim izni istendi', log.some(l => l[0] === 'perm'));
    const aw = log.find(l => l[0] === 'addWatcher');
    ok(tag + 'Arka plan GPS izleyicisi başladı', !!aw && !!aw[1].backgroundMessage && aw[1].requestPermissions === true);
    const sch = () => log.filter(l => l[0] === 'schedule').map(l => l[1]);
    let last = sch().pop();
    ok(tag + 'Kilit ekranı durum bildirimi (sessiz, düğmeli)', last && last.id === 7001 && last.actionTypeId === 'REC_RUN' && last.interruptionLevel === 'passive');
    ok(tag + 'Durum metni dile göre', last && (lang === 'en' ? /recording/.test(last.title) && /On the way/.test(last.body) : /kayıt sürüyor/.test(last.title) && /Yoldasın/.test(last.body)), last && last.title + ' / ' + last.body);
    const P = track();
    P.slice(0, 49).forEach(M.fix); await sleep(20);
    P.slice(49, 125).forEach(M.fix); await sleep(30);
    const stay = sch().filter(n => n.id === 7002).pop();
    ok(tag + '"Durak olarak ekle?" bildirimi Ekle/Yoksay düğmeli', stay && stay.actionTypeId === 'STAY' && stay.extra && stay.extra.t0 > 0);
    ok(tag + 'Durak sorusu dile göre', stay && (lang === 'en' ? /add this place as a stop/.test(stay.title) : /durak olarak ekleyelim/.test(stay.title)), stay && stay.title);
    ok(tag + 'Uygulama içinde de soruluyor', !$('rhAsk').hidden);
    M.act('add', stay && stay.extra); await sleep(20);
    ok(tag + 'Bildirimden "Ekle" durağı ekler', $('rhAsk').hidden && $('rhN').textContent === '1', $('rhN').textContent);
    M.act('pause'); await sleep(20);
    last = sch().pop();
    ok(tag + 'Bildirimden Duraklat çalışır, bildirim "Devam et" düğmesine geçer', $('recHud').classList.contains('paused') && last.actionTypeId === 'REC_PAUSED');
    M.act('resume'); await sleep(20);
    ok(tag + 'Bildirimden Devam et çalışır', !$('recHud').classList.contains('paused') && sch().pop().actionTypeId === 'REC_RUN');
    P.slice(125, 140).forEach(M.fix); await sleep(20);
    M.act('mark'); await sleep(20);
    ok(tag + 'Bildirimden Durak ekle çalışır', $('rhN').textContent === '2', $('rhN').textContent);
    M.act('stop'); await sleep(80);
    ok(tag + 'Bildirimden Durdur bitirme sorusunu açar ve kaydı duraklatır', !$('dlg').hidden && /Kaydı bitir|Finish recording/.test($('dlg').textContent) && $('recHud').classList.contains('paused'));
    [...$('dlg').querySelectorAll('button')].find(b => /Kayda devam|Keep recording/.test(b.textContent)).click(); await sleep(60);
    ok(tag + '"Kayda devam" seçilince kayıt sürer', !$('recHud').classList.contains('paused'));
    M.act('stop'); await sleep(80);
    $('dlg').querySelector('.btn-p').click(); await sleep(60);
    { const rows = $('dlg').querySelectorAll('.rv-row');
      ok(tag + '"Evet, gözden geçir" bulunan durakları listeler (başlangıç/bitiş sabit)', rows.length >= 2 && rows[0].querySelector('input').disabled && rows[rows.length - 1].querySelector('input').disabled && /gözden geçir|Review stops/i.test($('dlg').textContent), rows.length + ''); }
    $('dlg').querySelector('.btn-p').click(); await sleep(150);
    ok(tag + 'Bitirince GPS izleyicisi kapanır ve bildirimler kalkar', log.some(l => l[0] === 'removeWatcher' && l[1] === 'w1') && log.some(l => l[0] === 'cancel' && l[1].includes(7001)));
    if (lang === 'tr'){
      const RN = w.RoutanNative;
      ok('Uygulamada RoutanNative köprüsü var (saveVideo, shareVideo, shareFile)', RN && typeof RN.saveVideo === 'function' && typeof RN.shareVideo === 'function' && typeof RN.shareFile === 'function');
      const big = new w.Blob([new Uint8Array(7 * 1024 * 1024 + 5)], {type:'video/mp4'});
      const r1 = await RN.saveVideo(big, 'gezi-1080p.mp4');
      const wr = log.filter(l => l[0] === 'write' || l[0] === 'append');
      ok('Video önbelleğe parça parça yazılır (7 MB → 3 parça)', wr.length === 3 && wr[0][0] === 'write', JSON.stringify(wr));
      ok('saveVideo: Fotoğraflar eklentisi çağrılır', r1 === true && log.some(l => l[0] === 'saveVideo' && l[1] === 'file:///cache/routan-export/gezi-1080p.mp4'));
      await RN.shareVideo(big, 'gezi-1080p.mp4');
      ok('shareVideo: paylaşım sayfası açılır, dosya ikinci kez yazılmaz', log.some(l => l[0] === 'share') && log.filter(l => l[0] === 'write').length === 1);
      await RN.shareFile(new w.Blob(['x']), 'Yedek Gezi.routan');
      ok('shareFile: Türkçe/boşluklu ad güvenli yola çevrilir', log.some(l => l[0] === 'share' && l[1] === 'file:///cache/routan-export/Yedek_Gezi.routan'));
    }
    ok(tag + 'Konsol hatası yok', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  // ---- iPhone: kilit ekranı kartlı kayıt (RoutanRecorder) ----
  {
    const log = []; let M = null; const RRq = {points:[], events:[]}; let chg = null;
    const {w, $, errs} = boot({mobile:true, pre: w => {
      M = capMock(w, log);
      w.Capacitor.Plugins.RoutanRecorder = {
        start(o){ log.push(['rrStart', o]); return Promise.resolve({ok:true}); },
        update(o){ log.push(['rrUpdate', o]); return Promise.resolve(); },
        drain(){ const r = {points:RRq.points.splice(0), events:RRq.events.splice(0)}; return Promise.resolve(r); },
        stop(){ log.push(['rrStop']); return Promise.resolve(); },
        addListener(ev, cb){ chg = cb; return Promise.resolve({remove(){}}); }
      };
    }});
    await sleep(700);
    $('trackBtn').click(); await sleep(60);
    { const nw = $('dlg').querySelector('input[name=target][value=new]'); if (nw) nw.checked = true; }
    $('dlg').querySelector('select[name=min]').value = '10';
    $('dlg').querySelector('.btn-p').click(); await sleep(80);
    const st = (log.find(l => l[0] === 'rrStart') || [])[1];
    ok('Kart: kayıt iOS tarafında başlar (arka plan GPS eklentisi kullanılmaz)', st && !log.some(l => l[0] === 'addWatcher'));
    ok('Kart: kural ve metinler iletilir', st && st.diam === 100 && st.min === 10 && st.texts.pause === 'Duraklat' && st.texts.mark === 'Durak ekle' && st.texts.stop === 'Durdur' && st.texts.add === 'Ekle');
    ok('Kart: eski durum bildirimi gönderilmez', !log.some(l => l[0] === 'schedule' && l[1].id === 7001));
    const P = track();
    RRq.points.push(...P.slice(0, 60).map(p => [p[0], p[1], p[2], 8, 1.2]));
    chg(); await sleep(60);
    ok('Kart: biriken konumlar uygulama açılınca alınır', parseFloat($('rhKm').textContent) > 0.3, $('rhKm').textContent);
    const tP = P[60][2];
    RRq.events.push({type:'pause', t:tP}, {type:'resume', t:tP + 120000});
    RRq.points.push(...P.slice(60, 125).map(p => [p[0], p[1], p[2], 8, 1.2]));
    RRq.events.push({type:'ask', lat:P[50][0], lng:P[50][1], t0:P[49][2], t:P[121][2]}, {type:'add', lat:P[50][0], lng:P[50][1], t0:P[49][2], t:P[122][2]});
    RRq.events.push({type:'mark', lat:P[124][0], lng:P[124][1], t:P[124][2]});
    chg(); await sleep(80);
    ok('Kart: kilit ekranından duraklat/devam süreye işlenir (2 dk düşer)', w.JSON.parse(w.localStorage.getItem('routan-rec')).pausedMs === 120000);
    ok('Kart: kilit ekranından "Ekle" cevabı kayda geçer, soru tekrar sorulmaz', $('rhAsk').hidden && w.JSON.parse(w.localStorage.getItem('routan-rec')).asked.some(a => a.ans === 'add'));
    ok('Kart: kilit ekranından "Durak ekle" işlenir', w.JSON.parse(w.localStorage.getItem('routan-rec')).marks.length === 1);
    const up = log.filter(l => l[0] === 'rrUpdate').pop();
    ok('Kart: uygulama durumu karta geri yazılır (durak sayısı, mesafe)', up && up[1].stops >= 2 && up[1].dist > 300, up && JSON.stringify({s:up[1].stops, d:up[1].dist}));
    RRq.events.push({type:'stop', t:Date.now()});
    chg(); await sleep(120);
    ok('Kart: "Durdur" bitirme sorusunu açar', !$('dlg').hidden && /Kaydı bitir|Finish recording/.test($('dlg').textContent));
    [...$('dlg').querySelectorAll('button')].find(b => /^(Hayır|No)$/.test(b.textContent)).click(); await sleep(150);
    ok('Kart: kayıt bitince iOS kaydedici durur', log.some(l => l[0] === 'rrStop'));
    ok('Konsol hatası yok (kart)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 400));
  }
  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  console.log('TOPLAM', R.length, 'başarısız', R.filter(r => r[0] === 'FAIL').length);
  process.exit(R.some(r => r[0] === 'FAIL') ? 1 : 0);
})();
