/* Shared view state and the Explore map (canvas + d3-geo): simplified terrain, geographic labels and the
   progressive marker system. Marker rules are described in docs/map-markers.md. */
(function (SA) {
  'use strict';
  const { Snow, Data, Store, U, HOUR } = SA;
  const { TYPES, ix, at, nearest, sum } = Snow;
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  SA.reduced = reduced;
  SA.isDark = () => { const t = Store.data.theme; return t === 'dark' || (t !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches); };
  SA.haptic = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not supported */ } };

  const S = SA.S = {
    now: Date.now(), t: Date.now(), win: '3d', playing: false, view: 'explore', sel: null,
    filters: { minSnow: 0, types: new Set(), adv: 'any', kinds: new Set(['alpine', 'hill', 'nordic', 'indoor']), closed: false },
  };
  // Forecast timeline window [start, end] in ms. "now" looks back over the last 72 hours.
  SA.winRange = function () {
    const n = S.now;
    switch (S.win) {
      case 'now': return [n - 72 * HOUR, n];
      case '24h': return [n, n + 24 * HOUR];
      case '7d': return [n, n + 168 * HOUR];
      case '14d': {
        const d = SA.Forecast && SA.Forecast.r && Data.detail[SA.Forecast.r.id];
        if (d) return [n, Math.min(n + 336 * HOUR, (d.mid.t0 + (d.mid.n - 1) * 3600) * 1000)];
        return [n, n + 168 * HOUR];
      }
      default: return [n, n + 72 * HOUR];
    }
  };
  SA.asset = async function (name) {
    if (SA.INLINE && SA.INLINE[name]) return SA.INLINE[name];
    const r = await fetch('data/map/' + name + '.json');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  };

  const tempColor = d3.scaleLinear().domain([-25, -10, 0, 8, 18]).range(['#7a5cff', '#4d9bff', '#dfe6ff', '#ffb547', '#ff6078']).clamp(true);
  const windColor = d3.scaleLinear().domain([0, 40, 80]).range(['#2fc7a8', '#ffb547', '#ff6078']).clamp(true);
  SA.ramps = { tempColor, windColor };

  /* Per-resort snapshot for the map, cached on the series until the minute or the window changes.
     win: 0 = now (snow: last 24 hours), otherwise hours ahead. A missing value stays null, never 0. */
  function info(r) {
    const s = Data.series(r.id);
    if (!s) return null;
    const win = SA.mapWin(), k = S.now + ':' + win;
    if (s._i && s._k === k) return s._i;
    const xn = ix(s, S.now), xe = Math.min(xn + win, s.n - 1);
    s._k = k;
    return (s._i = {
      s, xn, win, type: nearest(s.type, xn), T: at(s.temp, xn), est: nearest(s.est, xn), code: nearest(s.code, xn), day: nearest(s.day, xn),
      upcoming: win ? sum(s.est, xn, xn + win) : sum(s.est, xn - 24, xn), p24: sum(s.est, xn - 24, xn), next72: sum(s.est, xn, xn + 72),
      depth: at(s.depth, xn), depthEnd: at(s.depth, xe), wind: at(s.wind, xn), wdir: nearest(s.wdir, xn), gust: at(s.gust, xn),
    });
  }
  SA.mapWin = () => { const w = Store.data.mapWin; return w == null ? 72 : w; };
  SA.info = info;
  const mean = (a, x0, x1) => { let t = 0, n = 0; for (let i = Math.max(0, Math.ceil(x0)); i <= Math.min(a.length - 1, x1); i++) if (a[i] != null) { t += a[i]; n++; } return n ? t / n : null; };
  /* The map layers. value() gives the number, text() the marker label, say() the spoken label. */
  const QSHORT = { dry: 'Dry powder', deep: 'Deep powder', heavy: 'Heavy powder', wet: 'Wet', packed: 'Packed', hardpack: 'Hardpack', icy: 'Icy', slush: 'Slush', mixed: 'Mixed', none: 'No snow' };
  const inWin = w => w === 0 ? 'now' : w === 24 ? 'over the next 24 hours' : 'over the next ' + (w === 72 ? 'three' : 'seven') + ' days';
  SA.WINLBL = { 0: 'Now', 24: 'Next 24 hours', 72: 'Next 3 days', 168: 'Next 7 days' };
  const long = t => t.replace(/ in$/, ' inches').replace(/ cm$/, ' centimetres').replace('°F', ' degrees Fahrenheit').replace('°C', ' degrees Celsius');
  const LAYERS = SA.LAYERS = {
    snow: { label: 'New snow', icon: 'flake', win: w => w ? SA.WINLBL[w] : 'Last 24 hours', value: f => f.upcoming, text: v => U.snow(v), say: (v, w) => long(U.snow(v)) + (w ? ' of new snow expected ' + inWin(w) : ' of new snow in the last 24 hours'),
      legend: 'Estimated new snow: the total forecast for the time you pick. "Now" shows what fell in the last 24 hours.' },
    depth: { label: 'Snow depth', icon: 'depth', win: w => w ? 'In ' + SA.WINLBL[w].slice(5) : 'Now', value: f => f.depthEnd, text: v => U.snow(v, 0), say: (v, w) => long(U.snow(v, 0)) + ' snow depth ' + (w ? 'at the end of the period' : 'now'),
      legend: 'Snow on the ground at mid-mountain from the weather model, at the end of the time you pick. Not a resort measurement.' },
    temp: { label: 'Temperature', icon: 'temp', win: w => w ? 'Average, ' + SA.WINLBL[w].toLowerCase() : 'Now', value: f => f.win ? mean(f.s.temp, f.xn, f.xn + f.win) : f.T, text: v => U.temp(v) + U.tempUnit().slice(1), say: (v, w) => long(U.temp(v) + U.tempUnit().slice(1)) + (w ? ' on average ' + inWin(w) : ' now'),
      legend: 'Mid-mountain temperature: now, or the average over the time you pick.' },
    wind: { label: 'Wind', icon: 'wind', win: w => w ? 'Peak gust, ' + SA.WINLBL[w].toLowerCase() : 'Gusts now', value: f => f.win ? Snow.range(f.s.gust, f.xn, f.xn + f.win, Math.max) : (f.gust == null ? f.wind : f.gust), text: v => U.wind(v), say: (v, w) => U.wind(v) + (w ? ' peak gust ' + inWin(w) : ' gusts now'),
      legend: 'Wind gusts at mid-mountain: now, or the strongest over the time you pick. The arrow shows where the wind is blowing now.' },
    quality: { label: 'Snow quality', icon: 'quality', win: w => w ? 'In ' + SA.WINLBL[w].slice(5) : 'Now', value: f => nearest(f.s.type, Math.min(f.xn + f.win, f.s.n - 1)), text: v => QSHORT[v], say: v => TYPES[v].label + ', estimated',
      legend: 'Estimated snow surface at the end of the time you pick. Computed by Waddle from the forecast, not reported by the resort.' },
    score: { label: 'Ride score', icon: 'score', win: w => w ? 'Best morning, ' + SA.WINLBL[w].toLowerCase() : 'Now', value: f => {
      const st = Store.data; if (!f.win) return Snow.rideScore(f.s, f.xn, st.style, st.windSens);
      let b = null; for (let i = Math.ceil(f.xn); i <= Math.min(f.s.n - 1, f.xn + f.win); i++) if (Snow.localHour(f.s, (f.s.t0 + i * 3600) * 1000) === 10) { const v = Snow.rideScore(f.s, i, st.style, st.windSens); if (v != null && (b == null || v > b)) b = v; } return b; },
      text: v => v + '/100', say: v => 'ride score ' + v + ' out of 100', legend: 'How the estimated conditions suit your riding style, 0 to 100. It says nothing about open terrain, roads or avalanche danger.' },
  };
  SA.layer = () => LAYERS[Store.data.overlay] || LAYERS.snow;
  // { v, text, say } for the selected layer, or null when there is no value
  SA.reading = function (r) { const f = info(r); if (!f) return null; const L = SA.layer(), v = L.value(f); return v == null ? null : { v, f, text: L.text(v), say: L.say(v, f.win) }; };
  // directory filters: ski-area type and permanent status (closed areas hidden unless asked for)
  function passesDir(r) {
    const F = S.filters;
    if (r.status === 'proposed' || (r.status === 'closed' && !F.closed)) return false;
    return F.kinds.has(r.kind === 'backcountry' ? 'hill' : r.kind);
  }
  SA.passesDir = passesDir;
  function passes(r, f) {
    if (!passesDir(r)) return false;
    const F = S.filters, weather = F.minSnow > 0 || F.types.size > 0;
    if (F.adv && F.adv !== 'any') { const fl = SA.Adv.flag(r); if (F.adv === 'none' ? (fl || !f) : !fl) return false; }
    if (!weather) return true;
    if (!f) return false;
    if (F.minSnow > 0 && !((f.upcoming || 0) >= F.minSnow)) return false;
    if (F.types.size && !F.types.has(f.type)) return false;
    return true;
  }
  SA.passes = passes;

  /* Map colours follow the design tokens (docs/design-system.md). */
  const PAL = {
    light: { sea: '#b9dff5', land: '#e5ebf5', high: '#f4f7fc', contour: '#bccadf', shade: 0.05, coast: '#9ccbe8', border: 'rgba(72,88,128,.55)', state: 'rgba(72,88,128,.34)', river: '#a4d3ee', road: '#ffffff', roadEdge: '#ccd7e7',
      night: 'rgba(21,29,59,.08)', halo: 'rgba(240,245,252,.9)', lab: '#5a6785', labSoft: '#75829e', labWater: '#4b86a8', labCity: '#46526f', surf: '#ffffff', surfLine: '#c3cfe2', ink: '#151d3b', muted: '#5f6c87', mtn: '#4a66b0', cap: '#ffffff', caution: '#b86b00', critical: '#c93434', star: '#d9481f', none: '#93a0ba', season: '#ffffff' },
    dark: { sea: '#10264a', land: '#293659', high: '#35446c', contour: '#465578', shade: 0.06, coast: '#33507f', border: 'rgba(170,181,212,.5)', state: 'rgba(170,181,212,.27)', river: '#1d3a66', road: '#3f4e76', roadEdge: '#222d4c',
      night: 'rgba(5,8,24,.3)', halo: 'rgba(30,40,70,.85)', lab: '#aab5d4', labSoft: '#8c99bd', labWater: '#6f95c9', labCity: '#c3cce5', surf: '#171d40', surfLine: '#3c4a78', ink: '#f5f7ff', muted: '#aab5d4', mtn: '#7f97dc', cap: '#eaf7ff', caution: '#ffc45c', critical: '#ff6262', star: '#ff8d6f', none: '#6d7a9f', season: '#8f9cc4' },
  };
  const ICE = '#8edbff', NAVY = '#0e1330';
  // Stylized seasonal snow line (metres) by latitude and date. An illustration of the season, not snow data.
  function snowLine(latDeg, ms) {
    const d = new Date(ms), m = d.getUTCMonth() + d.getUTCDate() / 30, al = Math.abs(latDeg);
    const north = 0.5 + 0.5 * Math.cos(2 * Math.PI * (m - 0.5) / 12), s = latDeg >= 0 ? north : 1 - north;
    const summer = 5000 - 55 * al, winter = Math.max(0, 4500 - 100 * al);
    return Math.max(0, summer + (winter - summer) * s);
  }
  SA.snowLine = snowLine;

  /* ---------- Terrain ----------
     Elevation tiles (Mapzen Terrain Tiles on AWS Open Data, "terrarium" encoding: metres = R*256 + G + B/256 - 32768)
     become one soft land tone that lightens with height, a faint hillshade and vector contour lines. */
  const rgb = h => { const q = d3.rgb(h); return [q.r, q.g, q.b]; };
  const Terrain = SA.Terrain = {
    url: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
    cache: new Map(), ok: 0, failed: 0, maxZ: 11,
    variant: theme => theme + (Store.data.season ? 's' + new Date(S.now).getUTCMonth() : ''),
    peek(key) { const t = this.cache.get(key); return t && t.canvas ? t : null; },
    get(z, x, y, theme) {
      const key = this.variant(theme) + '/' + z + '/' + x + '/' + y; let t = this.cache.get(key);
      if (t) { t.used = performance.now(); return t; }
      t = { canvas: null, used: performance.now() }; this.cache.set(key, t);
      if (this.cache.size > 160) { const old = [...this.cache.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, 50); old.forEach(o => { if (o[1].img) o[1].img.src = ''; this.cache.delete(o[0]); }); }
      const img = t.img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = () => { t.img = null; if (!this.cache.has(key)) return; try { this.shade(t, img, z, x, y, theme); t.born = performance.now(); this.ok++; } catch (e) { this.failed++; } SA.App.render(); SA.App.credit(); };
      img.onerror = () => { t.img = null; this.failed++; t.retry = performance.now(); SA.App.credit(); };
      img.src = this.url(z, x, y);
      return t;
    },
    // stop downloads for tiles that left the view
    cancel(keep) { for (const [k, t] of this.cache) if (t.img && !keep.has(k)) { t.img.onload = t.img.onerror = null; t.img.src = ''; this.cache.delete(k); } },
    shade(t, img, z, tx, ty, theme) {
      const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
      const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0, N, N);
      const im = ctx.getImageData(0, 0, N, N), d = im.data, el = new Float32Array(N * N), pal = PAL[theme], lo = rgb(pal.land), hi = rgb(pal.high), sn = rgb(pal.season);
      const n = 1 << z, latOf = py => Math.atan(Math.sinh(Math.PI * (1 - 2 * (ty + py / N) / n))) * 180 / Math.PI;
      const res = 40075016.7 * Math.cos(latOf(128) * Math.PI / 180) / (N * n), zf = Math.max(1.6, res / 120) / res, season = Store.data.season;
      for (let i = 0, j = 0; i < N * N; i++, j += 4) el[i] = d[j] * 256 + d[j + 1] + d[j + 2] / 256 - 32768;
      const D = 2;   // slope over a few pixels: calmer relief. One-sided at the tile edge, so neighbouring tiles match.
      for (let py = 0; py < N; py++) {
        const line = season ? snowLine(latOf(py + 0.5), S.now) : 0, y0 = Math.max(0, py - D), y1 = Math.min(N - 1, py + D);
        for (let px = 0; px < N; px++) {
          const i = py * N + px, e = el[i], j = i * 4;
          if (e <= 0) { d[j + 3] = 0; continue; }                       // sea: let the map's water colour show
          const x0 = Math.max(0, px - D), x1 = Math.min(N - 1, px + D);
          const dx = (el[py * N + x1] - el[py * N + x0]) / (x1 - x0) * zf, dy = (el[y1 * N + px] - el[y0 * N + px]) / (y1 - y0) * zf;
          let h = Math.min(1, e / 3600); h = h * h * (3 - 2 * h);
          const k = 1 + pal.shade * Math.max(-1, Math.min(1, (dx + dy) * -0.9));
          let q = season ? Math.max(0, Math.min(0.75, (e - line) / 500)) : 0;
          for (let b = 0; b < 3; b++) { let v = (lo[b] + (hi[b] - lo[b]) * h) * k; if (q) v += (sn[b] - v) * q; d[j + b] = v > 255 ? 255 : v; }
          d[j + 3] = 255;
        }
      }
      ctx.putImageData(im, 0, 0); t.canvas = c;
      if (z >= 8) t.contours = this.contours(el, z >= 11 ? 200 : z === 10 ? 300 : z === 9 ? 400 : 600);
    },
    // contour lines as one vector path in tile units (0 to 1), traced on a 64-step grid
    contours(el, step) {
      const G = 65, g = new Float32Array(G * G); let mn = 1e9, mx = -1e9;
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
        let t = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) t += el[Math.max(0, Math.min(255, y * 4 + a * 2)) * 256 + Math.max(0, Math.min(255, x * 4 + b * 2))];
        t /= 9; g[y * G + x] = t; if (t < mn) mn = t; if (t > mx) mx = t;
      }
      const p = new Path2D(), lv = d3.range(Math.max(step, Math.ceil(mn / step) * step), mx, step); if (!lv.length) return null;
      const edge = v => v <= 0.501 || v >= G - 0.501;
      for (const c of d3.contours().size([G, G]).thresholds(lv)(g)) for (const poly of c.coordinates) for (const ring of poly) {
        if (ring.length < 9 || ring.filter(v => !edge(v[0]) && !edge(v[1])).length < 6) continue; let pen = false;
        for (let i = 1; i < ring.length; i++) {
          const a = ring[i - 1], b = ring[i];
          if ((edge(a[0]) || edge(a[1])) && (edge(b[0]) || edge(b[1]))) { pen = false; continue; }   // the tile's own border is not a contour
          if (!pen) p.moveTo((a[0] - 0.5) / 64, (a[1] - 0.5) / 64); p.lineTo((b[0] - 0.5) / 64, (b[1] - 0.5) / 64); pen = true;
        }
      }
      return p;
    },
  };

  const MI = SA.MapMountainIcon, BODY = new Path2D(MI.body), CAP = new Path2D(MI.cap);
  const FONT = { val: '700 14px Nunito Sans, system-ui, sans-serif', name: '700 12px Nunito Sans, system-ui, sans-serif', count: '700 14px Nunito Sans, system-ui, sans-serif', plus: '700 11px Nunito Sans, system-ui, sans-serif',
    country: '600 13px Fredoka, system-ui, sans-serif', state: '600 12px Fredoka, system-ui, sans-serif', city: '600 11.5px Nunito Sans, system-ui, sans-serif', range: 'italic 600 12px Nunito Sans, system-ui, sans-serif', water: 'italic 600 12px Nunito Sans, system-ui, sans-serif' };
  const STEP = 0.25;            // the layout is recomputed at quarter steps of log2(zoom)
  const L2 = 5.5, L3 = 24;      // zoom (world width in thousands of px) where regional and local markers start

  const M = SA.Map = {
    canvas: null, ctx: null, W: 0, H: 0, dpr: 1, proj: null, tf: d3.zoomIdentity, zoom: null,
    world: {}, paths: {}, hits: [], anim: 0, dataV: 0, textW: new Map(), layouts: new Map(), lay: null, focusId: null, moving: false,
    async init() {
      this.canvas = document.getElementById('map');
      this.ctx = this.canvas.getContext('2d');
      this.zoom = d3.zoom().scaleExtent([1, 2400])
        .on('start', () => { this.moving = true; })
        .on('zoom', e => { this.tf = e.transform; if (e.sourceEvent) this.touched = true; this.needDetail(); SA.App.render(); SA.App.loadView && SA.App.loadView(); })
        .on('end', () => { this.moving = false; this.saveView(); SA.App.render(); clearTimeout(this.settleT); this.settleT = setTimeout(() => SA.App.mapSettled && SA.App.mapSettled(), 250); });
      d3.select(this.canvas).call(this.zoom).on('dblclick.zoom', null);
      this.canvas.addEventListener('click', e => this.click(e));
      this.canvas.addEventListener('mousemove', e => { this.canvas.style.cursor = this.hitAt(e) ? 'pointer' : 'grab'; });
      new ResizeObserver(() => this.resize()).observe(this.canvas);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { this.textW.clear(); this.invalidate(); SA.App.render(); });
      this.resize();
      try {
        const topo = await SA.asset('countries-110m');
        this.world.land = topojson.feature(topo, topo.objects.land);
        this.world.borders = topojson.mesh(topo, topo.objects.countries, (a, b) => a !== b);
        const NAME = { 'United States of America': 'United States' };
        this.world.names = topojson.feature(topo, topo.objects.countries).features.map(f => { let g = f; if (f.geometry.type === 'MultiPolygon') { const big = f.geometry.coordinates.map(c => ({ type: 'Polygon', coordinates: c })).sort((a, b) => d3.geoArea(b) - d3.geoArea(a))[0]; g = big; } return { n: NAME[f.properties.name] || f.properties.name, c: d3.geoCentroid(g), a: d3.geoArea(f) }; }).filter(o => o.n !== 'Antarctica').sort((a, b) => b.a - a.a).slice(0, 110);
        this.build();
      } catch (e) { /* map outline unavailable; markers still work */ }
      SA.App.render();
    },
    // finer map files, each fetched once and only when the zoom needs it
    needDetail() {
      const zu = this.zu(), want = (key, min, fn) => { if (zu < min || (this.asked = this.asked || {})[key]) return; this.asked[key] = 1; SA.asset(key).then(j => { fn(j); this.build(); this.invalidate(); SA.App.render(); }).catch(() => { setTimeout(() => { this.asked[key] = 0; }, 20e3); }); };
      want('countries-50m', 4, topo => { this.world.land50 = topojson.feature(topo, topo.objects.land); this.world.borders50 = topojson.mesh(topo, topo.objects.countries, (a, b) => a !== b); });
      want('features-50m', 3, ft => {
        this.world.states = topojson.mesh(ft.topo, ft.topo.objects.states, (a, b) => a !== b && a.properties.c === b.properties.c);
        this.world.lakes = topojson.feature(ft.lakes, ft.lakes.objects.lakes); this.world.rivers = topojson.feature(ft.topo, ft.topo.objects.rivers); this.world.stateNames = ft.labels;
      });
      want('context', 5, j => { this.world.ctx = j; });
    },
    // Resizing keeps the same place and scale on screen (rotation, desktop window changes).
    resize() {
      const c = this.canvas, W = c.clientWidth, H = c.clientHeight;
      if (!W || !H || (W === this.W && H === this.H)) return;
      const view = this.proj ? this.view() : null;
      this.W = W; this.H = H; this.dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(W * this.dpr); c.height = Math.round(H * this.dpr);
      // Web Mercator, so elevation tiles line up: at k = 1 the world is W pixels wide and W pixels tall
      this.proj = d3.geoMercator().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
      this.wy0 = H / 2 - W / 2; this.kMin = Math.max(1, H / (W * 0.72));
      this.zoom.scaleExtent([this.kMin, 2.4e6 / W]).extent([[0, 0], [W, H]]).translateExtent([[0, this.wy0 + W * 0.1], [W, this.wy0 + W * 0.82]]);
      this.locate(); this.build(); this.layouts.clear(); this.lay = null;
      const v = view || { lon: -100, lat: 42, zu: 2 }; this.jump(v.lon, v.lat, v.zu);
      if (this.waiting) { const f = this.waiting; this.waiting = null; f(); }
    },
    locate() { if (this.proj) SA.RESORTS.forEach(r => { r._p = this.proj([r.lon, r.lat]); }); },
    view() { const p = this.proj.invert([(this.W / 2 - this.tf.x) / this.tf.k, (this.H / 2 - this.tf.y) / this.tf.k]); return { lon: +p[0].toFixed(4), lat: +p[1].toFixed(4), zu: +this.zu().toFixed(3) }; },
    saveView() { if (this.ready && !this.quiet) Store.set('mapView', this.view()); },
    kOf(zu) { return Math.max(this.kMin, Math.min(2.4e6 / this.W, zu * 1000 / this.W)); },
    tfFor(lon, lat, k, cx, cy) { const p = this.proj([lon, lat]); return d3.zoomIdentity.translate(cx == null ? this.W / 2 : cx, cy == null ? this.H / 2 : cy).scale(k).translate(-p[0], -p[1]); },
    jump(lon, lat, zu) { d3.select(this.canvas).interrupt().call(this.zoom.transform, this.tfFor(lon, lat, this.kOf(zu))); },
    go(t, ms) { d3.select(this.canvas).interrupt().transition().duration(reduced() ? 0 : ms || 600).call(this.zoom.transform, t); },
    flyTo(lon, lat, k) { this.go(this.tfFor(lon, lat, k)); },
    // free area of the map, clear of the search bar, controls and the bottom sheet
    safe() { const land = this.H < 420, sh = document.getElementById('preview'), up = S.sel && this.W < 900 ? Math.min(sh.offsetHeight, this.H * 0.6) : 0; if (land) return { l: Math.min(440, this.W * 0.5), r: 60, t: 28, b: 66 }; return { l: 48, r: 66, t: 130, b: Math.max(66, up + 60) }; },
    /* Fit a set of resorts (or a [w,s,e,n] box) into the free area. */
    fit(list, opt = {}) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const add = p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); };
      if (typeof list[0] === 'number') { add(this.proj([list[0], list[1]])); add(this.proj([list[2], list[3]])); } else list.forEach(r => add(r._p));
      const s = this.safe(), w = Math.max(60, this.W - s.l - s.r), h = Math.max(60, this.H - s.t - s.b);
      const k = Math.max(this.kMin, Math.min(this.kOf(opt.max || 260), w / Math.max(1e-6, x1 - x0), h / Math.max(1e-6, y1 - y0)), opt.min ? Math.min(2.4e6 / this.W, opt.min) : 0);
      const t = d3.zoomIdentity.translate(s.l + w / 2, s.t + h / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
      if (opt.now) d3.select(this.canvas).interrupt().call(this.zoom.transform, t); else this.go(t);
    },
    world0() { this.go(d3.zoomIdentity.translate(this.W / 2, this.H / 2).scale(this.kMin).translate(-this.proj([10, 30])[0], -this.proj([10, 30])[1])); },
    // bring a resort into the free area without changing the zoom, only when it is hidden
    reveal(r) { const [x, y] = this.screen(r), s = this.safe(), nx = Math.max(s.l, Math.min(this.W - s.r, x)), ny = Math.max(s.t, Math.min(this.H - s.b, y)); if (Math.abs(nx - x) + Math.abs(ny - y) > 1) this.go(d3.zoomIdentity.translate(this.tf.x + nx - x, this.tf.y + ny - y).scale(this.tf.k), 300); },
    build() {
      if (!this.proj) return;
      const gp = d3.geoPath(this.proj), w = this.world, P = s => new Path2D(s || ''), was = this.paths, keep = was.W === this.W && was.H === this.H ? was : {};
      const mk = (k, src) => { if (src && !(keep[k] && keep['_' + k] === src)) { keep[k] = P(gp(src)); keep['_' + k] = src; } };
      keep.W = this.W; keep.H = this.H;
      for (const k of ['land', 'borders', 'land50', 'borders50', 'states', 'lakes', 'rivers']) mk(k, w[k]);
      if (w.ctx && !keep.cells) {   // lakes and highways, bucketed into 10-degree cells so only visible ones are drawn
        const cells = new Map(), cell = (lon, lat) => { const x = Math.floor(lon / 10), y = Math.floor(lat / 10), k = x + ',' + y; if (!cells.has(k)) { const a = this.proj([x * 10 - 3, Math.min(84, y * 10 + 13)]), b = this.proj([x * 10 + 13, Math.max(-84, y * 10 - 3)]); cells.set(k, { a, b, lakes: new Path2D(), major: new Path2D(), minor: new Path2D() }); } return cells.get(k); };
        for (const [, , rings] of w.ctx.lakes) { const p = cell(rings[0][0][0], rings[0][0][1]).lakes; for (const r of rings) { r.forEach((q, i) => { const s = this.proj(q); i ? p.lineTo(s[0], s[1]) : p.moveTo(s[0], s[1]); }); p.closePath(); } }
        for (const [rank, f] of w.ctx.roads) { const c = cell(f[0], f[1]), p = rank <= 4 ? c.major : c.minor; for (let i = 0; i < f.length; i += 2) { const s = this.proj([f[i], f[i + 1]]); i ? p.lineTo(s[0], s[1]) : p.moveTo(s[0], s[1]); } }
        keep.cells = [...cells.values()];
      }
      this.paths = keep;
    },
    zu() { return this.tf.k * this.W / 1000; },   // zoom in screen-independent units: world width in thousands of pixels
    screen(r) { return [r._p[0] * this.tf.k + this.tf.x, r._p[1] * this.tf.k + this.tf.y]; },
    hitAt(e) {
      const b = this.canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, bd = 1e9;
      for (const h of this.hits) { const dx = Math.max(0, Math.abs(h.x - x) - Math.max(22, h.w / 2)), dy = Math.max(0, Math.abs(h.y - y) - Math.max(22, h.h / 2)); if (dx || dy) continue; const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } }
      return best;
    },
    click(e) { const h = this.hitAt(e); if (!h) { if (S.sel) SA.App.preview(null); return; } this.open(h.node); },
    open(nd) {
      if (nd.kind === 'cluster') { this.fit(nd.members, { max: 420, min: this.tf.k * 1.7 }); return; }
      SA.haptic(8); SA.App.preview(nd.r.id, nd.members.slice(1));
    },

    /* ---------- drawing ---------- */
    terrain(ctx, theme) {
      const { W, H, tf, dpr } = this, world = tf.k * W, px = v => Math.round(v * dpr) / dpr;   // whole device pixels: no hairline between tiles
      const z = Math.max(2, Math.min(Terrain.maxZ, Math.round(Math.log2(world / 256) + 0.1))), n = 1 << z, size = world / n, ox = tf.x, oy = tf.y + tf.k * this.wy0, V = Terrain.variant(theme) + '/';
      const x0 = Math.max(0, Math.floor(-ox / size)), x1 = Math.min(n - 1, Math.floor((W - ox) / size)), y0 = Math.max(0, Math.floor(-oy / size)), y1 = Math.min(n - 1, Math.floor((H - oy) / size)), keep = new Set(), now = performance.now(), lines = [];
      ctx.imageSmoothingEnabled = true;
      const blit = (c, sx, sy, sw, a, b, a2, b2) => ctx.drawImage(c, sx, sy, sw, sw, a, b, a2 - a, b2 - b);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const a = px(ox + x * size), b = px(oy + y * size), a2 = px(ox + (x + 1) * size), b2 = px(oy + (y + 1) * size), key = V + z + '/' + x + '/' + y;
        keep.add(key); const t = this.moving && !Terrain.cache.has(key) && this.fast ? null : Terrain.get(z, x, y, theme);
        const age = t && t.canvas ? (reduced() ? 1 : Math.min(1, (now - t.born) / 180)) : 0;
        if (age < 1) {   // under a tile that is loading or fading in: a coarser copy, else finer ones, so zooming never flashes
          let done = false;
          for (let up = 1; up <= 5 && z - up >= 2 && !done; up++) { const p = Terrain.peek(V + (z - up) + '/' + (x >> up) + '/' + (y >> up)); if (p) { const f = 1 << up, sub = 256 / f; blit(p.canvas, (x % f) * sub, (y % f) * sub, sub, a, b, a2, b2); done = true; } }
          if (!done) for (let q = 0; q < 4; q++) { const p = Terrain.peek(V + (z + 1) + '/' + (x * 2 + (q & 1)) + '/' + (y * 2 + (q >> 1))); if (p) { const mx = px(ox + (x + 0.5) * size), my = px(oy + (y + 0.5) * size); blit(p.canvas, 0, 0, 256, q & 1 ? mx : a, q >> 1 ? my : b, q & 1 ? a2 : mx, q >> 1 ? b2 : my); } }
          if (age > 0) this.busy = true;
        }
        if (age) { ctx.globalAlpha = age; blit(t.canvas, 0, 0, 256, a, b, a2, b2); ctx.globalAlpha = 1; if (t.contours) lines.push([t.contours, a, b, a2 - a, age]); }
      }
      if (!this.moving) Terrain.cancel(keep);
      return lines;
    },
    nightShade(ctx, col) {
      const d = new Date(S.now), start = Date.UTC(d.getUTCFullYear(), 0, 0);
      const doy = (S.now - start) / 864e5, decl = -23.44 * Math.cos(2 * Math.PI / 365 * (doy + 10));
      const sunLon = -15 * (d.getUTCHours() + d.getUTCMinutes() / 60 - 12);
      ctx.beginPath(); d3.geoPath(this.proj, ctx)(d3.geoCircle().center([sunLon + 180, -decl]).radius(90)());
      ctx.fillStyle = col; ctx.fill();
    },
    draw(time) {
      const ctx = this.ctx, { W, H, dpr, tf } = this, k = tf.k, P = this.paths, theme = SA.isDark() ? 'dark' : 'light', pal = PAL[theme], zu = this.zu();
      if (!W) return;
      this.busy = false;
      const world = () => { ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tf.x, dpr * tf.y); }, screen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      screen(); ctx.fillStyle = pal.sea; ctx.fillRect(0, 0, W, H);
      const land = (zu >= 4 && P.land50) || P.land, borders = (zu >= 4 && P.borders50) || P.borders; ctx.lineJoin = ctx.lineCap = 'round';
      if (land) { world(); ctx.fillStyle = pal.land; ctx.fill(land); }
      screen(); const lines = this.terrain(ctx, theme);
      if (lines.length) { ctx.strokeStyle = pal.contour; for (const [p, x, y, s, al] of lines) { ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * x, dpr * y); ctx.globalAlpha = al * Math.min(0.8, (zu - 40) / 60 + 0.35); ctx.lineWidth = 0.9 / s; ctx.stroke(p); } ctx.globalAlpha = 1; }
      world();
      if (P.rivers && zu >= 6 && zu < 80) { ctx.strokeStyle = pal.river; ctx.lineWidth = 1 / k; ctx.stroke(P.rivers); }
      const cells = P.cells && zu >= 8 ? P.cells.filter(c => c.b[0] * k + tf.x > 0 && c.a[0] * k + tf.x < W && c.b[1] * k + tf.y > 0 && c.a[1] * k + tf.y < H) : null;
      ctx.fillStyle = pal.sea; if (cells) cells.forEach(c => ctx.fill(c.lakes)); else if (P.lakes) ctx.fill(P.lakes);
      if (cells && zu >= 14) for (const [key, min, w] of [['minor', 45, 1.4], ['major', 14, zu > 60 ? 2.4 : 1.5]]) { if (zu < min) continue; ctx.strokeStyle = pal.roadEdge; ctx.lineWidth = (w + 1.6) / k; cells.forEach(c => ctx.stroke(c[key])); ctx.strokeStyle = pal.road; ctx.lineWidth = w / k; cells.forEach(c => ctx.stroke(c[key])); }
      if (land && zu < 30) { ctx.strokeStyle = pal.coast; ctx.lineWidth = 1 / k; ctx.stroke(land); }
      if (P.states && zu >= 3.5) { ctx.strokeStyle = pal.state; ctx.lineWidth = 1 / k; ctx.setLineDash([3 / k, 4 / k]); ctx.stroke(P.states); ctx.setLineDash([]); }
      if (borders) { ctx.strokeStyle = pal.border; ctx.lineWidth = 1.1 / k; ctx.stroke(borders); }
      if (Store.data.night) this.nightShade(ctx, pal.night);
      screen();
      this.pistes(ctx, Object.assign({ halo: pal.halo }, pal));
      this.markers(ctx, pal);
      if (this.busy || this.anim) SA.App.render();
    },

    /* ---------- progressive markers ----------
       layout(q) places everything for zoom step q in map coordinates, so panning never changes it. Boxes are tested
       at the smallest scale of the step; zooming in only spreads them further apart. That is what guarantees that
       markers never overlap once the map has settled. */
    invalidate() { this.dataV++; },
    measure(font, t) { const k = font + t; let w = this.textW.get(k); if (w == null) { this.ctx.font = font; w = this.ctx.measureText(t).width; if (this.textW.size > 9000) this.textW.clear(); this.textW.set(k, w); } return w; },
    layout(q) {
      const st = Store.data, F = S.filters, sig = [q, this.dataV, st.overlay, SA.mapWin(), st.units, st.style, st.windSens, S.sel, st.favorites.join(), F.minSnow, [...F.types].join(), F.adv, [...F.kinds].join(), F.closed, S.now].join('|');
      const hit = this.layouts.get(sig); if (hit) return hit;
      const K = Math.pow(2, q), zu = K * this.W / 1000, level = zu < L2 ? 1 : zu < L3 ? 2 : 3, favs = new Set(st.favorites), T0 = performance.now();
      // 1. who is on the map, in priority order: selected, favorites, advisories, resorts with a value, then size
      const items = []; let withData = 0;
      for (const r of SA.RESORTS) {
        const f = info(r); if (r.id !== S.sel && !passes(r, f)) continue;
        const rd = f ? SA.reading(r) : null, fl = SA.Adv.flag(r), warn = fl && (SA.Adv.rank(fl) >= 3 || (!fl.predicted && SA.Adv.rank(fl) >= 2)) ? fl : null; if (rd) withData++;
        items.push({ r, rd, warn, fav: favs.has(r.id), sel: r.id === S.sel, pr: (r.id === S.sel ? 1e9 : 0) + (favs.has(r.id) ? 1e8 : 0) + (warn ? 1e7 : 0) + (rd ? 1e6 : 0) + (r.size || 0) });
      }
      items.sort((a, b) => b.pr - a.pr);
      // 2. a spatial hash of occupied boxes
      const C = 96, grid = new Map(), each = (b, fn) => { for (let x = Math.floor(b[0] / C); x <= Math.floor(b[2] / C); x++) for (let y = Math.floor(b[1] / C); y <= Math.floor(b[3] / C); y++) if (fn(x * 65536 + y) === true) return true; return false; };
      const put = (b, nd) => { const o = { b, nd }; each(b, k => { let g = grid.get(k); if (!g) grid.set(k, g = []); g.push(o); }); };
      const clash = b => { let near = null, bd = 1e18; const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; each(b, k => { for (const o of grid.get(k) || []) if (b[0] < o.b[2] && b[2] > o.b[0] && b[1] < o.b[3] && b[3] > o.b[1]) { const d = o.nd ? (o.nd.X - cx) ** 2 + (o.nd.Y - cy) ** 2 : 1e17; if (d < bd) { bd = d; near = o; } } }); return near; };
      const box = (x, y, w, h) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2], nodes = [], host = new Map();
      const GAP = 6, name = nd => {
        let t = nd.r.name; if (t.length > 26) t = t.slice(0, 25).trim() + '…';
        const dy = Math.max(nd.h, nd.bh) / 2 + GAP / 2 + 8, b = box(nd.X, nd.Y + dy, this.measure(FONT.name, t) + 6, 14.5); nd.named = true;
        if (!clash(b) || nd.it.sel) { nd.lab = { t, dy: dy - 3 }; put(b); }
      };
      for (const it of items) {
        const X = it.r._p[0] * K, Y = it.r._p[1] * K; let kind = 'icon', w = 30, h = 30, text = '';
        if ((level === 3 || it.sel) && it.rd) { kind = 'pill'; text = it.rd.text; h = 34; w = 38 + this.measure(FONT.val, text) + (it.fav ? 15 : 0) + (it.warn ? 17 : 0) + (st.overlay === 'wind' ? 16 : 0); }
        const min = level === 1 ? 50 : 40;   // room for the circle this marker may turn into
        let bw = Math.max(w, min), bh = Math.max(h, min), o = clash(box(X, Y, bw + GAP, bh + GAP));
        if (o && kind === 'pill' && !it.sel) { kind = 'icon'; w = h = 30; bw = bh = level === 3 ? 36 : min; o = clash(box(X, Y, bw + GAP, bh + GAP)); }
        if (o && !o.nd && !it.sel) { let k = null, bd = 1e18; for (const m of nodes) { const d = (m.X - X) ** 2 + (m.Y - Y) ** 2; if (d < bd) { bd = d; k = m; } } o = { nd: k }; }   // it met a reserved name: join the nearest marker
        if (o && o.nd && !it.sel) { o.nd.members.push(it.r); o.nd.more++; if (it.warn) o.nd.warns = true; host.set(it.r.id, o.nd); continue; }
        const nd = { r: it.r, it, X, Y, bh, x: X / K, y: Y / K, kind, w, h, text, more: 0, members: [it.r], level };
        nodes.push(nd); host.set(it.r.id, nd); put(box(X, Y, bw + GAP, bh + GAP), nd);
        if (it.sel || (it.fav && level === 3)) name(nd);          // these keep their name: reserve it before lower-priority markers arrive
      }
      // 3. crowded spots become count circles; selected and favorite resorts always keep their own marker
      for (const nd of nodes) if (nd.more && !nd.it.sel && !(nd.it.fav && level === 3) && (level < 3 || nd.more > 3 || nd.kind === 'icon')) { nd.kind = 'cluster'; const n = nd.members.length; nd.w = nd.h = level === 1 ? Math.min(48, 30 + Math.log2(n) * 2.6) : Math.min(38, 30 + Math.log2(n) * 1.4); nd.favs = nd.members.some(r => favs.has(r.id)); }
      // 4. resort names where there is room, then geographic names, which always yield
      const labels = [], put2 = (list, o, x, y, w, h) => { const b = box(x, y, w, h); if (clash(b)) return false; put(b); o.x = x / K; o.y = y / K; list.push(o); return true; };
      for (const nd of nodes) {
        if (nd.kind === 'cluster' || !(nd.it.sel || (level === 2 && nd.it.fav) || (level === 3 && (nd.kind === 'pill' || zu > 60)))) continue;
        if (!nd.named) name(nd);
      }
      const geo = [], G = (t, lon, lat, font, col, dot, up) => { const p = this.proj([lon, lat]); if (!p || !isFinite(p[0])) return; const s = up ? t.toUpperCase() : t; const w = this.measure(font, s) + (up ? s.length * 0.8 : 0); put2(geo, { t: s, font, col, dot, up }, p[0] * K, p[1] * K, w + 14, 20); }, w = this.world;
      if (zu < 14 && w.names) for (const c of w.names.slice(0, zu < 3 ? 26 : 110)) G(c.n, c.c[0], c.c[1], FONT.country, 'lab');
      if (w.ctx) { if (zu < 12) for (const [n, x, y] of w.ctx.water) G(n, x, y, FONT.water, 'labWater'); }
      if (zu >= 4 && zu < 90 && w.stateNames) for (const s of w.stateNames) G(s[0], s[1], s[2], FONT.state, 'labSoft');
      if (w.ctx) {
        if (zu >= 9 && zu < 300) for (const [n, x, y, rk] of w.ctx.ranges) if (rk <= (zu < 20 ? 3 : zu < 40 ? 5 : 9)) G(n, x, y, FONT.range, 'labSoft');
        if (zu >= 60) for (const [n, , rings] of w.ctx.lakes) if (n && rings[0]) { const c = d3.polygonCentroid(rings[0]); G(n, c[0], c[1], FONT.water, 'labWater'); }
        if (zu >= 9) for (const [n, x, y, rk] of w.ctx.cities) { if (rk > (zu < 16 ? 2 : zu < 30 ? 4 : zu < 60 ? 6 : zu < 120 ? 7 : 10)) break; G(n, x, y, FONT.city, 'labCity', true); }
      }
      const L = { sig, q, level, nodes, geo, host, count: items.length, withData, ms: performance.now() - T0 };
      this.layouts.set(sig, L); if (this.layouts.size > 14) this.layouts.delete(this.layouts.keys().next().value);
      return L;
    },
    current() {
      const lg = Math.log2(this.tf.k); let q = Math.floor(lg / STEP + 1e-6) * STEP;
      // hysteresis: while the map moves, keep the present step until the zoom is clearly past it; a settled map is always exact
      if (this.lay && this.moving && lg > this.lay.q - 0.06 && lg < this.lay.q + STEP + 0.06) q = this.lay.q;
      const L = this.layout(q);
      if (L !== this.lay) {
        const old = this.lay, now = performance.now();
        if (old && !reduced()) { for (const nd of L.nodes) { const h = old.host.get(nd.r.id); nd.from = h && (h.r !== nd.r) ? [h.x, h.y] : null; nd.fresh = !h || h.r !== nd.r || h.kind !== nd.kind; } L.t0 = now; } else L.t0 = -1e9;
        this.lay = L;
      }
      return L;
    },
    mountain(ctx, x, y, s, pal, faint) {
      ctx.save(); ctx.translate(x - s / 2, y - s * 0.53); ctx.scale(s / 24, s / 24);
      ctx.fillStyle = ctx.strokeStyle = faint ? pal.none : pal.mtn; ctx.lineWidth = 1.75; ctx.lineJoin = 'round'; ctx.fill(BODY); ctx.stroke(BODY); ctx.fillStyle = pal.cap; ctx.fill(CAP); ctx.restore();
    },
    starAt(ctx, x, y, r, col, halo) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.48 : r; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.lineJoin = 'round'; if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = 4; ctx.stroke(); } ctx.fillStyle = ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.fill(); ctx.stroke(); },
    warnAt(ctx, x, y, col, ink) { ctx.beginPath(); ctx.moveTo(x, y - 5.5); ctx.lineTo(x + 6, y + 4.5); ctx.lineTo(x - 6, y + 4.5); ctx.closePath(); ctx.lineJoin = 'round'; ctx.fillStyle = ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.fill(); ctx.stroke(); ctx.fillStyle = ink; ctx.fillRect(x - 0.8, y - 2.6, 1.6, 4); ctx.fillRect(x - 0.8, y + 2.4, 1.6, 1.6); },
    markers(ctx, pal) {
      const L = this.current(), { k, x: tx, y: ty } = this.tf, { W, H } = this, p = Math.min(1, (performance.now() - L.t0) / 220), e = 1 - Math.pow(1 - p, 3); this.anim = p < 1 ? 1 : 0;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const g of L.geo) {
        const x = g.x * k + tx, y = g.y * k + ty; if (x < -90 || y < -20 || x > W + 90 || y > H + 20) continue;
        ctx.font = g.font; ctx.letterSpacing = '0px'; ctx.strokeStyle = pal.halo; ctx.lineWidth = 3; ctx.fillStyle = pal[g.col];
        const dx = g.dot ? 5 : 0; ctx.strokeText(g.t, x + dx, y); ctx.fillText(g.t, x + dx, y);
        if (g.dot) { ctx.beginPath(); ctx.arc(x - this.measure(g.font, g.t) / 2 - 1, y, 2, 0, 7); ctx.fill(); }
      }
      this.hits = [];
      for (let i = L.nodes.length - 1; i >= 0; i--) {
        const nd = L.nodes[i]; let ux = nd.x, uy = nd.y; if (p < 1 && nd.from) { ux = nd.from[0] + (nd.x - nd.from[0]) * e; uy = nd.from[1] + (nd.y - nd.from[1]) * e; }
        const x = ux * k + tx, y = uy * k + ty; if (x < -70 || y < -40 || x > W + 70 || y > H + 40) continue;
        ctx.globalAlpha = p < 1 && nd.fresh ? e : 1;
        this.node(ctx, nd, x, y, pal); ctx.globalAlpha = 1;
        this.hits.push({ x, y, w: nd.w, h: nd.h, node: nd });
      }
    },
    node(ctx, nd, x, y, pal) {
      const { it } = nd, sel = it.sel, focus = this.focusId === nd.r.id;
      const ring = (w, h) => { ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); };
      if (focus) { ring(nd.w + 10, nd.h + 10); ctx.strokeStyle = ICE; ctx.lineWidth = 3; ctx.stroke(); }
      if (nd.kind === 'cluster') {
        ring(nd.w, nd.h); ctx.fillStyle = pal.surf; ctx.fill(); ctx.strokeStyle = pal.surfLine; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.font = FONT.count; ctx.fillStyle = pal.ink; ctx.fillText(nd.members.length, x, y + 0.5);
        if (nd.favs) this.starAt(ctx, x + nd.w * 0.34, y - nd.h * 0.34, 4.5, pal.star, pal.surf);
        return;
      }
      if (nd.kind === 'icon') {
        if (sel) { ring(38, 38); ctx.fillStyle = ICE; ctx.fill(); }
        ctx.save(); ctx.translate(x - 13, y - 13.8); ctx.scale(26 / 24, 26 / 24); ctx.strokeStyle = pal.surf; ctx.lineWidth = 5; ctx.stroke(BODY); ctx.restore();
        this.mountain(ctx, x, y, 26, pal, !it.rd);
        if (it.fav) this.starAt(ctx, x + (nd.more ? -9 : 9), y - 8, 4.8, pal.star, pal.surf); else if (it.warn) this.warnAt(ctx, x + 9, y + 6, pal[it.warn.severity === 'critical' ? 'critical' : 'caution'], NAVY);
      } else {
        const w = nd.w, h = nd.h; ring(w, h); ctx.fillStyle = sel ? ICE : pal.surf; ctx.fill(); ctx.strokeStyle = sel ? '#ffffff' : pal.surfLine; ctx.lineWidth = sel ? 2 : 1.2; ctx.stroke();
        let cx = x - w / 2 + 19; this.mountain(ctx, cx, y, 20, sel ? { mtn: '#24407f', cap: '#ffffff' } : pal); cx += 13;
        ctx.textAlign = 'left'; ctx.font = FONT.val; ctx.fillStyle = sel ? NAVY : pal.ink; ctx.fillText(nd.text, cx, y + 0.5); cx += this.measure(FONT.val, nd.text) + 3; ctx.textAlign = 'center';
        if (Store.data.overlay === 'wind' && it.rd) { this.arrow(ctx, cx + 7, y, it.rd.f.wdir, sel ? NAVY : pal.muted); cx += 16; }
        if (it.fav) { this.starAt(ctx, cx + 6, y - 0.5, 5, sel ? '#a8330f' : pal.star); cx += 15; }
        if (it.warn) this.warnAt(ctx, cx + 7, y, sel ? '#8a4b00' : pal[it.warn.severity === 'critical' ? 'critical' : 'caution'], sel ? '#fff' : pal.surf);
      }
      if (nd.more) { const t = '+' + nd.more, w = this.measure(FONT.plus, t) + 8, bx = x + nd.w / 2 - 4, by = y - nd.h / 2 + 1; ctx.beginPath(); ctx.roundRect(bx - w / 2, by - 7.5, w, 15, 7.5); ctx.fillStyle = pal.muted; ctx.fill(); ctx.font = FONT.plus; ctx.fillStyle = pal.surf; ctx.fillText(t, bx, by + 0.5); }
      if (nd.lab) { ctx.font = FONT.name; ctx.strokeStyle = pal.halo; ctx.lineWidth = 3.5; ctx.strokeText(nd.lab.t, x, y + nd.lab.dy); ctx.fillStyle = pal.ink; ctx.fillText(nd.lab.t, x, y + nd.lab.dy); }
    },
    arrow(ctx, x, y, from, col) { if (from == null) return; ctx.save(); ctx.translate(x, y); ctx.rotate((from + 180) * Math.PI / 180); ctx.strokeStyle = col; ctx.lineWidth = 1.9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, -5); ctx.moveTo(-3.5, -1.5); ctx.lineTo(0, -5); ctx.lineTo(3.5, -1.5); ctx.stroke(); ctx.restore(); },
    // spoken name of a marker
    sayNode(nd) {
      if (nd.kind === 'cluster') return nd.members.length + ' ski areas around ' + nd.r.name + '. Zoom in.';
      const rd = nd.it.rd; return nd.r.name + ', ' + (rd ? rd.say : 'no forecast loaded') + (nd.it.warn ? ', ' + SA.Adv.SEV[nd.it.warn.severity].label.toLowerCase() + ': ' + nd.it.warn.title : '') + (nd.it.fav ? ', favorite' : '') + (nd.more ? ', and ' + nd.more + ' more here' : '') + '. Open details.';
    },
    visible() { return this.hits.filter(h => h.x > 0 && h.y > 0 && h.x < this.W && h.y < this.H).sort((a, b) => a.y - b.y || a.x - b.x); },
    /* Local zoom: mapped runs (coloured by difficulty) and lifts, fetched per resort only at this scale. */
    pistes(ctx, pal) {
      const zu = this.zu(); if (zu < 420) return;
      const vis = [];
      for (const r of SA.RESORTS) {
        if (!(r.lifts || r.runs) || !SA.passesDir(r)) continue;
        const [x, y] = this.screen(r); if (x < -300 || y < -300 || x > this.W + 300 || y > this.H + 300) continue;
        vis.push(r); if (vis.length >= 14) break;
      }
      const DIFF = { novice: '#3fb27f', easy: '#3fb27f', intermediate: '#3d7bff', advanced: '#243267', expert: '#e5484d', freeride: '#f28c28', extreme: '#e5484d' };
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const line = pts => { ctx.beginPath(); pts.forEach((p, i) => { const q = this.proj(p), x = q[0] * this.tf.k + this.tf.x, y = q[1] * this.tf.k + this.tf.y; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); };
      for (const r of vis) {
        const g = SA.World.geometry(r); if (!g) continue;
        for (const [d, , pts] of g.runs) { line(pts); ctx.strokeStyle = pal.halo; ctx.lineWidth = 4.6; ctx.stroke(); ctx.strokeStyle = DIFF[d] || '#8b93b8'; ctx.lineWidth = 2.4; ctx.stroke(); }
        for (const [, , , pts] of g.lifts) { line(pts); ctx.strokeStyle = pal.halo; ctx.lineWidth = 3.6; ctx.stroke(); ctx.strokeStyle = '#243267'; ctx.lineWidth = 1.4; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]); }
      }
      ctx.restore();
    },
  };
})(window.SA);
