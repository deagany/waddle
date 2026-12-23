/* Worldwide ski-area directory (Layer 1), per-country details (Layer 2) and lift/run geometry (loaded on demand).
   Source: OpenSkiMap via openskistats, © OpenStreetMap contributors, ODbL. Built by tools/import_world.py.
   If the directory can't be loaded, the app keeps working with the 144 resorts bundled in js/resorts.js. */
(function (SA) {
  const KIND = { a: 'alpine', h: 'hill', n: 'nordic', i: 'indoor', b: 'backcountry' };
  const STAT = { o: 'active', c: 'closed', u: 'unknown', p: 'proposed', s: 'seasonal', t: 'temporarily_closed' };
  const fold = s => (s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  SA.fold = fold;

  const World = SA.World = {
    state: 'bundled', error: null, meta: null, details: {}, detailLoading: {}, geo: {}, geoLoading: {},
    base: 'data/world/',
    async load() {
      try {
        const resp = await fetch(this.base + 'directory.json');
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const j = await resp.json();
        const C = j.columns, at = k => C.indexOf(k);
        const I = Object.fromEntries(C.map(k => [k, at(k)]));
        const old = SA.resortById, list = [];
        for (const row of j.rows) {
          const base = row[I.base], top = row[I.top];
          const r = {
            id: row[I.id], name: row[I.name], country: row[I.country], cc: row[I.cc], region: row[I.region],
            lat: row[I.lat], lon: row[I.lon], base, top, mid: base != null && top != null ? Math.round((base + top) / 2) : null,
            kind: KIND[row[I.kind]] || 'hill', status: STAT[row[I.status]] || 'unknown', lifts: row[I.lifts], runs: row[I.runs],
            subdiv: row[I.subdiv] || '', tz: row[I.tz] || '', curated: !!row[I.curated], alt: row[I.alt] || [],
          };
          if (old[r.id] && r.base == null) { r.base = old[r.id].base; r.top = old[r.id].top; r.mid = old[r.id].mid; }
          r.size = (r.curated ? 4000 : 0) + (r.top != null && r.base != null ? r.top - r.base : 0) + (r.lifts || 0) * 40;
          r._fold = fold(r.name); r._alt = fold(r.alt.join(' ')); r._place = fold(r.subdiv + ' ' + r.country);
          list.push(r);
        }
        if (list.length < 100) throw new Error('directory too small');
        SA.RESORTS = list; SA.resortById = Object.fromEntries(list.map(r => [r.id, r]));
        if (SA.Map && SA.Map.proj) { SA.Map.locate(); SA.Map.invalidate(); }   // position the new list before the next frame
        this.meta = { generated: j.generated, license: j.license, upstream: j.upstream, count: list.length };
        this.state = 'world';
      } catch (e) {
        this.error = e; this.state = 'bundled';
        SA.RESORTS.forEach(r => { r.kind = 'alpine'; r.status = 'unknown'; r.curated = true; r.size = 4000 + r.top - r.base; r._fold = fold(r.name); r._alt = ''; r._place = fold(r.country); r.alt = []; });
      }
      return this.state;
    },
    // Layer 2: names, websites, terrain stats. One file per country, fetched when a resort from it is opened.
    async detail(r) {
      const cc = r.cc || 'XX';
      if (this.state !== 'world') return null;
      if (!this.details[cc]) {
        this.detailLoading[cc] = this.detailLoading[cc] || fetch(this.base + 'details/' + cc + '.json').then(x => x.ok ? x.json() : null).catch(() => null);
        const j = await this.detailLoading[cc];
        this.details[cc] = (j && j.resorts) || {};
      }
      return this.details[cc][r.id] || null;
    },
    // Layer 3: simplified runs and lifts for one resort, only near street-level zoom or on request.
    geometry(r) {
      if (this.state !== 'world' || !(r.lifts || r.runs)) return null;
      if (this.geo[r.id] !== undefined) return this.geo[r.id];
      if (!this.geoLoading[r.id]) {
        this.geoLoading[r.id] = fetch(this.base + 'geo/' + r.id + '.json').then(x => x.ok ? x.json() : null).catch(() => null)
          .then(j => { this.geo[r.id] = j; SA.App && SA.App.render(); });
      }
      return null;
    },
    /* Places for search: ski regions, countries, states and gateway towns. Each opens as a map view or a list. */
    places(q, max = 4) {
      const f = fold(q); if (f.length < 2) return [];
      if (!this._places) {
        const P = SA.SKI_REGIONS.map(g => ({ type: 'Ski region', name: g.name, key: fold(g.name + ' ' + g.alias), box: g.box, area: 'g:' + g.id, w: 3 })), C = new Map();
        for (const r of SA.RESORTS) { if (r.status === 'closed' || r.status === 'proposed' || r.kind === 'indoor') continue; for (const [k, name, type] of [['c:' + r.country, r.country, 'Country'], r.subdiv && r.subdiv !== r.country ? ['s:' + r.country + '/' + r.subdiv, r.subdiv, 'Region in ' + r.country] : null].filter(Boolean)) { let o = C.get(k); if (!o) C.set(k, o = { type, name, key: fold(name), area: k, n: 0, w: type === 'Country' ? 2 : 1 }); o.n++; } }
        this._places = P.concat([...C.values()].filter(o => o.n > 1), SA.TOWNS.map(t => ({ type: 'Town', name: t[0], key: fold(t[0]), town: t, w: 1.5 })));
      }
      return this._places.map(o => { const k = ' ' + o.key; return { o, s: o.key === f || fold(o.name) === f ? 100 : k.includes(' ' + f) ? 60 : f.length > 4 && dl(fold(o.name).slice(0, f.length), f, 1) <= 1 ? 30 : 0 }; }).filter(x => x.s).sort((a, b) => b.s + b.o.w * 5 - a.s - a.o.w * 5).slice(0, max).map(x => x.o);
    },
    // every open, mapped resort in an area key: '' (world), k:<continent>, g:<ski region>, c:<country>, s:<country>/<state>
    inArea(area) {
      const open = SA.RESORTS.filter(r => r.status !== 'closed' && r.status !== 'proposed' && r.kind !== 'indoor'); if (!area) return open;
      const v = area.slice(2); switch (area[0]) { case 'k': return open.filter(r => SA.contOf(r) === v); case 'g': { const g = SA.SKI_REGIONS.find(x => x.id === v); return g ? open.filter(r => SA.inBox(r, g.box)) : open; } case 'c': return open.filter(r => r.country === v); default: { const i = v.indexOf('/'); return open.filter(r => r.country === v.slice(0, i) && r.subdiv === v.slice(i + 1)); } }
    },
    near(lat, lon, km) { return SA.RESORTS.filter(r => SA.passesDir(r)).map(r => ({ r, d: SA.Snow.haversine(lat, lon, r.lat, r.lon) })).filter(o => o.d <= km).sort((a, b) => a.d - b.d); },
    /* Typo-tolerant search: names in any script, Latin transliterations, region and country.
       Score: exact > prefix > word prefix > substring > one or two typos; ties go to the larger area, then nearer home. */
    search(q, max = 8) {
      const f = fold(q); if (!f) return [];
      const words = f.split(' '), home = SA.Store.data.home, out = [], al = f.length > 3 && Object.keys(SA.ALIASES).find(k => k.startsWith(f) || f.startsWith(k));
      for (const r of SA.RESORTS) {
        if (r.status === 'proposed') continue;
        let s = 0;
        if (r._fold === f) s = 100;
        else if (al && SA.ALIASES[al] === r.id) s = 90;
        else if (r._fold.startsWith(f)) s = 80;
        else if ((' ' + r._fold).includes(' ' + f)) s = 70;
        else if (r._fold.includes(f)) s = 55;
        else if (r._alt && (' ' + r._alt).includes(' ' + f)) s = 60;
        else if (words.every(w => (' ' + r._fold + ' ' + r._alt + ' ' + r._place).includes(' ' + w))) s = 45;
        else if (f.length >= 4) {
          const toks = (r._fold + ' ' + r._alt).split(' ');
          let all = true;
          for (const w of words) {
            if (w.length < 3) { if (!toks.some(t => t.startsWith(w))) { all = false; break; } continue; }
            const lim = w.length >= 8 ? 2 : 1;
            if (!toks.some(t => Math.abs(t.length - w.length) <= lim && dl(t, w, lim) <= lim || (t.length > w.length && dl(t.slice(0, w.length), w, lim) <= lim))) { all = false; break; }
          }
          if (all) s = 35;
        }
        if (!s) continue;
        if (r.status === 'closed') s -= 25;
        let km = 0;
        if (home && home.lat != null) km = SA.Snow.haversine(home.lat, home.lon, r.lat, r.lon);
        out.push({ r, s: s + Math.min(10, r.size / 400) - km / 2000 });
      }
      return out.sort((a, b) => b.s - a.s).slice(0, max).map(o => o.r);
    },
  };
  // Damerau-Levenshtein distance with an early exit above lim
  function dl(a, b, lim) {
    const n = a.length, m = b.length; if (Math.abs(n - m) > lim) return lim + 1;
    let p2 = null, p = Array.from({ length: m + 1 }, (_, j) => j);
    for (let i = 1; i <= n; i++) {
      const c = [i]; let best = i;
      for (let j = 1; j <= m; j++) {
        let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
        c.push(v); if (v < best) best = v;
      }
      if (best > lim) return lim + 1;
      p2 = p; p = c;
    }
    return p[m];
  }
  World.dl = dl;
})(window.SA = window.SA || {});
