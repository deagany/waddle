/* App controller: start-up, tabs, render loop, search, filters, advisories, alerts, settings.
   explore.js, discover.js and favorites.js add their screens to the same SA.App object. */
(function (SA) {
  'use strict';
  const { Snow, Data, Store, U, HOUR, Map: M, Forecast: F, esc } = SA, S = SA.S;
  const { TYPES, TYPE_ORDER, STYLES, ix, at, nearest, sum } = Snow;
  const $ = id => document.getElementById(id);
  const POWDER = new Set(['dry', 'deep', 'heavy']);
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const VIEWS = ['explore', 'discover', 'forecast', 'compare', 'favorites'];
  const WINH = { 24: '24 hours', 72: '3 days', 168: '7 days' };

  SA.fmtTime = function (ms, offSec) {
    const d = offSec == null ? new Date(ms - new Date(ms).getTimezoneOffset() * 60e3) : new Date(ms + offSec * 1000);
    return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) + ', ' +
      String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
  };
  const dayName = (ms, off) => new Date(ms + off * 1000).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
  const localAt = (s, dayOffset, hour) => { const loc = S.now / 1000 + s.utcOffset, mid = Math.floor(loc / 86400) * 86400; return (mid + dayOffset * 86400 + hour * 3600 - s.utcOffset) * 1000; };

  const ADV_ICON = {
    weather: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.4v.2"/>',
    road: '<path d="M8 20L10 4M16 20L14 4M12 6v2M12 11v2M12 16v2"/>',
    avalanche: '<path d="M2.5 19.5l7-12 3.5 5.5 2.5-3.5 6 10z"/><path d="M7 12l2.5 2 2-1.5"/>',
    resort: '<path d="M3 7l18-3M8 6.3V10M16 5.2V10"/><rect x="5" y="10" width="14" height="9" rx="2.5"/>',
  };
  const advIcon = a => `<svg class="i" viewBox="0 0 24 24">${ADV_ICON[a.category] || ADV_ICON.weather}</svg>`;

  Object.assign(SA, { dayName, localAt, advIcon, POWDER });

  const App = SA.App = {
    raf: 0, lastFrame: 0, lastDraw: 0, listTimer: 0,
    /* The shell and the map outline appear first; the 4,800-row directory and forecasts arrive after. */
    async init() {
      Store.load(); this.theme();
      this.bind(); this.exploreBind(); this.discoverBind(); this.favoritesBind();
      F.init();
      Data.onChange(() => { this.status(); this.refreshLists(); this.render(); });
      this.route(true);
      M.init(); this.credit();
      await Promise.all([SA.Cache.open(), SA.World.load()]);
      M.locate(); M.invalidate(); this.ready = true;
      const last = SA.resortById[Store.data.last] || SA.resortById[Store.data.favorites[0]];
      if (last) F.open(last, true);
      this.route(); this.startView(); this.credit(); this.homePicker();
      this.load(false).then(() => this.loadAdvisories());
      setInterval(() => this.tick(), 60e3);
    },
    toast(msg) {
      const el = $('toast'); el.textContent = msg; el.classList.add('on');
      clearTimeout(this.toastT); this.toastT = setTimeout(() => el.classList.remove('on'), 2200);
    },
    compareTray() { const n = SA.Compare.ids().length, b = $('cmpbadge'); b.hidden = !n; b.textContent = n; b.setAttribute('aria-label', n + ' resorts in comparison'); },
    theme() { const t = Store.data.theme; if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; if (SA.isDark()) document.documentElement.dataset.dark = ''; else delete document.documentElement.dataset.dark; },
    /* What loads by itself: the selected resort, favorites, comparison and recent resorts. The map loads what is
       visible once zoomed in; the 144 popular resorts load when a ranking or a weather filter needs them. */
    priority() {
      const st = Store.data, ids = new Set([S.sel, F.r && F.r.id, ...st.favorites, ...(st.compare || []), ...(st.recent || []).slice(0, 6)]);
      return [...ids].map(id => SA.resortById[id]).filter(Boolean);
    },
    load(force) { return Data.loadOverview(this.priority(), force); },
    loadPopular() { if (this.popAt && Date.now() - this.popAt < 60e3) return; this.popAt = Date.now(); return Data.loadOverview(SA.RESORTS.filter(r => r.curated)); },
    /* When zoomed to a region: the largest visible resorts without a forecast (at most 40), 500 ms after the map
       stops moving; a newer view cancels the queued part of an older one. */
    loadView() {
      clearTimeout(this.viewTimer);
      this.viewTimer = setTimeout(() => {
        if (!this.ready || S.view !== 'explore' || M.zu() < 12) return;
        const want = [];
        for (const r of SA.RESORTS) {
          if (Data.mid[r.id] || Data.inflight[r.id] || !SA.passesDir(r)) continue;
          const [x, y] = M.screen(r); if (x < 0 || y < 0 || x > M.W || y > M.H) continue;
          want.push(r);
        }
        want.sort((a, b) => b.size - a.size);
        if (want.length) Data.loadOverview(want.slice(0, 40), false, { replace: true });
      }, 500);
    },
    loadAdvisories() {
      this.advAt = Date.now();
      const favs = Store.data.favorites.map(id => SA.resortById[id]).filter(Boolean);
      SA.Adv.loadMany(favs); if (F.r) SA.Adv.load(F.r, true);
    },
    tick() {
      const follow = Math.abs(S.t - S.now) < 90e3 && !S.playing;
      S.now = Date.now(); if (follow) S.t = S.now;
      const st = Data.status;
      if (st.fetchedAt && Date.now() - st.fetchedAt > 60 * 60e3 && st.state !== 'loading' && !document.hidden) { this.load(true); if (F.r) F.load(true); }
      if (!document.hidden && Date.now() - (this.advAt || 0) > 10 * 60e3) { Object.keys(SA.Adv.official).forEach(k => { SA.Adv.official[k].t = 0; }); this.loadAdvisories(); }
      this.status(); this.render();
    },

    /* ---------- render loop ---------- */
    render() { if (!this.raf) this.raf = requestAnimationFrame(t => this.frame(t)); },
    frame(time) {
      this.raf = 0;
      const dt = this.lastFrame ? Math.min(0.1, (time - this.lastFrame) / 1000) : 0; this.lastFrame = time;
      if (S.playing) {
        const [a, z] = SA.winRange();
        let t = S.t + dt * (z - a) / 20;            // a full range plays in 20 seconds
        if (t > z) t = a;
        S.t = t; F.tick();
      }
      if (S.view === 'explore') { M.draw(time); this.previewScene(time, dt); }
      else if (S.view === 'forecast' && F.r) F.frame(time, dt);
      else if (S.view === 'compare') SA.Compare.frame(time, dt);
      const live = !document.hidden && !SA.reduced();
      const anim = S.playing || (S.view === 'compare' && SA.Compare.playing) || (live && ((S.view === 'explore' && this.previewAnim && this.previewAnim()) || (S.view === 'forecast' && F.r && F.sceneOn && F.series()) || (S.view === 'compare' && SA.Compare.animating())));
      if (anim) this.render(); else this.lastFrame = 0;
    },
    setTime(t) { const [a, z] = SA.winRange(); S.t = Math.max(a, Math.min(z, t)); this.render(); },
    pause() { S.playing = false; },
    setWin(w) {
      S.win = w; const [a, z] = SA.winRange();
      if (w === 'now' || S.t < a || S.t > z) S.t = S.now;
      this.syncWindow(); this.render();
    },
    syncWindow() {
      const ext = !!(F.r && Data.detail[F.r.id]);
      if (S.win === '14d' && !ext) S.win = '7d';
      document.querySelectorAll('#win button').forEach(b => { b.classList.toggle('on', b.dataset.w === S.win); b.setAttribute('aria-pressed', b.dataset.w === S.win); if (b.dataset.w === '14d') b.disabled = !ext; });
      const [a, z] = SA.winRange(); S.t = Math.max(a, Math.min(z, S.t));
    },

    /* ---------- navigation ---------- */
    route(first) {
      if (!first && (location.hash || '').startsWith('#compare?')) SA.Compare.fromHash(location.hash);
      const v = (location.hash || '#explore').slice(1).split('?')[0];
      S.view = VIEWS.includes(v) ? v : 'explore'; document.body.dataset.view = S.view; document.title = { explore: 'Waddle', discover: 'Where to ride · Waddle', forecast: (F.r ? F.r.name + ' · ' : '') + 'Waddle', compare: 'Compare · Waddle', favorites: 'Favorites · Waddle' }[S.view];
      document.querySelectorAll('.view').forEach(e => e.classList.toggle('on', e.id === 'v-' + S.view));
      document.querySelectorAll('nav.tabs a').forEach(a => { a.classList.toggle('on', a.dataset.v === S.view); if (a.dataset.v === S.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      if (S.view === 'explore' && M.canvas) M.resize();
      if (first) return;
      if (S.view === 'forecast' && !F.r) this.emptyForecast();
      if (S.view !== 'forecast') this.pause();
      this.compareTray();
      // let the tab itself paint first, then fill it, so a tap always answers at once
      const v0 = S.view; requestAnimationFrame(() => setTimeout(() => {
        if (S.view !== v0) return;
        if (v0 === 'compare') { SA.Compare.load(); SA.Compare.build(); }
        this.buildLists(); this.render();
      }, 0));
    },
    openResort(id) {
      const r = SA.resortById[id]; if (!r) return;
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      this.pause(); S.t = S.now; if (S.win === 'now') S.win = '3d';
      if (S.sel !== id) this.preview(null);
      F.open(r); this.fromList = true;
      if (S.view !== 'forecast') location.hash = 'forecast'; else { $('v-forecast').scrollTop = 0; this.route(); }
      this.syncWindow(); this.render();
    },
    emptyForecast() {
      $('fc').hidden = true; const el = $('fc-empty'); el.hidden = false; if (!this.ready) return;
      const near = this.suggest(5);
      el.innerHTML = `<h1 style="font-size:var(--t-h1)">Pick a mountain</h1><p class="note" style="font-size:16px;margin:4px 0 16px">See how much snow is there, how much is coming and what it will ride like.</p>
        <button class="btn" data-open="search">Find a resort</button>
        ${near.length ? '<h2 style="font-size:var(--t-h2);margin:26px 0 4px">' + (Store.data.home ? 'Near you' : 'Popular resorts') + '</h2>' + near.map(r => this.row(r)).join('') : ''}`;
    },
    // nearby resorts when a home is set, otherwise well-known ones in the device's part of the world
    suggest(n) {
      const h = Store.data.home || this.guessPlace(), l = SA.World.near(h.lat, h.lon, Store.data.home ? 500 : 2500).map(o => o.r).filter(r => r.curated || r.lifts > 5);
      return l.slice(0, 24).sort((a, b) => b.size - a.size).slice(0, n);
    },
    // one resort in a list: tap opens its forecast
    row(r, v, sub) {
      const rd = v == null ? SA.info(r) : null; if (rd && rd.next72 != null) { v = U.snow(rd.next72); sub = 'next 3 days'; }
      return `<button class="pickrow" data-id="${r.id}">${SA.MapMountainIcon.svg()}<span class="t"><b>${esc(r.name)}</b><small>${esc(SA.placeOf(r))}</small></span>${v ? `<span class="v num">${esc(v)}<small>${esc(sub || '')}</small></span>` : ''}</button>`;
    },

    credit() {
      const T = SA.Terrain, el = $('mapcredit').firstElementChild;
      const t = (SA.World.state === 'world' ? 'Ski areas © OpenStreetMap contributors, OpenSkiMap (ODbL) · ' : '') + (T.ok ? 'Terrain: Mapzen / AWS Open Data · ' : T.failed >= 4 ? 'Terrain could not be loaded · ' : '') + 'Natural Earth';
      if (el.textContent !== t) el.textContent = t;
    },

    /* ---------- advisories ---------- */
    advPill(r, t) {
      const A = SA.Adv, el = $('adv-pill'), at = A.at(r, t), real = at.filter(a => A.rank(a) >= 2), top = real[0], isNow = Math.abs(t - S.now) < 45 * 60e3;
      let h, cls = 'advpill', style = '';
      if (top) {
        const sv = A.SEV[top.severity];
        h = advIcon(top) + `<span>${esc(top.title)}</span>` + (real.length > 1 ? `<small>+${real.length - 1}</small>` : '');
        style = `background:${sv.color};color:${sv.ink}`;
      } else {
        cls += ' quiet'; 
        const txt = A.loading[r.id] ? 'Checking advisories…' : !isNow ? 'No scheduled advisories for this time'
          : at.some(a => a.severity === 'unknown' && !a.placeholder) || at.some(a => a.stale) ? 'Some alert sources unavailable' : 'No active advisories found';
        h = `<span>${txt}</span>${SA.icon('right')}`;
      }
      if (el.dataset.h !== h + style) { el.dataset.h = h + style; el.innerHTML = h; el.className = cls; el.setAttribute('style', style); }
      el.hidden = false;
    },
    advCard(a, off) {
      const A = SA.Adv, sv = a.stale ? A.SEV.unknown : A.SEV[a.severity], t = ms => SA.fmtTime(ms, off);
      const age = a.retrievedAt ? Math.round((Date.now() - a.retrievedAt) / 60e3) : null;
      return `<div class="adv ${a.stale ? 'stale' : ''}">
        <span class="sevchip" style="background:${sv.color};color:${sv.ink}">${a.stale ? 'Outdated' : sv.label}</span>
        <span class="tag">${a.predicted ? 'Predicted, not official' : a.placeholder ? 'Not connected' : 'Official source'}</span>
        <h3>${advIcon(a)}${esc(a.title)}</h3>
        <p>${esc(a.description)}</p>
        <dl>
          ${a.affectedArea ? `<dt>Area</dt><dd>${esc(a.affectedArea)}</dd>` : ''}
          ${a.placeholder ? '' : `<dt>${a.status === 'scheduled' ? 'Starts' : 'Since'}</dt><dd>${t(Date.parse(a.effectiveAt))}</dd>`}
          ${a.expiresAt ? `<dt>Until</dt><dd>${t(Date.parse(a.expiresAt))}${a.predicted ? '' : ' (may be extended)'}</dd>` : ''}
          ${a.placeholder ? '' : `<dt>Updated</dt><dd>${t(Date.parse(a.lastUpdated))}${a.stale && age != null ? ' · this copy is ' + (age >= 120 ? Math.round(age / 60) + ' h' : age + ' min') + ' old and may be wrong' : ''}</dd>`}
          <dt>Source</dt><dd><a href="${esc(a.sourceURL)}" target="_blank" rel="noopener">${esc(a.sourceName)} ↗</a></dd>
        </dl>
        ${a.original ? `<details><summary>Original wording</summary><pre>${esc(a.original)}</pre></details>` : ''}
      </div>`;
    },
    advSheet() {
      const r = F.r; if (!r) return;
      const A = SA.Adv, s = Data.series(r.id), off = s ? s.utcOffset : null, list = A.list(r), now = S.now;
      const cur = list.filter(a => A.appliesAt(a, now) && !a.placeholder), soon = list.filter(a => !A.appliesAt(a, now) && Date.parse(a.effectiveAt) > now), ops = list.filter(a => a.placeholder);
      const sec = (title, arr, empty) => `<h3 style="margin-top:20px">${title}</h3>` + (arr.length ? arr.map(a => this.advCard(a, off)).join('') : `<div class="empty">${empty}</div>`);
      const srcs = Object.keys(A.Providers).filter(k => A.Providers[k].applies(r)).map(k => A.Providers[k].name);
      $('adv-title').textContent = 'Advisories · ' + r.name;
      $('adv-body').innerHTML = `<p class="note" style="margin:0">Times are resort time. An expired or missing advisory does not mean conditions are safe, and a closed road has no guaranteed reopening time.</p>`
        + sec('Now', cur, A.loading[r.id] ? 'Checking sources…' : 'No active advisories found.')
        + sec('Coming up', soon, 'No scheduled or predicted advisories in the next 7 days.')
        + sec('Resort operations', ops, '')
        + `<p class="note" style="margin-top:16px">Official sources checked for this resort: ${srcs.length ? esc(srcs.join(', ')) : 'none. Waddle has official alert sources for US resorts only, and road data for California only'}. Predicted notices come from Waddle's own forecast and are not official warnings.</p>`;
      $('dlg-adv').showModal();
    },
    /* New and ended advisories at favorites, compared with what was seen last time. */
    advChanges() {
      const st = Store.data, A = SA.Adv, min = A.RANK[st.advMin] || 2, cur = {}, known = new Set();
      for (const id of st.favorites) {
        const r = SA.resortById[id]; if (!r) continue;
        if (Data.series(id)) known.add('fc:' + id); if (A.official[id]) known.add('of:' + id);
        for (const a of A.list(r)) {
          if (a.placeholder || a.stale || A.rank(a) < min || !st.advCats[a.category]) continue;
          if (a.expiresAt && Date.parse(a.expiresAt) < S.now) continue;
          if (a.predicted && A.rank(a) < 3) continue;   // only predicted warnings count as news; advisories stay in the lists below
          if (a.predicted && Object.values(cur).some(x => x.resortId === id && x.title === a.title)) continue;
          cur[a.id] = { title: a.title, resortId: id, severity: a.severity };
        }
      }
      const fresh = Object.keys(cur).filter(k => !st.advSeen[k]).map(k => cur[k]);
      const ended = Object.keys(st.advSeen).filter(k => !cur[k] && st.favorites.includes(st.advSeen[k].resortId) && known.has((k.startsWith('fc:') ? 'fc:' : 'of:') + st.advSeen[k].resortId)).map(k => st.advSeen[k]);
      return { cur, fresh, ended };
    },
    /* ---------- status ---------- */
    ago(ms) { const m = Math.max(0, Math.round((Date.now() - ms) / 60e3)); return m < 1 ? 'just now' : m < 90 ? m + 'm ago' : m < 2880 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + ' days ago'; },
    status() {
      const st = Data.status, el = $('status'), up = $('updated'); let h = '', t = '';
      const n = Object.keys(Data.mid).length;
      if (st.fetchedAt && n) t = 'Updated ' + this.ago(st.fetchedAt); else if (st.state === 'loading') t = 'Loading forecasts…'; else t = 'Data details';
      if (st.state === 'partial' || st.state === 'error') {
        const e = st.error || {}, off = navigator.onLine === false;
        const why = off ? 'You are offline.' : e.kind === 'network' ? "Waddle can't reach the forecast service. Check your connection." : e.kind === 'rate' ? 'The forecast service is busy. Wait a minute and try again.' : 'The forecast service returned an error.';
        h = `<b>${why}</b> ${n ? (st.stale ? 'You are seeing the last saved forecast, from ' + this.ago(st.fetchedAt) + '.' : 'Some forecasts did not load.') : 'No snow numbers are shown until it works again.'}<br><button class="btn quiet" id="retry">Try again</button>`;
      }
      if (up.textContent !== t) up.textContent = t;
      el.hidden = !h; if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; const b = $('retry'); if (b) b.onclick = () => { this.tried = null; if (S.view === 'discover') this.discover(); this.load(true); if (F.r) F.load(true); }; }
    },

    /* ---------- lists ---------- */
    refreshLists() { clearTimeout(this.listTimer); this.listTimer = setTimeout(() => this.buildLists(), 150); },
    buildLists() {
      this.alertBadge();
      if (!this.ready) return;
      if (S.view === 'favorites') this.favorites();
      if (S.view === 'discover') this.discover();
      if (S.view === 'forecast' && !F.r) this.emptyForecast();
      if (S.sel) this.previewFill();
      if ($('dlg-filters').open) this.filterLabels();
    },
    alertState(a) { const s = Data.series(a.resortId); if (!s) return null; const x = ix(s, S.now), v = sum(s.est, x, x + a.hours); return v == null ? null : { v, hit: v >= a.cm }; },
    alertRow(a) {
      const r = SA.resortById[a.resortId]; if (!r) return '';
      const q = this.alertState(a), win = a.hours >= 168 ? '7 days' : a.hours + ' h';
      const state = !q ? 'waiting for forecast' : q.hit ? 'Forecast to trigger: ' + U.snow(q.v) : 'Not yet: ' + U.snow(q.v) + ' forecast';
      return `<div class="fav" ><span class="nm"><b>${esc(r.name)}</b><small>at least ${U.snow(a.cm, 0)} within ${win} · <span style="color:${q && q.hit ? 'var(--good)' : 'inherit'}">${state}</span></small></span><button class="mini" data-del="${a.id}" aria-label="Delete alert for ${esc(r.name)}">${SA.icon('x')}</button></div>`;
    },
    alertBadge() { const n = Store.data.alerts.filter(a => { const q = this.alertState(a); return q && q.hit; }).length + this.advChanges().fresh.length, b = $('alertbadge'); b.hidden = !n; b.textContent = n; },
    alertDialog() {
      const r = F.r; if (!r) return;
      $('al-title').textContent = 'Alert for ' + r.name; $('al-unit').textContent = U.snowUnit(); $('al-cm').value = U.imp ? 8 : 20; $('al-msg').textContent = '';
      this.alertList(); $('dlg-alert').showModal();
    },
    alertList() { const mine = Store.data.alerts.filter(a => F.r && a.resortId === F.r.id); $('al-list').innerHTML = mine.map(a => this.alertRow(a)).join(''); },

    /* ---------- filters + settings labels ---------- */
    filterLabels() {
      const F2 = S.filters, st = Store.data;
      $('f-snow-v').textContent = F2.minSnow ? U.snow(F2.minSnow, 0) + ' or more' : 'any amount';
      const active = (F2.minSnow > 0) + (F2.types.size > 0) + (F2.adv !== 'any') + (F2.kinds.size < 4) + F2.closed;
      document.querySelectorAll('#f-kind button').forEach(b => { b.classList.toggle('on', F2.kinds.has(b.dataset.k)); b.setAttribute('aria-pressed', F2.kinds.has(b.dataset.k)); });
      document.querySelectorAll('#f-closed button').forEach(b => b.classList.toggle('on', (b.dataset.c === 'show') === F2.closed));
      document.querySelectorAll('#f-adv button').forEach(b => b.classList.toggle('on', b.dataset.a === F2.adv));
      $('filterlbl').textContent = active || ''; $('filterlbl').hidden = !active; $('filterbtn').setAttribute('aria-label', 'Filters' + (active ? ', ' + active + ' active' : '')); $('filterbtn').classList.toggle('on', !!active);
      if ((F2.minSnow > 0 || F2.types.size) && this.ready) this.loadPopular();
      document.querySelectorAll('#f-types button').forEach(b => { b.classList.toggle('on', F2.types.has(b.dataset.t)); b.setAttribute('aria-pressed', F2.types.has(b.dataset.t)); });
      $('f-count').textContent = SA.RESORTS.filter(r => SA.passes(r, SA.info(r))).length.toLocaleString() + ' of ' + SA.RESORTS.length.toLocaleString() + ' ski areas shown';
    },
    settingsLabels() {
      const st = Store.data;
      document.querySelectorAll('#set-units button').forEach(b => b.classList.toggle('on', b.dataset.u === st.units));
      document.querySelectorAll('#set-theme button').forEach(b => b.classList.toggle('on', b.dataset.t === (st.theme || 'auto')));
      $('set-style').innerHTML = Object.keys(STYLES).filter(k => !STYLES[k].hidden).map(k => `<button data-s="${k}" class="${k === st.style ? 'on' : ''}">${STYLES[k].label}</button>`).join('');
      $('set-wind').value = st.windSens;
      document.querySelectorAll('#set-advmin button').forEach(b => b.classList.toggle('on', b.dataset.m === st.advMin));
      $('set-advcats').innerHTML = [['weather', 'Weather'], ['road', 'Roads'], ['avalanche', 'Avalanche']].map(([k, l]) => `<button class="chip ${st.advCats[k] ? 'on' : ''}" data-c="${k}" aria-pressed="${!!st.advCats[k]}">${l}</button>`).join('');
      $('set-wind-v').textContent = st.windSens === 0 ? 'ignore wind' : st.windSens < 1 ? 'low' : st.windSens > 1 ? 'high' : 'normal';
      $('homenote').textContent = st.home ? 'Home: ' + st.home.label + '.' : 'No home location set.';
    },

    toggleFav(id) {
      const on = Store.toggle('favorites', id), r = SA.resortById[id]; SA.haptic(8);
      if (on) { Data.loadOverview([r]); SA.Adv.load(r); }
      this.toast(on ? r.name + ' saved to Favorites' : r.name + ' removed from Favorites');
      this.syncToggles(id); this.buildLists(); this.render();
    },
    // keep every star and compare button on screen in step with the stored state
    syncToggles(popped) {
      const fav = new Set(Store.data.favorites);
      document.querySelectorAll('[data-fav]').forEach(b => { const on = fav.has(b.dataset.fav); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (b.dataset.fav === popped) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } });
      document.querySelectorAll('[data-cmp]').forEach(b => { const on = SA.Compare.has(b.dataset.cmp); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (b.dataset.lbl) b.lastChild.textContent = on ? 'Comparing' : 'Compare'; });
      if (F.r) { const on = SA.Compare.has(F.r.id); $('fc-cmp').classList.toggle('on', on); $('fc-cmp').setAttribute('aria-pressed', on); if (popped === F.r.id) { const b = $('fc-fav'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } }
    },
    locate(note, done) {
      if (!navigator.geolocation) { note.textContent = 'This browser does not offer location. Pick a home resort in Settings instead.'; return; }
      note.textContent = 'Asking your browser for your location…';
      navigator.geolocation.getCurrentPosition(
        p => { Store.set('home', { lat: p.coords.latitude, lon: p.coords.longitude, label: 'your location' }); note.textContent = ''; done(); },
        () => { note.textContent = 'Location was blocked or unavailable. Pick a home resort in Settings instead.'; }, { timeout: 10000, maximumAge: 600000 });
    },
    searchHome() {
      const st = Store.data, sec = (t, l) => l.length ? `<div class="lab">${t}</div>` + l.map(r => this.row(r)).join('') : '', ids = a => a.map(id => SA.resortById[id]).filter(Boolean);
      $('results').innerHTML = this.ready ? sec('Recent', ids(st.recent || []).slice(0, 4)) + sec('Favorites', ids(st.favorites).slice(0, 5)) || sec(st.home ? 'Near you' : 'Popular', this.suggest(6)) : '';
    },

    /* ---------- wiring ---------- */
    bind() {
      const st = Store.data;
      window.addEventListener('hashchange', () => this.route());
      document.addEventListener('visibilitychange', () => { if (!document.hidden) this.render(); });
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { this.theme(); this.render(); });
      // sheets
      document.querySelectorAll('dialog').forEach(d => {
        d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
      });
      const openSearch = this.openSearch = () => { $('q').value = ''; $('q-clear').hidden = true; this.searchHome(); $('dlg-search').showModal(); $('q').focus(); };
      $('searchbtn').addEventListener('click', openSearch);
      $('fc-name').addEventListener('click', openSearch);
      const openSettings = () => { this.settingsLabels(); $('dlg-settings').showModal(); };
      $('menubtn').addEventListener('click', openSettings); $('fc-menu').addEventListener('click', openSettings);
      $('filterbtn').addEventListener('click', () => { this.filterLabels(); $('dlg-filters').showModal(); });
      SA.Compare.bind();
      $('fc-cmp').addEventListener('click', () => { if (!F.r) return; SA.Compare.toggle(F.r.id); this.compareTray(); this.syncToggles(); });
      // any resort row, anywhere
      document.body.addEventListener('click', e => {
        const op = e.target.closest('[data-open="search"]'); if (op) { openSearch(); return; }
        const cm = e.target.closest('[data-cmp]'); if (cm) { SA.Compare.toggle(cm.dataset.cmp); SA.haptic(8); this.compareTray(); this.syncToggles(); return; }
        if (e.target.closest('[data-cmp-favs]')) { SA.Compare.set(st.favorites.filter(id => SA.resortById[id]).slice(0, 4)); location.hash = 'compare'; return; }
        const fv = e.target.closest('[data-fav]'); if (fv) { this.toggleFav(fv.dataset.fav); return; }
        const del = e.target.closest('[data-del]'); if (del) { st.alerts = st.alerts.filter(a => a.id !== del.dataset.del); Store.save(); this.alertList(); this.buildLists(); this.render(); return; }
        const b = e.target.closest('[data-id]'); if (b) { if (b.tagName === 'A') e.preventDefault(); this.openResort(b.dataset.id); }
      });
      // search
      const q = $('q'), res = $('results');
      q.addEventListener('input', () => {
        const v = q.value.trim(); $('q-clear').hidden = !q.value; if (!v) { this.searchHome(); return; }
        const places = SA.World.places(v), hits = SA.World.search(v, 12); let town = '';
        const pl = places.map((p, i) => `<button class="pickrow" data-place="${i}">${SA.icon(p.town ? 'pin' : 'map')}<span class="t"><b>${esc(p.name)}</b><small>${p.town ? 'Town · resorts within ' + U.dist(160) : esc(p.type) + ' · view on the map'}</small></span>${SA.icon('right')}</button>`).join('');
        this.places = places;
        // a region or town name also lists the resorts inside it
        if (places[0] && hits.length < 6) { const p = places[0], l = (p.town ? SA.World.near(p.town[1], p.town[2], 160).map(o => o.r) : SA.World.inArea(p.area)).filter(r => !hits.includes(r) && r.kind === 'alpine').sort((a, b) => b.size - a.size).slice(0, 8); if (l.length) town = `<div class="lab">${p.town ? 'Near ' : 'In '}${esc(p.name)}</div>` + l.map(r => this.row(r)).join(''); }
        res.innerHTML = pl + (hits.length ? hits.map(r => this.row(r)).join('') : '') + town || `<div class="empty">Nothing matches “${esc(v)}”. Check the spelling, or try a region or country. Waddle lists ${SA.RESORTS.length.toLocaleString()} ski areas.</div>`;
      });
      $('q-clear').addEventListener('click', () => { q.value = ''; q.dispatchEvent(new Event('input')); q.focus(); });
      const cq = $('cmpk-q'); cq.addEventListener('input', () => { $('cmpk-clear').hidden = !cq.value; }); $('cmpk-clear').addEventListener('click', () => { cq.value = ''; cq.dispatchEvent(new Event('input')); cq.focus(); });
      q.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = res.querySelector('button'); if (b) b.click(); } else if (e.key === 'ArrowDown') { const b = res.querySelector('button'); if (b) { e.preventDefault(); b.focus(); } } });
      res.addEventListener('keydown', e => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); const l = [...res.querySelectorAll('button')], i = l.indexOf(document.activeElement) + d; (i < 0 ? q : l[Math.min(i, l.length - 1)]).focus(); });
      res.addEventListener('click', e => { const b = e.target.closest('[data-place]'); if (!b) return; const p = this.places[+b.dataset.place]; $('dlg-search').close(); this.showPlace(p); });
      // map filters
      $('f-types').innerHTML = TYPE_ORDER.map(k => `<button class="chip" data-t="${k}"><i style="background:${TYPES[k].color}"></i>${TYPES[k].short}</button>`).join('');
      $('f-snow').addEventListener('input', e => { S.filters.minSnow = +e.target.value; this.filterLabels(); this.render(); });
      $('f-types').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const T = S.filters.types; T.has(b.dataset.t) ? T.delete(b.dataset.t) : T.add(b.dataset.t); this.filterLabels(); this.render(); });
      $('f-kind').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const K = S.filters.kinds; K.has(b.dataset.k) ? K.delete(b.dataset.k) : K.add(b.dataset.k); this.filterLabels(); this.render(); this.loadView(); });
      $('f-closed').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { S.filters.closed = b.dataset.c === 'show'; this.filterLabels(); this.render(); } });
      $('f-adv').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.filters.adv = b.dataset.a; this.filterLabels(); this.render(); } });
      $('f-reset').addEventListener('click', () => { S.filters = { minSnow: 0, types: new Set(), adv: 'any', kinds: new Set(['alpine', 'hill', 'nordic', 'indoor']), closed: false }; $('f-snow').value = 0; this.filterLabels(); this.render(); });
      this.filterLabels();
      // forecast controls
      $('play').addEventListener('click', () => { S.playing = !S.playing; if (S.playing) { const [a, z] = SA.winRange(); if (S.t >= z - 60e3) S.t = a; } SA.haptic(8); this.render(); });
      $('win').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) { this.pause(); SA.haptic(6); this.setWin(b.dataset.w); } });
      $('fc-fav').addEventListener('click', () => { if (F.r) this.toggleFav(F.r.id); });
      $('fc-alert').addEventListener('click', () => this.alertDialog());
      $('adv-pill').addEventListener('click', () => this.advSheet());
      this.syncWindow();
      // alert form
      let alH = 48;
      $('al-h').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; alH = +b.dataset.h; document.querySelectorAll('#al-h button').forEach(x => x.classList.toggle('on', x === b)); });
      $('al-form').addEventListener('submit', e => {
        e.preventDefault(); const v = parseFloat($('al-cm').value);
        if (!(v > 0)) { $('al-msg').textContent = 'Enter an amount above zero.'; return; }
        st.alerts.push({ id: Date.now().toString(36), resortId: F.r.id, cm: U.fromSnowInput(v), hours: alH }); Store.save();
        $('al-msg').textContent = 'Saved.'; this.alertList(); this.buildLists(); this.render();
      });
      // settings
      $('set-units').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Store.set('units', b.dataset.u); this.settingsLabels(); this.filterLabels(); this.buildLists(); if (F.r) F.trend(); this.render(); });
      $('set-theme').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Store.set('theme', b.dataset.t); this.theme(); this.settingsLabels(); this.render(); });
      $('set-style').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { Store.set('style', b.dataset.s); this.settingsLabels(); this.buildLists(); this.render(); } });
      $('set-advmin').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { Store.set('advMin', b.dataset.m); this.settingsLabels(); this.buildLists(); } });
      $('set-advcats').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.advCats[b.dataset.c] = !st.advCats[b.dataset.c]; Store.save(); this.settingsLabels(); this.buildLists(); } });
      $('set-wind').addEventListener('input', e => { Store.set('windSens', +e.target.value); this.settingsLabels(); this.render(); });
      const hp = $('homepick');
      this.homePicker = () => { hp.innerHTML = '<option value="">…or pick a home resort</option>' + SA.RESORTS.filter(r => r.curated).sort((a, b) => a.name.localeCompare(b.name)).map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join(''); };
      hp.addEventListener('change', e => { const r = SA.resortById[e.target.value]; if (r) { Store.set('home', { lat: r.lat, lon: r.lon, label: 'near ' + r.name }); this.settingsLabels(); } });
      $('locate').addEventListener('click', () => {
        this.locate($('homenote'), () => this.settingsLabels());
      });
    },
  };
})(window.SA);
