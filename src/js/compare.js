/* Resort comparison (0.04): up to four resorts side by side on one shared timeline, miniature snow scenes on one
   shared scale, metrics grouped by category, and deterministic recommendations. Nothing here requests weather
   while the timeline moves: every value comes from forecasts already in memory. */
(function (SA) {
  const { Store, Data, Snow, U, HOUR } = SA, S = SA.S, $ = id => document.getElementById(id);
  const { TYPES, ix, at, nearest, sum } = Snow;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MAX = 4;
  const WIN = { now: 0, '24h': 24, '3d': 72, '7d': 168, '14d': 336 };
  const POWDER = new Set(['dry', 'deep', 'heavy']);
  const PREFS = {
    deep: { label: 'Deep powder', style: 'powder' }, dry: { label: 'Light dry powder', style: 'powder' },
    carving: { label: 'Aggressive carving', style: 'carving' }, groomed: { label: 'Groomed runs', style: 'groomers' },
    park: { label: 'Terrain parks', style: 'park' }, freeride: { label: 'Freeriding', style: 'powder' },
    spring: { label: 'Spring conditions', style: 'spring' }, beginner: { label: 'Beginner-friendly', style: 'groomers' },
  };
  const CATS = [['quality', 'Snow quality'], ['snow', 'Fresh snowfall'], ['terrain', 'Available terrain'],
    ['wind', 'Wind'], ['vis', 'Visibility'], ['travel', 'Travel']];
  const DEFAULT_W = { quality: 30, snow: 25, terrain: 15, wind: 10, vis: 10, travel: 10 };

  // Spring and beginner scoring extend the four ride styles without changing them.
  Snow.STYLES.spring = Snow.STYLES.spring || { label: 'Spring', hidden: true, w: { dry: 40, deep: 35, heavy: 50, wet: 80, packed: 75, hardpack: 45, icy: 10, slush: 85, mixed: 30, none: 0 } };

  const mkScene = () => Object.assign(Object.create(SA.Scene), { cam: null, parts: [], peng: { x: 106, tx: 106, state: 'idle', until: 0, face: -1, home: true } });

  const C = SA.Compare = {
    t: Date.now(), win: '3d', playing: false, scenes: {}, open: {}, pickFor: null,
    ids() { return (Store.data.compare || []).filter(id => SA.resortById[id]).slice(0, MAX); },
    has(id) { return this.ids().includes(id); },
    set(ids) { Store.set('compare', ids.slice(0, MAX)); this.changed(); },
    add(id) {
      const ids = this.ids(); if (ids.includes(id)) return true;
      if (ids.length >= MAX) { SA.App.toast('Comparison is full (4). Remove one first.'); return false; }
      this.set(ids.concat(id)); SA.App.toast('Added to Compare (' + (ids.length + 1) + ' of 4)'); return true;
    },
    toggle(id) { if (this.has(id)) this.remove(id); else this.add(id); },
    remove(id) { this.set(this.ids().filter(x => x !== id)); },
    move(id, d) { const ids = this.ids(), i = ids.indexOf(id), j = i + d; if (i < 0 || j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; this.set(ids); },
    replace(oldId, id) { const ids = this.ids(); if (ids.includes(id)) return; const i = ids.indexOf(oldId); if (i < 0) return; ids[i] = id; this.set(ids); },
    changed() {
      const ids = this.ids();
      ids.forEach(id => { if (!this.scenes[id]) this.scenes[id] = mkScene(); });
      SA.App.compareTray && SA.App.compareTray();
      if (S.view === 'compare') { this.load(); this.build(); }
    },
    // Tier 4: compared resorts get full detail (three levels, 16 days). Loaded once, then served from memory.
    load() {
      for (const id of this.ids()) {
        const r = SA.resortById[id];
        Data.loadDetail(r).then(() => { if (S.view === 'compare') { this.syncWin(); this.build(); } }).catch(() => { this.build(); });
        SA.Adv.load(r);
      }
    },
    series(id) { const d = Data.detail[id]; return (d && d.mid) || Data.mid[id] || null; },
    mode() { return Store.data.cmpMode || 'absolute'; },
    // time at each resort: the same instant, or the same wall-clock time as the first column
    timeFor(id) {
      const ids = this.ids(); if (this.mode() !== 'local' || !ids.length) return this.t;
      const s0 = this.series(ids[0]), s = this.series(id); if (!s0 || !s) return this.t;
      return this.t + (s0.utcOffset - s.utcOffset) * 1000;
    },
    range() {
      const n = S.now, h = WIN[this.win];
      return [n, n + h * HOUR];
    },
    syncWin() {
      const ext = this.ids().length > 0 && this.ids().every(id => { const d = Data.detail[id]; return d && (d.mid.t0 + (d.mid.n - 1) * 3600) * 1000 >= S.now + 330 * HOUR; });
      if (this.win === '14d' && !ext) this.win = '7d';
      document.querySelectorAll('#cmp-win button').forEach(b => { b.classList.toggle('on', b.dataset.w === this.win); b.setAttribute('aria-pressed', b.dataset.w === this.win); if (b.dataset.w === '14d') b.disabled = !ext; });
      const [a, z] = this.range(); this.t = Math.max(a, Math.min(z, this.t));
      const sl = $('cmp-slider'); if (sl) { sl.min = a; sl.max = Math.max(z, a + 1); sl.step = HOUR; sl.value = this.t; sl.disabled = this.win === 'now'; }
    },

    /* ---------- values at a resort's time ---------- */
    values(id) {
      const r = SA.resortById[id], s = this.series(id), det = Data.detail[id], t = this.timeFor(id);
      const [, z] = this.range(), span = z - this.range()[0], tz = Math.max(t, t + span - (this.t - this.range()[0]));
      const v = { r, s, t, ok: !!s };
      if (!s) return v;
      const x = ix(s, t), xe = ix(s, Math.min(tz, (s.t0 + s.n - 1) * 3600 * 1000));
      const inRange = x >= 0 && x <= s.n - 1;
      if (!inRange) { v.ok = false; v.outOfRange = true; return v; }
      v.score = Snow.rideScore(s, x, Store.data.style, Store.data.windSens); v.x = x; v.depth = at(s.depth, x); v.fresh = nearest(s.fresh, x); v.type = nearest(s.type, x);
      v.p24 = sum(s.est, x - 24, x); v.p48 = sum(s.est, x - 48, x); v.p72 = sum(s.est, x - 72, x);
      v.next = this.win === 'now' ? null : sum(s.est, x, xe); v.depthEnd = this.win === 'now' ? null : at(s.depth, xe);
      v.slr = nearest(s.slr, x); v.rate = nearest(s.est, x); v.fl = at(s.fl, x);
      v.Tmid = at(s.temp, x); v.Tbase = det && det.base ? at(det.base.temp, ix(det.base, t)) : null; v.Ttop = det && det.top ? at(det.top.temp, ix(det.top, t)) : null;
      v.wind = at(s.wind, x); v.gust = at(s.gust, x); v.vis = at(s.vis, x); v.cloud = at(s.cloud, x);
      v.conf = Snow.confidence((t - S.now) / HOUR);
      v.utcOffset = s.utcOffset; v.fetchedAt = s.fetchedAt;
      // daytime averages across the window, for recommendations
      const hrs = []; const x1 = this.win === 'now' ? x : xe;
      for (let i = Math.floor(x); i <= Math.max(Math.floor(x), Math.floor(x1)); i++) { const lh = Snow.localHour(s, (s.t0 + i * 3600) * 1000); if (this.win === 'now' || (lh >= 9 && lh <= 15)) hrs.push(i); }
      const mean = arr => { const a = hrs.map(i => arr[i]).filter(q => q != null); return a.length ? a.reduce((p, q) => p + q, 0) / a.length : null; };
      v.dayGust = mean(s.gust); v.dayVis = mean(s.vis);
      v.scoreFor = style => { const a = hrs.map(i => Snow.rideScore(s, i, style, Store.data.windSens)).filter(q => q != null); return a.length ? a.reduce((p, q) => p + q, 0) / a.length : null; };
      const home = Store.data.home; v.km = home ? Snow.haversine(home.lat, home.lon, r.lat, r.lon) : null;
      v.adv = SA.Adv.at(r, t).filter(a => SA.Adv.rank(a) >= 2);
      return v;
    },

    /* ---------- deterministic recommendations ---------- */
    weights() { return Object.assign({}, DEFAULT_W, Store.data.cmpWeights || {}); },
    recommend(V) {
      const prefs = (Store.data.cmpPrefs && Store.data.cmpPrefs.length) ? Store.data.cmpPrefs : ['deep'];
      const styles = [...new Set(prefs.map(p => PREFS[p].style))];
      const viable = V.filter(v => v.ok && v.r.status !== 'closed');
      const closed = V.filter(v => v.r.status === 'closed').map(v => v.r.name);
      const out = { picks: [], closed, notes: [] };
      if (viable.length < 2) { out.notes.push(viable.length ? 'Add another resort with forecast data to get recommendations.' : 'Recommendations appear when forecasts have loaded.'); return out; }
      const q = v => { const a = styles.map(st => v.scoreFor(st)).filter(x => x != null); return a.length ? a.reduce((p, c) => p + c, 0) / a.length : null; };
      const raw = {
        quality: viable.map(q),
        snow: viable.map(v => (v.fresh || 0) + (v.next || 0)),
        terrain: viable.map(() => null),                       // no live lift or terrain feed: never guessed
        wind: viable.map(v => v.dayGust),
        vis: viable.map(v => v.dayVis == null ? null : Math.min(10000, v.dayVis)),
        travel: viable.map(v => v.km),
      };
      const lowerBetter = { wind: true, travel: true };
      const norm = {}, used = [], unused = [];
      for (const [k] of CATS) {
        const a = raw[k];
        if (a.some(x => x == null)) { unused.push(k); continue; }
        const lo = Math.min(...a), hi = Math.max(...a);
        norm[k] = a.map(x => hi === lo ? 1 : (lowerBetter[k] ? (hi - x) / (hi - lo) : (x - lo) / (hi - lo)));
        used.push(k);
      }
      const W = this.weights(), wsum = used.reduce((p, k) => p + (W[k] || 0), 0);
      const label = k => CATS.find(c => c[0] === k)[1].toLowerCase();
      if (unused.length) out.notes.push('Not scored: ' + unused.map(k => label(k) + (k === 'terrain' ? ' (no live lift or terrain data)' : k === 'travel' ? (Store.data.home ? ' (missing for a resort)' : ' (set a home location)') : ' (missing for a resort)')).join(', ') + '. Their weight is shared among the rest.');
      const pick = (title, idx, why) => out.picks.push({ title, v: idx == null ? null : viable[idx], why });
      const best = (arr, low) => { let bi = null; arr.forEach((x, i) => { if (x == null) return; if (bi == null || (low ? x < arr[bi] : x > arr[bi])) bi = i; }); return bi; };
      // best powder: only where the surface is actually powder
      const pw = viable.map(v => POWDER.has(v.type) ? v.scoreFor('powder') : null);
      let i = best(pw);
      pick('Best powder', i != null && pw[i] >= 50 ? i : null, i != null && pw[i] >= 50 ? this.why(viable[i], 'powder') : 'None of these has powder on the surface at this time.');
      const cv = viable.map(v => v.scoreFor('carving')); i = best(cv);
      pick('Best carving', i, i != null ? this.why(viable[i], 'carving') : 'No surface estimate yet.');
      i = best(raw.vis); pick('Best visibility', i, i != null ? `${U.vis(raw.vis[i])} average daytime visibility${raw.vis.filter(x => x != null).every(x => x >= 9000) ? '; all are clear' : ''}.` : 'No visibility data.');
      i = best(raw.wind, true); pick('Lowest wind', i, i != null ? `Daytime gusts average ${U.wind(raw.wind[i])}${viable.length > 1 ? ' (highest here ' + U.wind(Math.max(...raw.wind.filter(x => x != null))) + ')' : ''}.` : 'No wind data.');
      pick('Most available terrain', null, 'Needs live lift and terrain status, which is not connected for any resort.');
      i = best(raw.snow); pick('Most expected snowfall', raw.snow[i] >= 0.5 ? i : null, raw.snow[i] >= 0.5 ? `${U.snow(viable[i].next || 0)} forecast${viable[i].fresh ? ' on top of ' + U.snow(viable[i].fresh) + ' fresh' : ''}.` : 'No meaningful snowfall at any of these.');
      i = best(raw.travel, true); pick('Shortest commute', i, i != null ? `${U.dist(raw.travel[i])} in a straight line from home (driving distance is not available).` : 'Set a home location in Settings.');
      if (wsum > 0) {
        const total = viable.map((v, j) => used.reduce((p, k) => p + (W[k] || 0) / wsum * norm[k][j], 0));
        i = best(total);
        const top = used.filter(k => norm[k][i] >= 0.99).map(label);
        pick('Best overall match', i, `Leads on ${top.length ? top.join(', ') : 'the weighted balance'} with your weights (${used.map(k => label(k) + ' ' + Math.round((W[k] || 0) / wsum * 100) + '%').join(', ')}).`);
        out.total = viable.map((v, j) => ({ id: v.r.id, score: Math.round(total[j] * 100) }));
      } else pick('Best overall match', null, 'All weights are zero.');
      return out;
    },
    why(v, style) {
      const bits = [];
      if ((v.next || 0) >= 1) bits.push(U.snow(v.next) + ' forecast');
      if ((v.fresh || 0) >= 1) bits.push(U.snow(v.fresh) + ' fresh on the surface');
      if (v.type) bits.push(TYPES[v.type].label.toLowerCase());
      if (v.Tmid != null) bits.push(U.temp(v.Tmid) + ' at mid-mountain');
      if (v.dayGust != null) bits.push((v.dayGust < 30 ? 'light' : v.dayGust < 50 ? 'moderate' : 'strong') + ' gusts (' + U.wind(v.dayGust) + ')');
      return (style === 'powder' ? 'Best for powder: ' : 'Best for carving: ') + bits.slice(0, 4).join(', ') + '.';
    },

    /* ---------- view ---------- */
    build() {
      const ids = this.ids(), el = $('cmp-body'); if (!el) return;
      this.syncWin();
      $('cmp-count').textContent = ids.length + ' of ' + MAX;
      document.querySelectorAll('#cmp-mode button').forEach(b => b.classList.toggle('on', b.dataset.m === this.mode()));
      document.querySelectorAll('#cmp-units button').forEach(b => b.classList.toggle('on', b.dataset.u === Store.data.units));
      $('cmp-ctl').hidden = $('cmp-save').hidden = $('cmp-share').hidden = !ids.length; $('cmp-diff').setAttribute('aria-pressed', !!Store.data.cmpDiff); $('cmp-diff').classList.toggle('on', !!Store.data.cmpDiff);
      if (!ids.length) { el.innerHTML = this.emptyHTML(); $('cmp-recs').innerHTML = ''; this.rendered = ''; return; }
      const add = ids.length < MAX, near = this.nearby();
      const names = ids.map((id, i) => `<th data-col="${id}"><button class="cmp-name" data-cmp-replace="${id}" aria-label="Replace ${esc(SA.resortById[id].name)}"><b>${SA.MapMountainIcon.svg()}${esc(SA.resortById[id].name)}</b><small>${esc(SA.placeOf(SA.resortById[id]))}</small></button></th>`).join('');
      const cols = ids.map((id, i) => `<th data-col="${id}"><span class="cmp-tools"><button class="mini" data-cmp-move="${id}" data-d="-1" aria-label="Move ${esc(SA.resortById[id].name)} left" ${i ? '' : 'disabled'}>${SA.icon('left')}</button><button class="mini" data-cmp-move="${id}" data-d="1" aria-label="Move ${esc(SA.resortById[id].name)} right" ${i < ids.length - 1 ? '' : 'disabled'}>${SA.icon('right')}</button><button class="mini" data-cmp-remove="${id}" aria-label="Remove ${esc(SA.resortById[id].name)}">${SA.icon('x')}</button></span>
          <canvas class="cmp-scene" data-scene="${id}" role="img"></canvas>
          <div class="cmp-big num" data-big="${id}">–</div><div class="cmp-sub" data-sub="${id}"></div>
          <div class="cmp-adv" data-adv="${id}"></div></th>`).join('') + (add ? `<th><button class="addbtn" data-cmp-add>${SA.icon('plus')}Add resort</button></th>` : '');
      const grp = (key, title, rows) => `<tbody class="cmp-g ${this.open[key] === false ? 'shut' : ''}" data-g="${key}"><tr class="cmp-gh"><th colspan="${ids.length + 2}"><button data-cmp-group="${key}" aria-expanded="${this.open[key] !== false}">${title}</button></th></tr>` +
        rows.map(([k, l]) => `<tr><th scope="row">${l}</th>${ids.map(id => `<td class="num" data-m="${k}" data-r="${id}">…</td>`).join('')}${ids.length < MAX ? '<td></td>' : ''}</tr>`).join('') + '</tbody>';
      el.innerHTML = `${near.length && add ? `<div class="chips scrollx" style="margin-bottom:8px">${near.map(r => `<button class="chip" data-cmp-near="${r.id}">${SA.icon('plus')}${esc(r.name)}</button>`).join('')}</div>` : ''}<div class="cmp-stick"><table class="cmp4"><tr><th class="cmp-lab"></th>${names}${add ? '<th></th>' : ''}</tr></table></div><div class="cmp-scroll"><table class="cmp4"><thead><tr><th class="cmp-lab"></th>${cols}</tr></thead>
        ${grp('snow', 'Snow conditions', [['depth', 'Snow depth'], ['fresh', 'Fresh snow on top'], ['p24', 'Past 24 h'], ['p48', 'Past 48 h'], ['p72', 'Past 72 h'], ['next', 'Forecast snowfall'], ['depthEnd', 'Depth at end of window'], ['type', 'Snow quality'], ['score', 'Ride score'], ['slr', 'Snow-to-liquid ratio'], ['rate', 'Snowfall rate'], ['fl', 'Freezing level']])}
        ${grp('wx', 'Weather', [['Tbase', 'Base temp'], ['Tmid', 'Mid-mountain temp'], ['Ttop', 'Summit temp'], ['wind', 'Wind'], ['gust', 'Gusts'], ['vis', 'Visibility'], ['pop', 'Precipitation chance'], ['cloud', 'Cloud cover'], ['conf', 'Forecast confidence']])}
        ${grp('ops', 'Mountain operations', [['terrain', 'Terrain open'], ['liftsOpen', 'Lifts running'], ['liftsMapped', 'Lifts (mapped)'], ['trails', 'Trails open'], ['runsMapped', 'Runs (mapped)'], ['top', 'Summit'], ['base', 'Base'], ['vert', 'Vertical'], ['opstat', 'Operating status'], ['closures', 'Scheduled closures'], ['advs', 'Active advisories']])}
        ${grp('travel', 'Travel', [['dist', 'Distance from home'], ['drive', 'Driving time'], ['roads', 'Highway conditions'], ['chains', 'Chain controls'], ['closed', 'Road closures'], ['parking', 'Parking'], ['cost', 'Trip cost']])}
        </table></div>
        <p class="note">Forecast values are Open-Meteo model estimates at mid-mountain unless a level is named. "Not connected" means Waddle has no live source for that resort; nothing is assumed. Lift and run counts are what is mapped in OpenStreetMap, not what is running.</p>`;
      this.rendered = ids.join(',');
      const a = el.querySelector('.cmp-stick'), b = el.querySelector('.cmp-scroll'); b.addEventListener('scroll', () => { a.scrollLeft = b.scrollLeft; }, { passive: true });
      this.renderValues();
    },
    renderValues() {
      const ids = this.ids(); if (!ids.length || this.rendered !== ids.join(',')) return;
      const V = ids.map(id => this.values(id));
      const NA = '<span class="na">Not connected</span>', NONE = '<span class="na">Not available</span>';
      const fmt = {
        depth: v => v.depth == null ? NONE : U.snow(v.depth), fresh: v => U.snow(v.fresh || 0), p24: v => U.snow(v.p24 || 0), p48: v => U.snow(v.p48 || 0), p72: v => U.snow(v.p72 || 0),
        next: v => v.next == null ? '<span class="na">Pick a window</span>' : U.snow(v.next), depthEnd: v => v.depthEnd == null ? (this.win === 'now' ? '<span class="na">Pick a window</span>' : NONE) : U.snow(v.depthEnd),
        type: v => v.type ? `<i class="dot" style="background:${TYPES[v.type].color}"></i> ${TYPES[v.type].short}` : NONE,
        score: v => v.score == null ? NONE : v.score + '<small>' + Snow.STYLES[Store.data.style].label.toLowerCase() + '</small>',
        slr: v => v.slr == null || !(v.rate > 0) ? '<span class="na">No snowfall</span>' : Math.round(v.slr) + ':1', rate: v => v.rate ? U.snow(v.rate, 1) + '/h' : '0', fl: v => v.fl == null ? NONE : U.elev(v.fl),
        Tbase: v => v.Tbase == null ? NONE : U.temp(v.Tbase), Tmid: v => v.Tmid == null ? NONE : U.temp(v.Tmid), Ttop: v => v.Ttop == null ? NONE : U.temp(v.Ttop),
        wind: v => v.wind == null ? NONE : U.wind(v.wind), gust: v => v.gust == null ? NONE : U.wind(v.gust), vis: v => v.vis == null ? NONE : U.vis(v.vis),
        pop: () => '<span class="na">Not in forecast</span>', cloud: v => v.cloud == null ? NONE : Math.round(v.cloud) + '%', conf: v => v.conf ? v.conf.label : NONE,
        terrain: () => NA, liftsOpen: () => NA, trails: () => NA, opstat: v => v.r.status === 'closed' ? '<b>Closed permanently</b><small>OpenStreetMap</small>' : NA, closures: () => NA, parking: () => NA,
        liftsMapped: v => v.r.lifts == null ? NONE : v.r.lifts + '<small>OpenStreetMap</small>', runsMapped: v => v.r.runs == null ? NONE : v.r.runs + '<small>OpenStreetMap</small>',
        top: v => v.r.top == null ? NONE : U.elev(v.r.top), base: v => v.r.base == null ? NONE : U.elev(v.r.base), vert: v => v.r.top == null || v.r.base == null ? NONE : U.elev(v.r.top - v.r.base),
        advs: v => { const a = v.adv || []; if (!a.length) return SA.Adv.official[v.r.id] ? '<span class="na">None found</span>' : '<span class="na">Checking…</span>'; const sv = SA.Adv.SEV[a[0].severity]; return `<span class="sevchip" style="background:${sv.color};color:${sv.ink}">${sv.label}</span>${a.length > 1 ? ' +' + (a.length - 1) : ''}<small>${esc(a[0].title)}</small>`; },
        dist: v => v.km == null ? '<span class="na">Set home</span>' : U.dist(v.km) + '<small>straight line</small>', drive: () => NONE,
        roads: v => this.road(v, null), chains: v => this.road(v, 'chain'), closed: v => this.road(v, 'closed'), cost: () => NONE,
      };
      document.querySelectorAll('#cmp-body td[data-m]').forEach(td => {
        const v = V[ids.indexOf(td.dataset.r)]; if (!v) return;
        let h;
        if (!v.s && !['liftsMapped', 'runsMapped', 'top', 'base', 'vert', 'opstat', 'terrain', 'liftsOpen', 'trails', 'closures', 'parking', 'dist', 'drive', 'cost', 'advs', 'roads', 'chains', 'closed'].includes(td.dataset.m)) h = '<span class="na">Loading…</span>';
        else if (v.outOfRange && !['liftsMapped', 'runsMapped', 'top', 'base', 'vert'].includes(td.dataset.m)) h = '<span class="na">Outside forecast</span>';
        else h = fmt[td.dataset.m](v);
        if (td.dataset.h !== h) { td.dataset.h = h; td.innerHTML = h; }
      });
      // best value in each row, and rows where every resort is the same
      const BEST = { depth: 1, fresh: 1, p24: 1, p48: 1, p72: 1, next: 1, depthEnd: 1, score: 1, vis: 1, wind: -1, gust: -1, dist: -1 }, get = { dist: v => v.km };
      document.querySelectorAll('#cmp-body tr').forEach(tr => {
        const c = [...tr.querySelectorAll('td[data-m]')]; if (!c.length) return; const m = c[0].dataset.m, dir = BEST[m];
        const nums = c.map(td => { const v = V[ids.indexOf(td.dataset.r)]; return !v ? null : get[m] ? get[m](v) : v[m]; }), ok = nums.filter(x => typeof x === 'number'), top = ok.length > 1 ? (dir < 0 ? Math.min(...ok) : Math.max(...ok)) : null;
        const tied = c.filter((td, i) => nums[i] === top || (top != null && nums[i] != null && c[nums.indexOf(top)].textContent === td.textContent)).length;
        c.forEach((td, i) => { const b = !!dir && top != null && nums[i] === top && tied === 1; td.classList.toggle('best', b); if (b) td.setAttribute('aria-label', td.textContent + ', best'); else td.removeAttribute('aria-label'); });
        tr.classList.toggle('same', !!Store.data.cmpDiff && c.length > 1 && c.every(td => td.textContent === c[0].textContent));
      });
      // headline per column: new snow in the window (or depth at NOW)
      for (const v of V) {
        const big = document.querySelector(`[data-big="${v.r.id}"]`), sub = document.querySelector(`[data-sub="${v.r.id}"]`), adv = document.querySelector(`[data-adv="${v.r.id}"]`);
        if (!big) continue;
        const hb = !v.ok ? '–' : this.win === 'now' ? U.snow(v.depth || 0) : '+' + U.snow(v.next || 0);
        const hs = !v.s ? 'Loading forecast…' : !v.ok ? 'Outside this forecast' : (this.win === 'now' ? 'deep · ' : 'new snow · ') + (v.type ? TYPES[v.type].label : 'no estimate') + ' · ' + SA.fmtTime(v.t, v.utcOffset);
        if (big.textContent !== hb) big.textContent = hb;
        if (sub.textContent !== hs) sub.textContent = hs;
        const crit = (v.adv || []).filter(a => !a.predicted && SA.Adv.rank(a) >= 4)[0];
        const ha = crit ? `<span class="sevchip" style="background:${SA.Adv.SEV.critical.color};color:${SA.Adv.SEV.critical.ink}">Critical</span> ${esc(crit.title)}` : '';
        if (adv.innerHTML !== ha) adv.innerHTML = ha;
      }
      this.recsHTML(V);
      const lbl = $('cmp-time');
      if (lbl) {
        const v0 = V.find(v => v.s);
        const tt = v0 ? SA.fmtTime(this.t, v0.utcOffset) + (this.mode() === 'local' ? ' at each resort (local time of ' + v0.r.name + ')' : ' at ' + v0.r.name + ' · same moment everywhere') : '';
        if (lbl.textContent !== tt) lbl.textContent = tt;
      }
    },
    // resorts within 150 km of the first compared one, largest first
    nearby() {
      const ids = this.ids(), r = SA.resortById[ids[0]]; if (!r) return [];
      return SA.World.near(r.lat, r.lon, 150).map(o => o.r).filter(q => !ids.includes(q.id) && q.kind === 'alpine').sort((a, b) => b.size - a.size).slice(0, 6);
    },
    emptyHTML() {
      const st = Store.data, sets = [], S4 = (t, l) => { l = l.map(x => typeof x === 'string' ? SA.resortById[x] : x).filter(Boolean).slice(0, 4); if (l.length > 1) sets.push([t, l]); };
      S4('Your favorites', st.favorites); const last = SA.resortById[st.last]; if (last) { const g = SA.regionOf(last); S4(g ? g.name : 'Around ' + last.name, [last].concat(SA.World.near(last.lat, last.lon, 150).map(o => o.r).filter(r => r.id !== last.id && r.kind === 'alpine').sort((a, b) => b.size - a.size))); }
      if (!sets.some(s => s[0] === 'Lake Tahoe')) S4('Lake Tahoe', ['palisades', 'heavenly', 'northstar', 'kirkwood']); S4('Colorado', ['vail', 'abasin', 'copper', 'winterpark', 'keystone']); S4('Hokkaido', ['niseko', 'rusutsu', 'furano', 'kiroro']);
      return `<p class="note" style="margin:4px 0 14px">See up to four resorts side by side, on one timeline and one snow scale.</p><button class="btn" data-cmp-add>Choose resorts</button><h2>Or start with</h2>` + sets.slice(0, 4).map(([t, l]) => `<button class="pickrow" data-cmp-set="${l.map(r => r.id).join(',')}">${SA.MapMountainIcon.svg()}<span class="t"><b>${esc(t)}</b><small>${l.map(r => esc(r.name)).join(', ')}</small></span>${SA.icon('right')}</button>`).join('');
    },
    road(v, kind) {
      const roads = (SA.Adv.list(v.r) || []).filter(a => a.category === 'road' && !a.placeholder);
      if (!SA.Adv.Providers.caltrans.applies(v.r)) return '<span class="na">Not connected</span>';
      if (!SA.Adv.official[v.r.id]) return '<span class="na">Checking…</span>';
      const hit = roads.filter(a => kind === 'chain' ? /chain|R-[123]/i.test(a.title + a.description) : kind === 'closed' ? a.severity === 'critical' : true);
      const top = hit.sort((a, b) => SA.Adv.rank(b) - SA.Adv.rank(a))[0];
      if (!top) return kind === 'closed' ? '<span class="na">None reported</span><small>Caltrans</small>' : '<span class="na">No report</span>';
      const sv = SA.Adv.SEV[top.stale ? 'unknown' : top.severity];
      return `<span class="sevchip" style="background:${sv.color};color:${sv.ink}">${top.stale ? 'Outdated' : sv.label}</span><small>${esc(top.title)} · Caltrans</small>`;
    },
    recsHTML(V) {
      const el = $('cmp-recs'); if (!el) return;
      const R = this.recommend(V), W = this.weights(), wsum = Object.values(W).reduce((p, q) => p + q, 0) || 1;
      const prefs = Store.data.cmpPrefs && Store.data.cmpPrefs.length ? Store.data.cmpPrefs : ['deep'];
      const crit = V.filter(v => (v.adv || []).some(a => !a.predicted && SA.Adv.rank(a) >= 3));
      const h = `
        ${crit.length ? `<div class="cmp-alert"><b>Advisories in effect</b> (shown apart from scores): ${crit.map(v => `${esc(v.r.name)}: ${esc(v.adv.filter(a => !a.predicted)[0].title)}`).join(' · ')}</div>` : ''}
        <h2>Recommendations</h2><div class="cmp-picks">${R.picks.map(p => `<div class="pick ${p.v ? '' : 'none'}"><small>${p.title}</small><b>${p.v ? esc(p.v.r.name) : '—'}</b><p>${esc(p.why)}</p></div>`).join('')}</div>
        ${R.closed.length ? `<p class="note">Left out as destinations: ${R.closed.map(esc).join(', ')} (closed permanently in OpenStreetMap).</p>` : ''}
        ${R.notes.map(n => `<p class="note">${esc(n)}</p>`).join('')}
        <p class="note">Scores compare conditions only. They are not safety ratings.</p>
        <details class="cmp-tune"><summary>Your priorities</summary>
          <div class="lab">Riding style</div>
          <div class="chips" id="cmp-prefs">${Object.entries(PREFS).map(([k, p]) => `<button class="chip ${prefs.includes(k) ? 'on' : ''}" data-pref="${k}" aria-pressed="${prefs.includes(k)}">${p.label}</button>`).join('')}</div>
          <div class="lab">Weights <span class="note">(always total 100%)</span></div>
          ${CATS.map(([k, l]) => `<label class="wrow"><span>${l}</span><input type="range" min="0" max="100" step="5" value="${W[k]}" data-w="${k}"><b class="num">${Math.round(W[k] / wsum * 100)}%</b></label>`).join('')}
          <button class="btn quiet" id="cmp-wreset">Default weights</button>
        </details>`;
      if (el.dataset.h !== h) {
        const open = el.querySelector('details.cmp-tune') && el.querySelector('details.cmp-tune').open;
        el.dataset.h = h; el.innerHTML = h;
        if (open) el.querySelector('details.cmp-tune').open = true;
      }
    },
    frame(time, dt) {
      if (this.playing) {
        const [a, z] = this.range(); let t = this.t + dt * (z - a) / 20; if (t > z) t = a; this.t = t;
        const sl = $('cmp-slider'); if (sl) sl.value = t;
      }
      const ids = this.ids(); if (!ids.length) return;
      if (this.rendered !== ids.join(',')) this.build();
      this.renderValues();
      // shared scale: every mini scene uses the camera for the deepest snow among the compared resorts
      const states = ids.map(id => { const s = this.series(id); if (!s) return null; const t = this.timeFor(id), x = ix(s, t), xn = ix(s, S.now); if (x < 0 || x > s.n - 1) return null; const st = SA.Forecast.sceneState(s, x, xn, Math.abs(t - S.now) < 30 * 60e3); st.localHour = ((t / 1000 + s.utcOffset) % 86400 + 86400) % 86400 / 3600; st.compact = true; return st; });
      const deep = Math.max(0, ...states.filter(Boolean).map(st => Math.max(st.depth || 0, st.depthNow || 0)));
      // and one width for the camera, so columns of different widths still share a vertical scale
      const camW = Math.min(...[...document.querySelectorAll('canvas[data-scene]')].map(c => c.clientWidth || 1e9));
      ids.forEach((id, i) => {
        const c = document.querySelector(`canvas[data-scene="${id}"]`); if (!c) return;
        const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return; { const q = c.getBoundingClientRect(); if (q.bottom < 0 || q.top > innerHeight) return; }
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
        const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const st = states[i];
        if (!st) { ctx.fillStyle = '#74c4fb'; ctx.fillRect(0, 0, w, h); return; }
        st.camDepth = deep; st.camW = camW;
        const sc = this.scenes[id] || (this.scenes[id] = mkScene());
        sc.draw(ctx, w, h, st, time, dt, SA.reduced());
        c.setAttribute('aria-label', SA.resortById[id].name + ': snow depth ' + (st.depth == null ? 'unknown' : U.snow(st.depth)) + ' on a scale shared by all compared resorts.');
      });
    },
    // animate only while a mini scene is on screen
    animating() { return this.playing || (!SA.reduced() && [...document.querySelectorAll('canvas[data-scene]')].some(c => { const b = c.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; })); },

    /* ---------- save and share ---------- */
    url() {
      const p = new URLSearchParams({ ids: this.ids().join(','), mode: this.mode(), win: this.win });
      return location.origin + location.pathname + '#compare?' + p.toString();
    },
    fromHash(h) {
      const q = h.split('?')[1]; if (!q) return false;
      const p = new URLSearchParams(q), ids = (p.get('ids') || '').split(',').filter(id => SA.resortById[id]).slice(0, MAX);
      if (ids.length) Store.set('compare', ids);
      if (p.get('mode') === 'local' || p.get('mode') === 'absolute') Store.set('cmpMode', p.get('mode'));
      if (WIN[p.get('win')] != null) this.win = p.get('win');
      history.replaceState(null, '', '#compare');
      return true;
    },
    save() {
      const ids = this.ids(); if (ids.length < 2) { SA.App.toast('Add at least two resorts first.'); return; }
      const list = (Store.data.cmpSaved || []).filter(x => x.ids.join(',') !== ids.join(','));
      list.unshift({ ids, mode: this.mode(), name: ids.map(id => SA.resortById[id].name).join(' vs '), at: Date.now() });
      Store.set('cmpSaved', list.slice(0, 12)); this.savedList(); SA.App.toast('Comparison saved on this device');
    },
    savedList() {
      const el = $('cmp-saved'); if (!el) return;
      const list = Store.data.cmpSaved || [];
      el.innerHTML = list.length ? '<div class="lab">Saved comparisons</div>' + list.map((x, i) => `<div class="savedrow"><button class="linky" data-cmp-load="${i}">${esc(x.name)}</button><button class="mini" data-cmp-del="${i}" aria-label="Delete saved comparison">${SA.icon('x')}</button></div>`).join('') : '';
    },
    async share() {
      const u = this.url();
      try { if (navigator.share) { await navigator.share({ title: 'Waddle comparison', url: u }); return; } } catch (e) { return; }
      try { await navigator.clipboard.writeText(u); SA.App.toast('Link copied'); } catch (e) { prompt('Copy this link', u); }
    },

    /* ---------- picker ---------- */
    picker(replaceId) {
      this.pickFor = replaceId || null;
      $('cmpk-title').textContent = replaceId ? 'Replace ' + SA.resortById[replaceId].name : 'Add a resort';
      $('cmpk-q').value = ''; this.pickList(''); $('dlg-cmpk').showModal(); setTimeout(() => $('cmpk-q').focus(), 50);
    },
    pickList(q) {
      const st = Store.data, ids = this.ids(), row = r => `<button class="pickrow" data-pick="${r.id}" ${ids.includes(r.id) ? 'disabled' : ''}>${SA.MapMountainIcon.svg()}<span class="t"><b>${esc(r.name)}</b><small>${esc(SA.placeOf(r))}${ids.includes(r.id) ? ' · already compared' : ''}</small></span></button>`;
      let h = '';
      if (q) { const hits = SA.World.search(q, 12); h = hits.length ? hits.map(row).join('') : '<div class="empty">No ski area matches.</div>'; }
      else {
        const sec = (t, list) => list.length ? `<div class="lab">${t}</div>` + list.map(row).join('') : '';
        const favs = st.favorites.map(id => SA.resortById[id]).filter(Boolean);
        const rec = (st.recent || []).map(id => SA.resortById[id]).filter(r => r && !st.favorites.includes(r.id)).slice(0, 6);
        const top = SA.RESORTS.map(r => ({ r, s: Data.series(r.id) })).filter(o => o.s).map(o => ({ r: o.r, v: sum(o.s.est, ix(o.s, S.now), ix(o.s, S.now) + 72) || 0 })).sort((a, b) => b.v - a.v).slice(0, 6).map(o => o.r);
        h = sec('Favorites', favs) + sec('Recently viewed', rec) + sec('Most snow in 3 days (loaded forecasts)', top) || '<div class="empty">Search for any ski area.</div>';
      }
      $('cmpk-list').innerHTML = h;
    },

    bind() {
      const v = $('v-compare');
      v.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.cmpRemove) this.remove(b.dataset.cmpRemove);
        else if (b.dataset.cmpMove) this.move(b.dataset.cmpMove, +b.dataset.d);
        else if (b.dataset.cmpReplace) this.picker(b.dataset.cmpReplace);
        else if (b.hasAttribute('data-cmp-add')) this.picker(null);
        else if (b.dataset.cmpGroup) { const k = b.dataset.cmpGroup; this.open[k] = this.open[k] === false; b.closest('tbody').classList.toggle('shut', this.open[k] === false); b.setAttribute('aria-expanded', this.open[k] !== false); }
        else if (b.dataset.pref) { let p = (Store.data.cmpPrefs || ['deep']).slice(); p = p.includes(b.dataset.pref) ? p.filter(x => x !== b.dataset.pref) : p.concat(b.dataset.pref); Store.set('cmpPrefs', p); this.renderValues(); }
        else if (b.id === 'cmp-wreset') { Store.set('cmpWeights', null); this.renderValues(); }
        else if (b.dataset.cmpLoad != null) { const x = (Store.data.cmpSaved || [])[+b.dataset.cmpLoad]; if (x) { Store.set('cmpMode', x.mode); this.set(x.ids); } }
        else if (b.dataset.cmpDel != null) { const l = (Store.data.cmpSaved || []).slice(); l.splice(+b.dataset.cmpDel, 1); Store.set('cmpSaved', l); this.savedList(); }
        else if (b.dataset.w && b.closest('#cmp-win')) { this.win = b.dataset.w; if (this.win === 'now') this.t = S.now; this.syncWin(); this.renderValues(); SA.App.render(); }
        else if (b.dataset.m && b.closest('#cmp-mode')) { Store.set('cmpMode', b.dataset.m); this.build(); }
        else if (b.dataset.u && b.closest('#cmp-units')) { Store.set('units', b.dataset.u); SA.App.settingsLabels && SA.App.settingsLabels(); this.build(); SA.App.refreshLists && SA.App.refreshLists(); }
        else if (b.id === 'cmp-play') { this.playing = !this.playing; b.innerHTML = SA.icon(this.playing ? 'pause' : 'play'); b.setAttribute('aria-label', this.playing ? 'Pause' : 'Play'); SA.App.render(); }
        else if (b.id === 'cmp-diff') { Store.set('cmpDiff', !Store.data.cmpDiff); b.setAttribute('aria-pressed', Store.data.cmpDiff); b.classList.toggle('on', Store.data.cmpDiff); this.renderValues(); }
        else if (b.dataset.cmpNear) this.add(b.dataset.cmpNear);
        else if (b.dataset.cmpSet) this.set(b.dataset.cmpSet.split(','));
        else if (b.id === 'cmp-save') this.save();
        else if (b.id === 'cmp-share') this.share();
        SA.App.render();
      });
      v.addEventListener('input', e => {
        if (e.target.id === 'cmp-slider') { this.playing = false; this.t = +e.target.value; SA.App.render(); }
        else if (e.target.dataset.w) { const W = this.weights(); W[e.target.dataset.w] = +e.target.value; Store.set('cmpWeights', W); this.renderValues(); }
      });
      $('cmpk-q').addEventListener('input', e => this.pickList(e.target.value.trim()));
      $('cmpk-list').addEventListener('click', e => {
        const b = e.target.closest('[data-pick]'); if (!b) return;
        if (this.pickFor) this.replace(this.pickFor, b.dataset.pick); else this.add(b.dataset.pick);
        $('dlg-cmpk').close();
      });
      this.savedList();
    },
  };
})(window.SA);
