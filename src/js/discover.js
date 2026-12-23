/* Discover: "Where should I ride next?" One ranked list at a time, for the world, near home or favorites. */
(function (SA) {
  'use strict';
  const { Snow, Data, Store, U, HOUR, esc } = SA, S = SA.S, $ = id => document.getElementById(id);
  const { TYPES, STYLES, ix, at, nearest, sum } = Snow, POWDER = SA.POWDER;
  const PINK = '<g class="far"><path d="M150 190 262 62Q276 48 290 62L336 112 352 98Q362 90 372 98L420 150V190Z"/></g><path class="cap" d="M240 87 262 62Q276 48 290 62L311 85 296 80 284 92 270 78 256 94Z"/><path class="near" d="M-2400 176H0Q110 150 230 168T400 158V190H0Z"/>';
  const penguin = () => `<svg viewBox="-8 0 112 102" aria-hidden="true"><path d="M12 94q9-15 26-6q12 11-4 11H18q-8 0-6-5M56 94q9-15 26-6q12 11-4 11H62q-8 0-6-5" fill="#ffac33"/><path d="M14 60Q16 3 50 3T86 60Q90 95 50 95T14 60" fill="#1b2a5c"/><path d="M22 61Q17 8 50 23Q83 8 78 61Q77 90 50 90T22 61" fill="#eef3ff"/><circle cx="38" cy="32" r="4" fill="#101e47"/><circle cx="62" cy="32" r="4" fill="#101e47"/><circle cx="39" cy="31" r="1.2" fill="#fff"/><circle cx="63" cy="31" r="1.2" fill="#fff"/><path d="M42 39Q50 31 58 39L50 44Z" fill="#ffac33"/><path d="M19 49Q-5 72 7 78Q21 75 25 52M81 49Q105 72 93 78Q79 75 75 52" fill="#1b2a5c"/><path d="M78 45L99 67L86 76L68 51" fill="#e9393f"/><path d="M16 42Q50 52 84 42Q94 48 84 57Q50 66 16 57Q6 48 16 42" fill="#ff5b4a"/></svg>`;
  SA.penguinSVG = penguin;
  /* Powder index: how the surface rides (wind and visibility included), plus fresh depth and cold that keeps it dry. */
  function powder(s, x) {
    const ty = nearest(s.type, x); if (!POWDER.has(ty)) return null;
    const sc = Snow.rideScore(s, x, 'powder', Store.data.windSens), fresh = nearest(s.fresh, x) || 0, T = at(s.temp, x);
    return sc == null || sc < 40 ? null : sc * 0.6 + Math.min(40, fresh) * 0.75 + (T == null ? 0 : Math.max(0, Math.min(10, -T)));
  }
  const pSub = h => 'last ' + (h === 24 ? '24 hours' : h === 48 ? '48 hours' : '3 days'), nSub = h => 'next ' + (h === 24 ? '24 hours' : h === 72 ? '3 days' : '7 days');
  /* Each ranking returns { k: sort value, v: shown amount, sub, x: hour used for icon and surface } or null. */
  const CATS = {
    powder: { label: 'Best powder', icon: 'quality', how: 'Resorts with fresh, dry snow on the surface now, ranked by snow depth on top, estimated surface, wind, visibility and cold.', empty: 'No fresh powder on the surface here right now.', get: (r, s, x) => { const k = powder(s, x); return k == null ? null : { k, v: U.snow(nearest(s.fresh, x)), sub: 'fresh on top' }; } },
    past: { label: 'Most snow', icon: 'flake', win: ['discPast', [[24, '24 hours'], [48, '48 hours'], [72, '3 days']]], how: 'Estimated new snow that has already fallen. A 7-day look back is only available on a resort’s own page.', empty: 'No new snow in this period.', get: (r, s, x) => { const h = Store.data.discPast, v = sum(s.est, x - h, x); return v >= 1 ? { k: v, v: U.snow(v), sub: pSub(h) } : null; } },
    storm: { label: 'Storms ahead', icon: 'snow', win: ['discNext', [[24, '24 hours'], [72, '3 days'], [168, '7 days']]], how: 'Estimated new snow in the forecast. Beyond five days confidence is low.', empty: 'No new snow in the forecast for this period.', get: (r, s, x) => { const h = Store.data.discNext, v = sum(s.est, x, x + h); return v >= 1 ? { k: v, v: U.snow(v), sub: nSub(h), x: null } : null; } },
    weekend: { label: 'This weekend', icon: 'score', how: 'The better of Saturday and Sunday at 10 in the morning, scored for your riding style.', empty: 'No weekend forecast is loaded.', get: (r, s) => { let b = null; for (let d = 0; d <= 7; d++) { const t = SA.localAt(s, d, 10), wd = new Date(t + s.utcOffset * 1000).getUTCDay(); if ((wd !== 6 && wd !== 0) || t < S.now - 3 * HOUR) continue; const x = ix(s, t), sc = Snow.rideScore(s, x, Store.data.style, Store.data.windSens); if (sc && (!b || sc > b.k)) b = { k: sc, v: sc + '/100', sub: SA.dayName(t, s.utcOffset), x }; if (wd === 0) break; } return b; } },
    near: { label: 'Closest to you', icon: 'home', home: true, how: 'Straight-line distance from your home, for resorts that score 40 or more now.', empty: 'Nothing nearby scores 40 or more right now.', get: (r, s, x) => { const h = Store.data.home, sc = Snow.rideScore(s, x, Store.data.style, Store.data.windSens), d = Snow.haversine(h.lat, h.lon, r.lat, r.lon); return sc >= 40 ? { k: -d, v: U.dist(d), sub: 'score ' + sc } : null; } },
    gems: { label: 'Hidden gems', icon: 'star', how: 'Smaller hills, with one to eight mapped lifts, that have powder now or 10 cm or more coming in 3 days.', empty: 'No small hill stands out here right now.', get: (r, s, x) => { if (!(r.lifts >= 1 && r.lifts <= 8) || r.kind === 'nordic') return null; const k = powder(s, x), n = sum(s.est, x, x + 72) || 0; if (k == null && n < 10) return null; return { k: (k || 0) + n, v: U.snow(n), sub: 'next 3 days' }; } },
  };

  Object.assign(SA.App, {
    pool() {
      const st = Store.data, sc = st.discScope;
      if (sc === 'favs') return st.favorites.map(id => SA.resortById[id]).filter(Boolean);
      if (sc === 'near') return st.home ? SA.World.near(st.home.lat, st.home.lon, st.discKm).map(o => o.r) : [];
      return SA.World.inArea(st.discArea);
    },
    areaName() { const a = Store.data.discArea, v = a.slice(2); return !a ? 'the world' : a[0] === 'k' ? SA.CONTINENTS[v] : a[0] === 'g' ? (SA.SKI_REGIONS.find(g => g.id === v) || {}).name : a[0] === 's' ? v.slice(v.indexOf('/') + 1) : v; },
    areaOptions() {
      if (this._areas) return this._areas; const C = new Map(), P = new Map();
      for (const r of SA.World.inArea('')) { C.set(r.country, (C.get(r.country) || 0) + 1); if (['US', 'CA', 'JP', 'AU', 'CH', 'AT', 'IT', 'FR', 'DE', 'NZ'].includes(r.cc) && r.subdiv && r.subdiv !== r.country) { const k = r.country + '/' + r.subdiv; P.set(k, (P.get(k) || 0) + 1); } }
      const o = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`, grp = (l, h) => `<optgroup label="${l}">${h}</optgroup>`, az = (a, b) => a[0].localeCompare(b[0]);
      const by = {}; [...P].filter(p => p[1] > 1).sort(az).forEach(([k]) => { const i = k.indexOf('/'); (by[k.slice(0, i)] = by[k.slice(0, i)] || []).push(o('s:' + k, k.slice(i + 1))); });
      return (this._areas = o('', 'Everywhere') + grp('Continents', Object.entries(SA.CONTINENTS).map(([k, n]) => o('k:' + k, n)).join('')) + grp('Ski regions', SA.SKI_REGIONS.slice().sort((a, b) => a.name.localeCompare(b.name)).map(g => o('g:' + g.id, g.name)).join('')) + grp('Countries', [...C].sort(az).map(([k]) => o('c:' + k, k)).join('')) + Object.entries(by).map(([c, h]) => grp(c, h.join(''))).join(''));
    },
    // the largest resorts in the chosen area, at most 40, each asked for once per visit
    loadPool(pool) {
      const T = this.tried = this.tried || new Set(), st = Store.data;
      const want = (st.discScope === 'world' && !st.discArea ? SA.RESORTS.filter(r => r.curated) : pool.slice().sort((a, b) => b.size - a.size).slice(0, 40)).filter(r => !T.has(r.id) && !Data.series(r.id) && !Data.inflight[r.id]);
      if (want.length) { want.forEach(r => T.add(r.id)); Data.loadOverview(want); }   // a failed request is not repeated by itself; Try again and coming back online reset this
      return want.length;
    },
    rankRow(o, i) {
      const { r, s, q } = o, x = q.x == null ? ix(s, S.now) : q.x, ty = nearest(s.type, x), fav = Store.data.favorites.includes(r.id), cmp = SA.Compare.has(r.id), xn = Math.min(s.n - 1, x);
      return `<li><button class="go" data-id="${r.id}"><span class="n num">${i + 1}</span><span class="mid"><span class="nm" style="display:block">${esc(r.name)}</span><span class="pl" style="display:block">${esc(SA.placeOf(r))}</span></span><span class="v num">${esc(q.v)}<small>${esc(q.sub)}</small></span><span class="q">${SA.wxIcon(nearest(s.code, xn), nearest(s.day, xn))}${ty ? TYPES[ty].short : ''}</span></button>
        <button class="mini star ${fav ? 'on' : ''}" data-fav="${r.id}" aria-label="Save ${esc(r.name)} to favorites" aria-pressed="${fav}">${SA.icon('star')}</button><button class="mini ${cmp ? 'on' : ''}" data-cmp="${r.id}" aria-label="Compare ${esc(r.name)}" aria-pressed="${cmp}">${SA.icon('compare')}</button></li>`;
    },
    // the single best bet: tomorrow-morning score plus fresh and coming snow
    bestBet(rows) {
      let b = null; for (const { r, s } of rows) { const t = SA.localAt(s, 1, 10), x = ix(s, t), sc = Snow.rideScore(s, x, Store.data.style, Store.data.windSens); if (sc == null || sc < 45) continue; const snow = sum(s.est, ix(s, S.now) - 24, x) || 0, k = sc + Math.min(35, snow); if (!b || k > b.k) b = { k, r, s, sc, snow, ty: nearest(s.type, x), t }; }
      return b;
    },
    discover() {
      const st = Store.data, el = $('disc-body'), scope = st.discScope, cat = CATS[st.discCat] ? st.discCat : 'powder', C = CATS[cat], set = h => { if (el.dataset.h !== h) { const f = document.activeElement, key = el.contains(f) ? [f.id, f.dataset.cat, f.dataset.fav, f.dataset.cmp, f.dataset.dw] : null, sx = el.querySelector('.scrollx'), l = sx && sx.scrollLeft; el.dataset.h = h; el.innerHTML = h; const a = $('disc-area'); if (a) a.value = st.discArea; const n = el.querySelector('.scrollx'); if (n && l) n.scrollLeft = l; if (key) { const b = [...el.querySelectorAll('button,select')].find(q => q.id === key[0] && q.dataset.cat === key[1] && q.dataset.fav === key[2] && q.dataset.cmp === key[3] && q.dataset.dw === key[4]); if (b) b.focus(); } } };
      document.querySelectorAll('#disc-scope button').forEach(b => { const on = b.dataset.scope === scope; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      if (scope === 'near' && !st.home) return set(`<div class="hello">${penguin()}<h2>Find snow near you</h2><p>Waddle needs a starting point. It stays on this device.</p><button class="btn" data-locate>${SA.icon('locate')}Use my location</button><p class="note" id="disc-note" style="margin:12px 0 0" role="status"></p><button class="linky" data-sethome style="margin-top:4px">Pick a home resort instead</button></div>`);
      if (scope === 'favs' && !st.favorites.length) return set(`<div class="hello">${penguin()}<h2>No favorites yet</h2><p>Save the mountains you ride and rank just those here.</p><button class="btn" data-open="search">Add your first resort</button></div>`);
      const pool = this.pool(), loading = this.loadPool(pool), rows = pool.map(r => ({ r, s: Data.series(r.id) })).filter(o => o.s), pend = pool.some(r => Data.inflight[r.id]);
      const list = C.home && !st.home ? [] : rows.map(o => ({ ...o, q: C.get(o.r, o.s, ix(o.s, S.now)) })).filter(o => o.q).sort((a, b) => b.q.k - a.q.k), n = this.discMore === cat ? 30 : 10, bet = this.bestBet(rows);
      const where = scope === 'favs' ? 'your favorites' : scope === 'near' ? 'resorts within ' + U.dist(st.discKm) : this.areaName();
      const skel = '<ol class="rank">' + '<li><div style="flex:1;padding:14px 0"><span class="skel" style="width:52%"></span><span class="skel" style="width:34%;margin-top:8px;height:.8em"></span></div></li>'.repeat(6) + '</ol>';
      set(`${scope === 'world' ? `<div class="sort"><label class="sr" for="disc-area">Area</label><select id="disc-area" style="flex:1">${this.areaOptions()}</select></div>` : scope === 'near' ? `<div class="sort"><label class="sr" for="disc-km">Distance</label><select id="disc-km" style="flex:1">${[161, 322, 483, 805].map(k => `<option value="${k}" ${k === st.discKm ? 'selected' : ''}>Within ${U.dist(k)} of ${esc(st.home.label.replace('your location', 'you'))}</option>`).join('')}</select></div>` : ''}
        ${bet ? `<button class="hero" data-id="${bet.r.id}" style="margin-top:12px"><svg class="sc" viewBox="0 0 400 190" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">${PINK}</svg><span class="pg">${penguin()}</span><small>Best bet for ${new Date(bet.t + bet.s.utcOffset * 1000).toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' })} morning</small><b>${esc(bet.r.name)}</b><p>${bet.ty ? TYPES[bet.ty].label : ''}${bet.snow >= 1 ? ', ' + U.snow(bet.snow) + ' new by morning' : ''}. Ride score ${bet.sc}.</p></button>` : ''}
        <div class="chips scrollx" role="group" aria-label="Ranking" style="margin-top:14px">${Object.entries(CATS).map(([k, c]) => `<button class="chip ${k === cat ? 'on' : ''}" data-cat="${k}" aria-pressed="${k === cat}">${c.label}</button>`).join('')}</div>
        ${C.win ? `<div class="seg" style="margin-top:10px" role="group" aria-label="Time">${C.win[1].map(([h, l]) => `<button data-dw="${h}" class="${h === st[C.win[0]] ? 'on' : ''}" aria-pressed="${h === st[C.win[0]]}">${l}</button>`).join('')}</div>` : ''}
        <h2 class="sr">${C.label} in ${esc(where)}</h2>
        ${C.home && !st.home ? `<div class="empty">Set a home to sort by distance. <button class="linky" data-sethome>Set a home</button></div>` : list.length ? `<ol class="rank">${list.slice(0, n).map((o, i) => this.rankRow(o, i)).join('')}</ol>${list.length > n ? '<button class="btn quiet" data-more style="width:100%">Show more</button>' : ''}` : loading || pend || Data.status.state === 'loading' && !rows.length ? skel : rows.length ? `<div class="empty">${C.empty}</div>` : `<div class="empty">${pool.length ? 'No forecast could be loaded here, so there is nothing to rank.' : 'No ski areas in this area.'}</div>`}
        <div class="cover">${rows.length ? `Ranked from <b>${rows.length.toLocaleString()}</b> ${rows.length === 1 ? 'resort' : 'resorts'} with a loaded forecast, out of ${pool.length.toLocaleString()} ski ${pool.length === 1 ? 'area' : 'areas'} in ${esc(where)}${rows.length < pool.length ? '. The rest have not been checked.' : '.'} ` : ''}${C.how}</div>`);
    },
    discoverBind() {
      const el = $('disc-body');
      $('disc-scope').addEventListener('click', e => { const b = e.target.closest('[data-scope]'); if (b) { Store.set('discScope', b.dataset.scope); this.discMore = null; SA.haptic(6); this.discover(); } });
      el.addEventListener('change', e => { if (e.target.id === 'disc-area') { Store.set('discArea', e.target.value); this.discover(); } if (e.target.id === 'disc-km') { Store.set('discKm', +e.target.value); this.discover(); } });
      el.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return; const c = CATS[Store.data.discCat] || CATS.powder;
        if (b.dataset.cat) { Store.set('discCat', b.dataset.cat); this.discMore = null; this.discover(); const n = el.querySelector('[data-cat].on'); if (n) n.scrollIntoView({ inline: 'center', block: 'nearest', behavior: SA.reduced() ? 'auto' : 'smooth' }); }
        else if (b.dataset.dw) { Store.set(c.win[0], +b.dataset.dw); this.discover(); }
        else if (b.hasAttribute('data-more')) { this.discMore = Store.data.discCat; this.discover(); }
        else if (b.hasAttribute('data-locate')) this.locate($('disc-note'), () => this.discover());
        else if (b.hasAttribute('data-sethome')) { this.settingsLabels(); $('dlg-settings').showModal(); $('set-home').scrollIntoView(); }
      });
      $('dlg-settings').addEventListener('close', () => { if (S.view === 'discover') this.discover(); });
    },
  });
})(window.SA);
