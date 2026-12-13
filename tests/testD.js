/* testD: doğrudan video dışa aktarma (görünmez canvas + WebCodecs/MediaRecorder). Kodlayıcı, muxer ve resimler sahte. */
const {boot, sleep} = require('./harness');

function fakes(opt = {}){
  return w => {
    const log = w.__vx = {cfg:null, frames:0, keys:0, texts:[], tiles:[], closed:false, mr:null, muxer:null};
    /* Canvas: çizimleri yut, yazıları kaydet */
    w.HTMLCanvasElement.prototype.getContext = function(){
      const cv = this;
      return new Proxy({}, {get:(o, k) => {
        if (k === 'canvas') return cv;
        if (k === 'fillText') return s => log.texts.push(String(s));
        if (k === 'measureText') return s => ({width:String(s).length * 7});
        if (k === 'getImageData') return (x, y, ww, hh) => ({data:new Uint8ClampedArray(ww * hh * 4)});
        if (k in o) return o[k];
        return () => {};
      }, set:(o, k, v) => { o[k] = v; return true; }});
    };
    w.HTMLCanvasElement.prototype.captureStream = () => ({getVideoTracks:() => [{requestFrame(){ log.frames++; }}], getTracks:() => [{stop(){}}]});
    /* Resimler: karolar hemen yüklenir (ya da hata verir) */
    const d = Object.getOwnPropertyDescriptor(w.HTMLImageElement.prototype, 'src');
    Object.defineProperty(w.HTMLImageElement.prototype, 'src', {configurable:true, get(){ return d.get.call(this); }, set(v){
      d.set.call(this, v); const tile = /arcgisonline|openstreetmap|opentopomap/.test(v);
      if (tile) log.tiles.push({url:v, cors:this.crossOrigin});
      Object.defineProperty(this, 'naturalWidth', {value:256, configurable:true}); Object.defineProperty(this, 'naturalHeight', {value:256, configurable:true});
      setTimeout(() => { if (tile && opt.tileFail){ this.onerror && this.onerror(); } else this.onload && this.onload(); }, 1);
    }});
    if (!opt.noWC){
      w.VideoFrame = class { constructor(src, o){ this.timestamp = o.timestamp; } close(){} };
      w.VideoEncoder = class {
        static async isConfigSupported(c){ return {supported:c.codec.startsWith('avc1.64'), config:c}; }
        constructor(o){ this.o = o; this.encodeQueueSize = 0; this.state = 'unconfigured'; }
        configure(c){ log.cfg = c; this.state = 'configured'; }
        encode(f, o){ log.frames++; if (o && o.keyFrame) log.keys++; this.o.output({type:o && o.keyFrame ? 'key' : 'delta', timestamp:f.timestamp}, {}); }
        async flush(){} close(){ this.state = 'closed'; log.closed = true; }
      };
      w.Mp4Muxer = {ArrayBufferTarget:class { constructor(){ this.buffer = new ArrayBuffer(16); } },
        Muxer:class { constructor(o){ log.muxer = o; this.n = 0; } addVideoChunk(){ this.n++; } finalize(){ log.finalized = this.n; } }};
    } else {
      w.MediaRecorder = class {
        static isTypeSupported(t){ return t === 'video/webm'; }
        constructor(s, o){ log.mr = o; this.state = 'inactive'; }
        start(){ this.state = 'recording'; }
        stop(){ this.state = 'inactive'; setTimeout(() => { this.ondataavailable && this.ondataavailable({data:new w.Blob(['x'])}); this.onstop && this.onstop(); }, 1); }
      };
    }
  };
}
const wantDone = async ($, max = 4000) => { let n = 0; while (n++ < max && !/^Video (hazır|kaydedildi)$/.test(($('dlgT') || {}).textContent || '')) await sleep(5); return n < max; };

(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);

  /* 1) Arayüz ve 1080p / 16:9 / 60 fps */
  {
    const {d, w, $, errs} = boot({pre:fakes()}); await sleep(700);
    const set = (v) => { const r = $('dur'); r.value = v; r.dispatchEvent(new w.Event('input', {bubbles:true})); };
    set(10);
    $('recBtn').click(); await sleep(30);
    ok('Kaydet: dışa aktarma diyalogu açılır', /dışa aktar/i.test($('dlgT').textContent));
    const qs = [...d.querySelectorAll('#dlg input[name=q]')].map(x => x.value);
    ok('Kalite seçenekleri 720p/1080p/4K', qs.join(',') === '720,1080,2160', qs.join(','));
    ok('Varsayılan 1080p, 9:16, 30 fps, maksimum kalite', d.querySelector('#dlg input[name=q]:checked').value === '1080' && d.querySelector('#dlg [name=r]').value === 'r916' && d.querySelector('#dlg [name=fps]').value === '30' && d.querySelector('#dlg [name=hq]').value === '1');
    ok('Tahmin satırı boyutu gösterir', /1080×1920.*~\d+(\.\d)? MB/.test($('vxEst').innerHTML) && !/~\d{4,} MB/.test($('vxEst').innerHTML), $('vxEst').textContent);
    ok('Ekran kaydı yoksa eski yöntem düğmesi gizli', !d.querySelector('#dlg .btn-l'));
    d.querySelector('#dlg input[name=q][value="1080"]').checked = true;
    const rs = d.querySelector('#dlg [name=r]'); rs.value = 'r169'; rs.dispatchEvent(new w.Event('change', {bubbles:true}));
    const fs = d.querySelector('#dlg [name=fps]'); fs.value = '60'; fs.dispatchEvent(new w.Event('change', {bubbles:true}));
    ok('Seçim değişince tahmin güncellenir', /1920×1080, 60 fps/.test($('vxEst').innerHTML), $('vxEst').textContent);
    const t0 = w.__vx.tiles.length;
    d.querySelector('#dlg .btn-p').click(); await sleep(20);
    ok('İlerleme diyalogu ve iptal düğmesi', /hazırlanıyor/.test($('dlgT').textContent) && !!$('vxCancel') && !!$('vxBar'));
    const done = await wantDone($);
    const L = w.__vx;
    ok('Dışa aktarma tamamlanır', done, $('dlgT') && $('dlgT').textContent);
    ok('WebCodecs H.264 1920×1080 60fps', L.cfg && L.cfg.codec.startsWith('avc1.64') && L.cfg.width === 1920 && L.cfg.height === 1080 && L.cfg.framerate === 60, JSON.stringify(L.cfg));
    ok('MP4 muxer kullanıldı', L.muxer && L.muxer.video.codec === 'avc' && L.finalized === L.frames, L.finalized + '/' + L.frames);
    ok('Kare sayısı süreyle uyumlu (10 sn + duraklar + kapanış)', L.frames > 60 * 11 && L.frames < 60 * 20, L.frames + ' kare');
    ok('Maksimum kalitede her 2 saniyede bir anahtar kare', Math.abs(L.keys - Math.ceil(L.frames / 120)) <= 1, L.keys + '');
    const vt = L.tiles.slice(t0);
    ok('Karolar CORS ile istendi', vt.length > 0 && vt.every(t => t.cors === 'anonymous'), vt.length + ' karo');
    ok('1080p filigransız', !L.texts.includes('RoutAN'));
    ok('Durak adı ve başlık çizildi', L.texts.some(t => /Tronchetto/.test(t)) && L.texts.some(t => /Venedik/.test(t)));
    ok('Altyazı: ulaşım şekli ve son durak', L.texts.some(t => /VAPORETTO/.test(t)) && L.texts.some(t => /SON DURAK/.test(t)));
    const a = w.__vxA;
    ok('Masaüstünde dosya kaydedilir', /kaydedildi/.test($('dlgT').textContent) && w.document.querySelector('#dlg .btn-p').textContent === 'Tekrar kaydet');
    ok('Dosya adı ve bilgi', /venedik-12-ekim-1080p\.mp4/.test(d.querySelector('#dlg p b').textContent) && /1920×1080 · 60 fps/.test(d.querySelector('#dlg p').textContent), d.querySelector('#dlg p').textContent);
    ok('Tercih kaydedildi', JSON.parse(w.localStorage.getItem('routan-export')).q === '1080');
    d.querySelector('#dlg [data-a="close"]').click(); await sleep(10);
    ok('Kapat diyalogu kapatır', $('dlg').hidden);
    $('playBtn').click(); await sleep(40);
    ok('Ekrandaki animasyon dışa aktarmadan sonra çalışır', d.body.classList.contains('anim-on'));
    $('stopBtn').click(); await sleep(20);
    $('recBtn').click(); await sleep(20);
    ok('Diyalog son tercihi hatırlar', d.querySelector('#dlg input[name=q]:checked').value === '1080' && d.querySelector('#dlg [name=fps]').value === '60');
    d.querySelector('#dlg .btn-s').click(); await sleep(10);
    ok('Konsol hatası yok (1080p)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }

  /* 2) Boyutlar, 720p filigran, iptal, Esc */
  {
    const {d, w, $, errs} = boot({mobile:true, pre:fakes()}); await sleep(700);
    const R0 = w.__routan;
    const sizes = ['720', '1080', '2160'].flatMap(q => ['r916', 'r45', 'r169'].map(r => R0.vxSize(q, r).join('x')));
    ok('Boyutlar', sizes.join(' ') === '720x1280 720x900 1280x720 1080x1920 1080x1350 1920x1080 2160x3840 2160x2700 3840x2160', sizes.join(' '));
    $('dur').value = 10;
    const out = await R0.exportVideo({q:'720', r:'r45', fps:30});
    ok('720p 4:5 çıktı', out.W === 720 && out.H === 900 && out.ext === 'mp4' && out.blob.type === 'video/mp4', out.W + 'x' + out.H);
    ok('720p filigranlı', w.__vx.texts.includes('RoutAN'));
    ok('Sanal saat: kare sayısı = süre × fps', Math.abs(out.frames - Math.round(out.ms * 30 / 1000)) <= 1, out.frames + ' / ' + out.ms);
    $('recBtn').click(); await sleep(20);
    ok('Telefonda 4K uyarısı', (() => { d.querySelector('#dlg input[name=q][value="2160"]').checked = true; d.querySelector('#dlg input[name=q][value="2160"]').dispatchEvent(new w.Event('change', {bubbles:true})); return /4K uzun sürer/.test($('vxEst').innerHTML); })());
    d.querySelector('#dlg input[name=q][value="720"]').checked = true;
    d.querySelector('#dlg .btn-p').click(); await sleep(60);
    $('vxCancel').click();
    let n = 0; while (!$('dlg').hidden && n++ < 2000) await sleep(5);
    ok('İptal: diyalog kapanır, uyarı gösterilir', $('dlg').hidden && /iptal/.test($('toast').textContent), $('toast').textContent);
    ok('İptal: kodlayıcı kapatıldı', w.__vx.closed);
    d.querySelector('#recBtn').click(); await sleep(20);
    d.querySelector('#dlg .btn-p').click(); await sleep(60);
    d.dispatchEvent(new w.KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
    n = 0; while (!$('dlg').hidden && n++ < 2000) await sleep(5);
    ok('Esc dışa aktarmayı iptal eder', $('dlg').hidden && /iptal/.test($('toast').textContent));
    ok('Konsol hatası yok (720p)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }

  /* 3) Medyalı durak: Polaroid ve Sinema sahneleri videoya girer */
  for (const style of ['polaroid', 'cinema']){
    const {d, w, $, errs} = boot({pre:fakes()}); await sleep(700);
    const sel = $('mediaStyleSel'); sel.value = style; sel.dispatchEvent(new w.Event('change', {bubbles:true}));
    $('dur').value = 10;
    const R0 = w.__routan;
    const base = await R0.exportVideo({q:'720', r:'r916', fps:30});
    /* 2. durağa iki fotoğraf ekle */
    let inp = d.querySelector('input[data-add="1"]'); if (!inp) inp = d.querySelectorAll('.icb input[type=file]')[1];
    Object.defineProperty(inp, 'files', {value:[new w.File(['a'], 'a.jpg', {type:'image/jpeg'}), new w.File(['b'], 'b.jpg', {type:'image/jpeg'})]});
    inp.dispatchEvent(new w.Event('change', {bubbles:true})); await sleep(300);
    w.__vx.texts = [];
    const withMedia = await R0.exportVideo({q:'720', r:'r916', fps:30});
    const photo = +$('photoSec').value * 1000;
    ok(`[${style}] Medya süresi videoya eklendi`, withMedia.ms - base.ms >= 2 * photo, `${base.ms} → ${withMedia.ms} ms`);
    ok(`[${style}] Kartta sayaç çizildi`, w.__vx.texts.includes('1 / 2') && w.__vx.texts.includes('2 / 2'));
    ok(`Konsol hatası yok (${style})`, errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }

  /* 4) WebCodecs yoksa MediaRecorder ile gerçek zamanlı kayıt */
  {
    const {d, w, $, errs} = boot({pre:fakes({noWC:true})}); await sleep(700);
    $('dur').value = 10;
    const out = await w.__routan.exportVideo({q:'720', r:'r916', fps:30});
    ok('Yedek yol: MediaRecorder, WebM', out.mode === 'mr' && out.ext === 'webm' && w.__vx.mr && w.__vx.mr.mimeType === 'video/webm', out.mode + ' ' + out.ext);
    ok('Yedek yol: her kare canvas\'tan istendi', w.__vx.frames === out.frames, w.__vx.frames + '/' + out.frames);
    ok('Konsol hatası yok (yedek)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }

  /* 5) Karolar yüklenmezse anlaşılır hata */
  {
    const {d, w, $, errs} = boot({pre:fakes({tileFail:true})}); await sleep(700);
    $('dur').value = 10;
    $('recBtn').click(); await sleep(20);
    d.querySelector('#dlg .btn-p').click(); await sleep(60);
    let n = 0; while (!$('dlg').hidden && n++ < 3000) await sleep(5);
    ok('Karo hatası: uyarı', /karoları yüklenemedi/.test($('toast').textContent), $('toast').textContent);
    ok('Konsol hatası yok (karo hatası)', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 300));
  }

  R.forEach(r => console.log(r[0].padEnd(4), '|', r[1], r[2] ? '→ ' + r[2] : ''));
  console.log('TOPLAM', R.length, 'başarısız', R.filter(r => r[0] === 'FAIL').length);
  process.exit(R.some(r => r[0] === 'FAIL') ? 1 : 0);
})();
