/* testF: akıcı kamera yakınlığı, araç yönünün titrememesi, yeni ikonlar, galeriye kaydet düğmesi */
const {boot, sleep} = require('./harness');
const trip = () => JSON.stringify({current:'tF', trips:[{v:4, id:'tF', title:'Venedik', stops:[
  {id:'s1', name:'A', lat:45.4370, lng:12.3300, note:'', media:[], out:{mode:'walk', vias:[], free:false}},
  {id:'s2', name:'B', lat:45.4372, lng:12.3306, note:'', media:[], out:{mode:'walk', vias:[], free:false}},
  {id:'s3', name:'C', lat:45.4380, lng:12.3330, note:'', media:[], out:{mode:'ferry', vias:[], free:true}},
  {id:'s4', name:'D', lat:45.4300, lng:12.3500, note:'', media:[], out:{mode:'walk', vias:[], free:false}},
  {id:'s5', name:'E', lat:45.4302, lng:12.3503, note:'', media:[]}]}]});
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  {
    const {d, w, $, errs} = boot({store:trip(), mobile:true}); await sleep(900);
    // zoom eğrisi
    const tl = w.__routan.buildTimeline();
    ok('Zaman çizelgesinde zoom eğrisi var', typeof tl.zAt === 'function');
    let maxRate = 0, flips = 0, prevSign = 0, lo = 99, hi = -99;
    for (let t = 0; t < tl.end; t += 40){
      const z0 = tl.zAt(t), z1 = tl.zAt(t + 40), r = Math.abs(z1 - z0) / .04;
      maxRate = Math.max(maxRate, r); lo = Math.min(lo, z0); hi = Math.max(hi, z0);
      const sg = Math.sign(Math.round((z1 - z0) * 1e4)); if (sg && prevSign && sg !== prevSign) flips++; if (sg) prevSign = sg;
    }
    ok('Zoom değişim hızı sınırlı (< 2.2 seviye/sn)', maxRate < 2.2, maxRate.toFixed(2));
    let rawJump = 0, smJump = 0;
    for (let t = 0; t < tl.end; t += 40){ rawJump = Math.max(rawJump, Math.abs(w.__routan.zoomRaw(tl, t + 40) - w.__routan.zoomRaw(tl, t))); smJump = Math.max(smJump, Math.abs(tl.zAt(t + 40) - tl.zAt(t))); }
    ok('Durak varışındaki ani zoom sıçraması yumuşatıldı', rawJump > .3 && smJump < .1, rawJump.toFixed(2) + ' → ' + smJump.toFixed(3));
    ok('Zoom değerleri geçerli', isFinite(lo) && isFinite(hi) && lo > 1 && hi < 19, lo.toFixed(2) + '..' + hi.toFixed(2));
    // yön histerezisi
    const o = {mirror:false, flip:null, faceT:0};
    w.__routan.faceStep(o, {dx:1, dy:0}, 16);
    ok('İlk karede doğrudan yön alınır', o.mirror === false && o.flip === 1);
    let changes = 0, last = o.mirror;
    for (let k = 0; k < 200; k++){ w.__routan.faceStep(o, {dx:(k % 4 < 2 ? -1 : 1), dy:.2}, 16); if (o.mirror !== last){ changes++; last = o.mirror; } }
    ok('Zikzakta sağ-sol titremesi yok', changes === 0, changes + '');
    for (let k = 0; k < 10; k++) w.__routan.faceStep(o, {dx:.1, dy:-1}, 16);
    ok('Dikey harekette yön korunur', o.mirror === false);
    for (let k = 0; k < 40; k++) w.__routan.faceStep(o, {dx:-1, dy:0}, 16);
    ok('Kalıcı ters yönde döner', o.mirror === true);
    const o2 = {mirror:false, flip:1, faceT:0}; let mid = false;
    for (let k = 0; k < 60; k++){ w.__routan.faceStep(o2, {dx:-1, dy:0}, 16); if (o2.flip > -.95 && o2.flip < .95) mid = true; }
    ok('Dönüş yumuşak (ara değerlerden geçer)', mid && o2.flip === -1, o2.flip + '');
    // ikonlar
    const f0 = w.__routan.walkSVG(0.25), f1 = w.__routan.walkSVG(0.75);
    ok('Yürüyüş kareleri farklı açılarla çizilir', /rotate\(24\.0 11\.6 13\)/.test(f0) && /rotate\(-24\.0 11\.6 13\)/.test(f1));
    ok('Duran yürüyüş ikonunda adım duruşu var', /rotate\(19\.2 11\.6 13\)/.test(w.__routan.walkSVG()));
    // kaydet düğmesi
    const rb = $('recBtn');
    ok('Kaydet düğmesinde galeri ikonu var, kırmızı nokta yok', rb.querySelector('svg.saveic') && !rb.querySelector('.dotrec'));
    // oynat: hatasız çalışır, mover var
    $('playBtn').click(); await sleep(600);
    ok('Oynatma başladı', d.body.classList.contains('anim-on'));
    ok('Hareket ikonu çizildi', !!d.querySelector('.mv'));
    await sleep(1500);
    $('playBtn').click(); await sleep(50);
    ok('Konsol hatası yok', errs.length === 0, errs.slice(0, 2).join(' | '));
  }
  let fail = 0;
  for (const [s, n, i] of R){ console.log(s, '|', n, i); if (s === 'FAIL') fail++; }
  console.log('TOPLAM', R.length, 'başarısız', fail);
  process.exit(fail ? 1 : 0);
})();
