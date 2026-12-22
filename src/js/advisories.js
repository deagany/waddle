/* Advisories: weather warnings, road chain controls, avalanche danger and forecast-based notices.
   Every source is normalized into one shape (the spec's ResortAdvisory plus a few fields):
     { id, resortId, category: 'road'|'weather'|'resort'|'lift'|'avalanche'|'parking',
       severity: 'normal'|'advisory'|'warning'|'critical'|'unknown',
       title, description, original?, affectedArea, effectiveAt, expiresAt?, lastUpdated,
       sourceName, sourceURL, status: 'active'|'scheduled'|'expired'|'cancelled',
       predicted (true = computed from the forecast, not an official notice), stale (true = outdated copy) }
   Rules this module keeps: nothing is invented, a missing source is "unknown" rather than "normal",
   and an expired or absent advisory is never presented as safe. */
(function (SA) {
  'use strict';
  const { Snow, Data, Cache, HOUR } = SA;
  const { ix, sum, range } = Snow;
  const RANK = { critical: 4, warning: 3, advisory: 2, unknown: 1, normal: 0 };
  const SEV = {
    normal: { label: 'Normal', color: '#1f9d6b', ink: '#fff' },
    advisory: { label: 'Advisory', color: '#f2c230', ink: '#3a2c00' },
    warning: { label: 'Warning', color: '#f28c28', ink: '#3a1a00' },
    critical: { label: 'Critical', color: '#e5484d', ink: '#fff' },
    unknown: { label: 'Unavailable', color: '#8b93b8', ink: '#fff' },
  };
  const iso = ms => new Date(ms).toISOString();
  const first = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };

  /* ---------- cached fetch with an "outdated copy" fallback ---------- */
  async function fetchCached(key, url, ttl, opts) {
    const hit = await Cache.get('adv:' + key, 24 * HOUR);
    if (hit && Date.now() - hit.t < ttl) return { data: hit.data, t: hit.t, stale: false };
    try {
      const resp = await fetch(url, opts || {});
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json(), t = Date.now();
      Cache.set('adv:' + key, { t, data });
      return { data, t, stale: false };
    } catch (e) {
      if (hit) return { data: hit.data, t: hit.t, stale: true };   // offline or blocked: show the last copy, marked outdated
      throw e;
    }
  }

  /* ---------- forecast-based notices (predicted, worldwide) ---------- */
  function runs(flags, x0, x1, gap) {
    const out = []; let cur = null;
    for (let i = Math.max(0, Math.floor(x0)); i <= Math.min(flags.length - 1, Math.ceil(x1)); i++) {
      if (flags[i]) { if (cur && i - cur.i1 <= gap) cur.i1 = i; else { cur = { i0: i, i1: i }; out.push(cur); } }
    }
    return out;
  }
  function forecastNotices(r, s, now) {
    if (!s) return [];
    if (s._adv && s._advNow && Math.abs(s._advNow - now) < 10 * 60e3) return s._adv;
    const n = s.n, xn = ix(s, now), x1 = xn + 168, out = [];
    const tOf = i => (s.t0 + i * 3600) * 1000, dayKey = i => Math.floor((s.t0 + i * 3600 + s.utcOffset) / 86400);
    const add = (rule, run, severity, title, description) => {
      const start = tOf(run.i0) - HOUR, end = tOf(run.i1);
      if (end < now) return;
      out.push({
        id: 'fc:' + r.id + ':' + rule + ':' + dayKey(run.i0), resortId: r.id, category: 'weather', severity, title, description,
        affectedArea: r.name + ', mid-mountain', effectiveAt: iso(start), expiresAt: iso(end), lastUpdated: iso(s.fetchedAt),
        sourceName: 'Waddle estimate from the Open-Meteo forecast', sourceURL: 'https://open-meteo.com/',
        status: start <= now ? 'active' : 'scheduled', predicted: true, stale: false,
      });
    };
    const mk = fn => { const f = new Uint8Array(n); for (let i = 0; i < n; i++) f[i] = fn(i) ? 1 : 0; return f; };
    const U = SA.U;
    // heavy snowfall: 15 cm or more in 24 hours
    const s24 = new Float32Array(n); for (let i = 0; i < n; i++) s24[i] = sum(s.est, i - 24, i) || 0;
    for (const run of runs(mk(i => s24[i] >= 15), xn, x1, 6).slice(0, 2)) {
      let pk = 0; for (let i = run.i0; i <= run.i1; i++) pk = Math.max(pk, s24[i]);
      add('snow', { i0: Math.max(0, run.i0 - 23), i1: run.i1 }, pk >= 30 ? 'warning' : 'advisory', 'Heavy snowfall possible', 'About ' + U.snow(pk) + ' in 24 hours in the forecast.');
    }
    // strong wind: gusts of 60 km/h or more
    for (const run of runs(mk(i => s.gust[i] != null && s.gust[i] >= 60), xn, x1, 3).slice(0, 2)) {
      const pk = range(s.gust, run.i0, run.i1, Math.max);
      add('wind', run, pk >= 80 ? 'warning' : 'advisory', 'Strong wind possible', 'Gusts to ' + U.wind(pk) + ' in the forecast. Lift wind holds are possible; Waddle has no lift data.');
    }
    // extreme cold
    for (const run of runs(mk(i => s.temp[i] != null && s.temp[i] <= -20), xn, x1, 6).slice(0, 2)) {
      const lo = range(s.temp, run.i0, run.i1, Math.min);
      add('cold', run, lo <= -28 ? 'warning' : 'advisory', 'Extreme cold possible', 'Down to ' + U.temp(lo) + U.tempUnit().slice(1) + ' in the forecast.');
    }
    // freezing rain or drizzle (WMO codes 56, 57, 66, 67)
    for (const run of runs(mk(i => s.code[i] === 56 || s.code[i] === 57 || s.code[i] === 66 || s.code[i] === 67), xn, x1, 3).slice(0, 2))
      add('ice', run, 'warning', 'Freezing rain possible', 'The forecast shows freezing rain or drizzle.');
    // rain on snow
    for (const run of runs(mk(i => s.ros[i] === 1), xn, x1, 3).slice(0, 2))
      add('rain', run, 'advisory', 'Rain on snow possible', 'The forecast shows rain falling on the snowpack.');
    // whiteout: heavy snowfall rate with strong gusts, or very low visibility while it snows
    for (const run of runs(mk(i => ((s.est[i] || 0) >= 1 && (s.gust[i] || 0) >= 50) || (s.vis[i] != null && s.vis[i] < 200 && (s.est[i] || 0) > 0.1)), xn, x1, 3).slice(0, 2))
      add('whiteout', run, 'warning', 'Whiteout conditions possible', 'Heavy snowfall with strong gusts or very low visibility in the forecast.');
    // rapid temperature change: 12 °C or more within 12 hours
    for (const run of runs(mk(i => i >= 12 && s.temp[i] != null && s.temp[i - 12] != null && Math.abs(s.temp[i] - s.temp[i - 12]) >= 12), xn, x1, 6).slice(0, 1)) {
      let d = 0; for (let i = run.i0; i <= run.i1; i++) d = Math.max(d, Math.abs(s.temp[i] - s.temp[i - 12]));
      add('swing', { i0: Math.max(0, run.i0 - 12), i1: run.i1 }, 'advisory', 'Rapid temperature change possible', 'A swing of about ' + Math.round(U.imp ? d * 9 / 5 : d) + '° within 12 hours in the forecast.');
    }
    s._adv = out; s._advNow = now;
    return out;
  }

  /* ---------- official sources ---------- */
  const NWS_SEV = { Extreme: 'critical', Severe: 'warning', Moderate: 'advisory', Minor: 'advisory' };
  const Providers = {
    nws: {
      name: 'US National Weather Service', applies: r => r.cc === 'US' || r.country === 'USA' || r.country === 'United States', ttl: 10 * 60e3,
      link: r => `https://forecast.weather.gov/MapClick.php?lat=${r.lat.toFixed(4)}&lon=${r.lon.toFixed(4)}`,
      async load(r) {
        const res = await fetchCached('nws:' + r.id, `https://api.weather.gov/alerts/active?point=${r.lat.toFixed(4)},${r.lon.toFixed(4)}`, this.ttl, { headers: { Accept: 'application/geo+json' } });
        const now = Date.now(), seen = new Set(), out = [];
        for (const f of (res.data && res.data.features) || []) {
          const p = f.properties || {};
          if (p.status && p.status !== 'Actual') continue;
          if (p.messageType === 'Cancel') continue;
          const start = Date.parse(p.onset || p.effective || p.sent), end = Date.parse(p.ends || p.expires);
          const key = p.event + '|' + (p.onset || p.effective); if (seen.has(key)) continue; seen.add(key);
          if (end && end < now) continue;
          out.push({
            id: 'nws:' + (p.id || key), resortId: r.id, category: 'weather', severity: NWS_SEV[p.severity] || 'unknown',
            title: p.event || 'Weather alert', description: first(p.headline || p.description, 220),
            original: [p.description, p.instruction].filter(Boolean).join('\n\n'), affectedArea: p.areaDesc || '',
            effectiveAt: isFinite(start) ? iso(start) : iso(res.t), expiresAt: isFinite(end) ? iso(end) : undefined,
            lastUpdated: p.sent || iso(res.t), sourceName: p.senderName || this.name, sourceURL: this.link(r),
            status: isFinite(start) && start > now ? 'scheduled' : 'active', predicted: false, stale: res.stale, retrievedAt: res.t,
          });
        }
        if (!out.length) out.push({
          id: 'nws:none:' + r.id, resortId: r.id, category: 'weather', severity: 'normal', title: 'No active weather alerts',
          description: 'The National Weather Service lists no active alerts for this point.', affectedArea: r.name,
          effectiveAt: iso(res.t), lastUpdated: iso(res.t), sourceName: this.name, sourceURL: this.link(r), status: 'active', predicted: false, stale: res.stale, retrievedAt: res.t,
        });
        return out;
      },
    },
    caltrans: {
      name: 'Caltrans chain controls', ttl: 5 * 60e3, url: 'https://quickmap.dot.ca.gov/',
      // Access highways per California resort, mapped by hand: [route as the feed spells it, Caltrans district].
      roads: {
        sierraattahoe: [['US-50', 3]], heavenly: [['US-50', 3]], kirkwood: [['SR-88', 10]],
        palisades: [['SR-89', 3], ['I-80', 3]], northstar: [['SR-267', 3], ['I-80', 3]], sugarbowl: [['I-80', 3]], boreal: [['I-80', 3]],
        homewood: [['SR-89', 3], ['I-80', 3]], bearvalley: [['SR-4', 10]], dodgeridge: [['SR-108', 10]],
        mammoth: [['US-395', 9], ['SR-203', 9]], junemountain: [['US-395', 9], ['SR-158', 9]], snowsummit: [['SR-18', 8], ['SR-330', 8], ['SR-38', 8]],
      },
      applies(r) { return !!this.roads[r.id]; },
      sev(code) {
        const c = String(code || '').toUpperCase().trim();
        if (c === 'R-0') return 'normal';
        if (c === 'R-3' || c === 'HT' || c === 'RC' || c === 'ROAD CLOSED') return 'critical';
        if (c === 'R-2' || c === 'ESC') return 'warning';
        if (c === 'NOT REPORTED' || !c) return 'unknown';
        return 'advisory';   // R-1, R-1 MODIFIED, W, VM and the truck-only codes
      },
      // Feed times are Pacific local time; find the UTC instant that formats back to the same wall clock.
      pacific(date, time) {
        if (!date || !time || /not/i.test(date + time)) return null;
        for (const off of [8, 7]) {
          const ms = Date.parse(date + 'T' + time + 'Z') + off * HOUR; if (!isFinite(ms)) return null;
          const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', hour12: false }).format(new Date(ms));
          if (parseInt(parts, 10) === parseInt(time.slice(0, 2), 10)) return ms;
        }
        return null;
      },
      async load(r) {
        const out = [], norm = s => String(s || '').toUpperCase().replace(/\s+/g, '');
        for (const [route, d] of this.roads[r.id]) {
          const dd = String(d).padStart(2, '0');
          let res;
          try { res = await fetchCached('cc:d' + d, `https://cwwp2.dot.ca.gov/data/d${d}/cc/ccStatusD${dd}.json`, this.ttl); }
          catch (e) { out.push(unknown(r, 'road', 'Road status unavailable for ' + route, 'Chain-control data from Caltrans could not be loaded. Check Caltrans QuickMap before you drive.', this.name, this.url)); continue; }
          const pts = ((res.data && res.data.data) || []).map(x => x.cc).filter(c => c && c.location && norm(c.location.route) === norm(route))
            .map(c => ({ c, km: Snow.haversine(r.lat, r.lon, +c.location.latitude, +c.location.longitude) })).filter(o => isFinite(o.km) && o.km <= 80);
          if (!pts.length) { out.push(unknown(r, 'road', 'No chain-control points found for ' + route, 'Caltrans lists no chain-control points on ' + route + ' within 80 km of the resort. Check Caltrans QuickMap.', this.name, this.url, res)); continue; }
          let worst = 'normal', when = null; const hits = [];
          for (const { c } of pts) {
            const st = c.statusData || {}, sv = c.inService === 'false' ? 'unknown' : this.sev(st.status);
            const ts = st.statusTimestamp ? this.pacific(st.statusTimestamp.statusDate, st.statusTimestamp.statusTime) : null;
            if (sv !== 'normal') hits.push({ sv, text: (st.status || 'Not reported') + ' ' + (/^(at|near|on|in)\b/i.test(c.location.locationName || '') ? '' : 'at ') + (c.location.locationName || c.location.nearbyPlace || 'a control point') + ': ' + (st.statusDescription || ''), ts });
            if (RANK[sv] > RANK[worst]) { worst = sv; }
            if (ts && (!when || ts > when)) when = ts;
          }
          const active = hits.filter(h => h.sv !== 'unknown'), top = active.sort((a, b) => RANK[b.sv] - RANK[a.sv])[0];
          out.push({
            id: 'cc:' + r.id + ':' + route + ':' + (top ? worst + ':' + (top.ts || '') : 'none'), resortId: r.id, category: 'road', severity: worst,
            title: worst === 'normal' ? 'No chain controls on ' + route : worst === 'unknown' ? 'Chain-control status not reported on ' + route : (worst === 'critical' && /closed|RC/i.test(top.text) ? route + ' closed at a control point' : 'Chain controls on ' + route),
            description: worst === 'normal' ? 'Caltrans reports no chain controls at ' + pts.length + ' control points near the resort. This covers chain controls only, not closures for other reasons.'
              : first(top ? top.text : 'One or more control points did not report a status.', 240),
            original: hits.map(h => h.text).join('\n'), affectedArea: route + ' within 80 km of ' + r.name,
            effectiveAt: iso(top && top.ts ? top.ts : (when || res.t)), lastUpdated: iso(res.t), sourceName: this.name, sourceURL: this.url,
            status: 'active', predicted: false, stale: res.stale, retrievedAt: res.t,
          });
        }
        return out;
      },
    },
    avalanche: {
      name: 'Regional avalanche center', applies: r => r.cc === 'US' || r.country === 'USA' || r.country === 'United States', ttl: 30 * 60e3, url: 'https://avalanche.org/',
      labels: ['No rating', 'Low', 'Moderate', 'Considerable', 'High', 'Extreme'],
      async load(r) {
        const res = await fetchCached('avy:us', 'https://api.avalanche.org/v2/public/products/map-layer', this.ttl);
        const zone = ((res.data && res.data.features) || []).find(f => { try { return f.geometry && d3.geoContains(f, [r.lon, r.lat]); } catch (e) { return false; } });
        if (!zone) return [];   // no avalanche center covers this point: say nothing rather than imply a rating
        const p = zone.properties || {}, lvl = Math.max(0, Math.min(5, parseInt(p.danger_level, 10) || 0)), warn = p.warning && p.warning.product;
        const sev = warn ? 'critical' : [null, 'normal', 'advisory', 'warning', 'critical', 'critical'][lvl] || 'unknown';
        const center = p.center || this.name, end = Date.parse(p.end_date), start = Date.parse(p.start_date);
        return [{
          id: 'avy:' + r.id + ':' + lvl + ':' + (p.start_date || ''), resortId: r.id, category: 'avalanche', severity: sev,
          title: (warn ? 'Avalanche warning · ' : '') + 'Backcountry avalanche danger: ' + (lvl ? this.labels[lvl] + ' (' + lvl + ' of 5)' : 'no rating'),
          description: 'Regional backcountry forecast from ' + center + '. It does not describe avalanche-controlled terrain inside the resort.',
          original: p.travel_advice || '', affectedArea: (p.name || 'Forecast zone') + (p.state ? ', ' + p.state : '') + ' (backcountry)',
          effectiveAt: isFinite(start) ? iso(start) : iso(res.t), expiresAt: isFinite(end) ? iso(end) : undefined, lastUpdated: iso(res.t),
          sourceName: center, sourceURL: p.link || p.center_link || this.url, status: 'active', predicted: false, stale: res.stale, retrievedAt: res.t,
        }];
      },
    },
  };
  function unknown(r, category, title, description, sourceName, sourceURL, res) {
    const t = res ? res.t : Date.now();
    return { id: 'unk:' + category + ':' + r.id + ':' + title, resortId: r.id, category, severity: 'unknown', title, description, affectedArea: r.name,
      effectiveAt: iso(t), lastUpdated: iso(t), sourceName, sourceURL, status: 'active', predicted: false, stale: false };
  }

  const Adv = SA.Adv = {
    RANK, SEV, Providers, official: {}, loading: {}, forecastNotices, fetchCached,
    register(id, p) { Providers[id] = p; },
    /* Fetch the official sources that apply to a resort. Failures become gray "unavailable" entries. */
    load(r, force) {
      const st = this.official[r.id];
      if (!force && st && Date.now() - st.t < 5 * 60e3) return Promise.resolve(st.items);
      if (this.loading[r.id]) return this.loading[r.id];
      const ids = Object.keys(Providers).filter(k => Providers[k].applies(r));
      const p = Promise.all(ids.map(k => Providers[k].load(r).catch(() => [unknown(r, k === 'caltrans' ? 'road' : k === 'avalanche' ? 'avalanche' : 'weather',
        Providers[k].name + ' unavailable', 'This source could not be reached, so its alerts are unknown. That is not the same as no alerts.', Providers[k].name, Providers[k].link ? Providers[k].link(r) : Providers[k].url)])))
        .then(lists => { const items = [].concat(...lists); this.official[r.id] = { t: Date.now(), items, sources: ids }; delete this.loading[r.id]; Data.emit(); return items; });
      this.loading[r.id] = p; return p;
    },
    async loadMany(resorts) { const q = resorts.slice(); const w = async () => { while (q.length) await this.load(q.shift()); }; await Promise.all([w(), w(), w()]); },
    /* Everything known for a resort: official items (if loaded), forecast notices, and the gray resort-operations entry. */
    list(r) {
      const now = SA.S.now, s = Data.series(r.id), off = this.official[r.id], L = SA.linksFor(r);
      const items = (off ? off.items : []).concat(forecastNotices(r, s, now));
      items.push({ id: 'ops:' + r.id, resortId: r.id, category: 'resort', severity: 'unknown', title: 'Resort operations not connected',
        description: 'Lift status, wind holds, closures, delayed openings and parking come from the resort itself. Waddle has no resort feed, so these are unknown, not normal.',
        affectedArea: r.name, effectiveAt: iso(now), lastUpdated: iso(now), sourceName: L.reportOfficial ? 'Resort snow report' : 'Web search for the resort report', sourceURL: L.report, status: 'active', predicted: false, stale: false, placeholder: true });
      return items.sort((a, b) => this.rank(b) - this.rank(a) || (a.predicted - b.predicted) || Date.parse(a.effectiveAt) - Date.parse(b.effectiveAt));
    },
    rank(a) { return a.stale ? Math.min(1, RANK[a.severity]) : RANK[a.severity]; },   // outdated copies are shown gray and never lead
    /* Does an advisory apply at time t? Current-status items (road, "none active", unavailable) describe now only. */
    appliesAt(a, t) {
      const now = SA.S.now, start = Date.parse(a.effectiveAt), end = a.expiresAt ? Date.parse(a.expiresAt) : null;
      if (end == null || a.category === 'road' || a.severity === 'normal' || a.severity === 'unknown') return Math.abs(t - now) < 45 * 60e3;
      // the avalanche product is the centre's current forecast: it applies from now until it lapses,
      // even if its published start time is written in a time zone we cannot be sure of
      if (a.category === 'avalanche') return t >= Math.min(start, now) - 30 * 60e3 && t <= end;
      return t >= start - 30 * 60e3 && t <= end;
    },
    at(r, t) { return this.list(r).filter(a => this.appliesAt(a, t)); },
    /* The single most important advisory at time t with real severity, or null. */
    top(r, t) { const a = this.at(r, t).filter(x => this.rank(x) >= 2)[0]; return a || null; },
    /* Cheap marker flag for the map: forecast notices now plus any loaded official items. */
    flag(r) {
      const now = SA.S.now, s = Data.series(r.id); if (!s && !this.official[r.id]) return null;
      let best = null;
      for (const a of (this.official[r.id] ? this.official[r.id].items : []).concat(forecastNotices(r, s, now))) {
        if (this.rank(a) < 2) continue;
        const end = a.expiresAt ? Date.parse(a.expiresAt) : null, start = Date.parse(a.effectiveAt);
        if ((end != null && end < now) || start > now + 48 * HOUR) continue;      // active now or starting within two days
        if (!best || this.rank(a) > this.rank(best)) best = a;
      }
      return best;
    },
  };
})(window.SA);
