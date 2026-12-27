/* Sim Lab: Wild. No goals, no generations, no scores: creatures eat, breed with small changes, and die.
   Three families start with random brains and middling bodies. What each becomes (grazers, hunters, fast, big) is up to natural selection. */
(function (G) {
'use strict';
const SL = G.SL, W0 = 48, H0 = 60, IN = 16, HID = 7, OUT = 2, NB = IN * HID + HID * HID + HID + HID * OUT + OUT, DT = .2, CELL = 6, D = { IN, HID, OUT };
const cl = (v, a, b) => v < a ? a : v > b ? b : v, wrap = (d, L) => d > L / 2 ? d - L : d < -L / 2 ? d + L : d;
const X = new Float64Array(IN), O = new Float64Array(OUT);
SL.ECO = { W: W0, H: H0, NB, MAX: 280, LAYS: {
  islands: SL.mkLay('Lakes', 16, 20, ['................', '..www.......RR..', '..wwww......RR..', '...www..........', '................', '........www.....', '.RR....wwwww....', '.RR....wwwww....', '........www.....', '................', '..............ww', 'w............www', 'ww....RRR.....ww', '......RRR.......', '................', '...www..........', '..wwwww.....www.', '...www.....wwww.', '............ww..', '................']),
  canyon: SL.mkLay('Canyon', 16, 20, ['####........####', '###..........###', '##.....RR.....##', '#......RR......#', '#..............#', '##............##', '####...##...####', '####...##...####', '##............##', '#...RR....RR...#', '#...RR....RR...#', '##............##', '####...##...####', '####...##...####', '##............##', '#......RR......#', '#......RR......#', '##............##', '###..........###', '####........####']),
  desert: SL.mkLay('Desert oases', 16, 20, ['dddddddddddddddd', 'ddRRRddddddddddd', 'ddRwRdddddddRRdd', 'ddRRRddddddRwRdd', 'dddddddddddRRRdd', 'dddddddddddddddd', 'dddddddddddddddd', 'dddddddRRRdddddd', 'ddddddRRwRRddddd', 'ddddddRwwwRddddd', 'ddddddRRwRRddddd', 'dddddddRRRdddddd', 'dddddddddddddddd', 'dddddddddddddddd', 'ddRRdddddddddddd', 'dRwwRdddddddRRdd', 'dRRRRddddddRwRRd', 'ddddddddddddRRdd', 'dddddddddddddddd', 'dddddddddddddddd']),
  forest: SL.mkLay('Rainforest', 16, 20, ['FFFFFFFwwFF..GFF', 'FFFF..YYwwY.GFFF', 'FF.....YwwFYFFFF', 'FFFFR..YFwwY..F.', 'FFFFRRR.FwwF....', '.FFFFFFFFwwF...F', '.FFFF.RRRwwY...F', 'FF.GGG.YRwwY..FF', '.F.GGG.YwwFFFFF.', '...G..YYwwFFFFFF', '...G.YYwwYYFFFF.', '.....YwwYY......', '.G..YYwwY.......', 'GG..YwwYY.......', 'G...YwwY........', 'G.F.YwwY........', 'GGFFFwwF..F....G', '.FFFYwwFY.FF....', '..FFFFwwYFFFF...', 'FF.FFFwwFFF..G..']),
  savanna: SL.mkLay('Savanna', 16, 20, ['.RRRRRR.........', 'RRwR....VVV.....', 'RwwR.....V......', 'RRwR.....VV....G', 'GRwR......V....G', 'HRRRG.........HH', 'GGGGG...........', 'GGG....G........', 'GGG....G......FF', 'GGG..GGVVGFF..FG', 'VG..GGGGVV.F..VV', 'HF..GGGGGGGG.GGV', 'HFF.GGGGGGGGGGG.', 'R...G....GGGGGRR', 'RRRGG.....GGGGRw', 'wwRG.....GGGGGRw', 'RRRG......GGFFRw', 'RGRRR....GGG..RR', '.RRwRRR.........', '.RwwwwR.........']),
  tundra: SL.mkLay('Tundra', 16, 20, ['F.....IIwwIw....', 'F....IIIIIII...I', 'FI...I.IIIIII.IF', 'FFI.......IIIwIF', 'FI..I...IIIwwwII', 'I.IIIH...IIwwFII', '..IIHH....IwFFII', '..IHHHIII.RFFFFI', 'I.IHHHIIIIIRRF.I', 'I.IIIIIHIIIR...I', 'IIIIIIHHIII....I', '.III.HHHIII.F...', 'F.IIHHHIIFFFFIIF', '......III.FFFIIF', 'I.......I..IIIIF', 'F....H..IIIIIIIF', 'FF...H.HIIIIII.I', '....HHHH...I.III', '.....H.II.......', '.....HIIwwww....']),
  wetlands: SL.mkLay('Wetlands', 16, 20, ['.YY...twwt......', '..YY..twwt......', '......twwt......', '.....twwt.......', '..GGGtwwt.......', '...GtwwtY.......', '...twwt.YY......', '...twwt.Y.......', '..twwt..YY...G..', 'G.twwt..YY...G.G', 'G.twwt...YY..GGG', '..twwt...YYY..GG', 'YYtwwtYYFFGYG..Y', '..YtwwtYFFGGG.GG', 'GGFtwwtYYY.GGGGG', 'YYFFtwwt.....YYY', '.....twwt....YYY', 'YY...twwt..YYYYY', 'Y.....twwt...YYY', 'YY....twwt......']),
  volcano: SL.mkLay('Volcano', 16, 20, ['.....FF.F...dL..', '.....FFFF....LL.', '......FFFF....L.', '.....HHHHHH...LV', '.F..HHHRRHHH.VLV', 'FF.HHRRRRRRHH.L.', 'VFHHRRR##RRRHLLV', 'VFHHRR#LL#RRHL.V', 'VFHRR#LLLL#RLL..', '..HRR#LLLL#LLH..', '..HHRR#LL#RLHH..', '..HHRRR##RLLHH..', '...HHRRRRRLHH...', '....HHHRRHLH....', '...V.HHHHHL.....', '.VVV......L.....', '.V........LL....', '...........L.d..', '...........LLdd.', '......F...ddLL..'])
} };
/* what each kind of ground does. pace: how fast they move on it; grow: how often a plant that lands there takes; more: chance of a second one; feel: how good it seems from a few steps away */
const LAND = SL.ECO.LAND = {
  '.': { pace: 1, grow: 1, more: 0, feel: .2 }, '#': { pace: 1, grow: 0, more: 0, feel: -1 }, w: { pace: .4, grow: 0, more: 0, feel: -.6 }, d: { pace: 1, grow: 0, more: 0, feel: -.5 }, R: { pace: 1, grow: 1, more: .8, feel: 1 },
  F: { pace: .8, grow: .7, more: 0, feel: .4 }, G: { pace: .95, grow: 1, more: .45, feel: .7 }, Y: { pace: .5, grow: 1, more: .6, feel: .1 }, I: { pace: .85, grow: .2, more: 0, feel: -.5 }, H: { pace: .65, grow: .5, more: 0, feel: 0 }, V: { pace: .7, grow: 1, more: .7, feel: -.3 }, t: { pace: 1, grow: 1, more: .3, feel: .3 }, L: { pace: .8, grow: 0, more: 0, feel: -1 }
};
SL.Eco = class {
  constructor(o) {
    o = o || {}; this.opts = Object.assign({ food: 1.6, mut: 1, seasons: false }, o.opts); { const [w, h] = SL.sizeOf('wild', this.opts, 16, 20); this.W = w * 3; this.H = h * 3; this.GW = this.W / CELL; this.GH = this.H / CELL; this.sz = this.W * this.H / (W0 * H0); } this.rand = SL.mulberry(o.seed || (Date.now() & 0x7fffffff)); this.t = o.t || 0; this.C = []; this.P = []; this.id = 1; this.hist = (o.hist || []).slice(); this.born = [0, 0, 0]; this.gone = (o.gone || [0, 0, 0]).slice(); this.bank = [[], [], []]; this.ev = []; this.sp = o.sp ? JSON.parse(JSON.stringify(o.sp)) : []; this.nsp = 1 + this.sp.reduce((a, q) => Math.max(a, q.id), 0); this.dry = 0; this.log = (o.log || []).slice();
    this.land(); if (o.seeds) for (const q of o.seeds) this.add(q.f, Float32Array.from(q.w.length === NB ? q.w : SL.simUp(q.w, [14, HID, OUT], [IN, HID, OUT]) || new Float32Array(NB)), q.b.slice(), q.g).s = q.s && this.sp.some(x => x.id === q.s) ? q.s : 0;
    for (let f = 0; f < 3; f++) if (!this.C.some(c => c.f === f)) this.found(f, 26);
    for (let i = 0; i < 6000 && this.P.length < 170 * this.sz; i++) this.sprout();
  }
  /* the kind of ground at a spot. Tidal flats are under water every other minute */
  high() { return this.t % 600 >= 300; }
  ground(x, y) { const k = this.g2.at(x, y); return k === 't' && this.high() ? 'w' : LAND[k] ? k : '.'; }
  /* the map can change while they live on it */
  land() { const m = SL.layOf('wild', this.opts); if (m === this.lay0) return; this.lay0 = m; { const [w, h] = SL.sizeOf('wild', this.opts, 16, 20); if (w * 3 !== this.W || h * 3 !== this.H) { this.W = w * 3; this.H = h * 3; this.GW = this.W / CELL; this.GH = this.H / CELL; this.sz = this.W * this.H / (W0 * H0); for (const c of this.C) { c.x %= this.W; c.y %= this.H; c.px = c.x; c.py = c.y; } this.P = this.P.filter(p => p.x < this.W && p.y < this.H); } } this.g2 = m ? new SL.Ground(m, 3, 0, 0) : null; if (this.g2) { this.nest = [1, 2, 3].map(k => this.g2.find(String(k))); this.P = this.P.filter(p => LAND[this.ground(p.x, p.y)].grow > 0); for (const c of this.C) if ('#L'.includes(this.g2.at(c.x, c.y))) { [c.x, c.y] = this.g2.free(c.x, c.y, '#wL'); c.px = c.x; c.py = c.y; } } }
  /* kinds: a young one whose body has drifted far enough from what its kind started as begins a new kind */
  kind(c, from) {
    const p = this.sp.find(q => q.id === from); const far = (x, y) => Math.hypot((x[0] - y[0]) * 1.4, x[1] - y[1], x[2] - y[2], .8 * ((x[3] || 0) - (y[3] || 0)), .8 * ((x[4] || 0) - (y[4] || 0))); if (p && far(c.b, p.b) < .42) { c.s = p.id; return; }
    const near = !p && this.sp.filter(q => q.f === c.f && !q.end).find(q => far(c.b, q.b) < .42); if (near) { c.s = near.id; return; }
    const q = { id: this.nsp++, from: p ? p.id : 0, f: c.f, t: this.t, b: c.b.map(x => +x.toFixed(2)), n: 0, top: 0, end: 0 }; this.sp.push(q); c.s = q.id;
  }
  tally() {
    const n = new Map(); for (const c of this.C) { if (!c.s) this.kind(c, 0); n.set(c.s, (n.get(c.s) || 0) + 1); }
    for (const q of this.sp) { if (q.end) continue; q.n = n.get(q.id) || 0; if (q.n > q.top) q.top = q.n; if (!q.n) q.end = this.t; }
    if (this.sp.length > 60) { const keep = new Set(this.sp.filter(q => !q.end).map(q => q.id)); this.sp.filter(q => q.end).sort((a, b) => b.top - a.top).slice(0, 24).forEach(q => keep.add(q.id)); const up = q => { let f = q.from; while (f && !keep.has(f)) { const p = this.sp.find(x => x.id === f); f = p ? p.from : 0; } return f; }; const L = this.sp.filter(q => keep.has(q.id)); L.forEach(q => { q.from = up(q); }); this.sp = L; } // small ones that left nothing behind are forgotten
  }
  /* 0 spring, 1 summer, 2 autumn, 3 winter; a year is 4 minutes */
  season() { return this.opts.seasons ? Math.floor(this.t % 1200 / 300) : -1; }
  strike(k) { // things the person can throw at them
    if (k === 'feast') { for (let i = 0; i < 180; i++) this.sprout(); } else if (k === 'drought') { this.dry = 450; this.P = this.P.filter(() => this.rand() < .35); }
    else { const x = this.rand() * this.W, y = this.rand() * this.H, R = 15; let n = 0; this.C = this.C.filter(c => { const d = Math.hypot(wrap(c.x - x, this.W), wrap(c.y - y, this.H)); if (d < R) n++; return d >= R; }); this.P = this.P.filter(p => Math.hypot(wrap(p.x - x, this.W), wrap(p.y - y, this.H)) >= R); this.hitAt = [x, y, R, this.t]; this.log.push([this.t, k, n]); return; }
    this.log.push([this.t, k, 0]);
  }
  g() { let u = 0; while (!u) u = this.rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * this.rand()); }
  found(f, n) { for (let i = 0; i < n; i++) { const B = this.bank[f]; if (B.length && this.rand() < .8) { const q = B[Math.floor(this.rand() * B.length)]; this.add(f, this.vary(q.w, 1.5), this.body(q.b, 1.5), q.g); } else { const w = new Float32Array(NB); for (let k = 0; k < NB; k++) w[k] = this.g() * .6; this.add(f, w, [cl(.35 + this.g() * .2, 0, 1), cl(1 + this.g() * .15, .6, 1.8), cl(1 + this.g() * .15, .5, 1.8), ...(this.opts.traits ? [cl(.12 + this.g() * .1, 0, 1), cl(.12 + this.g() * .1, 0, 1)] : [])], 0); } } }
  /* body: how much of a hunter it is (0 grazer … 1 hunter), its size, its top speed */
  add(f, w, b, g, x, y, e) { if (this.g2 && x === undefined) { const S = this.nest[f], c = S.length ? S[Math.floor(this.rand() * S.length)] : [this.rand() * this.W, this.rand() * this.H]; [x, y] = this.g2.free((c[0] + (S.length ? this.g() * 2.5 : 0) + this.W) % this.W, (c[1] + (S.length ? this.g() * 2.5 : 0) + this.H) % this.H, '#wL'); } this.born && this.born[f]++; this.C.push({ id: this.id++, f, w, b, g: g || 0, x: x ?? this.rand() * this.W, y: y ?? this.rand() * this.H, px: 0, py: 0, a: this.rand() * 6.28, v: 0, e: e || 60 * b[1], age: 0, mem: new Float64Array(HID), kids: 0, ate: 0, bite: 0 }); const c = this.C[this.C.length - 1]; c.px = c.x; c.py = c.y; return c; }
  vary(w, k) { const c = Float32Array.from(w), s = .22 * this.opts.mut * (k || 1); for (let i = 0; i < NB; i++) if (this.rand() < .09) c[i] += this.g() * s; return c; }
  body(b, k) { const s = .05 * this.opts.mut * (k || 1); return [cl(b[0] + this.g() * s, 0, 1), cl(b[1] + this.g() * s, .5, 2), cl(b[2] + this.g() * s, .4, 2), ...(this.opts.traits ? [cl((b[3] || 0) + this.g() * s, 0, 1), cl((b[4] || 0) + this.g() * s, 0, 1)] : [])]; }
  /* day and night: two minutes each round. In the dark nobody sees far, but hunters lose less */
  dark() { return this.opts.night ? this.t % 600 >= 330 : false; }
  sprout() { // plants grow in clumps
    const q = this.P.length && this.rand() < .72 ? this.P[Math.floor(this.rand() * this.P.length)] : null, n = (q ? { x: (q.x + this.g() * 2.2 + this.W) % this.W, y: (q.y + this.g() * 2.2 + this.H) % this.H } : { x: this.rand() * this.W, y: this.rand() * this.H }); if (this.g2) { const u = LAND[this.ground(n.x, n.y)]; if (!u.grow || (u.grow < 1 && this.rand() > u.grow)) return; if (u.more && this.rand() < u.more) this.P.push({ x: n.x + .3, y: Math.min(this.H - .01, n.y + .3) }); } this.P.push(n);
  }
  /* can a eat b? Hunters eat what's smaller than they are and not close family */
  eats(a, b) { if (this.opts.traits && a.wary && (b.b[4] || 0) > .35) return false; /* once bitten: a hunter that got sick leaves the poisonous ones alone */ return a.b[0] > .45 && (b.b[1] + (this.opts.traits ? .7 * (b.b[3] || 0) : 0)) * (.75 + .5 * b.b[0]) < a.b[1] * (.7 + .75 * a.b[0]) && !(a.f === b.f && Math.abs(a.b[0] - b.b[0]) < .3); }
  /* a person at the wheel of one creature: { id, x, y } to head for, or nothing to stand still */
  steer(c) { const h = this.hero; if (h.x == null) { c.o0 = 0; c.o1 = -1; return; } const dx = wrap(h.x - c.x, this.W), dy = wrap(h.y - c.y, this.H), d = Math.atan2(dy, dx) - c.a; c.o0 = cl(Math.atan2(Math.sin(d), Math.cos(d)) * 1.6, -1, 1); c.o1 = Math.hypot(dx, dy) < .5 ? -1 : 1; }
  step() {
    if (this.opts.map !== this.map0 || this.opts.lay !== this.lay1) { this.map0 = this.opts.map; this.lay1 = this.opts.lay; this.land(); }
    this.t++; if (this.g2) this.g2.tick(this.t, 200); const C = this.C, G2 = this.g2, P = this.P, grid = new Array(this.GW * this.GH), pg = new Array(this.GW * this.GH), at = (x, y) => Math.floor(y / CELL) * this.GW + Math.floor(x / CELL);
    for (const c of C) { const i = at(c.x, c.y); (grid[i] || (grid[i] = [])).push(c); } for (const p of P) { const i = at(p.x, p.y); (pg[i] || (pg[i] = [])).push(p); }
    const born = [], meat = this.opts.meat ?? 1, tire = this.opts.tire ?? 1, life = this.opts.life ?? 1, nt = this.dark(), RP = nt ? 20 : 36, RQ = nt ? 32 : 49, RH = nt ? 14 : 49, TR = !!this.opts.traits, bush = G2 && /[FG]/.test(G2.t); if (bush) for (const c of C) { const k = G2.at(c.x, c.y); c.hid = k === 'F' ? 6 : k === 'G' && c.b[1] < 1.1 ? 3 : 1; }
    for (const c of C) {
      if (c.e <= 0) continue; c.px = c.x; c.py = c.y; c.age++; if (c.bite > 0) c.bite--;
      const cx = Math.floor(c.x / CELL), cy = Math.floor(c.y / CELL), herb = c.b[0] < .7, on = G2 ? this.ground(c.x, c.y) : '.', up = on === 'H' ? 1.5 : 1; let p1 = null, pd = RP * up, q1 = null, qd = RQ * up, h1 = null, hd = RH * up, kin = 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const g = ((cy + j + this.GH) % this.GH) * this.GW + (cx + i + this.GW) % this.GW;
        if (herb && pg[g]) for (const p of pg[g]) { const dx = wrap(p.x - c.x, this.W), dy = wrap(p.y - c.y, this.H), d = dx * dx + dy * dy; if (d < pd && !p.x0) { pd = d; p1 = p; } }
        if (grid[g]) for (const b of grid[g]) if (b !== c && b.e > 0) { const dx = wrap(b.x - c.x, this.W), dy = wrap(b.y - c.y, this.H), d = (dx * dx + dy * dy) * (bush ? b.hid : 1); if (d < qd && this.eats(c, b)) { qd = d; q1 = b; } if (d < hd && this.eats(b, c)) { hd = d; h1 = b; } if (b.f === c.f && d < 16) kin++; } }
      if ((this.t + c.id) % 2 === 0) {
        const ca = Math.cos(c.a), sa = Math.sin(c.a); let k = 0; for (const [u, d, R] of [[p1, pd, 6], [q1, qd, 7], [h1, hd, 7]]) { if (u) { const L = (bush && u.hid ? Math.sqrt(d / u.hid) : Math.sqrt(d)) || .01, dx = wrap(u.x - c.x, this.W) / L, dy = wrap(u.y - c.y, this.H) / L; X[k++] = Math.max(0, 1 - L / R); X[k++] = dx * ca + dy * sa; X[k++] = -dx * sa + dy * ca; } else { X[k++] = 0; X[k++] = 0; X[k++] = 0; } }
        X[k++] = Math.min(2, c.e / (60 * c.b[1])) - .5; X[k++] = c.v; X[k++] = Math.min(1, kin / 6); X[k++] = c.b[0] * 2 - 1; X[k++] = 1; if (G2) for (const e of [-.6, .6]) X[k++] = LAND[this.ground((c.x + Math.cos(c.a + e) * 2.6 + this.W) % this.W, (c.y + Math.sin(c.a + e) * 2.6 + this.H) % this.H)].feel; else { X[k++] = 0; X[k++] = 0; } /* what the ground is like ahead, left and right */ SL.simNet(D, c.w, X, c.mem, O); c.o0 = O[0]; c.o1 = O[1];
      }
      if (this.hero && this.hero.id === c.id) this.steer(c); c.a += (c.o0 || 0) * 3 * DT; c.v = Math.max(0, .5 + .5 * (c.o1 || 0)); const ar = TR ? c.b[3] || 0 : 0, po = TR ? c.b[4] || 0 : 0, s = c.v * c.b[2] * (1 - .25 * ar) * 3.2 * DT / (.6 + .4 * c.b[1]) * (G2 ? on === 'F' || on === 'H' ? LAND[on].pace * (1.15 - .15 * c.b[1]) : LAND[on].pace : 1); let nx = (c.x + Math.cos(c.a) * s + this.W) % this.W, ny = (c.y + Math.sin(c.a) * s + this.H) % this.H; if (G2 && G2.at(nx, ny) === '#') { if (G2.at(nx, c.y) !== '#') ny = c.y; else if (G2.at(c.x, ny) !== '#') nx = c.x; else { nx = c.x; ny = c.y; } if (!this.hero || this.hero.id !== c.id) c.a += c.id % 2 ? .5 : -.5; } c.x = nx; c.y = ny; // rocks turn them aside
      c.e -= DT * (1.1 * c.b[1] ** .75 + 1.5 * c.b[1] * (c.v * c.b[2]) ** 2 * .6 * tire + .25 * c.b[2]); if (TR) c.e -= DT * (.45 * ar + .4 * po); if (on === 'I') c.e -= DT * .7 / c.b[1]; else if (on === 'V') c.e -= DT * 2.2 * (1 - ar); else if (on === 'L') { c.e -= DT * 14; if (c.e <= 0) this.burnt = (this.burnt || 0) + 1; } const age = c.age / life; if (age > 2600) c.e -= .05 * DT * (age - 2600) / 100; if (age > 4500) c.e = 0;
      if (p1 && c.e > 0) { const dx = wrap(p1.x - c.x, this.W), dy = wrap(p1.y - c.y, this.H), r = .45 + .35 * c.b[1]; if (dx * dx + dy * dy < r * r) { p1.x0 = 1; c.e += 20 * (1 - c.b[0]) ** .8; c.ate++; } }
      if (q1 && c.e > 0 && !c.bite) { const dx = wrap(q1.x - c.x, this.W), dy = wrap(q1.y - c.y, this.H), r = .4 + .4 * (c.b[1] + q1.b[1]) / 2; if (dx * dx + dy * dy < r * r && q1.e > 0) { { const v = TR ? q1.b[4] || 0 : 0; c.e += (25 * q1.b[1] + .5 * q1.e) * c.b[0] * meat * (1 - 1.7 * v); if (v > .35) c.wary = 1; } q1.e = 0; q1.eaten = 1; c.ate++; c.bite = 6; this.ev.push([c.x, c.y, this.t]); } }
      const cap = 130 * c.b[1]; if (c.e > cap && C.length + born.length < SL.ECO.MAX * Math.min(1.5, this.sz) && c.age > 60) { c.e *= .5; c.kids++; born.push([c, c.e * .9]); }
      if (c.e > cap * 1.4) c.e = cap * 1.4;
    }
    for (const [m, e] of born) { m.e -= 0; const k = this.add(m.f, this.vary(m.w), this.body(m.b), m.g + 1, (m.x + this.g() * .5 + this.W) % this.W, (m.y + this.g() * .5 + this.H) % this.H, e); this.kind(k, m.s); if (this.rand() < .05) { const B = this.bank[m.f]; B.push({ w: m.w, b: m.b, g: m.g }); if (B.length > 20) B.shift(); } k.a = m.a + 3; }
    if (C.some(c => c.e <= 0)) this.C = this.C.filter(c => c.e > 0); if (P.some(p => p.x0)) this.P = P.filter(p => !p.x0);
    const sea = this.season(); if (this.dry > 0) this.dry--; if (this.log.length > 20) this.log.splice(0, 5); if (this.t % 25 === 0) this.tally();
    for (let k = this.opts.food * 1.5 * this.sz * (sea < 0 ? 1 : [1.3, 1.2, .9, .35][sea]) * (this.dry > 0 ? .25 : 1); k > 0 && this.P.length < 420 * this.sz; k--) if (this.rand() < k) this.sprout(); if (this.ev.length > 30) this.ev.splice(0, 15);
    if (this.t % 25 === 0) { const n = [0, 0, 0]; for (const c of this.C) n[c.f]++; for (let f = 0; f < 3; f++) if (n[f] && n[f] < 12 && this.bank[f].length > 1) { const q = this.bank[f][Math.floor(this.rand() * this.bank[f].length)]; this.add(f, this.vary(q.w), this.body(q.b), q.g); } } /* a family that gets rare gets a newcomer now and then, so it isn't wiped out by one bad minute */
    if (this.t % 150 === 0) for (let f = 0; f < 3; f++) if (!this.C.some(c => c.f === f)) { this.gone[f]++; this.found(f, 14); } // a family that dies out gets another chance, from its stored young
    if (this.t % 300 === 0) { this.hist.push(this.census()); if (this.hist.length > 240) this.hist = this.hist.filter((_, i) => i % 2 === 0 || i > this.hist.length - 40); }
  }
  census() { const o = { t: this.t, n: [0, 0, 0], d: [0, 0, 0], z: [0, 0, 0], v: [0, 0, 0], g: [0, 0, 0], p: this.P.length, h: 0 }; for (const c of this.C) { o.n[c.f]++; o.d[c.f] += c.b[0]; o.z[c.f] += c.b[1]; o.v[c.f] += c.b[2]; o.g[c.f] = Math.max(o.g[c.f], c.g); if (c.b[0] > .45 && c.b[0] >= .5) o.h++; } for (let f = 0; f < 3; f++) for (const k of 'dzv') o[k][f] = o.n[f] ? +(o[k][f] / o.n[f]).toFixed(2) : 0; if (this.opts.traits) { o.a = [0, 0, 0]; o.q = [0, 0, 0]; for (const c of this.C) { o.a[c.f] += (c.b[3] || 0) / o.n[c.f]; o.q[c.f] += (c.b[4] || 0) / o.n[c.f]; } } return o; }
  /* enough of each family to pick up from later */
  save() { const S = []; for (let f = 0; f < 3; f++) { const L = this.C.filter(c => c.f === f), n = Math.min(26, L.length); for (let i = 0; i < n; i++) { const c = L[Math.floor(i * L.length / n)]; S.push({ f, w: c.w, b: c.b.map(x => +x.toFixed(3)), g: c.g, s: c.s }); } } return { t: this.t, gone: this.gone, hist: this.hist, seeds: S, sp: this.sp, log: this.log }; }
};
})(typeof window !== 'undefined' ? window : globalThis);
