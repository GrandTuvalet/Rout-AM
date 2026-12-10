/* testH: vektör harita (MapLibre + OpenFreeMap). MapLibre ve Leaflet eklentisi sahte; kütüphane yoksa karo haritaya düşme. */
const {boot, sleep} = require('./harness');

function fakes(){
  return w => {
    const log = w.__gl = {maps:[], layers:[], draws:[]};
    w.HTMLCanvasElement.prototype.getContext = function(){
      const cv = this;
      return new Proxy({}, {get:(o, k) => {
        if (k === 'canvas') return cv;
        if (k === 'measureText') return s => ({width:String(s).length * 7});
        if (k === 'getImageData') return (x, y, ww, hh) => ({data:new Uint8ClampedArray(ww * hh * 4)});
        if (k === 'drawImage') return (img, ...a) => { if (img && img.__gl) log.draws.push({gl:img.__gl, a}); };
        if (k in o) return o[k];
        return () => {};
      }, set:(o, k, v) => { o[k] = v; return true; }});
    };
    const d = Object.getOwnPropertyDescriptor(w.HTMLImageElement.prototype, 'src');
    Object.defineProperty(w.HTMLImageElement.prototype, 'src', {configurable:true, get(){ return d.get.call(this); }, set(v){
      d.set.call(this, v); Object.defineProperty(this, 'naturalWidth', {value:256, configurable:true}); Object.defineProperty(this, 'naturalHeight', {value:256, configurable:true});
      setTimeout(() => this.onload && this.onload(), 1);
    }});
    w.VideoFrame = class { constructor(src, o){ this.timestamp = o.timestamp; } close(){} };
    w.VideoEncoder = class {
      static async isConfigSupported(c){ return {supported:c.codec.startsWith('avc1.64'), config:c}; }
      constructor(o){ this.o = o; this.encodeQueueSize = 0; this.state = 'unconfigured'; }
      configure(){ this.state = 'configured'; }
      encode(f, o){ this.o.output({type:'key', timestamp:f.timestamp}, {}); }
      async flush(){} close(){ this.state = 'closed'; }
    };
    w.Mp4Muxer = {ArrayBufferTarget:class { constructor(){ this.buffer = new ArrayBuffer(16); } }, Muxer:class { addVideoChunk(){} finalize(){} }};
    class FakeMap {
      constructor(o){
        this.o = o; this.ev = {}; this.jumps = []; this.redraws = 0; this.removed = false; this.cam = {center:o.center, zoom:o.zoom};
        const cv = w.document.createElement('canvas'); cv.__gl = this; cv.width = Math.round((o.container.clientWidth || parseFloat(o.container.style.width) || 400) * (o.pixelRatio || 1)); this.cv = cv;
        log.maps.push(this); setTimeout(() => this.fire('load'), 5);
      }
      on(n, f){ (this.ev[n] = this.ev[n] || []).push(f); return this; }
      off(n, f){ this.ev[n] = (this.ev[n] || []).filter(g => g !== f); return this; }
      once(n, f){ const g = e => { this.off(n, g); f(e); }; return this.on(n, g); }
      fire(n, e){ (this.ev[n] || []).slice().forEach(f => f(e || {})); }
      jumpTo(c){ this.jumps.push(c); this.cam = c; return this; }
      redraw(){ this.redraws++; this.fire('render'); this.fire('idle'); return this; }
      triggerRepaint(){ setTimeout(() => this.fire('idle'), 1); }
      loaded(){ return true; } isStyleLoaded(){ return true; }
      getCanvas(){ return this.cv; } getContainer(){ return this.o.container; }
      remove(){ this.removed = true; }
    }
    w.maplibregl = {Map:FakeMap};
    Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', {configurable:true, get(){ return this.id === 'map' ? 375 : 0; }});
    Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', {configurable:true, get(){ return this.id === 'map' ? 812 : 0; }});
    Object.defineProperty(w, 'L', {configurable:true, get(){ return undefined; }, set(v){
      Object.defineProperty(w, 'L', {value:v, writable:true, configurable:true});
      const Lay = v.Layer.extend({
        initialize(o){ this.options = o; log.layers.push(this); },
        onAdd(map){ this._c = v.DomUtil.create('div', 'leaflet-gl-layer'); map.getPane('tilePane').appendChild(this._c); this._gl = new FakeMap({...this.options, container:this._c, center:[0, 0], zoom:0}); },
        onRemove(){ this._c.remove(); this._gl.remove(); this._gl = null; },
        getAttribution(){ return this.options.attributionControl.customAttribution; },
        getMaplibreMap(){ return this._gl; }
      });
      v.maplibreGL = o => new Lay(o);
    }});
  };
}

(async () => {
  const R = []; const ok = (n, c, i = '') => R.push([c ? 'PASS' : 'FAIL', n, i]);

  /* 1) Vektör harita varsayılan; Leaflet'e MapLibre katmanı eklenir */
  {
    const b = boot({pre:fakes()}); await sleep(600);
    const {w, $, d, errs} = b, G = w.__gl, R0 = w.__rotam;
    ok('Varsayılan kaynak vektör (Sade)', R0.mapSrc().id === 'vsade', R0.mapSrc().id);
    const lay = G.layers[G.layers.length - 1];
    ok('Leaflet haritasında MapLibre katmanı', lay && lay._gl && !lay._gl.removed);
    ok('Açık temada positron stili', lay && /styles\/positron$/.test(lay.options.style), lay && lay.options.style);
    ok('Piksel oranı en fazla 2', lay && lay.options.pixelRatio <= 2);
    ok('Görünüm etiketi vec', d.getElementById('map').dataset.look === 'vec');
    ok('Seçicide vektör ve eski karo seçenekleri', [...$('tileSel').options].map(o => o.value).join(',') === 'vsade,vrenk,sade,renk,sat,osm,topo');
    ok('OpenFreeMap atfı', /OpenFreeMap/.test(d.querySelector('.leaflet-control-attribution').textContent));
    /* Kamera eşlemesi: Leaflet yakınlığı - 1, merkez aynı */
    const P = {x:136.5, y:91.2}, cc = R0.glCam({z:14.5, p:P});
    ok('MapLibre yakınlığı = Leaflet - 1', cc.zoom === 13.5);
    const back = w.L.CRS.EPSG3857.latLngToPoint(w.L.latLng(cc.center[1], cc.center[0]), 0);
    ok('Merkez gidiş-dönüş aynı nokta', Math.abs(back.x - P.x) < 1e-6 && Math.abs(back.y - P.y) < 1e-6, back.x + ',' + back.y);
    /* Koyu tema: koyu stil */
    $('themeBtn').click(); await sleep(50);
    const lay2 = G.layers[G.layers.length - 1];
    ok('Koyu temada koyu vektör stili', lay2 !== lay && /styles\/dark$/.test(lay2.options.style) && lay._gl === null, lay2.options.style);
    $('themeBtn').click(); await sleep(50);

    /* 2) Ekranda oynatma: MapLibre haritası her karede kameraya atlar, eşzamanlı çizilir ve canvas'a kopyalanır */
    const glm = G.layers[G.layers.length - 1]._gl; const j0 = glm.jumps.length, r0 = glm.redraws; G.draws.length = 0;
    $('playBtn').click(); await sleep(400);
    ok('Oynatmada MapLibre kameraya atlatıldı', glm.jumps.length - j0 > 3, (glm.jumps.length - j0) + ' kez');
    ok('Her çizimde eşzamanlı redraw', glm.redraws - r0 >= glm.jumps.length - j0 - 1, (glm.redraws - r0) + '');
    ok('Vektör harita oynatma canvas\'ına kopyalandı', G.draws.some(x => x.gl === glm), G.draws.length + '');
    $('playBtn').click(); await sleep(30);

    /* 3) Video: ayrı gizli harita, çıktı piksel oranı, idle beklenir, sonunda kapatılır */
    const r = $('dur'); r.value = 6; r.dispatchEvent(new w.Event('input', {bubbles:true}));
    const nMaps = G.maps.length; G.draws.length = 0;
    const out = await R0.exportVideo({q:'720', r:'r916', fps:30});
    const em = G.maps.slice(nMaps).find(m => m.o.preserveDrawingBuffer);
    ok('Video için ayrı MapLibre haritası', !!em);
    ok('preserveDrawingBuffer ve fadeDuration 0', em && em.o.preserveDrawingBuffer === true && em.o.fadeDuration === 0);
    ok('Piksel oranı = çıktı ölçeği (720/540)', em && Math.abs(em.o.pixelRatio - 720 / 540) < 1e-9, em && em.o.pixelRatio);
    ok('Gizli harita mantıksal boyutta (540x960)', em && em.o.container.style.width === '540px' && em.o.container.style.height === '960px', em && em.o.container.style.cssText);
    ok('Her karede kameraya atlandı', em && em.jumps.length === out.frames, em && (em.jumps.length + '/' + out.frames));
    ok('Her kare vektör haritadan çizildi', G.draws.filter(x => x.gl === em).length === out.frames, G.draws.filter(x => x.gl === em).length + '');
    ok('Video bitince harita kapatıldı ve DOM\'dan çıktı', em && em.removed && !em.o.container.isConnected);
    ok('Video üretildi', out && out.blob && out.frames > 30, out && out.frames);
    ok('Konsol hatası yok', !errs.length, errs.join(' | '));

    /* 4) Uydu: eski karo harita, video da karo yolundan */
    $('tileSel').value = 'sat'; $('tileSel').dispatchEvent(new w.Event('change', {bubbles:true})); await sleep(30);
    ok('Uyduda karo harita', R0.mapSrc().id === 'sat' && d.getElementById('map').dataset.look === 'sat' && !!d.querySelector('.leaflet-tile-pane img, .leaflet-tile-container'));
    const n2 = G.maps.length; const out2 = await R0.exportVideo({q:'720', r:'r916', fps:30});
    ok('Uydu videosunda MapLibre açılmadı', G.maps.slice(n2).every(m => !m.o.preserveDrawingBuffer) && out2.frames > 30);
    ok('Seçim kaydedildi (rotam-tiles2)', w.localStorage.getItem('rotam-tiles2') === 'sat');
  }
  /* 5) MapLibre yüklenemezse: yedek karo harita, video yine çalışır */
  {
    const b = boot({pre:w => { fakes()(w); delete w.maplibregl; }}); await sleep(600);
    const {w, $, errs} = b;
    ok('Kütüphane yoksa yedek karo (Sade)', w.__rotam.mapSrc().id === 'sade', w.__rotam.mapSrc().id);
    const r = $('dur'); r.value = 6; r.dispatchEvent(new w.Event('input', {bubbles:true}));
    const out = await w.__rotam.exportVideo({q:'720', r:'r916', fps:30});
    ok('Yedekle video üretildi', out && out.frames > 30);
    ok('Konsol hatası yok (yedek)', !errs.length, errs.join(' | '));
  }
  R.forEach(r => console.log(r.join(' | ')));
  const f = R.filter(r => r[0] === 'FAIL').length;
  console.log(`\ntestH: ${R.length - f}/${R.length} geçti`);
  process.exit(f ? 1 : 0);
})();
