/* Core: units, storage, weather-provider abstraction, Open-Meteo provider,
   snow model (wet-bulb, snow-to-liquid ratio, surface classification, ride score). */
(function (SA) {
  'use strict';
  const HOUR = 3600e3;
  SA.HOUR = HOUR;

  /* ---------- Storage (per-browser; swap for Supabase later) ---------- */
  const KEY = 'driftline.v1';
  const defaults = {
    units: (navigator.language || '').toLowerCase() === 'en-us' ? 'imperial' : 'metric',
    favorites: [], compare: [], alerts: [], style: 'powder', windSens: 1, home: null,
    overlay: 'snow', mode: 'new',
    theme: 'auto', last: null, level: 'mid', mapWin: 72,
    advMin: 'advisory', advCats: { weather: true, road: true, avalanche: true }, advSeen: {},
    discScope: 'world', discCat: 'powder', discArea: '', discKm: 483, discPast: 24, discNext: 72, mapView: null, season: false, night: false, favSort: 'manual', cmpDiff: false, recent: [], cmpMode: 'absolute', cmpWeights: null, cmpPrefs: ['deep'], cmpSaved: [],
  };
  const Store = {
    data: Object.assign({}, defaults),
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) Object.assign(this.data, JSON.parse(raw));
      } catch (e) { /* storage unavailable: run with defaults */ }
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ } },
    set(k, v) { this.data[k] = v; this.save(); },
    toggle(list, id, max) {
      const a = this.data[list]; const i = a.indexOf(id);
      if (i >= 0) a.splice(i, 1); else { a.push(id); if (max && a.length > max) a.shift(); }
      this.save(); return i < 0;
    },
  };
  SA.Store = Store;

  /* ---------- Units (internal: °C, cm, mm, m, km/h, km) ---------- */
  const num = (v, d = 0) => v.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const U = {
    get imp() { return Store.data.units === 'imperial'; },
    temp(c) { return c == null ? '–' : Math.round(this.imp ? c * 9 / 5 + 32 : c) + '°'; },
    tempUnit() { return this.imp ? '°F' : '°C'; },
    snow(cm, d) {
      if (cm == null) return '–';
      const v = this.imp ? cm / 2.54 : cm;
      return num(v, d != null ? d : (v < 10 ? 1 : 0)) + (this.imp ? ' in' : ' cm');
    },
    snowVal(cm) { return this.imp ? cm / 2.54 : cm; },
    snowUnit() { return this.imp ? 'in' : 'cm'; },
    fromSnowInput(v) { return this.imp ? v * 2.54 : v; },
    elev(m) { return m == null ? '–' : num(Math.round(this.imp ? m * 3.28084 : m)) + (this.imp ? ' ft' : ' m'); },
    wind(k) { return k == null ? '–' : Math.round(this.imp ? k * 0.621371 : k) + (this.imp ? ' mph' : ' km/h'); },
    dist(km) { return km == null ? '–' : num(this.imp ? km * 0.621371 : km) + (this.imp ? ' mi' : ' km'); },
    vis(m) {
      if (m == null) return '–';
      if (this.imp) { const mi = m / 1609.344; return (mi >= 10 ? '10+' : num(mi, 1)) + ' mi'; }
      return m >= 16000 ? '16+ km' : m >= 1000 ? num(m / 1000, 1) + ' km' : Math.round(m / 10) * 10 + ' m';
    },
    compass(deg) {
      if (deg == null) return '–';
      return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
    },
  };
  SA.U = U;

  /* ---------- Small cache (IndexedDB, falls back to memory) ---------- */
  const Cache = {
    mem: new Map(), db: null,
    open() {
      return new Promise(res => {
        try {
          const rq = indexedDB.open('driftline', 1);
          rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
          rq.onsuccess = () => { this.db = rq.result; res(); };
          rq.onerror = () => res();
        } catch (e) { res(); }
      });
    },
    get(key, maxAge) {
      const m = this.mem.get(key);
      if (m && Date.now() - m.t < maxAge) return Promise.resolve(m.v);
      if (!this.db) return Promise.resolve(null);
      return new Promise(res => {
        try {
          const rq = this.db.transaction('kv').objectStore('kv').get(key);
          rq.onsuccess = () => { const r = rq.result; res(r && Date.now() - r.t < maxAge ? r.v : null); };
          rq.onerror = () => res(null);
        } catch (e) { res(null); }
      });
    },
    set(key, v) {
      const rec = { t: Date.now(), v };
      this.mem.set(key, rec);
      if (!this.db) return;
      try { this.db.transaction('kv', 'readwrite').objectStore('kv').put(rec, key); } catch (e) { /* ignore */ }
    },
  };
  SA.Cache = Cache;

  /* ---------- Weather provider abstraction ----------
     A provider implements:
       id, name, attribution, maxForecastDays, maxPastDays
       fetchHourly(points, {pastDays, forecastDays}) -> Promise<Series[]>   (same order as points)
       fetchDailySnow(point, {pastDays}) -> Promise<{day:number[] (unix s, local midnight), snow:(number|null)[] (cm)}>
     where point = {lat, lon, elevation} and a normalized Series is:
       { provider, lat, lon, elevation, fetchedAt (ms), utcOffset (s), t0 (unix s of hour 0), n,
         temp[°C], rh[%], precip[mm], rain[mm], snow[cm, provider value], depth[cm|null],
         code[WMO], cloud[%], vis[m], wind[km/h], wdir[°], gust[km/h], fl[m, freezing level], day[0|1] }
     Hour i covers the 60 minutes ending at t0 + i*3600. Missing values are null, never invented. */
  const Providers = {
    list: {}, active: null,
    register(p) { this.list[p.id] = p; if (!this.active) this.active = p; },
    use(id) { if (this.list[id]) this.active = this.list[id]; },
  };
  SA.Providers = Providers;

  const OM_HOURLY = ['temperature_2m', 'relative_humidity_2m', 'precipitation', 'rain', 'snowfall', 'snow_depth',
    'weather_code', 'cloud_cover', 'visibility', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m',
    'freezing_level_height', 'is_day'];

  function arr(a, n, f) {
    const out = new Array(n);
    for (let i = 0; i < n; i++) { const v = a ? a[i] : null; out[i] = v == null ? null : (f ? f(v) : v); }
    return out;
  }
  /* Network ledger: every external weather call is counted here (tests and the Data-use panel read it). */
  const Net = SA.Net = { requests: 0, locations: 0, units: 0, cacheHits: 0, deduped: 0, errors: 0, log: [],
    note(kind, n, units) { this.requests++; this.locations += n; this.units += units; this.log.push({ t: Date.now(), kind, n }); if (this.log.length > 200) this.log.shift(); } };
  async function getJSON(url, signal) {
    let resp;
    try { resp = await fetch(url, signal ? { signal } : undefined); }
    catch (e) { const err = new Error('network'); err.kind = 'network'; throw err; }
    let body = null;
    try { body = await resp.json(); } catch (e) { /* not JSON */ }
    if (!resp.ok || (body && body.error)) {
      Net.errors++;
      const err = new Error((body && body.reason) || ('HTTP ' + resp.status));
      err.kind = resp.status === 429 ? 'rate' : 'api'; throw err;
    }
    if (body == null) { const err = new Error('Empty response'); err.kind = 'api'; throw err; }
    return body;
  }

  Providers.register({
    id: 'open-meteo', name: 'Open-Meteo', maxForecastDays: 16, maxPastDays: 92,
    attribution: 'Weather data by Open-Meteo.com (CC BY 4.0), best-match blend of national weather models',
    base: 'https://api.open-meteo.com/v1/forecast',
    normalize(j, fetchedAt) {
      const h = j.hourly || {}; const time = h.time || []; const n = time.length;
      return {
        provider: 'open-meteo', lat: j.latitude, lon: j.longitude, elevation: j.elevation, fetchedAt,
        utcOffset: j.utc_offset_seconds || 0, t0: n ? time[0] : 0, n,
        temp: arr(h.temperature_2m, n), rh: arr(h.relative_humidity_2m, n),
        precip: arr(h.precipitation, n), rain: arr(h.rain, n), snow: arr(h.snowfall, n),
        depth: arr(h.snow_depth, n, v => v * 100), code: arr(h.weather_code, n), cloud: arr(h.cloud_cover, n),
        vis: arr(h.visibility, n), wind: arr(h.wind_speed_10m, n), wdir: arr(h.wind_direction_10m, n),
        gust: arr(h.wind_gusts_10m, n), fl: arr(h.freezing_level_height, n), day: arr(h.is_day, n),
      };
    },
    // Open-Meteo counts each location as a call, and a call with more than 10 variables or more than
    // 2 weeks of data as several. Waddle asks for 14 variables, so one location is about 1.4 units.
    units(n, days) { return n * Math.ceil(OM_HOURLY.length / 10 * 10) / 10 * Math.max(1, days / 14); },
    async fetchHourly(points, opt) {
      const elev = points.every(p => p.elevation != null);   // without our elevation, the provider's terrain height is used
      const q = 'latitude=' + points.map(p => p.lat.toFixed(4)).join(',') +
        '&longitude=' + points.map(p => p.lon.toFixed(4)).join(',') +
        (elev ? '&elevation=' + points.map(p => Math.round(p.elevation)).join(',') : '') +
        '&hourly=' + OM_HOURLY.join(',') +
        '&past_days=' + opt.pastDays + '&forecast_days=' + opt.forecastDays +
        '&timezone=auto&timeformat=unixtime&temperature_unit=celsius&wind_speed_unit=kmh&precipitation_unit=mm';
      Net.note('hourly', points.length, this.units(points.length, opt.pastDays + opt.forecastDays));
      const j = await getJSON(this.base + '?' + q, opt.signal);
      const list = Array.isArray(j) ? j : [j];
      if (list.length !== points.length) { const e = new Error('Unexpected response size'); e.kind = 'api'; throw e; }
      const now = Date.now();
      return list.map(x => this.normalize(x, now));
    },
    async fetchDailySnow(p, opt) {
      const q = 'latitude=' + p.lat.toFixed(4) + '&longitude=' + p.lon.toFixed(4) + (p.elevation != null ? '&elevation=' + Math.round(p.elevation) : '') +
        '&daily=snowfall_sum&past_days=' + opt.pastDays + '&forecast_days=1&timezone=auto&timeformat=unixtime';
      Net.note('daily', 1, 1);
      const j = await getJSON(this.base + '?' + q);
      const d = j.daily || {};
      return { day: d.time || [], snow: arr(d.snowfall_sum, (d.time || []).length), utcOffset: j.utc_offset_seconds || 0 };
    },
  });

  /* ---------- Snow model ---------- */
  /* Optional shared server (0.04, server/functions/forecast). Off until an address is configured, so the
     public app keeps calling Open-Meteo directly from each browser. */
  const API = (() => { try { return window.WADDLE_API_BASE || localStorage.getItem('waddle.api') || ''; } catch (e) { return ''; } })();
  if (API) {
    const om = Providers.list['open-meteo'];
    Providers.register({
      id: 'waddle-api', name: 'Waddle server (Open-Meteo data)', maxForecastDays: 16, maxPastDays: 92, attribution: om.attribution,
      async fetchHourly(points, opt) {
        const q = 'points=' + points.map(p => [p.lat.toFixed(4), p.lon.toFixed(4), p.elevation == null ? '' : Math.round(p.elevation)].join(',')).join(';') +
          '&past=' + opt.pastDays + '&days=' + opt.forecastDays;
        Net.note('server', points.length, 0);
        const j = await getJSON(API.replace(/\/$/, '') + '/forecast?' + q, opt.signal), list = Array.isArray(j) ? j : [j], now = Date.now();
        return list.map(x => { const s = om.normalize(x, x._waddle ? Date.parse(x._waddle.fetched_at) : now); s.cache = x._waddle && x._waddle.cache; return s; });
      },
      fetchDailySnow: (p, opt) => om.fetchDailySnow(p, opt),
    });
    Providers.use('waddle-api');
  }

  const TYPES = {
    dry:      { label: 'Light, dry powder', short: 'Dry powder', color: '#8be9ff' },
    deep:     { label: 'Deep powder', short: 'Deep powder', color: '#4d9bff' },
    heavy:    { label: 'Heavy powder', short: 'Heavy powder', color: '#8f7dff' },
    wet:      { label: 'Wet snow', short: 'Wet snow', color: '#3fd6b0' },
    packed:   { label: 'Packed powder', short: 'Packed', color: '#f3f6ff' },
    hardpack: { label: 'Hardpack', short: 'Hardpack', color: '#aab3d6' },
    icy:      { label: 'Icy or refrozen', short: 'Icy', color: '#e77bb4' },
    slush:    { label: 'Slush', short: 'Slush', color: '#ffb547' },
    mixed:    { label: 'Mixed precipitation', short: 'Mixed precip', color: '#ff6078' },
    none:     { label: 'No modeled snow cover', short: 'No snow', color: '#5a618f' },
  };
  const TYPE_ORDER = ['dry', 'deep', 'heavy', 'wet', 'packed', 'hardpack', 'icy', 'slush', 'mixed', 'none'];

  // Stull (2011) wet-bulb approximation from air temperature (°C) and relative humidity (%).
  function wetBulb(T, RH) {
    if (T == null || RH == null) return null;
    const r = Math.max(5, Math.min(99, RH));
    return T * Math.atan(0.151977 * Math.sqrt(r + 8.313659)) + Math.atan(T + r) - Math.atan(r - 1.676331) +
      0.00391838 * Math.pow(r, 1.5) * Math.atan(0.023101 * r) - 4.686035;
  }
  // Snow-to-liquid ratio from surface air temperature: Kuchera's warm branch above -2 °C, a damped cold branch
  // below it (surface air is colder than the layer Kuchera uses, so the full slope would overstate fluff),
  // capped at 18:1 and reduced in strong wind. Estimate only.
  function slrOf(T, wind) {
    if (T == null) return null;
    const K = T + 273.15;
    let s = K > 271.16 ? 12 + 2 * (271.16 - K) : 12 + 0.6 * (271.16 - K);
    s = Math.max(3, Math.min(18, s));
    if (wind != null && wind > 25) s *= 1 - 0.25 * Math.min(1, (wind - 25) / 35);
    return s;
  }

  /* Adds derived arrays to a series: wb, slr, est (estimated new snow, cm/h), type (surface class),
     ros (rain on snow), melt. Walks forward in time tracking fresh snow, wetness and refreeze. */
  function derive(s) {
    const n = s.n;
    s.wb = new Array(n); s.slr = new Array(n); s.est = new Array(n);
    s.type = new Array(n); s.ros = new Uint8Array(n); s.melt = new Uint8Array(n); s.fresh = new Array(n);
    let fresh = 0, slrAvg = 0, wet = 0, crust = false, crustCover = 0, sinceSnow = 999;
    for (let i = 0; i < n; i++) {
      const T = s.temp[i], r = s.rain[i] || 0;
      s.wb[i] = wetBulb(T, s.rh[i]);
      const slr = slrOf(T, s.wind[i]);
      s.slr[i] = slr;
      const sn = s.snow[i];
      // Open-Meteo: snowfall cm / 7 = water equivalent in cm. Re-apply a temperature-dependent ratio.
      const e = sn == null ? null : (slr == null ? sn : (sn / 7) * slr);
      s.est[i] = e;
      const ev = e || 0;
      if (T == null) { s.type[i] = null; s.fresh[i] = null; continue; }
      // 1) wetting by rain or thaw, 2) refreeze of a wet surface into a crust, 3) new snow on top
      if (r > 0.1) wet = Math.min(1, wet + r * 0.25);
      if (T > 0.5) wet = Math.min(1, wet + T * 0.04);
      if (T < -1) {
        if (wet > 0.3) { crust = true; crustCover = 0; fresh = 0; }
        wet = Math.max(0, wet - (wet > 0.3 ? 1 : 0.1));
      }
      if (ev > 0.05) {
        slrAvg = (slrAvg * fresh + (slr || 10) * ev) / (fresh + ev);
        fresh += ev; sinceSnow = 0;
        if (crust) { crustCover += ev; if (crustCover >= 3) crust = false; }
      }
      const depth = s.depth[i];
      const cover = depth == null ? true : (depth >= 1 || fresh > 0.5);
      let t;
      if ((r > 0.1 && ev > 0.05) || s.code[i] === 56 || s.code[i] === 57 || s.code[i] === 66 || s.code[i] === 67) t = 'mixed';
      else if (!cover) t = 'none';
      else if (wet >= 0.7) t = 'slush';
      else if (wet > 0.3) t = 'wet';
      else if (fresh >= 4) {
        // fell warmer than about -0.3 °C: wet; down to about -2.5 °C: dense; colder: dry
        if (slrAvg < 8.5) t = 'wet';
        else if (slrAvg < 12.5) t = 'heavy';
        else if (fresh >= 25) t = 'deep';
        else t = 'dry';
      }
      else if (crust) t = 'icy';
      else if (sinceSnow <= 96 || fresh >= 1) t = 'packed';
      else t = 'hardpack';
      s.type[i] = t;
      s.fresh[i] = fresh;
      s.ros[i] = r > 0.2 && cover && t !== 'none' ? 1 : 0;
      s.melt[i] = T > 1 && cover && ev <= 0.05 && depth !== 0 ? 1 : 0;
      fresh *= 0.985; sinceSnow++;
    }
    return s;
  }

  /* ---------- Sampling helpers ---------- */
  const ix = (s, tms) => (tms / 1000 - s.t0) / 3600;
  function at(a, x) {
    if (!a || x < 0) return null;
    const i = Math.floor(x), f = x - i, p = a[i], q = a[i + 1];
    if (p == null) return q == null || f < 0.5 ? null : q;
    if (q == null || f === 0) return p;
    return p + (q - p) * f;
  }
  function nearest(a, x) { if (!a) return null; const v = a[Math.round(x)]; return v == null ? null : v; }
  // Sum of hourly values whose stamps fall in (x0, x1]. Null when no value exists in the span.
  function sum(a, x0, x1) {
    if (!a) return null;
    let s = 0, k = 0;
    for (let i = Math.max(0, Math.floor(x0) + 1), e = Math.min(a.length - 1, Math.floor(x1)); i <= e; i++) {
      if (a[i] != null) { s += a[i]; k++; }
    }
    return k ? s : null;
  }
  function range(a, x0, x1, fn) {
    if (!a) return null; let out = null;
    for (let i = Math.max(0, Math.ceil(x0)), e = Math.min(a.length - 1, Math.floor(x1)); i <= e; i++) {
      if (a[i] != null) out = out == null ? a[i] : fn(out, a[i]);
    }
    return out;
  }
  const localHour = (s, tms) => new Date(tms + s.utcOffset * 1000).getUTCHours();

  /* ---------- Ride score ---------- */
  const STYLES = {
    powder:   { label: 'Powder',   w: { dry: 95, deep: 100, heavy: 80, wet: 50, packed: 55, hardpack: 35, icy: 15, slush: 25, mixed: 20, none: 0 } },
    groomers: { label: 'Groomers', w: { dry: 80, deep: 65, heavy: 70, wet: 55, packed: 95, hardpack: 75, icy: 35, slush: 40, mixed: 25, none: 0 } },
    carving:  { label: 'Carving',  w: { dry: 70, deep: 50, heavy: 60, wet: 50, packed: 90, hardpack: 90, icy: 45, slush: 30, mixed: 20, none: 0 } },
    park:     { label: 'Park',     w: { dry: 65, deep: 45, heavy: 60, wet: 70, packed: 85, hardpack: 65, icy: 25, slush: 75, mixed: 25, none: 0 } },
  };
  /* Ride score = points for the estimated surface, minus points for wind, visibility, cold and rain.
     scoreParts returns each part, so the Forecast screen can show where a score comes from. */
  function scoreParts(s, x, style, windSens) {
    const t = nearest(s.type, x);
    if (!t) return null;
    const gust = at(s.gust, x), vis = at(s.vis, x), T = at(s.temp, x), rain = nearest(s.rain, x), ws = windSens == null ? 1 : windSens;
    const p = { type: t, gust, vis, T, rain, surface: t === 'none' ? 0 : STYLES[style].w[t], wind: 0, sight: 0, cold: 0, wet: 0 };
    if (t !== 'none') {
      if (gust != null && gust > 35) p.wind = Math.min(30, (gust - 35) * 0.8) * ws;
      if (vis != null) p.sight = vis < 200 ? 22 : vis < 1000 ? 12 : vis < 3000 ? 5 : 0;
      if (T != null && T < -22) p.cold = 10;
      if (rain != null && rain > 0.2) p.wet = 15;
    }
    p.total = Math.max(0, Math.min(100, Math.round(p.surface - p.wind - p.sight - p.cold - p.wet)));
    return p;
  }
  function rideScore(s, x, style, windSens) { const p = scoreParts(s, x, style, windSens); return p && p.total; }
  function confidence(leadHours) {
    if (leadHours <= 0) return { level: 'analysis', label: 'Model analysis of the past' };
    if (leadHours <= 48) return { level: 'high', label: 'Higher confidence (within 2 days)' };
    if (leadHours <= 120) return { level: 'medium', label: 'Medium confidence (3–5 days out)' };
    return { level: 'low', label: 'Low confidence (beyond 5 days)' };
  }
  function haversine(a, b, c, d) {
    const R = 6371, p = Math.PI / 180;
    const x = Math.sin((c - a) * p / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin((d - b) * p / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }

  SA.Snow = { TYPES, TYPE_ORDER, STYLES, wetBulb, slrOf, derive, ix, at, nearest, sum, range, localHour, rideScore, scoreParts, confidence, haversine };

  /* ---------- Data manager: lazy loading + caching ---------- */
  const TTL = 60 * 60e3;
  const Data = {
    mid: {},        // resortId -> Series at mid-mountain, 3 past days + 8 forecast days
    detail: {},     // resortId -> {base, mid, top} Series, 3 past days + 16 forecast days
    trend: {},      // resortId -> daily snowfall, last 31 days
    status: { state: 'idle', loaded: 0, total: 0, error: null, fetchedAt: null },
    listeners: [],
    onChange(fn) { this.listeners.push(fn); },
    emit() { if (SA.Map) SA.Map.invalidate(); this.listeners.forEach(fn => fn()); },
    inflight: {},   // resortId -> promise, so two callers never fetch the same resort twice
    gen: 0,
    /* Load mid-mountain forecasts for exactly these resorts (Tier 2/4). Cached per resort for an hour in
       IndexedDB; resorts already loaded or in flight are skipped; up to 25 locations per request, 2 requests
       at a time. A newer call with replace=true drops queued chunks of the older call (viewport moved). */
    async loadOverview(resorts, force, opt = {}) {
      const P = Providers.active, gen = opt.replace ? ++this.gen : this.gen;
      const todo = [], waits = [];
      for (const r of resorts) {
        if (!force && this.mid[r.id] && Date.now() - this.mid[r.id].fetchedAt < TTL) continue;
        if (this.inflight[r.id]) { Net.deduped++; waits.push(this.inflight[r.id]); continue; }
        todo.push(r);
      }
      if (!todo.length) { await Promise.all(waits); return; }
      // claim every resort synchronously, before the first await, so a concurrent caller waits instead of fetching
      const done = {};
      for (const r of todo) this.inflight[r.id] = new Promise(res => { done[r.id] = res; });
      const finish = r => { if (done[r.id]) { done[r.id](this.mid[r.id] || null); delete done[r.id]; delete this.inflight[r.id]; } };
      this.status = { state: 'loading', loaded: 0, total: todo.length, error: null, fetchedAt: this.status.fetchedAt };
      this.emit();
      // cached copies first
      const miss = [];
      await Promise.all(todo.map(async r => {
        const key = 'ov1:' + P.id + ':' + r.id, c = force ? null : await Cache.get(key, TTL);
        // stale while revalidating: an older copy (up to a day) shows at once and is replaced when the new one arrives
        if (!c && !this.mid[r.id]) { const old = await Cache.get(key, 24 * HOUR); if (old) { this.mid[r.id] = derive(old); this.status.fetchedAt = Math.max(this.status.fetchedAt || 0, old.fetchedAt); } }
        if (c) { Net.cacheHits++; this.mid[r.id] = derive(c); this.status.fetchedAt = Math.max(this.status.fetchedAt || 0, c.fetchedAt); this.status.loaded++; finish(r); }
        else miss.push(r);
      }));
      const chunks = [];
      for (const withElev of [true, false]) {
        const g = miss.filter(r => (r.mid != null) === withElev);
        for (let i = 0; i < g.length; i += 25) chunks.push(g.slice(i, i + 25));
      }
      let failed = null;
      const run = async chunk => {
        if (gen !== this.gen) { chunk.forEach(finish); return; }   // viewport moved on
        const p = P.fetchHourly(chunk.map(r => ({ lat: r.lat, lon: r.lon, elevation: r.mid })), { pastDays: 3, forecastDays: 8 });
        try {
          const list = await p;
          chunk.forEach((r, i) => { this.mid[r.id] = derive(list[i]); Cache.set('ov1:' + P.id + ':' + r.id, list[i]); });
          this.status.fetchedAt = Math.max(this.status.fetchedAt || 0, list[0].fetchedAt);
        } catch (e) { failed = e; }
        chunk.forEach(finish);
        this.status.loaded += chunk.length;
        this.emit();
      };
      const queue = chunks.slice();
      const worker = async () => { while (queue.length) await run(queue.shift()); };
      await Promise.all([worker(), worker(), ...waits.map(w => w.catch(() => null))]);
      const have = resorts.filter(r => this.mid[r.id]).length;
      this.status.state = have === resorts.length ? 'ready' : have ? 'partial' : (failed ? 'error' : 'ready');
      if (failed) { this.status.state = have ? 'partial' : 'error'; }
      this.status.stale = !!failed && resorts.every(r => !this.mid[r.id] || Date.now() - this.mid[r.id].fetchedAt >= TTL);
      this.status.error = failed;
      this.emit();
    },
    detailInflight: {},
    loadDetail(r, force) {
      if (this.detailInflight[r.id]) { Net.deduped++; return this.detailInflight[r.id]; }
      const have = this.detail[r.id];
      if (!force && have && Date.now() - have.mid.fetchedAt < TTL) return Promise.resolve(have);   // in memory: no request
      const p = this._loadDetail(r, force).finally(() => { delete this.detailInflight[r.id]; });
      this.detailInflight[r.id] = p;
      return p;
    },
    async _loadDetail(r, force) {
      const P = Providers.active;
      const key = 'dt:' + P.id + ':' + r.id;
      let d = force ? null : await Cache.get(key, TTL);
      if (d) Net.cacheHits++;
      if (!d) {
        // three levels when the directory knows base and summit; otherwise one point at the provider's terrain height
        const pts = (r.base != null && r.top != null ? [r.base, r.mid, r.top] : [null]).map(e => ({ lat: r.lat, lon: r.lon, elevation: e }));
        const [list, trend] = await Promise.all([
          P.fetchHourly(pts, { pastDays: 3, forecastDays: Math.min(16, P.maxForecastDays) }),
          P.fetchDailySnow(pts[pts.length > 1 ? 1 : 0], { pastDays: 31 }).catch(() => null),
        ]);
        d = { list, trend };
        Cache.set(key, d);
      }
      this.detail[r.id] = d.list.length === 3 ? { base: derive(d.list[0]), mid: derive(d.list[1]), top: derive(d.list[2]) } : { base: null, mid: derive(d.list[0]), top: null };
      this.trend[r.id] = d.trend;
      this.emit();
      return this.detail[r.id];
    },
    // best available mid-mountain series for a resort
    series(id) { return (this.detail[id] && this.detail[id].mid) || this.mid[id] || null; },
  };
  SA.Data = Data;
})(window.SA = window.SA || {});
