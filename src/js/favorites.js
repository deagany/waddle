/* Favorites: compact cards, sorting, a small overview map, and only the sections that have something in them. */
(function (SA) {
  'use strict';
  const { Snow, Data, Store, U, HOUR, Map: M, esc } = SA, S = SA.S, $ = id => document.getElementById(id);
  const { TYPES, ix, at, nearest, sum } = Snow;
  const SORTS = { manual: 'My order', snow: 'Most new snow', storm: 'Biggest storm ahead', best: 'Best conditions now', near: 'Closest to home', recent: 'Recently viewed' };
  Object.assign(SA.App, {
    favorites() {
      const st = Store.data, el = $('favpage'), favs = st.favorites.map(id => SA.resortById[id]).filter(Boolean);
      const set = h => { if (el.dataset.h === h) return; const f = document.activeElement, k = el.contains(f) ? [f.dataset.up, f.dataset.dn, f.id] : null; el.dataset.h = h; el.innerHTML = h; if (k) { const b = [...el.querySelectorAll('button,select')].find(q => q.dataset.up === k[0] && q.dataset.dn === k[1] && q.id === k[2]); if (b) b.focus(); } };
      if (!favs.length) {
        const sg = this.suggest(4); sg.length && Data.loadOverview(sg);
        return set(`<h1 class="sr">Favorites</h1><div class="hello">${SA.penguinSVG()}<h2>Save the mountains you love</h2><p>Their snow, storms and advisories will be waiting for you here.</p><button class="btn" data-open="search">Add your first resort</button></div>${sg.length ? `<h2>${st.home ? 'Near you' : 'Popular resorts'}</h2><ol class="rank">${sg.map(r => `<li><button class="go" data-id="${r.id}" style="grid-template-columns:22px minmax(0,1fr)">${SA.MapMountainIcon.svg()}<span class="mid"><span class="nm" style="display:block">${esc(r.name)}</span><span class="pl">${esc(SA.placeOf(r))}</span></span></button><button class="mini star" data-fav="${r.id}" aria-label="Save ${esc(r.name)} to favorites" aria-pressed="false">${SA.icon('star')}</button></li>`).join('')}</ol>` : ''}`);
      }
      const val = r => { const s = Data.series(r.id); if (!s) return null; const x = ix(s, S.now); return { s, x, snow: sum(s.est, x, x + 72), week: sum(s.est, x, x + 168), score: Snow.rideScore(s, x, st.style, st.windSens) }; };
      const V = new Map(favs.map(r => [r.id, val(r)])), num = (r, k) => { const v = V.get(r.id); return v && v[k] != null ? v[k] : -1; }, rec = st.recent || [], sort = SORTS[st.favSort] ? st.favSort : 'manual', list = favs.slice();
      if (sort === 'snow') list.sort((a, b) => num(b, 'snow') - num(a, 'snow')); if (sort === 'storm') list.sort((a, b) => num(b, 'week') - num(a, 'week')); if (sort === 'best') list.sort((a, b) => num(b, 'score') - num(a, 'score'));
      if (sort === 'near' && st.home) { const d = r => Snow.haversine(st.home.lat, st.home.lon, r.lat, r.lon); list.sort((a, b) => d(a) - d(b)); } if (sort === 'recent') { const i = r => { const k = rec.indexOf(r.id); return k < 0 ? 99 : k; }; list.sort((a, b) => i(a) - i(b)); }
      const card = (r, i) => {
        const v = V.get(r.id), fl = SA.Adv.flag(r), al = st.alerts.filter(a => a.resortId === r.id), hit = al.some(a => { const q = this.alertState(a); return q && q.hit; }), wk = sort === 'storm', n = v && (wk ? v.week : v.snow), ty = v && nearest(v.s.type, v.x);
        return `<div class="fcard"><button class="go" data-id="${r.id}"><b>${esc(r.name)}</b><span class="pl">${esc(SA.placeOf(r))}</span><span class="v num">${v ? U.snow(n) : '–'}<small>${v ? 'next ' + (wk ? '7' : '3') + ' days' : Data.inflight[r.id] ? 'loading' : 'no forecast'}</small></span>
          <span class="m">${v ? `<span>${SA.wxIcon(nearest(v.s.code, v.x), nearest(v.s.day, v.x))}${U.temp(at(v.s.temp, v.x))}</span>${ty ? `<span><i class="dot" style="background:${TYPES[ty].color}"></i>${TYPES[ty].short}</span>` : ''}<span class="note">${U.snow(at(v.s.depth, v.x), 0)} deep</span>` : ''}${al.length ? `<span>${SA.icon('bell')}${hit ? 'Alert reached' : 'Alert on'}</span>` : ''}</span>
          ${fl ? `<span class="m">${this.sev(fl)}<span>${esc(fl.title)}${fl.predicted ? ' (predicted)' : ''}</span></span>` : ''}</button>
          <div class="side">${sort === 'manual' && favs.length > 1 ? `<button class="mini" data-up="${r.id}" aria-label="Move ${esc(r.name)} up" ${i ? '' : 'disabled'}>${SA.icon('up')}</button><button class="mini" data-dn="${r.id}" aria-label="Move ${esc(r.name)} down" ${i < list.length - 1 ? '' : 'disabled'}>${SA.icon('down')}</button>` : `<button class="mini star on" data-fav="${r.id}" aria-label="Remove ${esc(r.name)} from favorites" aria-pressed="true">${SA.icon('star')}</button>`}</div></div>`;
      };
      const { fresh, ended } = this.advChanges(), line = (x, t) => { const r = SA.resortById[x.resortId]; return `<button class="fav" data-id="${r.id}"><span class="nm"><b>${esc(r.name)}</b><small>${this.sev(x)}${esc(x.title)}${t || ''}</small></span></button>`; };
      const days = this.powderDays(favs);
      set(`<div class="page-h"><h1>Favorites</h1><button class="round" data-open="search" aria-label="Add a resort">${SA.icon('plus')}</button></div>
        <button id="favmap" aria-label="Show favorites on the map"><canvas aria-hidden="true"></canvas></button>
        <div class="sort"><label class="sr" for="favsort">Sort by</label><select id="favsort" style="flex:1">${Object.entries(SORTS).map(([k, l]) => `<option value="${k}" ${k === sort ? 'selected' : ''}>${l}</option>`).join('')}</select>${favs.length > 1 ? `<button class="btn quiet" data-cmp-favs>${SA.icon('compare')}Compare</button>` : ''}</div>
        ${sort === 'near' && !st.home ? '<p class="note">Set a home in Settings to sort by distance.</p>' : ''}
        <div class="stack">${list.map(card).join('')}</div>
        ${fresh.length || ended.length ? `<h2>Advisory changes</h2>${fresh.map(x => line(x, ' · new')).join('')}${ended.map(x => line(x, ' · no longer listed, which does not mean safe')).join('')}<div class="row" style="margin-top:8px"><button class="btn quiet" id="adv-seen">Mark as seen</button></div>` : ''}
        ${days.length ? `<h2>Powder days ahead</h2>${days.map(d => d.h).join('')}` : ''}
        ${st.alerts.length ? `<h2>Snowfall alerts</h2>${st.alerts.map(a => this.alertRow(a)).join('')}` : ''}`);
      clearTimeout(this.favT); this.favT = setTimeout(() => this.favMap(), 60);
    },
    powderDays(favs) {
      const days = [];
      for (const r of favs) {
        const s = Data.series(r.id); if (!s) continue;
        for (let d = 0; d <= 7; d++) {
          const t = SA.localAt(s, d, 10); if (t < S.now - 2 * HOUR) continue;
          const x = ix(s, t), ty = nearest(s.type, x); if (!SA.POWDER.has(ty)) continue;
          const sc = Snow.rideScore(s, x, 'powder', Store.data.windSens), fr = nearest(s.fresh, x) || 0; if (sc == null || sc < 50 || fr < 8) continue;
          days.push({ t, h: `<button class="fav" data-id="${r.id}"><span class="nm"><b>${SA.dayName(t, s.utcOffset)} · ${esc(r.name)}</b><small><i class="dot" style="background:${TYPES[ty].color}"></i>${TYPES[ty].label}${d > 5 ? ' · low confidence' : ''}</small></span><span class="v num">${U.snow(fr)}<small>fresh on top</small></span></button>` });
        }
      }
      return days.sort((a, b) => a.t - b.t).slice(0, 6);
    },
    // overview of the first favorites group: coast, state lines, lakes and one mountain per resort
    favMap() {
      const c = $('favmap') && $('favmap').firstElementChild; if (!c) return; const w = c.clientWidth, h = c.clientHeight; if (!w) return;
      const g = this.favGroups()[0], key = [w, g.list.map(r => r.id), SA.isDark(), !!M.world.land50, !!M.world.ctx].join(); if (c.dataset.k === key) return; c.dataset.k = key;
      const dpr = Math.min(2, devicePixelRatio || 1); c.width = w * dpr; c.height = h * dpr; const ctx = c.getContext('2d'), pal = SA.isDark() ? { sea: '#10264a', land: '#293659', line: 'rgba(170,181,212,.4)', surf: '#171d40', ink: '#f5f7ff', mtn: '#7f97dc', cap: '#eaf7ff' } : { sea: '#b9dff5', land: '#e5ebf5', line: 'rgba(72,88,128,.4)', surf: '#fff', ink: '#151d3b', mtn: '#4a66b0', cap: '#fff' };
      ctx.scale(dpr, dpr); const my = v => Math.log(Math.tan(Math.PI / 4 + v * Math.PI / 360)), cy = (my(d3.max(g.list, r => r.lat)) + my(d3.min(g.list, r => r.lat))) / 2, cx = (d3.max(g.list, r => r.lon) + d3.min(g.list, r => r.lon)) / 2, clat = (Math.atan(Math.exp(cy)) - Math.PI / 4) * 360 / Math.PI,
        dx = (d3.max(g.list, r => r.lon) - cx) * Math.PI / 180, dy = my(d3.max(g.list, r => r.lat)) - cy, sc = Math.min(20000, (w / 2 - 34) / Math.max(dx, 1e-4), (h / 2 - 20) / Math.max(dy, 1e-4)), pr = d3.geoMercator().center([cx, clat]).scale(sc).translate([w / 2, h / 2]).clipExtent([[-20, -20], [w + 20, h + 20]]), gp = d3.geoPath(pr, ctx), W = M.world;
      ctx.fillStyle = pal.sea; ctx.fillRect(0, 0, w, h); const land = W.land50 || W.land; if (land) { ctx.beginPath(); gp(land); ctx.fillStyle = pal.land; ctx.fill(); }
      if (W.ctx) { ctx.fillStyle = pal.sea; for (const [, , rings] of W.ctx.lakes) { const p = pr(rings[0][0]); if (!p || p[0] < -60 || p[0] > w + 60 || p[1] < -60 || p[1] > h + 60) continue; ctx.beginPath(); rings[0].forEach((q, i) => { const a = pr(q); i ? ctx.lineTo(a[0], a[1]) : ctx.moveTo(a[0], a[1]); }); ctx.fill(); } }
      ctx.lineWidth = 1; ctx.strokeStyle = pal.line; if (W.states) { ctx.setLineDash([3, 4]); ctx.beginPath(); gp(W.states); ctx.stroke(); ctx.setLineDash([]); } const b = W.borders50 || W.borders; if (b) { ctx.beginPath(); gp(b); ctx.stroke(); }
      for (const r of g.list) { const p = pr([r.lon, r.lat]); M.mountain(ctx, p[0], p[1], 20, pal); }
      const more = Store.data.favorites.length - g.list.length, t = g.name + (more > 0 ? ' · ' + more + ' elsewhere' : ''); ctx.font = '700 13px Nunito Sans, system-ui, sans-serif'; const tw = ctx.measureText(t).width; ctx.fillStyle = pal.surf; ctx.beginPath(); ctx.roundRect(8, h - 34, tw + 22, 26, 13); ctx.fill(); ctx.fillStyle = pal.ink; ctx.textBaseline = 'middle'; ctx.fillText(t, 19, h - 20.5);
      if (!W.ctx || !W.land50) { const z = M.zu; M.zu = () => 6; try { M.needDetail(); } finally { M.zu = z; } }
    },
    favoritesBind() {
      const el = $('favpage'), st = Store.data;
      el.addEventListener('change', e => { if (e.target.id === 'favsort') { Store.set('favSort', e.target.value); this.favorites(); } });
      el.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return; const id = b.dataset.up || b.dataset.dn;
        if (id) { const a = st.favorites, i = a.indexOf(id), j = i + (b.dataset.up ? -1 : 1); if (j >= 0 && j < a.length) { [a[i], a[j]] = [a[j], a[i]]; Store.save(); this.favorites(); } }
        else if (b.id === 'favmap') { const g = this.favGroups()[0]; location.hash = 'explore'; this.preview(null); setTimeout(() => this.fitGroup(g), 30); }
        else if (b.id === 'adv-seen') { st.advSeen = this.advChanges().cur; Store.save(); this.buildLists(); }
      });
      new ResizeObserver(() => { if (S.view === 'favorites' && this.ready) this.favMap(); }).observe(el);
    },
  });
})(window.SA);
