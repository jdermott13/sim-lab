/* Sim Lab: Kingdoms. Each AI is a warrior king who lives in his land and rules it by where he goes.
   - Gold comes from workers in the fields. The king hires workers at his farm and soldiers at his barracks.
   - Land is taken by soldiers, never by the king alone. Most land when time runs out wins.
   - The king fights like about three soldiers, and soldiers near him fight better. He heals only at his castle.
   - Two kings who both offer peace have a pact: no fighting between them, and trade pays both. Attacking a partner breaks it at once, and everyone remembers.
   - Seasons (a year is 40 seconds): the harvest pays best in autumn and almost nothing in winter, and winter wears down soldiers away from their own land.
   - Walls make a castle stronger. A soldier who brings down three becomes a hero. The crown castle in the middle pays whoever holds all of it.
   - Last kingdom standing: castles can be stormed, and a kingdom whose castle falls is out.
   - A beaten king goes down. If a rival reaches him first he is captured: half his gold is paid as ransom and he goes home. */
(function (G) {
'use strict';
const hyp = (a, b) => Math.sqrt(a * a + b * b);
const SL = G.SL, DT = .2, W = 20, H = 26, PW = 10, PH = 13; // the map in cells, and in plots of 2 by 2
const GOALS = ['farm', 'barracks', 'home', 'expand', 'land1', 'land2', 'king1', 'king2', 'defend', 'walls', 'siege', 'archers', 'riders'], NG = 13, YEAR = 200, SEASON = ['Spring', 'Summer', 'Autumn', 'Winter'], CROWN = [6 * PW + 4, 6 * PW + 5];
const K = SL.KING = { shot: 3, bow: 8, horse: 10, timber: 20, GOALS, YEAR, SEASON, CROWN, year: [1, 1.1, 1.6, .25], frost: .4, trade: .5, wall: 40, keep: 65, W, H, PW, PH, cost: { worker: 26, soldier: 33 }, maxW: 14, maxS: 18, hp: 30, dmg: 6.5, shp: 14.3, sdmg: 2.1, lead: 1.34, guard: 1.29, heal: 4.8, sp: 2.6, ssp: 2.4, castle: 9.9, arrows: 3.8, reach: 1.25, away: 109, inc: .49 };
const CAST = { 2: [[9, 23], [11, 3]], 3: [[9, 23], [3, 5], [17, 5]], 4: [[3, 21], [17, 5], [3, 5], [17, 21]] }, MAPS = { plains: 'Open plains', gold: 'Gold in the middle', crown: 'Crown castle', forest: 'Deep forest', watch: 'Watchtowers', river: 'River crossing', tides: 'Tidal flats' };
/* the numbers with a game's own rules worked in */
const ruled = r => !r ? K : Object.assign({}, K, { cost: { worker: r.worker ?? K.cost.worker, soldier: r.soldier ?? K.cost.soldier }, hp: K.hp * (r.king ?? 1), dmg: K.dmg * (r.king ?? 1), castle: K.castle * (r.castle ?? 1), keep: K.keep * (r.castle ?? 1), inc: K.inc * (r.harvest ?? 1), trade: K.trade * (r.trade ?? 1), frost: K.frost * (r.winter ?? 1), sp: K.sp * (r.speed ?? 1), ssp: K.ssp * (r.speed ?? 1) });
/* a map someone drew: one letter per plot (. plain, g gold, f forest, w water, c crown castle) and where the castles stand, in plots */
const LAND = SL.KLAND = { blank: () => ({ t: '.'.repeat(PW * PH), c: [[4, 11], [1, 2], [8, 2], [8, 11]] }), at: (c, w, h) => [clampN(c[0], 0, (w || PW) - 1) * 2 + 1, clampN(c[1], 0, (h || PH) - 1) * 2 + 1] };
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const LANDS = SL.KLANDS = {
  watch: { name: 'Watchtowers', w: 10, h: 13, c: [[4, 11], [1, 2], [8, 2], [8, 11]], t: ['..........', '..........', '..........', '....f.....', '...ff.....', '..T....T..', '....cc....', '..T....T..', '....ff....', '...f......', '..........', '..........', '..........'].join('') },
  river: { name: 'River crossing', w: 10, h: 13, c: [[4, 11], [1, 2], [8, 2], [8, 11]], t: ['..........', '..........', '....g.....', '.f......f.', '....T.....', 'wwbwwwwbww', 'wwbwwwwbww', '....T.....', '.f......f.', '..........', '......g...', '..........', '..........'].join('') },
  tides: { name: 'Tidal flats', w: 12, h: 15, c: [[5, 13], [1, 2], [10, 2], [10, 13]], t: ['............', '............', '............', '............', '...f....f...', '.f...gg...f.', 'tttt.gg.tttt', 'ttttttTttttt', 'tttt.gg.tttt', '.f...gg...f.', '...f....f...', '............', '............', '............', '............'].join('') }
};
/* finding the way when water can't be crossed: from every plot, how far to a goal and which plot comes next. Kept between games on the same map */
const WAYS = new Map();
class Ways {
  constructor(lake, w, h) { this.w = w; this.h = h; this.lake = Uint8Array.from(lake); this.f = new Map(); this.dry = new Map(); }
  static of(lake, w, h) { const key = w + ':' + lake.join(''); let q = WAYS.get(key); if (!q) { if (WAYS.size > 12) WAYS.clear(); WAYS.set(key, q = new Ways(lake, w, h)); } return q; }
  /* steps from everywhere to plot b, over land only. No squeezing between two corners */
  to(b) { let F = this.f.get(b); if (F) return F; const { w, h, lake } = this, N = w * h, D = new Float64Array(N).fill(Infinity), nx = new Int16Array(N).fill(-1), done = new Uint8Array(N); D[b] = 0; for (;;) { let i = -1, d = Infinity; for (let j = 0; j < N; j++) if (!done[j] && D[j] < d) { d = D[j]; i = j; } if (i < 0) break; done[i] = 1; const x = i % w, y = Math.floor(i / w); for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = y + dy, j = Y * w + X; if ((!dx && !dy) || X < 0 || Y < 0 || X >= w || Y >= h || lake[j] || (dx && dy && (lake[y * w + X] || lake[Y * w + x]))) continue; const e = d + (dx && dy ? 1.4142 : 1); if (e < D[j] - 1e-9) { D[j] = e; nx[j] = i; } } } this.f.set(b, F = { D, nx }); return F; }
  /* the plot closest to b that can be walked to from a (from anywhere, if a is -1) */
  near(a, b) { const key = (a + 1) * 1024 + b; let r = this.dry.get(key); if (r !== undefined) return r; const { w, lake } = this, F = a < 0 ? null : this.to(a).D; let bd = Infinity; r = a < 0 ? b : a; for (let i = 0; i < lake.length; i++) if (!lake[i] && (!F || F[i] < Infinity)) { const d = hyp(i % w - b % w, Math.floor(i / w) - Math.floor(b / w)); if (d < bd) { bd = d; r = i; } } this.dry.set(key, r); return r; }
}
class Realm {
  constructor(o, who, seed) {
    const K = this.K = ruled(o.rules), mine = o.map === 'mine' && o.land || LANDS[o.map]; this.pw = mine && mine.w || PW; this.ph = mine && mine.h || PH; this.W = this.pw * 2; this.H = this.ph * 2;
    this.o = o; this.n = o.kings; this.rand = SL.mulberry(seed); this.t = 0; this.T = Math.round(o.time / DT); this.done = false; this.ev = [];
    const C = mine ? mine.c.slice(0, this.n).map(q => LAND.at(q, this.pw, this.ph)) : CAST[this.n], j = () => (this.rand() - .5) * .8, D = SL.SIMS.kingdom;
    this.owner = new Int8Array(this.pw * this.ph).fill(-1); this.hold = new Float32Array(this.pw * this.ph); this.rich = new Uint8Array(this.pw * this.ph); this.wood = new Uint8Array(this.pw * this.ph); this.lake = null; this.tide = []; this.tw = []; this.span = []; this.CR = CROWN; if (mine) { const t = mine.t; this.lake = new Uint8Array(this.pw * this.ph); this.CR = []; for (let i = 0; i < this.pw * this.ph; i++) { const q = t[i]; if (q === 'g') this.rich[i] = 1; else if (q === 'f') this.wood[i] = 1; else if (q === 'w') this.lake[i] = 1; else if (q === 'c') { this.rich[i] = 2; this.CR.push(i); } else if (q === 't') this.tide.push(i); else if (q === 'b') this.span.push(i); else if (q === 'T') this.tw.push(i); } if (this.CR.length) this.crown = -1; }
    if (o.map === 'gold') for (const i of [5 * this.pw + 4, 5 * this.pw + 5, 6 * this.pw + 4, 6 * this.pw + 5, 7 * this.pw + 4, 7 * this.pw + 5]) this.rich[i] = 1;
    if (o.map === 'crown') { for (const i of CROWN) this.rich[i] = 2; this.crown = -1; }
    if (o.map === 'forest') for (let i = 0; i < this.pw * this.ph; i++) { const x = i % this.pw * 2 + 1, y = Math.floor(i / this.pw) * 2 + 1; if (C.every(c => hyp(c[0] - x, c[1] - y) > 5) && (Math.sin(i * 2.7) > .35)) this.wood[i] = 1; }
    this.k = C.map((c, i) => { const q = who[i] || { bot: 'farmer' }, up = c[1] > this.H / 2 ? -1 : 1; return { i, x: c[0] + j(), y: c[1] + up * 1.5 + j(), px: 0, py: 0, hx: c[0], hy: c[1], farm: [c[0] - 2.6, c[1] + up * .6], bar: [c[0] + 2.6, c[1] + up * .6], hp: K.hp, down: 0, safe: 0, away: 0, cap: 0, res: 0, gold: o.rules && o.rules.gold != null ? o.rules.gold : o.gold, wood: o.lumber ? 20 : 0, work: 3, S: [], goal: 2, follow: true, land: 0, busy: 0, who: q, mem: q.w ? new Float64Array(D.HID) : null, out: new Float64Array(D.OUT), bot: q.bot ? D.bots[q.bot] : null, m: {}, st: { taken: 0, lost: 0, ransom: 0, paid: 0, fallen: 0, hired: 0, trained: 0, earned: 0, kills: 0, peace: 0, broke: 0, stormed: 0, heroes: 0, g: new Array(NG).fill(0), kinds: [0, 0, 0] }, K, wall: 0, keep: K.keep, off: new Uint8Array(4), plot: null, plotG: -1, plotT: 0, by: null, byK: null, face: undefined, order: q.ai != null && o.orders && o.orders[q.ai] || 'win' }; });
    this.deep = !!o.deep && !!this.lake; if (this.deep) { for (const c of C) this.lake[this.plotAt(c[0], c[1])] = 0; this.flood(); } this.settle(); if (this.deep) for (const k of this.k) if (this.lake[this.plotAt(k.x, k.y)]) { k.x = k.hx; k.y = k.hy; }
    this.pact = new Int32Array(16).fill(-1); this.grudge = new Int32Array(16).fill(-999); this.start = null; // pact[a * 4 + b]: when it began, -1 for none
    for (const k of this.k) { for (let i = 0; i < this.pw * this.ph; i++) { const x = i % this.pw * 2 + 1, y = Math.floor(i / this.pw) * 2 + 1; if (hyp(x - k.hx, y - k.hy) < 3.3) { this.owner[i] = k.i; this.hold[i] = 1; } } for (let s = 0; s < 2; s++) this.recruit(k); k.px = k.x; k.py = k.y; }
    if (this.lake) for (let i = 0; i < this.pw * this.ph; i++) if (this.lake[i]) this.owner[i] = -1;
    if (o.start) this.k.forEach((k, i) => { const s = o.start[i]; if (!s) return; k.gold += s.gold || 0; k.work = Math.min(K.maxW, k.work + (s.work || 0)); for (let q = 0; q < (s.soldiers || 0); q++) this.recruit(k); for (let q = 0; q < (s.heroes || 0); q++) { this.recruit(k); const u = k.S[k.S.length - 1]; u.hero = true; u.kills = 3; u.hp = K.shp * 1.6; } k.wall = Math.min(3, s.wall || 0); k.keep += 40 * k.wall; k.st.broke = s.broke || 0; }); // what a kingdom brings along from earlier wars (campaign)
    this.count(); this.start = this.owner.slice();
  }
  /* the field goes on the plot left of the castle and the barracks on the one to its right. If that isn't free land, on the closest plot that is */
  settle() {
    const used = new Set(this.k.map(k => this.plotAt(k.hx, k.hy)));
    for (const [n, side] of [['farm', -1], ['bar', 1]]) for (const k of this.k) { const h = this.plotAt(k.hx, k.hy), X = h % this.pw, Y = Math.floor(h / this.pw), F = this.deep && this.ways ? this.ways.to(h).D : null; let b = h, bd = 1e9; for (let i = 0; i < this.pw * this.ph; i++) { const x = i % this.pw - X, y = Math.floor(i / this.pw) - Y; if (used.has(i) || (this.lake && this.lake[i]) || this.tide.includes(i) || (F && F[i] === Infinity)) continue; const d = hyp(x - side, y) + .01 * Math.abs(x) + (this.rich[i] || this.wood[i] || this.tw.includes(i) || this.span.includes(i) ? 1.5 : 0); if (d < bd) { bd = d; b = i; } } used.add(b); k[n] = [b % this.pw * 2 + 1, Math.floor(b / this.pw) * 2 + 1]; }
  }
  plotAt(x, y) { return Math.min(this.ph - 1, Math.max(0, Math.floor(y / 2))) * this.pw + Math.min(this.pw - 1, Math.max(0, Math.floor(x / 2))); }
  /* the water changed: look up the ways around it (none needed on a dry map) */
  flood() { this.ways = this.lake.some(v => v) ? Ways.of(this.lake, this.pw, this.ph) : null; }
  clear(x, y, X, Y) { const n = Math.ceil(hyp(X - x, Y - y) / .4); for (let i = 1; i <= n; i++) if (this.lake[this.plotAt(x + (X - x) * i / n, y + (Y - y) * i / n)]) return false; return true; }
  /* where to head next so as to get there on dry land */
  via(u, tx, ty) {
    const W = this.ways, w = this.pw, c = i => [i % w * 2 + 1, Math.floor(i / w) * 2 + 1], a = this.plotAt(u.x, u.y); if (this.lake[a]) return c(W.near(-1, a)); if (this.clear(u.x, u.y, tx, ty)) return [tx, ty];
    let b = this.plotAt(tx, ty); if (this.lake[b] || W.to(b).D[a] === Infinity) { b = W.near(a, b); [tx, ty] = c(b); if (this.clear(u.x, u.y, tx, ty)) return [tx, ty]; } const F = W.to(b); let i = F.nx[a], r = c(i < 0 ? a : i); for (let n = 0; n < 3 && i >= 0; n++) { i = F.nx[i]; if (i < 0) break; const q = c(i); if (!this.clear(u.x, u.y, q[0], q[1])) break; r = q; } return r;
  }
  allied(a, b) { return this.pact[a.i * 4 + b.i] >= 0; }
  season() { return this.o.seasons ? Math.floor(this.t % YEAR / 50) : -1; }
  join(a, b) { this.pact[a.i * 4 + b.i] = this.pact[b.i * 4 + a.i] = this.t; this.ev.push([this.t, 'pact', a.i, b.i]); }
  part(a, b, how) { this.pact[a.i * 4 + b.i] = this.pact[b.i * 4 + a.i] = -1; this.grudge[a.i * 4 + b.i] = this.grudge[b.i * 4 + a.i] = this.t; if (how === 'betray') a.st.broke++; this.ev.push([this.t, how, a.i, b.i]); }
  recruit(k, kind) { const K = this.K; const a = this.rand() * 6.28; k.S.push({ x: k.bar[0] + Math.cos(a) * .6, y: k.bar[1] + Math.sin(a) * .6, px: k.bar[0], py: k.bar[1], hp: K.shp * (kind ? [1, .85, 1.1][kind] : 1), a: this.rand() * 6.28, r: .7 + this.rand() * 1.5, kind: kind || 0, hero: false, kills: 0, by: null, byK: null, face: undefined }); }
  /* what a king has the most of: 0 spears, 1 archers, 2 riders */
  most(k) { const n = [0, 0, 0]; for (const s of k.S) n[s.kind]++; return n[1] > n[0] && n[1] >= n[2] ? 1 : n[2] > n[0] ? 2 : 0; }
  count() { for (const k of this.k) k.land = 0; for (let i = 0; i < this.pw * this.ph; i++) { const o = this.owner[i]; if (o >= 0) this.k[o].land++; } if (this.crown !== undefined) { const a = this.owner[this.CR[0]], h = a >= 0 && this.CR.every(i => this.owner[i] === a) ? a : -1; if (h !== this.crown) { this.crown = h; if (h >= 0 && this.t) this.ev.push([this.t, 'crown', h]); } if (h >= 0) this.k[h].land += 6; } }
  /* the rivals, strongest (most land) first: that's how a king thinks of them */
  rivals(k) { return this.k.filter(q => q !== k && !q.dead).sort((a, b) => b.land - a.land || a.i - b.i); }
  up(q) { return q.down <= 0 && q.away <= 0 && !q.dead; }
  near(k, x, y, r) { let n = 0; for (const s of k.S) if ((s.x - x) ** 2 + (s.y - y) ** 2 < r * r) n++; return n; }
  sense(k, X) {
    const K = this.K; let p = 0; const R = this.rivals(k), home = hyp(k.x - k.hx, k.y - k.hy);
    X[p++] = Math.min(2, k.gold / 60); X[p++] = k.work / K.maxW; X[p++] = k.S.length / 10; X[p++] = k.land / 40; X[p++] = k.hp / K.hp; X[p++] = this.t / this.T; X[p++] = home / 12; X[p++] = this.near(k, k.x, k.y, 3.5) / 8; X[p++] = k.safe > 0 ? 1 : 0;
    let thr = 0, close = 0; for (const q of R) { if (this.allied(k, q)) continue; thr += this.near(q, k.hx, k.hy, 6) + (this.up(q) && hyp(q.x - k.hx, q.y - k.hy) < 6 ? 3 : 0); close += this.near(q, k.x, k.y, 4) + (this.up(q) && hyp(q.x - k.x, q.y - k.y) < 4 ? 3 : 0); }
    X[p++] = thr / 8; X[p++] = close / 8;
    for (let i = 0; i < 2; i++) { const q = i ? R[Math.max(1, R.length - 1)] : R[0]; if (!q) { for (let j = 0; j < 8; j++) X[p++] = 0; continue; }
      X[p++] = 1; X[p++] = q.land / 40; X[p++] = q.S.length / 10; X[p++] = Math.min(2, q.gold / 60); X[p++] = this.up(q) ? q.hp / K.hp : 0; X[p++] = hyp(q.x - k.x, q.y - k.y) / 20; X[p++] = hyp(q.x - q.hx, q.y - q.hy) / 12; X[p++] = this.near(q, q.x, q.y, 3.5) / 8; }
    X[p++] = k.goal === 0 ? 1 : 0; X[p++] = k.goal === 1 ? 1 : 0; X[p++] = k.goal >= 4 && k.goal <= 7 ? 1 : 0; X[p++] = 1;
    // added later: the year, peace, and castles. Older brains start with no connections to these
    const s = this.season(), y = this.t % YEAR / YEAR * 6.2831853; X[p++] = s < 0 ? 0 : Math.sin(y); X[p++] = s < 0 ? 0 : Math.cos(y);
    for (let i = 0; i < 2; i++) { const q = i ? R[Math.max(1, R.length - 1)] : R[0]; if (!q || !this.o.pacts) { X[p++] = 0; X[p++] = 0; X[p++] = 0; continue; } X[p++] = this.allied(k, q) ? 1 : 0; X[p++] = q.off[k.i] ? 1 : 0; X[p++] = Math.min(1, q.st.broke / 3); }
    X[p++] = k.wall / 3; X[p++] = this.crown === undefined ? 0 : this.crown === k.i ? 1 : this.crown < 0 ? 0 : -1; X[p++] = this.o.last ? k.keep / K.keep : 0; const w = R[R.length - 1]; X[p++] = this.o.last && w ? w.keep / K.keep : 0;
    // and what kinds of soldiers there are, wood, and towers
    for (const q of [k, R[0], R[Math.max(1, R.length - 1)]]) { if (!q || !this.o.arms) { X[p++] = 0; X[p++] = 0; X[p++] = 0; continue; } const n = [0, 0, 0]; for (const s of q.S) n[s.kind]++; for (let i = 0; i < 3; i++) X[p++] = n[i] / Math.max(1, q.S.length); } X[p++] = this.o.lumber ? Math.min(2, k.wood / 30) : 0; let tw = 0; for (const i of this.tw) tw += this.owner[i] === k.i ? 1 : this.owner[i] >= 0 ? -1 : 0; X[p++] = this.tw.length ? tw / this.tw.length : 0;
  }
  can(g) { return g < 9 || (g === 9 ? !!this.o.walls : g === 10 ? !!this.o.last : !!this.o.arms); }
  think(k) {
    const D = SL.SIMS.kingdom, o = k.out;
    const R = this.rivals(k), r1 = R[0], r2 = R[Math.max(1, R.length - 1)]; if (!r1) return;
    if (k.hand) { k.goal = k.hand.goal; k.follow = k.hand.follow; if (k.hand.off) for (const q of R) k.off[q.i] = k.hand.off[q.i] ? 1 : 0; }
    else if (k.bot) { const r = k.bot(k, this); k.goal = GOALS.indexOf(r[0]); k.follow = r[1]; if (k.goal === 1 && this.o.arms) { const w = D.likes[k.who.bot], v = w === 3 ? (this.most(R[R.length - 1]) === 0 ? 1 : this.most(R[R.length - 1]) === 1 ? 2 : 0) : w; k.goal = v === 1 && this.o.lumber && k.wood < K.bow ? 1 : v ? 10 + v : 1; } if (this.o.pacts) { const f = D.peace[k.who.bot]; for (const q of R) k.off[q.i] = f && f(k, q, this) ? 1 : 0; } }
    else { this.sense(k, X0); SL.simNet(D, k.who.w, X0, k.mem, o); let b = 0; for (let i = 1; i < 9; i++) if (o[i] > o[b]) b = i; { const v = i => o[i < 9 ? i : i < 11 ? i + 1 : i + 3]; for (let i = 9; i < NG; i++) if (this.can(i) && v(i) > v(b)) b = i; } k.goal = b; k.follow = o[9] > 0; k.off.fill(0); if (this.o.pacts) { k.off[r1.i] = o[12] > 0 ? 1 : 0; if (r2) k.off[r2.i] = o[13] > 0 ? 1 : 0; } }
    if (this.o.pacts && k.goal >= 4 && k.goal < 11) { const g = GOALS[k.goal], q = g === 'land1' || g === 'king1' ? r1 : g === 'land2' || g === 'king2' ? r2 || r1 : g === 'siege' ? R[R.length - 1] : null; if (q && this.allied(k, q)) this.part(k, q, 'betray'); }
    k.st.g[k.goal]++;
  }
  /* where a goal means going, right now */
  aim(k) {
    const g = GOALS[k.goal]; if (g === 'farm') return k.farm; if (g === 'barracks' || g === 'archers' || g === 'riders') return k.bar; if (g === 'home' || g === 'walls') return [k.hx, k.hy];
    const R = this.rivals(k); if (!R.length) return [k.hx, k.hy]; if (g === 'siege') { const q = R[R.length - 1]; return [q.hx, q.hy]; }
    if (g === 'defend') { let b = null, bd = 9; for (const q of R) if (!this.allied(k, q)) for (const u of this.up(q) ? q.S.concat(q) : q.S) { const d = hyp(u.x - k.hx, u.y - k.hy); if (d < bd) { bd = d; b = u; } } return b ? [b.x, b.y] : [k.hx, k.hy]; }
    if (g === 'king1' || g === 'king2') { const q = R[g === 'king1' ? 0 : 1] || R[0]; return this.up(q) || q.down > 0 ? [q.x, q.y] : [q.hx, q.hy]; }
    if (k.plot && k.plotG === k.goal && this.t - k.plotT < 5) return k.plot; k.plotG = k.goal; k.plotT = this.t; // looks again once a second
    // the nearest plot worth taking: anyone's or nobody's to expand, a rival's to attack
    const own = g === 'expand' ? -2 : (R[g === 'land1' ? 0 : 1] || R[0]).i; let bx = k.hx, by = k.hy, bd = 1e9;
    const F = this.deep && this.ways ? this.ways.to(this.lake[this.plotAt(k.x, k.y)] ? this.ways.near(-1, this.plotAt(k.x, k.y)) : this.plotAt(k.x, k.y)).D : null;
    for (let i = 0; i < this.pw * this.ph; i++) { const w = this.owner[i]; if ((F && F[i] === Infinity) || w === k.i || (this.lake && this.lake[i]) || (own === -2 ? w !== -1 : w !== own)) continue; const x = i % this.pw * 2 + 1, y = Math.floor(i / this.pw) * 2 + 1, q = w >= 0 ? this.k[w] : null; if (q && (x - q.hx) ** 2 + (y - q.hy) ** 2 < 4.84) continue; const ax = x - k.x, ay = y - k.y, cx = x - k.hx, cy = y - k.hy, d = (F ? Math.max(2 * F[i], Math.sqrt(ax * ax + ay * ay)) : Math.sqrt(ax * ax + ay * ay)) + .35 * Math.sqrt(cx * cx + cy * cy) - (this.rich[i] ? 3 * this.rich[i] : 0); if (d < bd) { bd = d; bx = x; by = y; } }
    if (bd > 1e8 && own === -2) { const N = R.filter(q => !this.allied(k, q)), q = N[N.length - 1]; if (q) for (let i = 0; i < this.pw * this.ph; i++) if (this.owner[i] === q.i && !(F && F[i] === Infinity)) { const x = i % this.pw * 2 + 1, y = Math.floor(i / this.pw) * 2 + 1, d = hyp(x - k.x, y - k.y); if (d < bd && hyp(x - q.hx, y - q.hy) > 2.2) { bd = d; bx = x; by = y; } } }
    return (k.plot = [bx, by]);
  }
  move(u, tx, ty, v) { const wet = this.deep && this.ways; if (wet) [tx, ty] = this.via(u, tx, ty); const dx = tx - u.x, dy = ty - u.y, L = Math.sqrt(dx * dx + dy * dy); if (L < .05) return; if (this.wood[Math.min(this.ph - 1, Math.max(0, Math.floor(u.y / 2))) * this.pw + Math.min(this.pw - 1, Math.max(0, Math.floor(u.x / 2)))]) v *= .55; if (this.lake && this.lake[Math.min(this.ph - 1, Math.max(0, Math.floor(u.y / 2))) * this.pw + Math.min(this.pw - 1, Math.max(0, Math.floor(u.x / 2)))]) v *= wet ? .5 : .22; if (this.cold) v *= .85; const k = Math.min(1, v * DT / L); if (wet && !this.lake[this.plotAt(u.x, u.y)]) { const x = Math.min(this.W - .3, Math.max(.3, u.x + dx * k)), y = Math.min(this.H - .3, Math.max(.3, u.y + dy * k)); if (!this.lake[this.plotAt(x, y)]) { u.x = x; u.y = y; } else if (!this.lake[this.plotAt(x, u.y)]) u.x = x; else if (!this.lake[this.plotAt(u.x, y)]) u.y = y; return; } u.x = Math.min(this.W - .3, Math.max(.3, u.x + dx * k)); u.y = Math.min(this.H - .3, Math.max(.3, u.y + dy * k)); }
  step() {
    if (this.done) return; const K = this.K, ks = this.k; this.t++; const season = this.season(); this.cold = season === 3; if (this.tide.length && this.t % 5 === 1) { const up = Math.floor(this.t / 150) % 2 === 1; if (up !== this.high) { this.high = up; for (const i of this.tide) { this.lake[i] = up ? 1 : 0; if (up) { this.owner[i] = -1; this.hold[i] = 0; } } if (this.deep) { for (const k of ks) this.lake[this.plotAt(k.hx, k.hy)] = 0; this.flood(); } } } if (season >= 0 && this.t % 50 === 0) this.ev.push([this.t, 'season', season]);
    if (this.t % 5 === 1) { for (const k of ks) if (this.up(k)) this.think(k);
      if (this.o.pacts) for (let a = 0; a < this.n; a++) for (let b = a + 1; b < this.n; b++) { const p = ks[a], q = ks[b], at = this.pact[a * 4 + b]; if (p.dead || q.dead) continue; if (at < 0) { if (p.off[b] && q.off[a] && this.t - this.grudge[a * 4 + b] > 75) this.join(p, q); } else if (this.t - at > 50 && !(p.off[b] && q.off[a])) this.part(p.off[b] ? q : p, p.off[b] ? p : q, 'end'); } }
    for (const k of ks) {
      if (k.dead) continue; k.px = k.x; k.py = k.y; if (k.safe > 0) k.safe--;
      // income: workers need land to work; gold plots pay extra
      if (this.t % 5 === 0) { let r = 0; for (let i = 0; i < this.pw * this.ph; i++) if (this.rich[i] === 1 && this.owner[i] === k.i) r++; let g = Math.min(k.work, k.land / 1.5) * K.inc * (season < 0 ? 1 : K.year[season]) + r * .7; if (this.crown === k.i) g += 1.6; if (this.o.pacts) for (const q of ks) if (q !== k && !q.dead && this.allied(k, q)) { g += K.trade; k.st.peace++; } k.gold += g; k.st.earned += g; if (this.o.lumber) { let f = 0; for (let i = 0; i < this.pw * this.ph; i++) if (this.wood[i] && this.owner[i] === k.i) f++; k.wood = Math.min(99, k.wood + .22 + Math.min(1.2, .3 * f)); } }
      if (k.away > 0) { if (--k.away === 0) { k.x = k.hx; k.y = k.hy; k.hp = K.hp * .6; k.safe = 75; } continue; }
      if (k.down > 0) continue;
      const [tx, ty] = this.aim(k), d = hyp(tx - k.x, ty - k.y); this.move(k, tx, ty, K.sp);
      if (hyp(k.x - k.hx, k.y - k.hy) < 1.6) k.hp = Math.min(K.hp, k.hp + K.heal * DT);
      if (k.busy > 0) k.busy--;
      else if (d < 1.1 && k.goal === 0 && k.gold >= K.cost.worker && k.work < K.maxW) { k.gold -= K.cost.worker; k.work++; k.busy = 4; k.st.hired++; }
      else if (d < 1.1 && k.goal === 1 && k.gold >= K.cost.soldier && k.S.length < K.maxS) { k.gold -= K.cost.soldier; this.recruit(k); k.busy = 4; k.st.trained++; }
      else if (d < 1.1 && k.goal >= 11 && k.gold >= K.cost.soldier + (k.goal === 12 ? K.horse : 0) && (k.goal === 12 || !this.o.lumber || k.wood >= K.bow) && k.S.length < K.maxS) { k.gold -= K.cost.soldier + (k.goal === 12 ? K.horse : 0); if (k.goal === 11 && this.o.lumber) k.wood -= K.bow; this.recruit(k, k.goal - 10); k.busy = 4; k.st.trained++; k.st.kinds[k.goal - 10]++; }
      else if (d < 1.1 && k.goal === 9 && k.gold >= K.wall && k.wall < 3 && (!this.o.lumber || k.wood >= K.timber)) { if (this.o.lumber) k.wood -= K.timber; k.gold -= K.wall; k.wall++; k.keep += 40; k.busy = 8; this.ev.push([this.t, 'wall', k.i, k.wall]); }
    }
    // soldiers: with the king, or guarding home; they go for enemies close by
    const all = ks.map(k => { const L = k.dead ? [] : k.S.slice(); if (this.up(k)) L.push(k); return L; }), nk = ks.length;
    const P = this.pact, hostile = this.o.pacts ? (a, b) => a !== b && P[a.i * 4 + b.i] < 0 : (a, b) => a !== b;
    for (const k of ks) for (const s of k.S) {
      s.px = s.x; s.py = s.y; const lead = k.follow && this.up(k), bx = lead ? k.x : k.down > 0 ? k.x : k.hx, by = lead ? k.y : k.down > 0 ? k.y : k.hy; let tx = bx + Math.cos(s.a) * s.r, ty = by + Math.sin(s.a) * s.r, b = null, bd = lead ? 3.2 : 4; const wet = this.deep && this.ways; if (wet && !this.clear(bx, by, tx, ty)) { tx = bx; ty = by; }
      if (hyp(s.x - bx, s.y - by) < (lead ? 4.5 : 6.5)) for (let j = 0; j < nk; j++) { if (!hostile(ks[j], k)) continue; const L = all[j]; for (let i = 0; i < L.length; i++) { const u = L[i], dx = u.x - s.x, dy = u.y - s.y; if (dx > bd || dx < -bd || dy > bd || dy < -bd) continue; const d = Math.sqrt(dx * dx + dy * dy); if (d < bd && !(wet && d > (s.kind === 1 ? K.shot : K.reach) && !this.clear(s.x, s.y, u.x, u.y))) { bd = d; b = u; } } }
      const v = K.ssp * (s.kind === 2 ? 1.35 : 1); if (b) { if (bd > (s.kind === 1 ? K.shot : K.reach) * .8) this.move(s, b.x, b.y, v); else if (s.kind === 1 && bd < 1) this.move(s, 2 * s.x - b.x, 2 * s.y - b.y, v * .7); } else this.move(s, tx, ty, v);
    }
    // fighting: everyone hits the nearest enemy in reach; kings and castles too
    const hurt = new Map(), hit = (k, x, y, r, dmg, arrows, me) => { let b = null, bd = r; for (let j = 0; j < nk; j++) { const q = ks[j]; if (!hostile(q, k)) continue; const L = all[j]; for (let i = 0; i < L.length; i++) { const u = L[i], dx = u.x - x, dy = u.y - y; if (dx > bd || dx < -bd || dy > bd || dy < -bd || (u === q && q.safe > 0)) continue; const d = Math.sqrt(dx * dx + dy * dy); if (d < bd) { bd = d; b = u; } } } if (b) { if (me && me.kind !== undefined && b.kind !== undefined && this.o.arms) dmg *= (me.kind + 1) % 3 === b.kind ? .62 : (b.kind + 1) % 3 === me.kind ? 1.75 : 1; /* spears stop riders, riders ride down archers, archers outshoot spears */ hurt.set(b, (hurt.get(b) || 0) + dmg * DT); b.by = me || null; b.byK = k; if (arrows) { this.arrow = [x, y, b.x, b.y, this.t]; } } else if (this.o.last && !arrows) for (const q of ks) if (!q.dead && hostile(q, k) && Math.abs(q.hx - x) < 2 && Math.abs(q.hy - y) < 2) { q.keep -= dmg * DT; q.hitK = this.t; q.stormer = k; } };
    for (const k of ks) { const lead = this.up(k); if (k.dead) continue; if (lead) hit(k, k.x, k.y, K.reach, K.dmg); for (const s of k.S) hit(k, s.x, s.y, s.kind === 1 ? K.shot : K.reach, K.sdmg * (s.kind === 1 ? .72 : 1) * (s.hero ? 1.5 : 1) * (lead && (s.x - k.x) ** 2 + (s.y - k.y) ** 2 < 12 ? K.lead : 1) * ((s.x - k.hx) ** 2 + (s.y - k.hy) ** 2 < 30 ? K.guard : 1), false, s); /* better beside their king, and on home ground */ hit(k, k.hx, k.hy, K.arrows + .25 * k.wall, K.castle * (1 + .3 * k.wall), true); }
    for (const i of this.tw) if (this.owner[i] >= 0 && !ks[this.owner[i]].dead) hit(ks[this.owner[i]], i % this.pw * 2 + 1, Math.floor(i / this.pw) * 2 + 1, 3.6, 5, true); // a watchtower shoots for whoever holds the ground it stands on
    for (const [u, d] of hurt) { const was = u.hp; u.hp -= d; if (was > 0 && u.hp <= 0) { u.byK.st.kills++; const s = u.by; if (s && this.o.heroes) { s.kills = (s.kills || 0) + 1; if (s.kills === 3) { s.hero = true; s.hp = K.shp * 1.6; u.byK.st.heroes++; this.ev.push([this.t, 'hero', u.byK.i]); } } } }
    if (this.cold) for (const k of ks) for (const s of k.S) { const o = this.owner[Math.min(this.ph - 1, Math.floor(s.y / 2)) * this.pw + Math.min(this.pw - 1, Math.floor(s.x / 2))]; if (o !== k.i && !(o >= 0 && this.allied(k, ks[o]))) { s.hp -= K.frost * DT; if (s.hp <= 0) k.froze = (k.froze || 0) + 1; } } // winter bites anyone camped away from home
    if (this.o.last) for (const k of ks) { if (k.dead) continue; if (k.keep <= 0) { const q = k.stormer, r = Math.floor(k.gold / 2); k.dead = true; k.S = []; k.gold = 0; k.work = 0; if (q) { q.gold += r; q.st.stormed++; } for (let i = 0; i < this.pw * this.ph; i++) if (this.owner[i] === k.i) { this.owner[i] = -1; this.hold[i] = 0; } for (let b = 0; b < 4; b++) this.pact[k.i * 4 + b] = this.pact[b * 4 + k.i] = -1; this.ev.push([this.t, 'fall', k.i, q ? q.i : -1]); this.count(); } else if (this.t - (k.hitK || -99) > 25) k.keep = Math.min(K.keep + 40 * k.wall, k.keep + 1.5 * DT); }
    for (const k of ks) {
      if (k.dead) continue; if (k.S.some(s => s.hp <= 0)) k.S = k.S.filter(s => s.hp > 0);
      if (this.up(k) && k.hp <= 0) { k.hp = 0; k.down = 125; k.cap = k.res = 0; k.st.fallen++; this.ev.push([this.t, 'down', k.i]); }
      if (k.down > 0) {
        k.down--; const mine = this.near(k, k.x, k.y, 1.5); let foe = null, fn = 0; for (const q of ks) if (hostile(q, k)) { const n = this.near(q, k.x, k.y, 1.5) + (this.up(q) && hyp(q.x - k.x, q.y - k.y) < 1.5 ? 2 : 0); if (n > fn) { fn = n; foe = q; } }
        if (mine > fn) { if (++k.res >= 20) { k.down = 0; k.hp = K.hp * .35; k.safe = 10; } } else if (foe && fn > mine) { if (++k.cap >= 10) { const r = Math.floor(k.gold / 2); k.gold -= r; foe.gold += r; foe.st.ransom += r; foe.st.taken++; k.st.paid += r; k.st.lost++; this.ev.push([this.t, 'ransom', k.i, foe.i, r]); k.down = 0; k.away = K.away; k.x = k.hx; k.y = k.hy; } }
        else if (k.down === 0) { k.away = 25; k.x = k.hx; k.y = k.hy; }
      }
    }
    // land: soldiers take the plot they stand on; two or more kingdoms on it means nobody does
    if (this.t % 5 === 0) {
      const on = new Map(); for (const k of ks) for (const s of k.S) { const i = Math.min(this.ph - 1, Math.floor(s.y / 2)) * this.pw + Math.min(this.pw - 1, Math.floor(s.x / 2)), o = on.get(i); on.set(i, o === undefined || o === k.i ? k.i : -9); }
      for (const [i, o] of on) { if (o < 0 || (this.lake && this.lake[i])) continue; if (this.owner[i] === o) { this.hold[i] = Math.min(1, this.hold[i] + .34); continue; } if (this.owner[i] >= 0) { const q = this.k[this.owner[i]]; if (this.o.pacts && this.allied(q, this.k[o])) continue; if (hyp(i % this.pw * 2 + 1 - q.hx, Math.floor(i / this.pw) * 2 + 1 - q.hy) < 2.2) continue; } this.hold[i] -= .5; if (this.hold[i] <= 0) { this.owner[i] = o; this.hold[i] = .4; } }
      this.count();
    }
    if (this.t >= this.T || (this.o.last && ks.filter(k => !k.dead).length < 2)) this.done = true;
  }
  /* a king can be given a different order than winning: then that's what his line is bred for */
  grade(k, win, tot) {
    const s = k.st, share = k.land / tot; if (k.order === 'rich') return .9 * s.earned / (this.k.reduce((a, q) => a + q.st.earned, 0) || 1) + .1 * share;
    if (k.order === 'war') return .12 * s.taken + .025 * Math.min(40, s.kills) + .3 * s.stormed + .3 * share;
    if (k.order === 'kind') return .7 * s.peace / Math.max(1, (this.n - 1) * this.t / 5) - .25 * s.broke - .015 * Math.min(30, s.kills) + .3 * share;
    if (k.order === 'safe') { let had = 0, kept = 0; for (let i = 0; i < this.pw * this.ph; i++) if (this.start[i] === k.i) { had++; if (this.owner[i] === k.i) kept++; } return .6 * kept / (had || 1) + .3 * share - .1 * Math.min(4, s.fallen) - (k.dead ? .5 : 0); }
    return win;
  }
  result() {
    const left = this.k.filter(k => !k.dead); if (this.o.last && left.length === 1) left[0].land = Math.max(left[0].land, 1); const tot = this.k.reduce((a, k) => a + k.land, 0) || 1, top = Math.max(...this.k.map(k => k.land)), n = this.k.filter(k => k.land === top).length;
    return { win: this.k.map(k => k.land === top ? 1 / n : 0), score: this.k.map(k => this.grade(k, k.land / tot + (k.land === top ? .4 / n : 0) + .02 * Math.min(5, k.st.taken - k.st.lost) + (this.o.last ? .15 * k.st.stormed - (k.dead ? .15 : 0) : 0), tot)), stats: this.k.map(k => { const g = k.st.g.reduce((a, b) => a + b, 0) || 1; return { land: k.land / (this.pw * this.ph), army: k.S.length, work: k.work, earned: Math.round(k.st.earned), kills: k.st.kills, peace: k.st.peace / Math.max(1, (this.n - 1) * this.t / 5), broke: k.st.broke, stormed: k.st.stormed, dead: k.dead ? 1 : 0, wall: k.wall, heroes: k.st.heroes, walls: (k.st.g[9]) / g, siege: k.st.g[10] / g, captured: k.st.taken, lost: k.st.lost, ransom: k.st.ransom, paid: k.st.paid, farm: k.st.g[0] / g, train: (k.st.g[1] + k.st.g[11] + k.st.g[12]) / g, archers: k.st.kinds[1] / Math.max(1, k.st.trained), riders: k.st.kinds[2] / Math.max(1, k.st.trained), wood: k.wood, home: (k.st.g[2] + k.st.g[8]) / g, expand: k.st.g[3] / g, attack: (k.st.g[4] + k.st.g[5]) / g, hunt: (k.st.g[6] + k.st.g[7]) / g }; }) };
  }
}
const X0 = new Float64Array(54);
const weak = k => k.hp < (k.K || K).hp * .35, threat = (k, R) => { let n = 0; for (const q of R.k) if (q !== k) n += R.near(q, k.hx, k.hy, 6) + (R.up(q) && hyp(q.x - k.hx, q.y - k.hy) < 6 ? 3 : 0); return n; };
SL.SIMS.kingdom = {
  id: 'kingdom', name: 'Kingdoms', IN: 54, HID: 14, OUT: 16, P: 24, K: 3, R: 48, make: (o, who, seed) => new Realm(o, who, seed), seats: o => o.kings, opts: { kings: 3, time: 120, map: 'plains', gold: 50, pacts: true, seasons: true, walls: true, heroes: true, arms: true, lumber: true, deep: true, last: false, orders: ['win', 'win', 'win'] }, plain: { arms: false, lumber: false, deep: false }, plain0: { pacts: false, seasons: false, walls: false, heroes: false }, MAPS,
  RULES: [['king', 'How strong a king is', .5, 2, .1, 1, '×'], ['castle', 'Castle strength', .5, 2, .1, 1, '×'], ['soldier', 'Price of a soldier', 10, 80, 1, 33, ' gold'], ['worker', 'Price of a worker', 10, 80, 1, 26, ' gold'], ['harvest', 'Harvest', .5, 2, .1, 1, '×'], ['trade', 'What peace pays', 0, 4, .25, 1, '×'], ['winter', 'How hard winter bites', 0, 4, .25, 1, '×'], ['speed', 'How fast everyone moves', .6, 1.6, .1, 1, '×'], ['gold', 'Gold at the start', 0, 300, 10, 50, '']],
  ORDERS: { win: 'Win', rich: 'Get rich', war: 'Make war', safe: 'Play it safe', kind: 'Keep the peace' },
  /* brains from before pacts, seasons and walls: same connections, nothing attached to the new senses, and the new goals out of reach until training finds them */
  upgrade(w) {
    if (w.length === SL.simSize({ IN: 43, HID: 14, OUT: 14 })) return SL.simUp(w, [43, 14, 14], [54, 14, 16, -3]); const H = 14, I = 31, O = 10, I2 = 43, O2 = 14; if (w.length !== I * H + H * H + H + H * O + O) return null; const v = new Float32Array(I2 * H + H * H + H + H * O2 + O2); let p = 0, q = 0;
    for (let j = 0; j < H; j++) { for (let i = 0; i < I; i++) v[q + i] = w[p++]; q += I2; } for (let i = 0; i < H * H + H; i++) v[q++] = w[p++];
    for (let k = 0; k < O * H; k++) v[q++] = w[p++]; q += (O2 - O) * H; for (let k = 0; k < O; k++) v[q++] = w[p++]; for (let k = O; k < O2; k++) v[q++] = k < 12 ? -3 : -.5; return SL.simUp(v, [43, 14, 14], [54, 14, 16, -3]);
  },
  /* what they like to train: 0 spears, 1 archers, 2 riders, 3 whatever beats the rival */
  likes: { rusher: 2, turtle: 1, farmer: 0, wolf: 2, general: 3 },
  /* who the scripted kings offer peace to. Nobody trusts a king who has broken his word twice */
  peace: { wolf: () => true, turtle: (k, q) => q.st.broke < 2, farmer: (k, q) => q.st.broke < 1, general: (k, q, R) => q.st.broke < 2 && (q.S.length >= k.S.length - 1 || R.t < 150) },
  bots: {
    /* all soldiers, all attack */
    rusher: (k, R) => weak(k) ? ['home', true] : k.m.go ? (k.S.length < 3 ? (k.m.go = 0, ['barracks', false]) : [R.o.last && k.S.length > 7 ? 'siege' : R.t % 200 < 120 ? 'land2' : 'king2', true]) : R.o.last && k.S.length >= 9 ? (k.m.go = 1, ['siege', true]) : k.S.length >= 6 ? (k.m.go = 1, ['king2', true]) : ['barracks', false],
    /* grows a little, then sits tight behind his walls */
    turtle: (k, R) => weak(k) ? ['home', false] : threat(k, R) > 1 ? ['defend', false] : k.land < 15 ? ['expand', true] : k.work < 8 ? ['farm', false] : k.S.length < 9 ? ['barracks', false] : k.land < 26 ? ['expand', true] : R.o.walls && k.wall < 2 ? ['walls', false] : k.land < 40 ? ['expand', true] : ['home', false],
    /* workers first, land second, soldiers when he must */
    farmer: (k, R) => threat(k, R) > 2 ? ['defend', false] : k.work < 10 ? ['farm', false] : k.S.length < 5 ? ['barracks', true] : R.t % 300 < 200 ? ['expand', true] : k.gold > 60 ? ['barracks', true] : ['expand', true],
    /* a king who fights alone while his soldiers guard home */
    wolf: (k, R) => weak(k) ? ['home', false] : k.gold >= 60 && k.S.length < 8 ? ['barracks', false] : [R.t % 200 < 100 ? 'king1' : 'king2', false],
    /* a bit of everything, attacks when he's stronger */
    general: (k, R) => { const q = R.rivals(k), w = q[q.length - 1]; if (weak(k)) return ['home', true]; if (threat(k, R) > 2) return ['defend', true]; if (k.work < 6) return ['farm', true]; if (k.S.length < 5 || (k.gold > 60 && k.S.length < 14)) return ['barracks', true]; if (R.o.last && k.S.length > w.S.length + 5) return R.allied(k, w) && w.st.broke === 0 && k.S.length < 12 ? ['expand', true] : ['siege', true]; if (k.S.length > w.S.length + 2 && !R.allied(k, w)) return ['land2', true]; return ['expand', true]; }
  },
  botNames: { rusher: 'Rusher', turtle: 'Turtle', farmer: 'Farmer', wolf: 'Lone wolf', general: 'General' }
};
})(typeof window !== 'undefined' ? window : globalThis);
