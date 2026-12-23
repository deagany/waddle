/* ForecastMountainIllustration, the signature snow scene. Artwork from the Waddle Alpine Asset Pack (assets/),
   drawn as cached vector paths: layered peaks, conifer, snowboarder, penguin, layered snowpack, a 2D camera
   and a measurement ruler. Everything is drawn in world centimetres (ground = 0, up is positive) through
   one camera transform, so the ruler, the snow surface and the characters always share the same scale. */
(function (SA) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, f) => a + (b - a) * f;
  const mixc = (a, b, f) => d3.interpolateRgb(a, b)(clamp(f, 0, 1));

  const TREE_H = 555;           // cm, about three riders tall as in the concept sheets
  const PERSON_H = 180;         // cm
  const GROUND_MARGIN = 16;     // cm of earth shown under the ground line in the default view
  const HEADROOM = 225;         // cm kept above the snow surface: the rider and some sky
  const DEEP_HEADROOM = 325;    // in deep snow, enough to bring the tree's tip into view
  const PENGUIN_SCALE = 1;      // the penguin is about 48 cm tall, a quarter of the rider's height

  /* ---------- camera ---------- */
  // Returns the view for a snow surface at `hi` cm: pan first, zoom out only when needed.
  function cameraFor(hi, minViewH) {
    // Default: a tight view, the rider about two thirds of the frame. Zoom out just enough to keep both the
    // ground and the rider's head in view up to 6 m of snow, then pan.
    const d = Math.max(0, hi || 0);
    const room = lerp(HEADROOM, DEEP_HEADROOM, clamp((d - 110) / 120, 0, 1));
    let viewH = clamp(d + GROUND_MARGIN + room, 280, 941);
    if (minViewH) viewH = Math.max(viewH, minViewH);   // tall, narrow frames: keep tree, rider, penguin and ruler side by side
    const y0 = Math.max(-GROUND_MARGIN, d + room - viewH);
    return { y0, viewH };
  }
  // Tick spacing (cm) for the ruler, by view height and unit system.
  function tickStep(viewH, imperial) {
    const target = viewH / 6;
    const opts = imperial ? [[30.48, 4], [60.96, 2], [152.4, 5], [304.8, 5], [609.6, 4]] : [[50, 5], [100, 5], [200, 4], [500, 5], [1000, 5]];
    for (const o of opts) if (o[0] >= target * 0.8) return { major: o[0], minor: o[0] / o[1] };
    const o = opts[opts.length - 1]; return { major: o[0], minor: o[0] / o[1] };
  }
  function depthLabel(cm, imperial) {
    if (cm == null) return '–';
    if (imperial) { const inch = cm / 2.54; return inch < 100 ? Math.round(inch) + ' in' : (inch / 12).toFixed(1) + ' ft'; }
    return cm < 300 ? Math.round(cm) + ' cm' : (cm / 100).toFixed(2) + ' m';
  }
  function tickLabel(cm, imperial) {
    if (imperial) return Math.round(cm / 30.48) + ' ft';
    return cm % 100 === 0 ? (cm / 100) + ' m' : cm + ' cm';
  }

  /* ---------- snow look by estimated quality ---------- */
  const LOOK = {
    dry:      { top: '#ffffff', body: '#dde8ff', deep: '#b4c6fb', bump: 7, particles: 'light' },
    deep:     { top: '#ffffff', body: '#dde8ff', deep: '#b4c6fb', bump: 10, particles: 'light' },
    heavy:    { top: '#f1f3fb', body: '#ccd3ee', deep: '#a9b3dd', bump: 4, particles: 'dense' },
    wet:      { top: '#e6ebf5', body: '#bfc9e2', deep: '#9facd0', bump: 2, particles: 'dense' },
    packed:   { top: '#fbfbff', body: '#d3dffa', deep: '#aebff2', bump: 1.5, particles: 'light' },
    hardpack: { top: '#eef1fb', body: '#cdd4f0', deep: '#aeb8e4', bump: 0.6, particles: 'light' },
    icy:      { top: '#d9f1ff', body: '#a9d6f5', deep: '#86bfe9', bump: 0, particles: 'light', ice: true },
    slush:    { top: '#dfe4ea', body: '#b9c3d1', deep: '#9aa7ba', bump: 2.5, particles: 'dense', puddles: true },
    mixed:    { top: '#e3e8f2', body: '#bdc7df', deep: '#9eaace', bump: 2, particles: 'dense' },
    none:     { top: '#f1f3fb', body: '#ccd3ee', deep: '#a9b3dd', bump: 0, particles: 'light' },
  };

  /* ---------- artwork (paths from the asset pack, y down) ---------- */
  const PC = new Map(), P = d => { let p = PC.get(d); if (!p) PC.set(d, p = new Path2D(d)); return p; };
  const INK = '#101e47', NAVY = ['#283c77', '#091632'], ICEG = ['#ffffff', '#a4bcff'], GOLD = '#ffac33', COAT = { storm: ['#ff7955', '#ef3044'], cold: ['#ff7955', '#ef3044'], warm: ['#8fdccf', '#4aa79c'], wet: ['#ffd95e', '#e9a41f'] };
  const SKY = { Dawn: ['#695599', '#ffb6af'], Morning: ['#42afff', '#ffffdd'], Day: ['#008fea', '#a9eeff'], Sunset: ['#9253be', '#ffac73'], Dusk: ['#373486', '#fc89a3'], Night: ['#080f45', '#556de1'] };
  const PEAKS = 'M0 301L73 222L131 246L234 138L308 203L331 187L420 264V520H0Z', PEAKS_S = 'M130 247L234 138L203 213L202 191L174 231L184 205Z M234 138L308 203L259 180L270 198Z M302 211L331 187L366 217L330 201L316 220Z',
    FRONT = 'M0 320L124 212L216 288L365 217L420 229V520H0Z', FRONT_S = 'M0 346L124 212L91 281L98 249Z M124 212L168 249L137 233Z M310 244L365 217L420 229L368 228L354 245L354 233Z', HILL = 'M0 275Q147 319 239 250Q320 211 420 241V520H0Z', HILL2 = 'M0 301Q217 377 420 310V520H0Z', PINE = 'M0-64L-12-28H-6L-22 0H22L6-28H12Z';
  // One tier of the conifer, 320 wide and about 170 tall: a peak, sweeping sides, drooping rounded tips, scalloped hem.
  const TIER = 'M0-150C24-92 78-52 146-32C168-25 172-6 150-2C132 1 116-4 100-15C88 6 58 12 34-6C24-14 10-26-8-44C-20-22-34-10-52-6C-72-2-88-8-98-20C-112-4-130 2-150-1C-172-5-168-25-146-32C-78-52-24-92 0-150Z';
  /* Snow lying on a tier's hem, leaving a green fringe below. l is the load, 0 to 1: a thin lip, then a deep blanket. */
  const tierSnow = l => {
    const f = v => v.toFixed(0), top = -64 - 86 * l * l, side = -40 - 14 * l, th = 0.45 + 0.55 * l, up = v => f(-34 + (v + 34) * th);
    return `M0 ${f(top)}C20 ${f(lerp(-56, -98, l * l))} 78 ${f(side)} 146-34C166-28 168-16 150-13C134-11 118 ${up(-16)} 101 ${up(-29)}C88 ${up(-9)} 60 ${up(-3)} 36 ${up(-20)}C24 ${up(-29)} 10-40-8-56C-20-37-34 ${up(-24)}-52 ${up(-20)}C-72 ${up(-16)}-86 ${up(-22)}-98-33C-114 ${up(-17)}-132-11-150-13C-168-16-166-28-146-34C-78 ${f(side)}-20 ${f(lerp(-56, -98, l * l))} 0 ${f(top)}Z`.replace(/(\d)-/g, '$1 -');
  };
  const BOARD = 'M0 13Q0 0 14 0H146Q160 0 160 13Q160 24 146 24H14Q0 24 0 13', BOARD_M = 'M46 0H66L79 12L90 4L115 24H95L89 18L77 24Z';
  const fillG = (ctx, d, c, y0, y1) => { if (Array.isArray(c)) { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, c[0]); g.addColorStop(1, c[1]); ctx.fillStyle = g; } else ctx.fillStyle = c; ctx.fill(P(d)); };
  const dot = (ctx, x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
  const put = (ctx, x, y, rot, sx, fn) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (sx !== 1) ctx.scale(sx, sx); fn(); ctx.restore(); };
  function drawBoard(ctx) { fillG(ctx, BOARD, NAVY, 0, 24); ctx.fillStyle = '#518ffc'; ctx.fill(P(BOARD_M)); }
  /* o: ride, step (degrees), coat, goggles 'up'|'down', cover, arms 'up'|'down', blown (-1..1) */
  function drawRider(ctx, o) {
    const coat = o.coat || COAT.cold, D = Math.PI / 180;
    if (!o.ride) put(ctx, 90, 194, -82 * D, 1, () => drawBoard(ctx));
    for (const i of [0, 1]) put(ctx, i ? 71 : 41, 120, (i ? 1 : -1) * (o.step || 0) * D, 1, () => { fillG(ctx, 'M-14-13H13L15 62H-16Z', NAVY, -13, 62); fillG(ctx, 'M-16 58H14L20 69Q21 75 16 75H-16Z', '#5d6b93'); fillG(ctx, 'M-16 71H20V75H-16Z', '#3a4770'); });
    // curls behind the beanie, from the concept sheet; they lift in strong wind
    const bl = (o.blown || 0) * 7; for (const [x, y, r] of [[31, 44, 8], [29, 54, 7.5], [35, 61, 7], [81, 44, 8], [83, 54, 7.5], [77, 61, 7]]) dot(ctx, x + bl, y - Math.abs(bl) * 0.6, r, '#1a1f3f');
    for (const i of [0, 1]) put(ctx, i ? 84 : 28, 64, (i ? -1 : 1) * (o.arms === 'up' ? 152 : o.ride ? 75 : 14) * D, 1, () => { dot(ctx, 0, 48, 10, INK); fillG(ctx, 'M-12 42V5Q0-26 12 5V42Z', coat, -10, 42); });
    fillG(ctx, 'M21 119L26 67Q56 35 86 67L91 119Q55 127 21 119', coat, 50, 122); ctx.globalAlpha *= 0.5; fillG(ctx, 'M55 64H57V122H55Z M32 90L35 92L30 106H27Z M80 90L77 92L82 106H85Z', '#7d1c3f'); ctx.globalAlpha *= 2;
    fillG(ctx, 'M33 60Q35 54 39 53L41 92H35Z M79 60Q77 54 73 53L71 92H77Z', INK);
    dot(ctx, 56, 36, 24, '#1a1f3f'); dot(ctx, 56, 41, 19, '#e9ab85');
    dot(ctx, 56, 6, 8, '#639cff'); fillG(ctx, 'M30 33Q33 5 56 6Q80 6 82 33Z', ['#3f83ee', '#1f58b4'], 6, 33);
    const up = o.goggles === 'up'; if (up) { dot(ctx, 48, 42, 2.4, INK); dot(ctx, 64, 42, 2.4, INK); }
    ctx.save(); if (up) { ctx.translate(0, -15); }
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; fillG(ctx, 'M29 29Q56 23 83 29Q84 53 65 46L56 42L47 46Q28 53 29 29', ['#50cfff', '#2f49c9'], 26, 50); ctx.stroke(P('M29 29Q56 23 83 29Q84 53 65 46L56 42L47 46Q28 53 29 29')); ctx.restore();
    if (o.cover) fillG(ctx, 'M37 46Q56 52 75 46L74 58Q56 66 38 58Z', '#2463c4'); else fillG(ctx, 'M49 51Q56 55 63 51Q56 60 49 51', '#7a3b2c');
    fillG(ctx, 'M26 55Q56 70 86 55L82 70Q56 80 30 70', coat, 50, 82);
  }
  /* o: step (px), wind (-1, 0, 1), eyes 'open'|'shut'|'up', flap (radians), snow */
  function drawPenguin(ctx, o) {
    for (const i of [0, 1]) put(ctx, 28 + 44 * i, 94 + (i ? 1 : -1) * (o.step || 0), 0, 1, () => fillG(ctx, 'M-16 0Q-7-15 10-6Q22 5 6 5H-10Q-18 5-16 0', GOLD));
    fillG(ctx, 'M14 60Q16 3 50 3T86 60Q90 95 50 95T14 60', NAVY, 3, 95); fillG(ctx, 'M22 61Q17 8 50 23Q83 8 78 61Q77 90 50 90T22 61', ICEG, 15, 105);
    const e = o.eyes || 'open', ey = e === 'up' ? 29 : 32;
    if (e === 'shut') { ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; for (const x of [38, 62]) { ctx.beginPath(); ctx.arc(x, 31, 3.6, 0.2, Math.PI - 0.2); ctx.stroke(); } } else for (const x of [38, 62]) { dot(ctx, x, ey, 4, INK); dot(ctx, x + 1, ey - 1.2, 1.2, '#fff'); }
    fillG(ctx, 'M42 39Q50 31 58 39L50 44Z', GOLD);
    const f = o.flap || 0; put(ctx, 19, 50, f, 1, () => fillG(ctx, 'M0-1Q-24 22-12 28Q2 25 6 2', NAVY, 0, 28)); put(ctx, 81, 50, -f, 1, () => fillG(ctx, 'M0-1Q24 22 12 28Q-2 25-6 2', NAVY, 0, 28));
    if (o.wind) { ctx.save(); if (o.wind > 0) { ctx.translate(100, 0); ctx.scale(-1, 1); } fillG(ctx, 'M26 46Q4 42-12 27T-54 29L-50 45Q-27 35-9 48T31 56', COAT.cold, 25, 58); ctx.restore(); } else fillG(ctx, 'M78 45L99 67L86 76L68 51', COAT.cold, 45, 76);
    fillG(ctx, 'M16 42Q50 52 84 42Q94 48 84 57Q50 66 16 57Q6 48 16 42', COAT.cold, 42, 64);
    if (o.snow) fillG(ctx, 'M31 10Q38 0 50 0Q62 0 69 10Q60 7 50 9Q40 7 31 10', '#ffffff');
  }
  SA.Art = { drawRider, drawPenguin, drawBoard, SKY };

  const Scene = SA.Scene = {
    cam: null, parts: [], peng: { x: 106, tx: 106, state: 'idle', until: 0, face: -1, home: true },
    cameraFor, tickStep, depthLabel, tickLabel, TREE_H, PERSON_H,

    /* state: { depth, depthNow, isNow, type, T, windX (km/h, + = blowing right), gust, precip (mm/h), rain (mm/h),
                snowRate (cm/h), cloud (0-100), day (0-1), vis (m), fresh (cm), outfit, goggles ('down'|'up'),
                faceCover, braced, celebrate, scarf, imperial, localHour, compact } */
    draw(ctx, w, h, st, time, dt, still) {
      const D = st.depth == null ? (st.depthNow || 0) : st.depth, Dn = st.depthNow == null ? D : st.depthNow;
      const target = cameraFor(Math.max(D, Dn, st.camDepth || 0), h * (st.compact ? 330 : 372) / (st.camW || w));   // camDepth: shared scale across compared scenes
      if (!this.cam || still) this.cam = target;
      else { const f = 1 - Math.exp(-(dt || 0.016) * 4); this.cam = { y0: lerp(this.cam.y0, target.y0, f), viewH: lerp(this.cam.viewH, target.viewH, f) }; }
      const cam = this.cam, sc = h / cam.viewH;
      const X = x => x * sc, Y = y => h - (y - cam.y0) * sc;
      const look = LOOK[st.type] || LOOK.packed, day = st.day == null ? 1 : st.day, t = still ? 0 : time / 1000;
      const wind = st.windX || 0, gust = st.gust || 0;
      const sway = still ? 0 : Math.sin(t * 1.3) * clamp(gust / 14, 0, 6) + clamp(wind / 12, -5, 5);

      this.sky(ctx, w, h, st, day, t, Y(Math.max(0, D)));
      const trick = this.trickAt == null || still ? -1 : (time - this.trickAt) / 1000; if (trick > 9 || still) this.trickAt = null;
      if (trick >= 0) this.flip(ctx, trick);
      // world x of the characters: the snowboarder stands a little right of centre, clear of the branches
      const rulerW = st.compact ? 30 : 58;
      const bx = clamp((w * 0.46) / sc, 120, Math.max(120, (w - rulerW) / sc - 172));
      const tx = Math.max(st.compact ? 38 : 46, bx - 178), deep = Math.max(D, Dn, st.camDepth || 0);   // just behind the rider's shoulder, with the whole trunk in frame
      this.tree(ctx, X, Y, sc, tx, Math.max(TREE_H, deep + 165), st, sway);
      const bump = x => look.bump * (Math.sin(x / 55) * 0.6 + Math.sin(x / 23 + 1.7) * 0.4) * clamp((w - rulerW - 20 - X(x)) / 60, 0, 1);
      this.snowpack(ctx, X, Y, sc, w, h, st, D, Dn, look, bump, t);
      const surf = x => Math.max(0, D) + (D >= 1 ? bump(x) : 0);
      if (trick < 3) { this.penguin(ctx, X, Y, sc, st, bx, surf, t, dt, w, rulerW, still, trick); this.boarder(ctx, X, Y, sc, st, bx, surf(bx), t, wind, still, trick); }
      this.particles(ctx, w, h, st, look, dt, wind, still);
      if (day < 0.98) { ctx.fillStyle = 'rgba(16,20,74,' + (0.3 * (1 - day)).toFixed(3) + ')'; ctx.fillRect(0, 0, w, h); }
      if (st.vis != null && st.vis < 3000) { ctx.fillStyle = 'rgba(226,232,244,' + (0.32 * (1 - st.vis / 3000)).toFixed(3) + ')'; ctx.fillRect(0, 0, w, h); }
      this.ruler(ctx, Y, w, h, st, D, Dn, cam, day);
    },

    /* Six lighting palettes, blended by the resort's own sunrise and sunset. */
    palette(st) {
      const a = st.sinceRise == null ? (st.localHour == null ? 6 : st.localHour - 7) : st.sinceRise, b = st.untilSet == null ? (st.localHour == null ? 5 : 17 - st.localHour) : st.untilSet;
      const mix = (p, q, f) => [mixc(SKY[p][0], SKY[q][0], f), mixc(SKY[p][1], SKY[q][1], f)];
      if (a < -1.2 || b < -1.4) return SKY.Night;
      if (a < 0) return mix('Night', 'Dawn', (a + 1.2) / 1.2);
      if (b < 0) return b > -0.5 ? mix('Sunset', 'Dusk', -b / 0.5) : mix('Dusk', 'Night', (-b - 0.5) / 0.9);
      if (b < 2.2) return b > 0.8 ? mix('Sunset', 'Day', (b - 0.8) / 1.4) : SKY.Sunset;
      if (a < 1) return mix('Dawn', 'Morning', a); if (a < 3) return mix('Morning', 'Day', (a - 1) / 2);
      return SKY.Day;
    },
    sky(ctx, w, h, st, day, t, ground) {
      const cloud = (st.cloud || 0) / 100, wet = (st.precip || 0) > 0.1, base = this.palette(st), gray = day > 0.5 ? (wet ? ['#51789f', '#a9bfd6'] : ['#7fa9cf', '#c9dcec']) : ['#141a47', '#39457f'], cf = cloud * (wet ? 0.8 : 0.5);
      const g = ctx.createLinearGradient(0, 0, 0, h * 0.85); g.addColorStop(0, mixc(base[0], gray[0], cf)); g.addColorStop(1, mixc(base[1], gray[1], cf)); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const clear = 1 - cloud * 0.85, night = clamp((0.6 - day) * 1.8, 0, 1) * clear, a = st.sinceRise == null ? (st.localHour || 12) - 7 : st.sinceRise, b = st.untilSet == null ? 17 - (st.localHour || 12) : st.untilSet;
      if (night > 0.02) {
        for (let i = 0; i < 30; i++) { ctx.globalAlpha = night * (0.65 + 0.35 * Math.sin(t * 1.2 + i)); dot(ctx, (i * 137.5) % w, (i * 71.3) % (h * 0.6), i % 5 ? 1 : 1.6, '#fff'); }
        ctx.globalAlpha = night; put(ctx, w * 0.72, h * 0.17, 0, Math.max(0.55, w / 520), () => fillG(ctx, 'M-12-31A33 33 0 1 1-31 11A28 28 0 0 0-12-31', '#fff5cb')); ctx.globalAlpha = 1;
      }
      if (day > 0.15) {
        const f = clamp(a / Math.max(1, a + b), 0, 1), sx = w * (0.5 + f * 0.3), sy = h * (0.42 - Math.sin(f * Math.PI) * 0.27), r = clamp(w * 0.055, 12, 34);
        ctx.globalAlpha = clamp(day * 1.3, 0, 1) * clear; dot(ctx, sx, sy, r * 1.5, 'rgba(255,235,149,.3)'); dot(ctx, sx, sy, r, '#ffdf87'); ctx.globalAlpha = 1;
      }
      // layered mountains: rise and sink a little with the camera, for depth
      const s = Math.max(w / 420, h / 640), lift = clamp(ground, h * 0.52, h * 1.05) - 372 * s; this.bg = { s, x: (w - 420 * s) * 0.6, y: lift };
      ctx.save(); ctx.translate(this.bg.x, lift); ctx.scale(s, s); ctx.globalAlpha = 0.86;
      fillG(ctx, PEAKS, ['#d3ecff', '#7895ef'], 130, 420); fillG(ctx, PEAKS_S, '#ffffff'); ctx.globalAlpha = 0.8; fillG(ctx, FRONT, ['#5b74dc', '#3f55c4'], 210, 380); fillG(ctx, FRONT_S, '#a9d3ff'); ctx.globalAlpha = 1;
      if (this.trickAt == null) this.hills(ctx); ctx.restore();
      const n = cloud > 0.75 ? 4 : cloud > 0.45 ? 3 : cloud > 0.2 ? 1 : 0, dir = Math.sign(st.windX || 1), sp = 3 + Math.min(14, Math.abs(st.windX || 0) / 4);
      for (let i = 0; i < n; i++) { const cs = (w / 420) * (1 + (i % 3) * 0.35), cw = 145 * cs, span = w + cw, x = (((w * (0.12 + i * 0.31) + t * sp * dir * (1 + i * 0.3)) % span) + span) % span - cw; ctx.globalAlpha = day > 0.5 ? 0.9 : 0.4; put(ctx, x, h * (0.05 + (i % 3) * 0.09), 0, cs, () => fillG(ctx, 'M0 40Q2 18 34 24C45-8 95-8 101 24Q131 12 143 40Z', wet ? ['#c6d3e6', '#8ea6c6'] : ICEG, -4, 60)); }
      ctx.globalAlpha = 1;
    },
    hills(ctx) {
      fillG(ctx, HILL, ['#cfe4ff', '#7f9cf0'], 220, 400); ctx.fillStyle = '#4a63bd';
      for (let i = 0; i < 37; i++) put(ctx, i * 12, 340 + 18 * Math.sin(i / 6), 0, 0.35 + 0.25 * Math.sin(i * 7), () => ctx.fill(P(PINE)));
      fillG(ctx, HILL2, ['#5671cc', '#3955ad'], 300, 420);
    },

    /* ---------- tree: fixed to the ground, never moves with the snow ---------- */
    // six and a half metres at most: tiers get narrower and closer together towards the tip
    tiers(H) {
      if (this._tiers && this._tiers.H === H) return this._tiers;
      const out = [], N = 7, base = 78; for (let k = 0; k < N; k++) { const u = k / (N - 1), y = base + (H - 122 - base) * (u * 1.08 - u * u * 0.08); out.push({ y, R: 166 * Math.pow(1 - u * 0.78, 0.92), tall: lerp(158, 122, u), flip: k % 2 ? -1 : 1, k }); }
      out.H = H; return (this._tiers = out);
    },
    tree(ctx, X, Y, sc, x0, H, st, sway) {
      const TRUNK = 'M-14-190H14C18-70 23-18 33 2H-33C-23-18-18-70-14-190Z';
      ctx.save(); ctx.translate(X(x0), Y(0)); ctx.scale(sc, sc); fillG(ctx, TRUNK, ['#2a1a24', '#6b4038'], -125, 0); ctx.globalAlpha *= 0.35; fillG(ctx, 'M-7-170C-8-60-10-20-14 1H-10C-6-20-4-60-4-170Z M7-170C8-60 11-20 16 1H12C7-20 4-60 4-170Z', '#1d0f18'); ctx.restore();
      // snow on the branches follows recent snowfall and thaw; it is a cue, not a gauge
      const cold = st.T == null || st.T < 2, load = Math.round(clamp((st.fresh || 0) / 26 + ((st.depth || 0) > 20 && cold ? 0.3 : 0), 0, 1) * (cold ? 1 : 0.35) * 10) / 10;
      for (const { y, R, tall, flip, k } of this.tiers(H)) {
        ctx.save(); ctx.translate(X(x0 + sway * k * 0.5), Y(y)); ctx.rotate(sway * 0.0016); ctx.scale(sc * R / 164 * flip, sc * tall / 150);
        fillG(ctx, TIER, ['#032a22', '#11603f'], -112, 0);
        if (load > 0.05) fillG(ctx, tierSnow(load), ICEG, -96, 30);
        ctx.restore();
      }
    },

    /* ---------- ground + snow layers ---------- */
    snowpack(ctx, X, Y, sc, w, h, st, D, Dn, look, bump, t) {
      const surface = (d, amp) => { ctx.lineTo(0, Y(d + (amp ? bump(0) : 0))); for (let px = 0; px <= w; px += 8) ctx.lineTo(px, Y(d + (amp ? bump(px / sc) : 0))); ctx.lineTo(w, Y(d)); };
      const band = (d, col, amp) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, Y(0)); surface(d, amp); ctx.lineTo(w, Y(0)); ctx.closePath(); ctx.fill(); };
      const has = D >= 1;
      // reference layer: where the snowpack is now, when it is deeper than at the selected time
      if (!st.isNow && Dn > D + 0.5) { ctx.globalAlpha = 0.33; band(Dn, look.body, false); ctx.globalAlpha = 1; }
      if (has) {
        band(D, look.body, true);
        // deeper tone with a soft wavy edge
        const dz = Math.max(0, D - clamp(D * 0.45, 16, 60));
        if (dz > 2) { ctx.fillStyle = look.deep; ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(0, Y(dz)); for (let px = 0; px <= w + 10; px += 10) ctx.lineTo(px, Y(dz + Math.sin(px / sc / 60 + 0.8) * Math.min(7, D * 0.06))); ctx.lineTo(w, Y(0)); ctx.closePath(); ctx.fill(); }
        // new snow since now sits on top in a brighter tone
        if (!st.isNow && D > Dn + 0.5) { ctx.save(); ctx.beginPath(); ctx.rect(0, Y(D + 40), w, Y(Dn) - Y(D + 40)); ctx.clip(); band(D, '#ffffff', true); ctx.restore(); }
        // bright top edge
        const cap = clamp(D * 0.12, 1.5, 7);
        ctx.strokeStyle = look.top; ctx.lineWidth = Math.max(2, cap * sc); ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(0, Y(D + bump(0)) + ctx.lineWidth / 2);
        for (let px = 0; px <= w; px += 8) ctx.lineTo(px, Y(D + bump(px / sc)) + ctx.lineWidth / 2); ctx.stroke();
        if (look.ice) { ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = Math.max(1.5, 2 * sc); for (let i = 0; i < 5; i++) { const px = w * (0.12 + i * 0.19), y = Y(D) + 6 + (i % 2) * 4; ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px + 22, y - 3); ctx.stroke(); } }
        if (look.puddles) { ctx.fillStyle = 'rgba(110,170,225,.75)'; for (let i = 0; i < 3; i++) { const px = w * (0.2 + i * 0.27); ctx.beginPath(); ctx.ellipse(px, Y(D) + 3, Math.max(9, 22 * sc), Math.max(2, 4 * sc), 0, 0, TAU); ctx.fill(); } }
        // small drift against the trunk
        ctx.fillStyle = look.top; ctx.beginPath(); ctx.moveTo(0, Y(D)); ctx.quadraticCurveTo(X(40), Y(D + Math.min(34, 8 + D * 0.3)), X(150), Y(D + 2)); ctx.lineTo(0, Y(D - 1)); ctx.closePath(); ctx.fill();
      }
      // dashed reference line for the current snowpack while looking at another time
      if (!st.isNow && st.depthNow != null && Math.abs(Dn - D) > 0.5) {
        ctx.setLineDash([7, 6]); ctx.lineWidth = 2; ctx.strokeStyle = Dn > D ? 'rgba(255,255,255,.95)' : 'rgba(60,70,150,.75)';
        ctx.beginPath(); ctx.moveTo(0, Y(Dn)); ctx.lineTo(w, Y(Dn)); ctx.stroke(); ctx.setLineDash([]);
      }
      // earth: a fixed cross-section below zero
      const gy = Y(0);
      if (gy < h + 2) {
        ctx.fillStyle = '#5a4152'; ctx.fillRect(0, gy, w, h - gy + 2);
        ctx.fillStyle = '#493347'; ctx.fillRect(0, gy + Math.max(6, 16 * sc), w, h);
        if (!has) { ctx.fillStyle = '#4fae7f'; ctx.fillRect(0, gy - 1, w, Math.max(4, 8 * sc)); }
      }
    },

    /* ---------- snowboarder (180 cm) ---------- */
    boarder(ctx, X, Y, sc, st, bx, feetY, t, wind, still, trick) {
      const cel = st.celebrate && !still, hop = cel ? Math.abs(Math.sin(t * 4.2)) * 7 : 0, off = trick >= 0 ? Math.min(1, trick / 2.8) : 0, walk = trick >= 0 ? Math.sin(trick * 14) : 0, k = sc * PERSON_H / 195;
      const lean = st.braced ? clamp(wind, -60, 60) / 60 * 0.1 : (still ? 0 : Math.sin(t * 0.9) * 0.006);
      ctx.fillStyle = 'rgba(70,86,170,.2)'; ctx.beginPath(); ctx.ellipse(X(bx + off * 380 + 6), Y(feetY) + 1, 52 * sc, 6 * sc, 0, 0, TAU); ctx.fill();
      ctx.save(); ctx.translate(X(bx + off * 380), Y(feetY + hop)); ctx.scale(k, k); ctx.rotate(lean); ctx.translate(-56, -194);
      drawRider(ctx, { step: walk * 18, coat: COAT[st.outfit] || COAT.cold, goggles: st.goggles, cover: st.faceCover, arms: cel ? 'up' : 'down', blown: st.braced ? clamp(wind / 40, -1, 1) : 0 });
      ctx.restore();
    },

    /* ---------- penguin (about 75 cm): walks around, usually settles to the right of the snowboarder ---------- */
    penguin(ctx, X, Y, sc, st, bx, surf, t, dt, w, rulerW, still, trick) {
      const p = this.peng, now = t;
      const maxR = (w - rulerW - 8) / sc - bx - 40, home = clamp(108, 96, Math.max(96, maxR));   // just right of the board
      const spots = [home, home, home, Math.min(home + 70, Math.max(home, maxR)), home + 8];
      if (bx > 260) spots.push(-110, -150);
      if (still || trick >= 0) { p.x = home; p.state = 'idle'; p.face = -1; }
      else {
        if (p.x > Math.max(home, maxR) + 1) p.x = Math.max(home, maxR);
        if (p.state === 'walk') {
          const step = 34 * (dt || 0.016), d = p.tx - p.x;
          if (Math.abs(d) <= step) { p.x = p.tx; p.state = 'idle'; p.until = now + (p.tx === home ? 9 + (Math.sin(now * 7.3) + 1) * 6 : 3 + (Math.sin(now * 3.1) + 1) * 1.5); }
          else { p.x += Math.sign(d) * step; p.face = Math.sign(d); }
        } else if (now > p.until) {
          const away = Math.abs(p.x - home) > 4;   // most trips end back at the home spot on the right
          p.tx = away ? home : spots[Math.floor(((Math.sin(now * 12.9898) * 43758.5453) % 1 + 1) % 1 * spots.length)];
          if (Math.abs(p.tx - p.x) > 2) p.state = 'walk'; else p.until = now + 6;
        }
      }
      const walking = p.state === 'walk' || trick >= 0, cel = st.celebrate && !still && !walking, snowing = (st.snowRate || 0) > 0.2, asleep = !walking && !cel && st.day != null && st.day < 0.2 && !snowing;
      const jump = cel ? Math.abs(Math.sin(t * 5.1 + 1)) * 14 : 0, gait = walking && !still ? Math.sin(t * 11) : 0, blink = !still && (t % 4.3) < 0.14, k = sc * 0.77, wx = bx + p.x + (trick >= 0 ? Math.min(1, trick / 2.2) * 380 : 0), wind = st.gust > 40 ? Math.sign(st.windX || -1) : 0;
      ctx.fillStyle = 'rgba(70,86,170,.2)'; ctx.beginPath(); ctx.ellipse(X(wx), Y(surf(wx)) + 1, 34 * sc, 5 * sc, 0, 0, TAU); ctx.fill();
      ctx.save(); ctx.translate(X(wx), Y(surf(wx) + jump)); ctx.scale(k, k); ctx.rotate(gait * 0.1 + (wind ? wind * 0.06 : 0)); ctx.translate(-50, -98);
      drawPenguin(ctx, { step: gait * 4, wind, eyes: asleep || blink ? 'shut' : snowing ? 'up' : 'open', flap: cel ? Math.sin(t * 10) * 0.6 + 0.6 : 0, snow: snowing });
      ctx.restore();
    },
    /* The pair's synchronized backflip over the back hill (tap the scene). Drawn in the asset pack's own frame. */
    flip(ctx, t) {
      const b = this.bg; ctx.save(); ctx.translate(b.x, b.y); ctx.scale(b.s, b.s);
      if (t >= 3) { const u = (t - 3) / 6; for (const i of [0, 1]) { const a = u - i * 0.085, x = a * 500 - 42, k = clamp((a - 0.27) / 0.45, 0, 1), hh = 4 * k * (1 - k) * 96, y = 276 + 0.13 * x - 0.00031 * x * x - 40 * Math.exp(-((x - 310) ** 2) / 10500);
        put(ctx, x, y - hh, 0, 1, () => { ctx.translate(0, -17); ctx.rotate(TAU * k); ctx.translate(0, 17); if (i) { put(ctx, -11, -22, 0, 0.22, () => drawPenguin(ctx, { wind: -1 })); put(ctx, -16, -2, 0, 0.2, () => drawBoard(ctx)); } else { put(ctx, -11, -41, 0, 0.19, () => drawRider(ctx, { ride: true })); put(ctx, -14, -4, 0, 0.17, () => drawBoard(ctx)); } }); } }
      this.hills(ctx); ctx.restore();
    },
    trick(time) { if (this.trickAt == null) this.trickAt = time; },

    /* ---------- weather particles (screen space, lightweight) ---------- */
    particles(ctx, w, h, st, look, dt, wind, still) {
      const pr = st.precip || 0, rainShare = pr > 0 ? clamp((st.rain || 0) / pr, 0, 1) : 0;
      const target = pr > 0.05 ? Math.round(clamp(10 + pr * 38, 0, 130) * clamp(w / 400, 0.6, 1.6)) : 0;
      while (this.parts.length < target) this.parts.push({ x: Math.random() * (w + 80) - 40, y: Math.random() * h, s: Math.random(), rain: Math.random() < rainShare });
      if (this.parts.length > target) this.parts.length = still ? target : Math.max(target, this.parts.length - 4);
      const step = still ? 0 : Math.min(0.05, dt || 0.016), dense = look.particles === 'dense';
      for (const p of this.parts) {
        const vy = p.rain ? 620 : (dense ? 150 : 85) * (0.7 + p.s * 0.6), vx = wind * (p.rain ? 3 : 5) + (p.rain ? 0 : Math.sin(p.y / 40 + p.s * 9) * 22);
        p.y += vy * step; p.x += vx * step;
        if (p.y > h + 6) { p.y = -8; p.x = Math.random() * (w + 80) - 40; p.rain = Math.random() < rainShare; }
        if (p.x > w + 40) p.x -= w + 80; else if (p.x < -40) p.x += w + 80;
        if (p.rain) { ctx.strokeStyle = 'rgba(190,225,255,.8)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - vx * 0.02, p.y - 11); ctx.stroke(); }
        else { ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.arc(p.x, p.y, (dense ? 2.6 : 1.9) * (0.7 + p.s * 0.6), 0, TAU); ctx.fill(); }
      }
    },

    /* ---------- ruler: same transform as the scene, so it cannot drift from the snow ---------- */
    ruler(ctx, Y, w, h, st, D, Dn, cam, day) {
      const imp = !!st.imperial, { major, minor } = tickStep(cam.viewH, imp), compact = !!st.compact;
      const x1 = w - (compact ? 8 : 12), ink = day > 0.5 ? '#123f7c' : '#e3eeff', font = (compact ? 10 : 12);
      const yTop = cam.y0 + cam.viewH, first = Math.ceil(Math.max(0, cam.y0) / minor) * minor;
      ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'round'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + font + 'px Nunito Sans, system-ui, sans-serif';
      for (let v = first; v <= yTop; v += minor) {
        const isMajor = Math.abs(v / major - Math.round(v / major)) < 1e-6, y = Y(v);
        ctx.lineWidth = isMajor ? 3 : 1.6; ctx.globalAlpha = isMajor ? 1 : 0.7;
        ctx.beginPath(); ctx.moveTo(x1 - (isMajor ? (compact ? 12 : 22) : (compact ? 6 : 9)), y); ctx.lineTo(x1, y); ctx.stroke();
        if (isMajor && !compact && Math.abs(y - Y(D)) > 13) { ctx.globalAlpha = 0.95; ctx.fillText(v === 0 ? '0' : tickLabel(Math.round(v * 100) / 100, imp), x1 - 28, y); }
      }
      ctx.globalAlpha = 1;
      // when the ground has left the frame, say where zero is
      if (cam.y0 > 0 && !compact) {
        const txt = 'ground 0 is ' + depthLabel(cam.y0, imp) + ' below ↓'; ctx.font = '700 11px Nunito Sans, system-ui, sans-serif';
        const tw = ctx.measureText(txt).width; ctx.fillStyle = 'rgba(13,16,48,.72)'; ctx.beginPath(); ctx.roundRect(w - tw - 22, h - 26, tw + 14, 20, 10); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(txt, w - 15, h - 16);
      }
      const pill = (y, txt, strong) => {
        ctx.font = (strong ? '700 ' + (compact ? 13 : 16) : '700 ' + (compact ? 10 : 12)) + 'px Fredoka, Nunito Sans, system-ui, sans-serif';
        const tw = ctx.measureText(txt).width, ph = strong ? (compact ? 22 : 28) : (compact ? 17 : 21), px = x1 - (compact ? 14 : 26) - tw - 16;
        ctx.fillStyle = strong ? '#141a4d' : 'rgba(20,26,77,.62)'; ctx.beginPath(); ctx.roundRect(px, y - ph / 2, tw + 16, ph, ph / 2); ctx.fill();
        if (!strong) { ctx.setLineDash([4, 3]); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]); }
        ctx.fillStyle = '#fff'; ctx.fillText(txt, px + tw + 8, y + 0.5);
        ctx.fillStyle = strong ? '#141a4d' : 'rgba(20,26,77,.62)'; ctx.fillRect(px + tw + 16, y - 1.5, x1 - (px + tw + 16), 3);
      };
      if (st.depth != null) {
        const ys = Y(D);
        if (!st.isNow && st.depthNow != null && Math.abs(Dn - D) > 0.5) { let yn = Y(Dn); if (Math.abs(yn - ys) < 27) yn = ys + (yn >= ys ? 27 : -27); pill(yn, 'now ' + depthLabel(Dn, imp), false); }
        pill(ys, depthLabel(D, imp), true);
      } else if (st.depthNow != null) pill(Y(Dn), 'now ' + depthLabel(Dn, imp), false);
    },
  };
})(window.SA = window.SA || {});
