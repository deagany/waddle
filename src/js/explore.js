/* Explore: where the map opens, the layer picker, region switcher, list alternative, data panel and the resort sheet. */
(function (SA) {
  'use strict';
  const { Snow, Data, Store, U, HOUR, Map: M, Forecast: F, esc } = SA, S = SA.S, $ = id => document.getElementById(id);
  const { TYPES, ix, at, nearest, sum } = Snow;
  const res = ids => ids.map(id => SA.resortById[id]).filter(Boolean);

  Object.assign(SA.App, {
    /* Opening position: last map view, favorites, home, the device's location if already allowed, then the closest
       ski region for the device's time zone. Never moves the map after someone has touched it. */
    startView() {
      if (!M.proj) { M.waiting = () => this.startView(); return; }   // opened on another tab: decide when the map first shows
      const st = Store.data, v = st.mapView, done = () => { M.ready = true; M.saveView(); this.loadView(); this.mapSettled(); };
      if (v && isFinite(v.lon) && isFinite(v.zu)) { M.jump(v.lon, v.lat, v.zu); this.startedBy = 'last view'; return done(); }
      const g = this.favGroups(); if (g.length) { this.fitGroup(g[0], true); this.startedBy = 'favorites'; return done(); }
      if (st.home) { M.jump(st.home.lon, st.home.lat, 26); this.startedBy = 'home'; return done(); }
      const guess = this.guessPlace(); this.startedBy = 'region'; if (guess.region) M.fit(guess.region.box, { now: true, max: 200 }); else M.jump(guess.lon, guess.lat, 3); done();
      if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted') navigator.geolocation.getCurrentPosition(q => { if (M.touched) return; const n = SA.World.near(q.coords.latitude, q.coords.longitude, 600).map(o => o.r).filter(r => r.kind === 'alpine')[0]; if (n) M.flyTo(n.lon, n.lat, M.kOf(30)); }); }).catch(() => {});
    },
    // the ski region closest to the device's time zone, without asking for location
    guessPlace() {
      const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } })();
      const T = { 'America/Los_Angeles': 'tahoe', 'America/Vancouver': 'coastbc', 'America/Denver': 'colorado', 'America/Boise': 'idaho', 'America/Phoenix': 'colorado', 'America/Edmonton': 'banff', 'America/Chicago': 'colorado', 'America/New_York': 'newengland', 'America/Detroit': 'newengland', 'America/Toronto': 'quebec', 'America/Montreal': 'quebec', 'America/Anchorage': 'alaska', 'America/Santiago': 'andes', 'America/Argentina/Buenos_Aires': 'patagonia', 'America/Sao_Paulo': 'andes', 'Europe/Paris': 'frenchalps', 'Europe/London': 'frenchalps', 'Europe/Zurich': 'swissalps', 'Europe/Vienna': 'tyrol', 'Europe/Berlin': 'tyrol', 'Europe/Rome': 'dolomites', 'Europe/Madrid': 'pyrenees', 'Europe/Andorra': 'pyrenees', 'Europe/Oslo': 'norway', 'Europe/Stockholm': 'sweden', 'Europe/Helsinki': 'lapland', 'Europe/Warsaw': 'tatras', 'Europe/Bratislava': 'tatras', 'Asia/Tokyo': 'hokkaido', 'Asia/Seoul': 'gangwon', 'Asia/Tbilisi': 'caucasus', 'Pacific/Auckland': 'southisland', 'Australia/Sydney': 'snowymts', 'Australia/Melbourne': 'snowymts' };
      const id = T[tz] || (tz.startsWith('Europe/') ? 'tyrol' : null), g = SA.SKI_REGIONS.find(x => x.id === id);
      if (g) return { region: g, lon: (g.box[0] + g.box[2]) / 2, lat: (g.box[1] + g.box[3]) / 2 };
      return { lon: Math.max(-150, Math.min(150, -new Date().getTimezoneOffset() / 4)), lat: tz.startsWith('Australia') ? -37 : 42 };
    },
    /* Favorites within 350 km of each other form one group, so California and Japan never share a map view.
       The group with the most recently viewed resort comes first, then the largest. */
    favGroups() {
      const groups = []; for (const r of res(Store.data.favorites)) { const g = groups.find(q => q.some(o => Snow.haversine(o.lat, o.lon, r.lat, r.lon) < 350)); if (g) g.push(r); else groups.push([r]); }
      const rec = Store.data.recent || [], rank = g => Math.min(...g.map(r => { const i = rec.indexOf(r.id); return i < 0 ? 99 : i; }));
      return groups.map(list => { const g = SA.regionOf(list[0]); return { list, name: g && list.every(r => SA.inBox(r, g.box)) ? g.name : list.length === 1 ? 'Around ' + list[0].name : list[0].subdiv || list[0].country }; }).sort((a, b) => rank(a.list) - rank(b.list) || b.list.length - a.list.length);
    },
    fitGroup(g, now) { if (g.list.length === 1) { const r = g.list[0]; if (now) M.jump(r.lon, r.lat, 90); else M.flyTo(r.lon, r.lat, M.kOf(90)); } else M.fit(g.list, { max: 260, now }); },
    showPlace(p) {
      if (S.view !== 'explore') location.hash = 'explore'; this.preview(null);
      setTimeout(() => { if (p.box) M.fit(p.box, { max: 90 }); else if (p.town) M.flyTo(p.town[2], p.town[1], M.kOf(36)); else { const l = SA.World.inArea(p.area); if (l.length) M.fit(l, { max: 90 }); } }, 30);
    },

    /* ---------- the resort sheet ---------- */
    preview(id, others) {
      const was = S.sel; S.sel = id; const el = $('preview'), r = id && SA.resortById[id];
      if (id !== was) { this.others = others || []; el.classList.remove('big'); }
      if (r && !Data.series(r.id)) Data.loadOverview([r]);
      if (r) { this.previewFill(); el.classList.add('on'); this.lift(); M.reveal(r); } else { el.classList.remove('on'); this.lift(); }
      this.render(); this.mapSettledSoon();
    },
    lift() { const el = $('preview'); $('exbot').style.setProperty('--lift', S.sel && innerWidth < 900 ? el.offsetHeight + 'px' : '0px'); $('exbot').classList.toggle('away', !!S.sel && innerWidth < 900 && el.offsetHeight > innerHeight * 0.45); },
    previewFill() {
      const r = SA.resortById[S.sel]; if (!r) return;
      const f = SA.info(r), fav = Store.data.favorites.includes(r.id), cmp = SA.Compare.has(r.id), L = SA.layer(), el = $('preview'), fl = SA.Adv.flag(r), big = el.classList.contains('big');
      const v = f && L.value(f), days = f && big ? this.dayBars(f.s) : '';
      const h = `<button class="pv-grab" aria-label="${big ? 'Show less' : 'Show more'}" aria-expanded="${big}"></button>
        <div class="pv-top"><div style="flex:1;min-width:0"><h2 tabindex="-1">${esc(r.name)}</h2><div class="note">${esc(SA.placeOf(r))}</div></div>
        <button class="mini star ${fav ? 'on' : ''}" data-fav="${r.id}" aria-label="Save ${esc(r.name)} to favorites" aria-pressed="${fav}">${SA.icon('star')}</button><button class="mini" data-pvclose aria-label="Close">${SA.icon('x')}</button></div>
        ${f ? `<div class="pv-num num"><b>${v == null ? '–' : L.text(v)}</b><span>${v == null ? 'No ' + L.label.toLowerCase() + ' value' : L.label + ' · ' + L.win(f.win).toLowerCase()}</span></div>
          <div class="pv-q">${f.type ? `<i class="dot" style="background:${TYPES[f.type].color}"></i>${TYPES[f.type].label}` : ''}<span class="note">${f.depth == null ? '' : U.snow(f.depth, 0) + ' deep · '}${U.temp(f.T)}${f.est > 0.1 ? ' · snowing now' : ''}</span></div>`
          : `<div class="pv-q"><span class="note">${Data.inflight[r.id] ? 'Loading forecast…' : 'No forecast loaded for this resort.'}</span></div>`}
        ${fl ? `<div class="pv-q">${this.sev(fl)}<span>${esc(fl.title)}</span>${fl.predicted ? '<span class="note">predicted</span>' : ''}</div>` : ''}
        ${this.others && this.others.length ? `<div class="chips scrollx" style="margin-top:8px"><span class="note" style="align-self:center">Also here</span>${this.others.slice(0, 8).map(o => `<button class="chip" data-sel="${o.id}">${esc(o.name)}</button>`).join('')}</div>` : ''}
        <div class="pv-more">${f ? '<canvas id="pv-scene" role="img" aria-label="Snow depth scene"></canvas>' : ''}${days}</div>
        <div class="pv-actions"><button class="btn" data-id="${r.id}">Open forecast</button><button class="btn quiet ${cmp ? 'on' : ''}" data-cmp="${r.id}" data-lbl="1" aria-pressed="${cmp}">${SA.icon('compare')}${cmp ? 'Comparing' : 'Compare'}</button></div>`;
      if (el.dataset.h !== h) { const foc = document.activeElement && el.contains(document.activeElement) ? document.activeElement.tagName + document.activeElement.className : null; el.dataset.h = h; el.innerHTML = h; if (foc) { const b = [...el.querySelectorAll('h2,button')].find(x => x.tagName + x.className === foc); if (b) b.focus(); } requestAnimationFrame(() => this.lift()); }
    },
    sev(a) { const v = SA.Adv.SEV[a.stale ? 'unknown' : a.severity]; return `<span class="sevchip" style="background:${v.color};color:${v.ink}">${v.label}</span>`; },
    // new snow per local day for the next seven days
    dayBars(s) {
      const out = []; for (let d = 0; d < 7; d++) { const a = d ? SA.localAt(s, d, 0) : S.now, z = SA.localAt(s, d + 1, 0); out.push([a, sum(s.est, ix(s, a), ix(s, z))]); }
      const mx = Math.max(5, ...out.map(o => o[1] || 0));
      return `<div class="bars" role="img" aria-label="New snow per day: ${out.map(o => SA.dayName(o[0], s.utcOffset) + ' ' + U.snow(o[1])).join(', ')}">${out.map((o, i) => `<div>${o[1] == null ? '–' : o[1] < 0.3 ? '0' : U.snow(o[1]).replace(/ .*/, '')}<i style="height:${Math.round((o[1] || 0) / mx * 52)}px"></i>${i ? new Date(o[0] + s.utcOffset * 1000).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' }) : 'Today'}</div>`).join('')}</div><p class="note" style="margin:6px 0 0">New snow per day, ${U.snowUnit()}</p>`;
    },
    previewAnim() { return !!S.sel && $('preview').classList.contains('big') && !!$('pv-scene'); },
    previewScene(time, dt) {
      if (!this.previewAnim()) return; const c = $('pv-scene'), s = Data.series(S.sel), w = c.clientWidth, h = c.clientHeight; if (!s || !w) return;
      const dpr = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); S.t = S.now; const x = ix(s, S.now);
      if (this.pvFor !== S.sel) { this.pvFor = S.sel; this.pvS = Object.assign(Object.create(SA.Scene), { cam: null, parts: [], trickAt: null, peng: { x: 106, tx: 106, state: 'idle', until: 0, face: -1, home: true } }); }
      this.pvS.draw(ctx, w, h, F.sceneState(s, x, x, true), time, dt, SA.reduced());
    },

    /* ---------- the list alternative: hidden buttons that mirror the markers, and a visible list ---------- */
    mapSettledSoon() { clearTimeout(this.setT); this.setT = setTimeout(() => this.mapSettled(), 300); },
    mapSettled() {
      if (S.view !== 'explore' || !M.hits || !M.proj) return; const el = $('markerlist'); if (el.contains(document.activeElement)) return;
      const v = M.visible().slice(0, 60); this.nodes = v.map(h => h.node); this.nodesQ = M.lay;
      el.innerHTML = v.map((h, i) => `<li><button data-node="${i}">${esc(M.sayNode(h.node))}</button></li>`).join('');
    },
    viewList() {
      const F0 = S.filters, vis = SA.RESORTS.filter(r => { const [x, y] = M.screen(r); return x > 0 && y > 0 && x < M.W && y < M.H && SA.passes(r, SA.info(r)); });
      const rows = vis.map(r => ({ r, rd: SA.reading(r) })).sort((a, b) => (b.rd ? 1 : 0) - (a.rd ? 1 : 0) || (a.rd && typeof a.rd.v === 'number' ? b.rd.v - a.rd.v : 0) || b.r.size - a.r.size), L = SA.layer(), n = rows.filter(o => o.rd).length;
      $('viewlist').innerHTML = `<p class="note" style="margin:0 0 6px">${vis.length.toLocaleString()} ski areas in view, ${n.toLocaleString()} with a forecast loaded. Showing ${L.label.toLowerCase()}, ${L.win(SA.mapWin()).toLowerCase()}.</p>` + (rows.length ? rows.slice(0, 80).map(o => `<button class="pickrow" data-sel="${o.r.id}">${SA.MapMountainIcon.svg()}<span class="t"><b>${esc(o.r.name)}</b><small>${esc(SA.placeOf(o.r))}</small></span><span class="v num">${o.rd ? esc(o.rd.text) : '<small>no forecast</small>'}</span></button>`).join('') + (rows.length > 80 ? `<p class="note">Zoom in to see the other ${rows.length - 80}.</p>` : '') : '<div class="empty">No ski areas here. Zoom out, or change the filters.</div>');
      $('dlg-list').showModal();
    },
    regionSheet() {
      const st = Store.data, g = this.favGroups(), B = (a, i, t, s) => `<button class="pickrow" ${a}>${i}<span class="t"><b>${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ''}</span></button>`;
      this.groups = g;
      $('regions').innerHTML = (g.length ? '<div class="lab">Favorites</div>' + g.map((o, i) => B(`data-g="${i}"`, SA.icon('star'), o.name, o.list.map(r => r.name).join(', '))).join('') : '') +
        '<div class="lab">Quick places</div>' + (st.home ? B('data-go="home"', SA.icon('home'), 'Home', st.home.label) : B('data-go="sethome"', SA.icon('home'), 'Set a home', 'Used for nearby resorts')) + B('data-go="world"', SA.icon('globe'), 'Whole world', 'Reset the map view') +
        Object.entries(SA.CONTINENTS).map(([k, n]) => { const l = SA.SKI_REGIONS.filter(r => r.cont === k); return l.length ? `<div class="lab">${n}</div><div class="chips">${l.map(r => `<button class="chip" data-r="${r.id}">${esc(r.name)}</button>`).join('')}</div>` : ''; }).join('');
      $('dlg-region').showModal();
    },
    layerLabels() {
      const st = Store.data, L = SA.layer(), w = SA.mapWin();
      const h = `${SA.icon(L.icon)}${L.label}<span>${esc(L.win(w))}</span>${SA.icon('down')}`; if ($('layerbtn').dataset.h !== h) { $('layerbtn').dataset.h = h; $('layerbtn').innerHTML = h; }
      $('overlay').innerHTML = Object.entries(SA.LAYERS).map(([k, l]) => `<button class="tile ${k === (st.overlay in SA.LAYERS ? st.overlay : 'snow') ? 'on' : ''}" data-o="${k}" aria-pressed="${k === st.overlay}">${SA.icon(l.icon)}${l.label}</button>`).join('');
      document.querySelectorAll('#mapwin button').forEach(b => { const on = +b.dataset.h === w; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      $('legend').textContent = L.legend + ' The map uses a 7-day forecast; 14 days is available when you open a resort.';
      $('lay-season').checked = !!st.season; $('lay-night').checked = !!st.night;
    },
    dataInfo() {
      const n = SA.RESORTS.length, live = Object.keys(Data.mid).length, vis = !M.proj ? 0 : SA.RESORTS.filter(r => { const [x, y] = M.screen(r); return x > 0 && y > 0 && x < M.W && y < M.H; }).length, m = SA.RESORTS.filter(r => SA.passes(r, SA.info(r))).length, N = SA.Net;
      const kv = [['Ski areas in the directory', n.toLocaleString()], ['With a forecast loaded now', live.toLocaleString()], ['In the current map view', vis.toLocaleString()], ['Matching your filters', m.toLocaleString()], ['Forecast updated', Data.status.fetchedAt ? this.ago(Data.status.fetchedAt) : 'Not yet'], ['Forecast service', SA.Providers.active.name], ['Requests this visit', N.requests + ' (' + N.locations + ' resort lookups)'], ['Served from this device', N.cacheHits.toLocaleString()], ['Duplicate requests avoided', N.deduped.toLocaleString()]];
      $('datainfo').innerHTML = `<dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd class="num">${esc(String(v))}</dd>`).join('')}</dl><p class="note">Forecasts load for your favorites, resorts you open, and the largest resorts in view when you zoom in. A resort without a loaded forecast shows no number; it does not mean no snow. ${esc(SA.Providers.active.attribution)}.</p>`;
      $('dlg-data').showModal();
    },

    exploreBind() {
      this.layerLabels();
      const relayer = () => { this.layerLabels(); M.invalidate(); if (S.sel) this.previewFill(); this.render(); this.mapSettledSoon(); };
      $('layerbtn').addEventListener('click', () => { this.layerLabels(); $('dlg-layer').showModal(); });
      $('overlay').addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (b) { Store.set('overlay', b.dataset.o); relayer(); const n = $('overlay').querySelector(`[data-o="${b.dataset.o}"]`); if (n) n.focus(); } });
      $('mapwin').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) { Store.set('mapWin', +b.dataset.h); relayer(); } });
      $('lay-season').addEventListener('change', e => { Store.set('season', e.target.checked); this.render(); }); $('lay-night').addEventListener('change', e => { Store.set('night', e.target.checked); this.render(); });
      $('updated').addEventListener('click', () => this.dataInfo());
      $('ctl-list').addEventListener('click', () => this.viewList()); $('ctl-region').addEventListener('click', () => this.regionSheet());
      $('ctl-locate').addEventListener('click', () => {
        if (!navigator.geolocation) { this.toast('This browser does not offer location'); return; } this.toast('Finding you…');
        navigator.geolocation.getCurrentPosition(p => { const { latitude: la, longitude: lo } = p.coords; if (!Store.data.home) Store.set('home', { lat: la, lon: lo, label: 'your location' }); M.flyTo(lo, la, M.kOf(26)); $('toast').classList.remove('on'); }, () => this.toast('Location is off. Pick a region with the globe button instead.'), { timeout: 10000, maximumAge: 600000 });
      });
      $('regions').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return; $('dlg-region').close(); this.preview(null); const h = Store.data.home;
        if (b.dataset.g) this.fitGroup(this.groups[+b.dataset.g]); else if (b.dataset.r) M.fit(SA.SKI_REGIONS.find(r => r.id === b.dataset.r).box, { max: 90 }); else if (b.dataset.go === 'world') M.world0(); else if (b.dataset.go === 'home') M.flyTo(h.lon, h.lat, M.kOf(26)); else { this.settingsLabels(); $('dlg-settings').showModal(); $('set-home').scrollIntoView(); }
      });
      document.body.addEventListener('click', e => { const b = e.target.closest('[data-sel]'); if (!b) return; document.querySelectorAll('dialog[open]').forEach(d => d.close()); const r = SA.resortById[b.dataset.sel]; if (S.view !== 'explore') location.hash = 'explore'; this.preview(r.id); if (M.zu() < 60) M.flyTo(r.lon, r.lat, M.kOf(60)); });
      const pv = $('preview'); let y0 = null; const big = on => { pv.classList.toggle('big', on); this.previewFill(); this.lift(); this.render(); };
      pv.addEventListener('click', e => { if (e.target.closest('[data-pvclose]')) this.preview(null); else if (e.target.closest('.pv-grab') && !this.dragged) big(!pv.classList.contains('big')); this.dragged = false; });
      pv.addEventListener('pointerdown', e => { if (e.target.closest('.pv-grab')) { y0 = e.clientY; this.dragged = false; e.target.setPointerCapture(e.pointerId); } });
      pv.addEventListener('pointerup', e => { if (y0 == null) return; const d = e.clientY - y0; y0 = null; if (Math.abs(d) < 14) return; this.dragged = true; setTimeout(() => { this.dragged = false; }, 60); if (d < 0) big(true); else if (pv.classList.contains('big')) big(false); else this.preview(null); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.view === 'explore' && S.sel && !document.querySelector('dialog[open]')) this.preview(null); });
      const ml = $('markerlist');
      ml.addEventListener('focusin', e => { const nd = this.nodes[+e.target.dataset.node]; if (nd) { M.focusId = nd.r.id; this.render(); } }); ml.addEventListener('focusout', () => { M.focusId = null; this.render(); });
      ml.addEventListener('click', e => { const b = e.target.closest('[data-node]'); if (!b) return; e.stopPropagation(); const nd = this.nodes[+b.dataset.node]; b.blur(); M.open(nd); if (nd.kind !== 'cluster') { const h = $('preview').querySelector('h2'); if (h) h.focus(); } });
      window.addEventListener('online', () => { this.tried = null; if (this.ready) { this.load(false); this.refreshLists(); } }); window.addEventListener('offline', () => this.status());
    },
  });
})(window.SA);
