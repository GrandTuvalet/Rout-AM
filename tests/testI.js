/* testI: maksimum kalite (hareketli sahnede bloklaşmaya karşı) ve bitiş ekranındaki teknik bilgi. Kodlayıcı sahte. */
const {boot, sleep} = require('./harness');
function fakes({qp = true, ua = ''} = {}){
  return w => {
    if (ua) Object.defineProperty(w.navigator, 'userAgent', {value:ua, configurable:true});
    const log = w.__vx = {cfg:null, opts:[], keys:0, frames:0};
    w.HTMLCanvasElement.prototype.getContext = function(){ const cv = this; return new Proxy({}, {get:(o, k) => k === 'canvas' ? cv : k === 'measureText' ? (s => ({width:String(s).length * 7})) : k === 'getImageData' ? ((x, y, a, b) => ({data:new Uint8ClampedArray(a * b * 4)})) : (k in o ? o[k] : () => {}), set:(o, k, v) => { o[k] = v; return true; }}); };
    const d = Object.getOwnPropertyDescriptor(w.HTMLImageElement.prototype, 'src');
    Object.defineProperty(w.HTMLImageElement.prototype, 'src', {configurable:true, get(){ return d.get.call(this); }, set(v){ d.set.call(this, v); setTimeout(() => this.onload && this.onload(), 1); }});
    w.VideoFrame = class { constructor(s, o){ this.timestamp = o.timestamp; } close(){} };
    w.VideoEncoder = class {
      static async isConfigSupported(c){ return {supported:(c.codec.startsWith('avc1.64') || c.codec.startsWith('hvc1.')) && (qp || c.bitrateMode !== 'quantizer'), config:c}; }
      constructor(o){ this.o = o; this.encodeQueueSize = 0; this.state = 'unconfigured'; }
      configure(c){ if (!log.cfg) log.cfg = c; log.cfgs = (log.cfgs || []).concat([c]); this.state = 'configured'; }
      encode(f, o){ log.frames++; if (o.keyFrame) log.keys++; if (log.opts.length < 3) log.opts.push(o); this.o.output({type:o.keyFrame ? 'key' : 'delta', timestamp:f.timestamp}, {}); }
      async flush(){} close(){ this.state = 'closed'; }
    };
    w.Mp4Muxer = {ArrayBufferTarget:class { constructor(){ this.buffer = new ArrayBuffer(16); } }, Muxer:class { addVideoChunk(){} finalize(){} }};
  };
}
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);
  const run = async (opt, o) => { const b = boot({pre:fakes(opt)}); await sleep(700); const r = b.$('dur'); r.value = 6; r.dispatchEvent(new b.w.Event('input', {bubbles:true})); const out = await b.w.__routan.exportVideo(o); return {...b, out, L:b.w.__vx}; };
  {
    const {out, L, errs} = await run({}, {q:'1080', r:'r916', fps:30, hq:true});
    ok('Maksimum kalite: önce sabit kalite (quantizer)', L.cfg.bitrateMode === 'quantizer' && out.brMode === 'quantizer');
    ok('Her karede quantizer 22 (H.264)', L.opts.every(o => o.avc && o.avc.quantizer === 22));
    ok('2 saniyede bir anahtar kare', Math.abs(L.keys - Math.ceil(L.frames / 60)) <= 1, L.keys + '/' + L.frames);
    ok('Sonuçta harita bilgisi', typeof out.map === 'string' && out.vec === false, out.map);
    ok('Konsol hatası yok', !errs.length, errs.join(' | '));
  }
  {
    const {out, L} = await run({qp:false}, {q:'1080', r:'r916', fps:30, hq:true});
    ok('Quantizer yoksa yüksek bit hızı (1080p 25 Mbps)', L.cfg.bitrateMode === 'variable' && L.cfg.bitrate === 25e6 && out.br === 25e6, L.cfg.bitrate);
    ok('Quantizer yoksa kare seçeneğinde quantizer yok', L.opts.every(o => !o.avc));
  }
  {
    const {L} = await run({qp:true, ua:IPHONE}, {q:'720', r:'r916', fps:30, hq:true});
    ok('iPhone maksimum: quantizer yerine H.265 720p 9.6 Mbps', L.cfg.codec.startsWith('hvc1') && L.cfg.bitrate === 9.6e6 && L.cfg.bitrateMode === 'variable', L.cfg.codec + ' ' + L.cfg.bitrate);
  }
  {
    const {L} = await run({}, {q:'720', r:'r916', fps:30});
    ok('Küçük dosya: eski davranış (3 Mbps, değişken, 4 sn)', L.cfg.bitrateMode === 'variable' && L.cfg.bitrate === 3e6 && Math.abs(L.keys - Math.ceil(L.frames / 120)) <= 1);
  }
  {
    const {out, L, errs} = await run({qp:false, ua:IPHONE}, {q:'720', r:'r916', fps:30, hq:true});
    const brs = L.cfgs.map(c => c.bitrate);
    ok('iPhone: hareket azalınca bit hızı düşürülür', brs.some(b => b < 9.6e6) && brs[0] === 9.6e6, [...new Set(brs)].join(','));
    ok('iPhone: hareket başlayınca tam bit hızına döner', brs.slice(1).some((b, i) => b === 9.6e6 && brs[i] < b));
    ok('Yeniden ayarda anahtar kare', L.keys >= L.cfgs.length, L.keys + '/' + L.cfgs.length);
    ok('Sonuçta uyarlanır bilgisi', out.adapt === true);
    ok('Konsol hatası yok (uyarlanır)', !errs.length, errs.join(' | '));
  }
  {
    const {L} = await run({qp:false, ua:IPHONE}, {q:'720', r:'r916', fps:30, hq:true, noAdapt:true});
    ok('noAdapt: tek ayar', L.cfgs.length === 1);
  }
  /* Arayüz: bitişte teknik satır */
  {
    const b = boot({pre:fakes()}); await sleep(700); const {d, $, w} = b;
    $('recBtn').click(); await sleep(50);
    ok('Diyalogda Sıkıştırma seçimi', !!d.querySelector('#dlg [name=hq]'));
    ok('Karo haritada vektör önerisi', /vektör/.test($('vxEst').innerHTML));
    d.querySelector('#dlg .btn-p').click();
    let n = 0; while (!(d.querySelector('.vx-diag')) && n++ < 2000) await sleep(5);
    const t = d.querySelector('.vx-diag') ? d.querySelector('.vx-diag').textContent : '';
    ok('Bitişte teknik bilgi', /harita .* · kare kare kodlama · sabit kalite · gerçek [\d.]+ Mbps/.test(t), t);
  }
  R.forEach(r => console.log(r.join(' | ')));
  const f = R.filter(r => r[0] === 'FAIL').length; console.log(`\ntestI: ${R.length - f}/${R.length} geçti`); process.exit(f ? 1 : 0);
})();
