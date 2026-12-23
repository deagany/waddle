/* Forecast screen: big snowfall number, the animated scene, a scrubbable chart and expandable details. */
(function (SA) {
  'use strict';
  const { Snow, Data, Store, U, HOUR, Scene } = SA, S = SA.S;
  const { TYPES, STYLES, ix, at, nearest, sum, range } = Snow;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  SA.esc = esc;
  const LEVELS = [['top', 'Summit'], ['mid', 'Mid-mountain'], ['base', 'Base']];
  const WIN_TEXT = { '24h': 'next 24 hours', '3d': 'next 3 days', '7d': 'next 7 days', '14d': 'next 14 days' };
  const set = (id, v) => { const e = $(id); if (e && e.textContent !== v) e.textContent = v; };
  const snowParts = cm => {
    if (cm == null) return ['–', ''];
    const v = U.snowVal(cm);
    return [v >= 10 || v === 0 ? String(Math.round(v)) : v.toFixed(1), U.snowUnit()];
  };

  const F = SA.Forecast = {
    r: null, err: null, lastDay: null,
    init() {
      const c = this.chart = $('chart');
      const setT = e => { const b = c.getBoundingClientRect(), [a, z] = SA.winRange(); SA.App.setTime(a + Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * (z - a)); this.tick(); };
      c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); this.drag = true; SA.App.pause(); setT(e); });
      c.addEventListener('pointermove', e => { if (this.drag) setT(e); });
      const end = () => { this.drag = false; };
      c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
      c.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); SA.App.pause(); SA.App.setTime(S.t + d * HOUR); } });
      new ResizeObserver(() => SA.App.render()).observe($('scene'));
      // draw the scene only while it is on screen
      this.sceneOn = true; if (window.IntersectionObserver) new IntersectionObserver(es => { this.sceneOn = es[es.length - 1].isIntersecting; if (this.sceneOn) SA.App.render(); }).observe($('scene'));
      $('scene').addEventListener('click', () => { if (!SA.reduced() && this.series()) { Scene.trick(performance.now()); SA.App.render(); } });
      $('fc-more').addEventListener('click', e => {
        const lv = e.target.closest('[data-level]'); if (lv) { Store.set('level', lv.dataset.level); SA.App.render(); return; }
        const st = e.target.closest('[data-style]'); if (st) { Store.set('style', st.dataset.style); SA.App.render(); }
      });
    },
    // light haptic tick when the scrubber crosses a local midnight
    tick() {
      const s = this.series(); if (!s) return;
      const day = Math.floor((S.t / 1000 + s.utcOffset) / 86400);
      if (this.lastDay != null && day !== this.lastDay) SA.haptic(6);
      this.lastDay = day;
    },
    open(r, auto) {   // auto: reopened at start-up, which does not count as viewing it
      this.r = r; this.err = null; Scene.cam = null; Scene.parts.length = 0;
      if (!auto) Store.set('last', r.id); if (!auto) Store.set('recent', [r.id].concat((Store.data.recent || []).filter(x => x !== r.id)).slice(0, 12));
      const cb = $('fc-cmp'); if (cb) { const on = SA.Compare.has(r.id); cb.classList.toggle('on', on); cb.setAttribute('aria-pressed', on); }
      $('fc').hidden = false; $('fc-empty').hidden = true;
      $('fc-name').querySelector('h1').textContent = r.name;
      $('fc-more').innerHTML = this.template(r);
      this.load(false); this.area(r);
    },
    load(force) {
      const r = this.r; this.err = null;
      SA.Adv.load(r, force);
      Data.loadDetail(r, force).then(() => { if (this.r === r) { this.trend(); SA.App.syncWindow(); SA.App.render(); } })
        .catch(e => { if (this.r === r) { this.err = e; SA.App.render(); } });
    },
    series() {
      const r = this.r; if (!r) return null;
      const det = Data.detail[r.id], lv = Store.data.level;
      return det ? det[lv] : (Data.mid[r.id] || null);
    },
    levelName() { const det = this.r && Data.detail[this.r.id]; return det ? { top: 'summit', mid: 'mid-mountain', base: 'base' }[Store.data.level] : 'mid-mountain'; },
    /* Directory facts (Layer 2). Lifts and runs are what is mapped in OpenStreetMap, not what is running today. */
    async area(r) {
      const el = $('d-area'); if (!el) return;
      const d = await SA.World.detail(r); if (this.r !== r) return;
      const KIND = { alpine: 'Alpine resort', hill: 'Local ski hill', nordic: 'Nordic area', indoor: 'Indoor slope', backcountry: 'Backcountry area' };
      const STAT = { active: 'Operating (as mapped)', closed: 'Closed permanently (as mapped)', unknown: 'Not recorded', seasonal: 'Seasonal', temporarily_closed: 'Temporarily closed' };
      const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      if (!d) { el.innerHTML = '<p class="note">' + (SA.World.state === 'world' ? 'No directory details for this ski area.' : 'The world directory could not be loaded.') + '</p>'; set('s-area', ''); return; }
      const diff = d.difficulty_km ? Object.entries(d.difficulty_km).filter(([, v]) => v >= 0.1).map(([k, v]) => `${esc(k)} ${U.dist(v)}`).join(' · ') : '';
      const web = (d.websites || []).filter(u => /^https?:\/\//.test(u))[0];
      const rows = [['Type', KIND[d.kind] || d.kind], ['Directory status', STAT[d.status] || d.status], ['Lifts today', 'Not connected (no live feed)'],
        ['Lifts mapped', d.lifts == null ? 'Not recorded' : d.lifts], ['Runs mapped', d.runs == null ? 'Not recorded' : d.runs + (d.run_km ? ' · ' + U.dist(d.run_km) : '')],
        ['By difficulty', diff || 'Not recorded'], ['Elevation', r.base == null ? 'Not recorded' : U.elev(r.base) + ' to ' + U.elev(r.top) + (d.elev_source === 'waddle-curated' ? ' (Waddle reference values)' : ' (from mapped runs)')],
        ['Near', [d.locality, d.subdiv].filter(Boolean).map(esc).join(', ') || 'Not recorded'], ['Website', web ? `<a href="${esc(web)}" target="_blank" rel="noopener">${esc(web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : 'Not recorded'],
        ['Other names', (d.names || []).filter(n => n !== r.name).map(esc).join(' · ') || '—']];
      if (d.linked && d.linked.length) rows.push(['Connected with', d.linked.map(id => SA.resortById[id] ? `<a href="#" data-id="${id}">${esc(SA.resortById[id].name)}</a>` : esc(id)).join(', ')]);
      el.innerHTML = '<dl class="kv">' + rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('') + '</dl>' +
        `<p class="note">Source: OpenSkiMap / OpenStreetMap contributors (ODbL), imported ${esc((SA.World.meta && SA.World.meta.generated || '').slice(0, 10))}. Mapped data can be incomplete.</p>`;
      set('s-area', d.lifts ? d.lifts + ' lifts mapped' : '');
    },
    template(r) {
      const L = SA.linksFor(r);
      const kv = rows => '<dl class="kv">' + rows.map(([k, l]) => `<dt>${l}</dt><dd class="num" id="d-${k}">–</dd>`).join('') + '</dl>';
      const fact = (id, label, src) => `<div class="fact"><small>${label}</small><b class="num" id="${id}">–</b><small>${src}</small></div>`;
      return `
<section><h2>Snow conditions</h2><div class="facts">
  ${fact('c-depth', 'On the ground now', 'Weather model')}${fact('c-p24', 'Fell in the last 24 hours', 'Waddle estimate')}
  ${fact('c-next', 'Coming in the next 3 days', 'Waddle estimate')}<div class="fact"><small>Snow surface now</small><b class="s" id="c-surf">–</b><small>Waddle estimate</small></div>
  <div class="fact"><small>Resort report</small><b class="s"><a href="${L.report}" target="_blank" rel="noopener">${L.reportOfficial ? 'Open report ↗' : 'Search for it ↗'}</a></b><small>${L.reportOfficial ? 'Resort website' : 'Not connected to Waddle'}</small></div>
  <div class="fact"><small>Webcams</small><b class="s"><a href="${L.cams}" target="_blank" rel="noopener">${L.camsOfficial ? 'Open webcams ↗' : 'Search for them ↗'}</a></b><small>${L.camsOfficial ? 'Resort website' : 'Not connected to Waddle'}</small></div>
</div></section>
<section><h2>Ride score</h2>
  <div class="score"><b class="num" id="sc-num">–</b><div><div id="sc-line" style="font-weight:700"></div><div class="note" id="sc-when"></div></div></div>
  <div class="seg" id="styleseg" style="margin-top:12px" role="group" aria-label="Riding style">${Object.keys(STYLES).filter(k => !STYLES[k].hidden).map(k => `<button data-style="${k}">${STYLES[k].label}</button>`).join('')}</div>
  <details style="border:0"><summary>What goes into it</summary><div class="dbody"><div id="sc-parts"></div>
  <p class="note" style="margin:10px 0 0">A high score never means that terrain is open, roads are passable or slopes are safe.</p></div></details>
</section>
<details><summary>Snow at each level<span id="s-snow"></span></summary><div class="dbody">
  <div class="seg" id="levelseg" style="margin-bottom:12px" role="group" aria-label="Level">${LEVELS.map(([k, n]) => `<button data-level="${k}">${n}</button>`).join('')}</div>
  <p class="note" style="margin:0 0 10px">The scene and chart follow the level you pick.</p>
  <table class="lv"><thead><tr><th>Level</th><th>Depth now</th><th>Temp</th><th>Surface (est.)</th></tr></thead><tbody>
  ${LEVELS.map(([k, n]) => `<tr><td>${n}<br><span class="note num" id="l-${k}-e"></span></td><td class="num" id="l-${k}-d">…</td><td class="num" id="l-${k}-t">…</td><td id="l-${k}-q">…</td></tr>`).join('')}</tbody></table>
  ${kv([['p24', 'New snow, past 24 hours'], ['p48', 'Past 48 hours'], ['p72', 'Past 72 hours'], ['raw', "Weather model's own 7-day figure"]])}
  <p class="note">Depth is a weather-model value, not a measurement. New snow is Waddle's estimate; the model's own figure uses a fixed 7:1 ratio.</p>
</div></details>
<details><summary>Mountain weather<span id="s-wx"></span></summary><div class="dbody">
  ${kv([['tb', 'Base temperature'], ['tm', 'Mid-mountain'], ['tt', 'Summit'], ['fl', 'Freezing level'], ['wind', 'Wind'], ['gust', 'Gusts'], ['vis', 'Visibility'], ['slr', 'Snow-to-liquid ratio']])}
  <p class="note">Values are for the time selected on the chart.</p>
</div></details>
<details><summary>Lifts and open terrain<span>not connected</span></summary><div class="dbody">
  <p style="margin:0">Open lifts and terrain come from the resort itself. Waddle has no live resort feed, so nothing is shown rather than a guess. Use the resort report link above.</p>
</div></details>
<details><summary>Snowfall history<span id="s-hist"></span></summary><div class="dbody">
  <svg id="trend" viewBox="0 0 400 120" role="img" aria-label="Daily snowfall, last 31 days"></svg><p class="note" id="trend-note" style="margin:6px 0 0">Loading…</p>
</div></details>
<details><summary>Confidence and sources<span id="s-conf"></span></summary><div class="dbody">
  <p id="d-conf" style="margin:0 0 8px"></p><p class="note" id="d-fresh" style="margin:0"></p>
</div></details>
<details id="d-areabox"><summary>About this ski area<span id="s-area"></span></summary><div class="dbody" id="d-area"><p class="note">Loading…</p></div></details>`;
    },
    trend() {
      const tr = Data.trend[this.r.id], svg = $('trend'), note = $('trend-note');
      if (!svg) return;
      if (!tr || !tr.day.length) { svg.innerHTML = ''; note.textContent = 'History is unavailable from the weather provider right now.'; set('s-hist', ''); return; }
      const vals = tr.snow, n = vals.length, mx = Math.max(5, d3.max(vals) || 0), bw = 392 / n;
      const fmt = i => new Date((tr.day[i] + tr.utcOffset) * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
      let h = '';
      vals.forEach((v, i) => { if (v == null) return; const bh = v / mx * 86; h += `<rect x="${(4 + i * bw).toFixed(1)}" y="${(96 - bh).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${Math.max(v > 0 ? 1 : 0, bh).toFixed(1)}" rx="2" fill="var(--ice)"><title>${fmt(i)}: ${U.snow(v)}</title></rect>`; });
      h += `<line x1="4" x2="396" y1="96.5" y2="96.5" stroke="currentColor" opacity=".2"/><text x="4" y="113" fill="currentColor" opacity=".65" font-size="11">${fmt(0)}</text><text x="396" y="113" fill="currentColor" opacity=".65" font-size="11" text-anchor="end">${fmt(n - 1)}</text>`;
      svg.innerHTML = h;
      const total = d3.sum(vals.filter(v => v != null));
      set('s-hist', U.snow(total) + ' in 31 days');
      note.textContent = `Model snowfall per day at mid-mountain. Biggest day ${U.snow(d3.max(vals) || 0)}. Model output, not a measured resort total.`;
    },

    /* Everything the scene needs, read from the forecast at the selected time. */
    sceneState(s, x, xn, isNow) {
      const type = nearest(s.type, x), T = at(s.temp, x), wind = at(s.wind, x) || 0, wdir = nearest(s.wdir, x), gust = at(s.gust, x) || 0;
      const precip = nearest(s.precip, x) || 0, rain = nearest(s.rain, x) || 0, snowRate = nearest(s.est, x) || 0, cloud = at(s.cloud, x) || 0;
      const day = at(s.day, x), fresh = nearest(s.fresh, x) || 0;
      const wet = rain > 0.2 || (precip > 0.1 && (type === 'wet' || type === 'slush' || type === 'mixed'));
      const storm = snowRate >= 1, warm = T != null && T > 3, isDay = day == null || day > 0.5;
      const score = Snow.rideScore(s, x, 'powder', 1);
      // hours since sunrise and until sunset at the resort, from the forecast's own day/night flag
      let i0 = Math.round(x), sinceRise = null, untilSet = null; const D = s.day, now = D[i0];
      if (now != null) {
        let a = i0, b = i0; if (now) { while (a > 0 && D[a - 1] && i0 - a < 24) a--; while (b < s.n - 1 && D[b + 1] && b - i0 < 24) b++; sinceRise = x - a + 0.5; untilSet = b - x + 0.5; }
        else { while (a > 0 && !D[a - 1] && i0 - a < 24) a--; while (b < s.n - 1 && !D[b + 1] && b - i0 < 24) b++; const c = x - a + 0.5, d = b - x + 0.5; if (c < d) { sinceRise = 10; untilSet = -c; } else { sinceRise = -d; untilSet = 10; } }
      }
      return {
        sinceRise, untilSet, depth: at(s.depth, x), depthNow: at(s.depth, xn), isNow, type, T, gust, precip, rain, snowRate, cloud, fresh,
        windX: wind * (wdir == null ? 1 : -Math.sin(wdir * Math.PI / 180)), day: day == null ? 1 : day, vis: at(s.vis, x),
        outfit: wet ? 'wet' : storm ? 'storm' : warm ? 'warm' : 'cold',
        goggles: warm || (!isDay && !storm) ? 'up' : 'down',
        faceCover: !wet && !warm && (storm || (T != null && T < -12)),
        braced: gust > 45,
        celebrate: (type === 'deep' || type === 'dry') && fresh >= 15 && score != null && score >= 85,   // exceptional powder only; never tied to total depth
        scarf: T != null && T < -10,
        imperial: U.imp, localHour: ((S.t / 1000 + s.utcOffset) % 86400 + 86400) % 86400 / 3600,
      };
    },

    frame(time, dt) {
      const r = this.r; if (!r) return;
      const s = this.series(), det = Data.detail[r.id];
      { const e = $('fc-name').querySelector('span'), t = SA.placeOf(r) + (r.base == null ? '' : ' · ' + U.elev(r.base) + ' to ' + U.elev(r.top)); if (e.textContent !== t) e.textContent = t; }
      const fav = Store.data.favorites.includes(r.id);
      $('fc-fav').classList.toggle('on', fav); $('fc-fav').setAttribute('aria-pressed', fav);
      const hasAlert = Store.data.alerts.some(a => a.resortId === r.id);
      $('fc-alert').classList.toggle('on', hasAlert);
      document.querySelectorAll('#levelseg button').forEach(b => { b.classList.toggle('on', b.dataset.level === Store.data.level); b.disabled = !det && b.dataset.level !== 'mid'; });
      document.querySelectorAll('#styleseg button').forEach(b => b.classList.toggle('on', b.dataset.style === Store.data.style));
      SA.App.advPill(r, S.t);
      if (!s) {
        set('fc-num', '–'); set('fc-q', this.err || Data.status.state === 'error' ? 'No forecast data' : 'Loading forecast…');
        set('fc-cap', this.err || Data.status.state === 'error' ? 'The weather service could not be reached, so nothing is shown.' : ''); set('fc-qsub', ''); set('fc-depth', ''); set('fc-when', '');
        this.drawScene(null, time, dt); this.drawChart(null); return;
      }
      const t = S.t, x = ix(s, t), xn = ix(s, S.now), [a, z] = SA.winRange();
      const isNow = Math.abs(t - S.now) < 30 * 60e3, past = S.win === 'now', lvl = this.levelName();

      /* the big number: new snow */
      let val, cap;
      if (past) { val = isNow ? sum(s.est, xn - 72, xn) : sum(s.est, x, xn); cap = isNow ? 'Fell in the last 72 hours' : 'Fell since ' + SA.fmtTime(t, s.utcOffset); }
      else if (isNow) { val = sum(s.est, xn, ix(s, z)); cap = 'New snow, ' + WIN_TEXT[S.win]; }
      else { val = sum(s.est, xn, x); cap = 'New snow by ' + SA.fmtTime(t, s.utcOffset); }
      const [nv, nu] = snowParts(val);
      { const h = nv + (nu ? '<small>' + nu + '</small>' : ''); if ($('fc-num').innerHTML !== h) $('fc-num').innerHTML = h; } set('fc-cap', cap);

      /* quality + depth story */
      const type = nearest(s.type, x), T = at(s.temp, x);
      set('fc-q', type ? TYPES[type].label : 'No data for this time');
      $('fc-qdot').style.background = type ? TYPES[type].color : 'transparent';
      set('fc-qsub', type ? 'estimated · ' + U.temp(T) + U.tempUnit().slice(1) : '');
      const dT = at(s.depth, x), dN = at(s.depth, xn);
      let dtxt;
      if (dT == null) dtxt = dN == null ? 'The weather model gives no snow depth here.' : 'No model depth for this time. Depth now ' + U.snow(dN) + '.';
      else if (isNow) dtxt = 'Snow depth ' + U.snow(dT) + ' · model estimate at ' + lvl;
      else if (t < S.now) dtxt = 'Depth then ' + U.snow(dT) + (dN == null ? '' : ' · now ' + U.snow(dN));
      else if (dN == null) dtxt = 'Depth ' + U.snow(dT) + ' · model estimate';
      else {
        const lost = (val || 0) - (dT - dN), melt = range(s.melt, xn, x, Math.max);
        dtxt = 'Depth ' + U.snow(dN) + ' → ' + U.snow(dT);
        if (lost > Math.max(2, 0.15 * (val || 0))) dtxt += ' · ' + U.snow(lost) + ' lost to ' + (melt ? 'melt and settling' : 'settling');
      }
      set('fc-depth', dtxt);

      /* selected time */
      const rel = (t - S.now) / HOUR, ar = Math.abs(rel), cf = Snow.confidence(rel);
      const relTxt = ar < 0.5 ? 'now' : (rel > 0 ? 'in ' : '') + (ar >= 48 ? (ar / 24).toFixed(1) + ' days' : Math.round(ar) + ' h') + (rel < 0 ? ' ago' : '');
      const wh = `${esc(SA.fmtTime(t, s.utcOffset))}<small>resort time · ${relTxt}${cf.level === 'medium' || cf.level === 'low' ? ' · ' + cf.level + ' confidence' : ''}</small>`;
      if ($('fc-when').innerHTML !== wh) $('fc-when').innerHTML = wh;
      $('playicon').setAttribute('d', S.playing ? 'M7 5v14M17 5v14' : 'M8 5l11 7-11 7z');

      this.drawScene(this.sceneState(s, x, xn, isNow), time, dt);
      this.drawChart(s);
      this.details(r, s, det, x, xn, rel, cf);
    },

    drawScene(st, time, dt) {
      if (!this.sceneOn) return;
      const c = $('scene'), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!st) { ctx.fillStyle = '#74c4fb'; ctx.fillRect(0, 0, w, h); return; }
      Scene.draw(ctx, w, h, st, time, dt, SA.reduced());
      c.setAttribute('aria-label', 'Snow scene. Depth ' + (st.depth == null ? 'unknown' : U.snow(st.depth)) + ', ' + (st.type ? TYPES[st.type].label : 'no surface estimate') + '.');
    },

    /* Chart: model snow depth as the line, hourly new snow (and rain) as bars underneath. */
    drawChart(s) {
      const c = this.chart, w = c.clientWidth, h = c.clientHeight; if (!w) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      if (!s) return;
      const css = getComputedStyle(document.documentElement), ink = css.getPropertyValue('--text').trim(), muted = css.getPropertyValue('--muted').trim(), accent = css.getPropertyValue('--accent').trim(), pine = css.getPropertyValue('--ice').trim();
      const [a, z] = SA.winRange(), padX = 20, X = t => padX + (t - a) / (z - a) * (w - padX * 2);
      const top = 10, barH = 30, base = h - 20, lineBot = base - barH - 6;
      const i0 = Math.max(0, Math.ceil(ix(s, a))), i1 = Math.min(s.n - 1, Math.floor(ix(s, z))), tOf = i => (s.t0 + i * 3600) * 1000;
      // bars
      let mx = 1.2; for (let i = i0; i <= i1; i++) mx = Math.max(mx, ((s.snow[i] || 0) / 7 * 10) + (s.rain[i] || 0));
      const cw = Math.max(1, (w - padX * 2) / Math.max(1, (z - a) / HOUR));
      for (let i = i0; i <= i1; i++) {
        const sw = (s.snow[i] || 0) / 7 * 10, rn = s.rain[i] || 0, x = X(tOf(i)) - cw, bw = Math.max(1, cw - (cw > 4 ? 1 : 0));
        const hs = sw / mx * barH, hr = rn / mx * barH;
        if (hs > 0) { ctx.fillStyle = pine; ctx.globalAlpha = 0.85; ctx.fillRect(x, base - hs, bw, hs); }
        if (hr > 0) { ctx.fillStyle = '#ff6078'; ctx.globalAlpha = 0.85; ctx.fillRect(x, base - hs - hr, bw, hr); }
      }
      ctx.globalAlpha = 1;
      // advisory spans along the top edge, coloured by severity (official and predicted)
      for (const adv of SA.Adv.list(this.r).filter(q => SA.Adv.rank(q) >= 2 && q.expiresAt).reverse()) {
        const ax0 = Math.max(padX, X(Date.parse(adv.effectiveAt))), ax1 = Math.min(w - padX, X(Date.parse(adv.expiresAt)));
        if (ax1 > ax0) { ctx.fillStyle = SA.Adv.SEV[adv.severity].color; ctx.beginPath(); ctx.roundRect(ax0, 1, ax1 - ax0, 4, 2); ctx.fill(); }
      }
      // depth line
      let lo = Infinity, hi = -Infinity; for (let i = i0; i <= i1; i++) { const d = s.depth[i]; if (d != null) { lo = Math.min(lo, d); hi = Math.max(hi, d); } }
      const has = hi >= lo, pad = Math.max(4, (hi - lo) * 0.15), y0 = lo - pad, y1 = hi + pad, Yd = d => lineBot - (d - y0) / (y1 - y0) * (lineBot - top);
      const lowT = S.now + 120 * HOUR;
      if (has) {
        const seg = (from, to, dashed) => {
          let started = false; ctx.beginPath();
          for (let i = from; i <= to; i++) { const d = s.depth[i]; if (d == null) { started = false; continue; } const px = X(tOf(i)), py = Yd(d); if (started) ctx.lineTo(px, py); else { ctx.moveTo(px, py); started = true; } }
          ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash(dashed ? [2, 6] : []); ctx.stroke(); ctx.setLineDash([]);
        };
        const split = Math.min(i1, Math.max(i0, Math.floor(ix(s, lowT))));
        seg(i0, split, false); if (split < i1) seg(split, i1, true);   // dotted beyond five days: lower confidence
      } else { ctx.fillStyle = muted; ctx.font = '700 13px Nunito Sans, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('No model snow depth for this range', w / 2, top + 22); }
      // day / hour labels
      ctx.fillStyle = muted; ctx.font = '700 11px Nunito Sans, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const off = s.utcOffset * 1000, hours = (z - a) / HOUR, stepH = hours <= 24 ? 6 : 24, every = hours > 240 ? 2 : 1;
      let tk = Math.ceil((a + off) / (stepH * HOUR)) * stepH * HOUR - off, n = 0;
      for (; tk <= z; tk += stepH * HOUR, n++) {
        if (n % every) continue; const d = new Date(tk + off), x = X(tk);
        const lab = stepH === 24 ? d.toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' }) : String(d.getUTCHours()).padStart(2, '0') + ':00';
        const lx = x + (stepH === 24 ? cw * 12 : 0); if (lx > 18 && lx < w - 18) ctx.fillText(lab, lx, h - 5);
      }
      // now marker + scrubber
      const xn = X(S.now);
      if (xn >= padX - 1 && xn <= w - padX + 1 && Math.abs(S.t - S.now) > 30 * 60e3) { ctx.strokeStyle = muted; ctx.setLineDash([3, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(xn, top); ctx.lineTo(xn, base); ctx.stroke(); ctx.setLineDash([]); }
      const xs = Math.max(padX, Math.min(w - padX, X(S.t)));
      ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xs, 2); ctx.lineTo(xs, base); ctx.stroke();
      const dS = at(s.depth, ix(s, S.t)), ys = has && dS != null ? Yd(dS) : lineBot;
      ctx.beginPath(); ctx.arc(xs, ys, 8, 0, 7); ctx.fillStyle = accent; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = css.getPropertyValue('--bg').trim(); ctx.stroke();
      c.setAttribute('aria-valuetext', SA.fmtTime(S.t, s.utcOffset));
    },

    /* Ride score with its parts. Travel and operations are shown beside it, never mixed in. */
    scoreCard(r, s, x, rel) {
      const st = Store.data, p = Snow.scoreParts(s, x, st.style, st.windSens), lbl = STYLES[st.style].label.toLowerCase();
      set('sc-num', p ? String(p.total) : '–');
      const word = !p ? 'No estimate for this time' : p.type === 'none' ? 'No snow on the ground' : p.total >= 80 ? 'Excellent' : p.total >= 60 ? 'Good' : p.total >= 40 ? 'Fair' : 'Poor';
      set('sc-line', p ? word + ' for ' + lbl + (p.type === 'none' ? '' : ': ' + TYPES[p.type].label.toLowerCase()) : word);
      set('sc-when', (Math.abs(rel) < 0.5 ? 'Out of 100, right now' : 'Out of 100, at the time selected above') + ' · estimate');
      if (!p) return;
      const roads = SA.Adv.at(r, S.now).filter(a => a.category === 'road' && !a.placeholder && SA.Adv.rank(a) >= 2)[0], hasRoads = SA.Adv.Providers.caltrans && SA.Adv.Providers.caltrans.applies(r);
      const bar = (l, pct, v) => `<div class="fbar"><span>${l}</span><i style="--p:${pct}%"></i><em class="num">${v}</em></div>`, off = v => v >= 0.5 ? '−' + Math.round(v) : 'no effect';
      const h = bar('Snow quality', p.surface, p.surface + ' points') + bar('Wind', 100 - p.wind / 30 * 100, off(p.wind) + (p.gust == null ? '' : ' · ' + U.wind(p.gust))) + bar('Visibility', 100 - p.sight / 22 * 100, off(p.sight) + (p.vis == null ? '' : ' · ' + U.vis(p.vis)))
        + bar('Temperature', 100 - p.cold * 10, off(p.cold) + (p.T == null ? '' : ' · ' + U.temp(p.T))) + bar('Weather', 100 - p.wet / 15 * 100, p.wet ? '−15 · rain' : 'no rain')
        + `<div class="fbar wide"><span>Travel</span><em>${roads ? esc(roads.title) + ' (not in the score)' : hasRoads ? 'No road notice found; not in the score' : 'Road data not connected'}</em></div><div class="fbar wide"><span>Open terrain</span><em>Not connected; not in the score</em></div>`;
      const el = $('sc-parts'); if (el.innerHTML !== h && el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
    },
    details(r, s, det, x, xn, rel, cf) {
      const t = S.t, mid = (det && det.mid) || Data.mid[r.id] || s, xm = ix(mid, t), xmn = ix(mid, S.now);
      for (const [k] of LEVELS) {
        const q = det ? det[k] : (k === 'mid' ? mid : null);
        set('l-' + k + '-e', U.elev(r[k]));
        if (!q) { ['d', 't'].forEach(c => set('l-' + k + '-' + c, this.err ? '–' : '…')); $('l-' + k + '-q').textContent = this.err ? '–' : '…'; continue; }
        const xq = ix(q, t), ty = nearest(q.type, xq);
        set('l-' + k + '-d', U.snow(at(q.depth, ix(q, S.now)))); set('l-' + k + '-t', U.temp(at(q.temp, xq)) + U.tempUnit().slice(1));
        const qh = ty ? `<i class="dot" style="background:${TYPES[ty].color};margin-right:6px"></i>${TYPES[ty].short}` : '–', qe = $('l-' + k + '-q');
        if (qe.innerHTML !== qh) qe.innerHTML = qh;
      }
      set('s-snow', U.snow(at(s.depth, xn)) + ' deep');
      const xmn2 = ix(mid, S.now), sty = nearest(mid.type, xmn2);
      set('c-depth', U.snow(at(mid.depth, xmn2))); set('c-p24', U.snow(sum(mid.est, xmn2 - 24, xmn2))); set('c-next', U.snow(sum(mid.est, xmn2, xmn2 + 72))); set('c-surf', sty ? TYPES[sty].label : '–');
      this.scoreCard(r, s, x, rel);
      set('d-p24', U.snow(sum(s.est, xn - 24, xn))); set('d-p48', U.snow(sum(s.est, xn - 48, xn))); set('d-p72', U.snow(sum(s.est, xn - 72, xn)));
      set('d-raw', U.snow(sum(s.snow, xn, xn + 168)));
      const tv = q => q ? U.temp(at(q.temp, ix(q, t))) + U.tempUnit().slice(1) : '…';
      set('d-tb', tv(det && det.base)); set('d-tm', tv(mid)); set('d-tt', tv(det && det.top));
      const fl = at(mid.fl, xm), wind = at(mid.wind, xm), wdir = nearest(mid.wdir, xm);
      set('d-fl', fl == null ? '–' : U.elev(fl) + (fl > r.top ? ' · above summit' : fl < r.base ? ' · below base' : ''));
      set('d-wind', wind == null ? '–' : U.wind(wind) + ' from ' + U.compass(wdir)); set('d-gust', U.wind(at(mid.gust, xm)));
      set('d-vis', U.vis(at(mid.vis, xm)));
      const slr = nearest(s.slr, x), wb = at(s.wb, x);
      set('d-slr', slr == null ? '–' : slr.toFixed(0) + ' : 1' + (wb == null ? '' : ' · wet-bulb ' + U.temp(wb)));
      set('s-wx', wind == null ? '' : U.temp(at(s.temp, x)) + ' · ' + U.wind(wind));
      set('s-conf', { analysis: 'past', high: 'higher', medium: 'medium', low: 'low' }[cf.level]);
      set('d-conf', cf.label + '. Forecasts beyond five days are drawn dotted on the chart.');
      const age = Math.max(0, Math.round((Date.now() - s.fetchedAt) / 60e3)), off = s.utcOffset / 3600;
      set('d-fresh', `Fetched ${age < 1 ? 'just now' : age + ' min ago'} from ${SA.Providers.active.name} at model elevation ${U.elev(s.elevation)}. Resort time is UTC${off >= 0 ? '+' : '−'}${Math.abs(off)}. ${SA.Providers.active.attribution}.`);
    },
  };
})(window.SA);
