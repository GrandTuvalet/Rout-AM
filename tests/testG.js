/* testG: video kalitesi/boyutu. Apple cihazında H.265 (HEVC), değilse H.264; yeni bit hızları ve 4 sn anahtar kare. Kodlayıcı ve muxer sahte. */
const {boot, sleep} = require('./harness');

function fakes({ua = '', hevc = true} = {}){
  return w => {
    if (ua) Object.defineProperty(w.navigator, 'userAgent', {value:ua, configurable:true});
    const log = w.__vx = {cfg:null, tried:[], frames:0, keys:0, muxer:null};
    w.HTMLCanvasElement.prototype.getContext = function(){
      const cv = this;
      return new Proxy({}, {get:(o, k) => {
        if (k === 'canvas') return cv;
        if (k === 'measureText') return s => ({width:String(s).length * 7});
        if (k === 'getImageData') return (x, y, ww, hh) => ({data:new Uint8ClampedArray(ww * hh * 4)});
        if (k in o) return o[k];
        return () => {};
      }, set:(o, k, v) => { o[k] = v; return true; }});
    };
    const d = Object.getOwnPropertyDescriptor(w.HTMLImageElement.prototype, 'src');
    Object.defineProperty(w.HTMLImageElement.prototype, 'src', {configurable:true, get(){ return d.get.call(this); }, set(v){
      d.set.call(this, v);
      Object.defineProperty(this, 'naturalWidth', {value:256, configurable:true}); Object.defineProperty(this, 'naturalHeight', {value:256, configurable:true});
      setTimeout(() => this.onload && this.onload(), 1);
    }});
    w.VideoFrame = class { constructor(src, o){ this.timestamp = o.timestamp; } close(){} };
    w.VideoEncoder = class {
      static async isConfigSupported(c){ log.tried.push(c.codec); return {supported:c.codec.startsWith('avc1.64') || (hevc && c.codec.startsWith('hvc1.')), config:c}; }
      constructor(o){ this.o = o; this.encodeQueueSize = 0; this.state = 'unconfigured'; }
      configure(c){ log.cfg = c; this.state = 'configured'; }
      encode(f, o){ log.frames++; if (o && o.keyFrame) log.keys++; this.o.output({type:o && o.keyFrame ? 'key' : 'delta', timestamp:f.timestamp}, {}); }
      async flush(){} close(){ this.state = 'closed'; }
    };
    w.Mp4Muxer = {ArrayBufferTarget:class { constructor(){ this.buffer = new ArrayBuffer(16); } },
      Muxer:class { constructor(o){ log.muxer = o; } addVideoChunk(){} finalize(){} }};
  };
}
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  const run = async (opt, q, fps = 30) => {
    const b = boot({pre:fakes(opt)}); await sleep(700);
    const r = b.$('dur'); r.value = 6; r.dispatchEvent(new b.w.Event('input', {bubbles:true}));
    const out = await b.w.__rotam.exportVideo({q, r:'r916', fps});
    return {...b, out, L:b.w.__vx};
  };

  /* 1) iPhone: 1080p H.265, %65 bit hızı */
  {
    const {out, L, errs} = await run({ua:IPHONE}, '1080');
    ok('iPhone: H.265 seçildi', L.cfg && L.cfg.codec.startsWith('hvc1.1.6.L120') && out.codec === 'H.265', L.cfg && L.cfg.codec);
    ok('iPhone: HEVC biçimi hevc', L.cfg.hevc && L.cfg.hevc.format === 'hevc');
    ok('iPhone: bit hızı 1080p için 3.25 Mbps', L.cfg.bitrate === 3250000, L.cfg.bitrate + '');
    ok('Kalite öncelikli kodlama', L.cfg.latencyMode === 'quality' && L.cfg.bitrateMode === 'variable');
    ok('MP4 muxer hevc', L.muxer && L.muxer.video.codec === 'hevc', L.muxer && L.muxer.video.codec);
    ok('Her 4 saniyede bir anahtar kare', Math.abs(L.keys - Math.ceil(L.frames / 120)) <= 1, L.keys + '/' + L.frames);
    ok('Konsol hatası yok (iPhone)', !errs.length, errs.join(' | '));
  }
  /* 2) iPhone ama HEVC yok: H.264'e düşer */
  {
    const {out, L, errs} = await run({ua:IPHONE, hevc:false}, '720');
    ok('HEVC yoksa H.264', L.cfg.codec.startsWith('avc1.64') && out.codec === 'H.264' && L.muxer.video.codec === 'avc', L.cfg.codec);
    ok('Önce HEVC denendi', L.tried[0].startsWith('hvc1.') && L.tried.some(c => c.startsWith('hev1.')), L.tried.slice(0, 3).join(','));
    ok('H.264 720p bit hızı 2.5 Mbps', L.cfg.bitrate === 2500000, L.cfg.bitrate + '');
    ok('Konsol hatası yok (HEVC yok)', !errs.length, errs.join(' | '));
  }
  /* 3) Windows: HEVC destekli olsa da H.264 (her yerde oynasın) */
  {
    const {out, L} = await run({ua:WIN}, '1080', 60);
    ok('Windows: H.264, HEVC denenmez', L.cfg.codec.startsWith('avc1.64') && !L.tried.some(c => /^h[ve][cv]1/.test(c)) && out.codec === 'H.264', L.tried.join(','));
    ok('1080p 60 fps bit hızı 7.5 Mbps', L.cfg.bitrate === 7500000, L.cfg.bitrate + '');
  }
  /* 4) noHevc seçeneği ve 4K seviyesi */
  {
    const {L} = await run({ua:IPHONE}, '2160');
    ok('4K HEVC seviyesi 5.1', L.cfg.codec.startsWith('hvc1.1.6.L153'), L.cfg.codec);
    ok('4K HEVC bit hızı ~10.4 Mbps', L.cfg.bitrate === Math.round(16e6 * .65), L.cfg.bitrate + '');
  }
  {
    const b = boot({pre:fakes({ua:IPHONE})}); await sleep(700);
    const o2 = await b.w.__rotam.exportVideo({q:'720', r:'r916', fps:30, noHevc:true});
    ok('noHevc: H.264 zorlanır', o2.codec === 'H.264' && b.w.__vx.cfg.codec.startsWith('avc1'), b.w.__vx.cfg.codec);
  }
  /* 5) H.265 yarıda hata verirse H.264 ile baştan */
  {
    const pre = w => { fakes({ua:IPHONE})(w); const E = w.VideoEncoder; w.VideoEncoder = class extends E { encode(f, o){ if (this.__c && this.__c.codec.startsWith('hvc1') && w.__vx.frames > 20) throw new Error('enc fail'); super.encode(f, o); } configure(c){ this.__c = c; super.configure(c); } }; };
    const b = boot({pre}); await sleep(700);
    const o3 = await b.w.__rotam.exportVideo({q:'1080', r:'r916', fps:30});
    ok('H.265 hatası: H.264 ile yeniden üretildi', o3.codec === 'H.264' && b.w.__vx.cfg.codec.startsWith('avc1'), o3.codec);
  }
  /* 6) Tahmini boyut: iPhone'da daha küçük */
  {
    const est = async ua => { const b = boot({pre:fakes({ua})}); await sleep(700); b.$('recBtn').click(); await sleep(30); return parseFloat((b.$('vxEst').textContent.match(/~([\d.]+) MB/) || [])[1]); };
    const a = await est(IPHONE), c = await est(WIN);
    ok('Tahmin iPhone\'da ~%35 daha küçük', a > 0 && c > 0 && Math.abs(a / c - .65) < .08, a + ' / ' + c);
  }

  let fail = 0; for (const [s, n, i] of R){ if (s === 'FAIL') fail++; console.log(s, '|', n, i ? '→ ' + i : ''); }
  console.log('TOPLAM', R.length, 'başarısız', fail);
  process.exit(fail ? 1 : 0);
})();
