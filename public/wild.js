/* Sim Lab: more simulations on the same machinery (sims.js): Sumo, Signals and Trust. */
(function (G) {
'use strict';
const SL = G.SL, DT = 1 / 10, TAU = Math.PI * 2;
const think = (D, q, X) => { if (q.bot) return q.bot(q, X); SL.simNet(D, q.who.w, X, q.mem, q.out); return q.out; };
const seat = (D, q, i) => ({ i, who: q, mem: q.w ? new Float64Array(D.HID) : null, out: new Float64Array(D.OUT), bot: q.bot ? D.bots[q.bot] : null, m: {} });

/* ---------- Sumo: three on a shrinking ring. Last one standing wins ---------- */
const SX = new Float64Array(24);
class Sumo {
  constructor(o, who, seed) { this.o = o; this.t = 0; this.T = 300; this.done = false; const Q = o.rules || {}; this.q = { ring: Q.ring ?? 6, shrink: Q.shrink ?? 1, dash: Q.dash ?? 1, bounce: Q.bounce ?? 1, rest: Q.rest ?? 25 }; this.R = this.q.ring; this.g = SL.ground('sumo', o, 1, -7, -7); const r = SL.mulberry(seed), a0 = r() * TAU; this.p = who.map((w, i) => { const a = a0 + i * TAU / who.length + (r() - .5) * .5; return Object.assign(seat(SL.SIMS.sumo, w, i), { x: Math.cos(a) * 3.4 * this.R / 6, y: Math.sin(a) * 3.4 * this.R / 6, vx: 0, vy: 0, px: 0, py: 0, dash: 0, out: new Float64Array(3), gone: 0, hit: null, st: { push: 0, dash: 0 } }); }); if (this.g) for (const q of this.p) { [q.x, q.y] = this.g.free(q.x, q.y, '#BO'); q.px = q.x; q.py = q.y; } }
  sense(q, X) {
    const d = Math.hypot(q.x, q.y) || 1, ux = q.x / d, uy = q.y / d; let p = 0; // seen from the middle of the ring: "outward" and "sideways"
    const put = (x, y, k) => { X[p++] = (x * ux + y * uy) * k; X[p++] = (-x * uy + y * ux) * k; };
    X[p++] = d / this.R; X[p++] = (this.R - d) / 3; put(q.vx, q.vy, .3); X[p++] = q.dash > 0 ? q.dash / this.q.rest : 0; X[p++] = this.R / 6;
    const L = this.p.filter(b => b !== q && !b.gone).sort((a, b) => (a.x - q.x) ** 2 + (a.y - q.y) ** 2 - (b.x - q.x) ** 2 - (b.y - q.y) ** 2);
    for (let i = 0; i < 2; i++) { const b = L[i]; if (!b) { for (let k = 0; k < 6; k++) X[p++] = 0; continue; } const dx = b.x - q.x, dy = b.y - q.y; X[p++] = 1; put(dx, dy, .25); put(b.vx, b.vy, .3); X[p++] = Math.hypot(b.x, b.y) / this.R; }
    X[p++] = 1; X[p++] = L.length / 2; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) X[p++] = this.g ? this.g.feel(q.x, q.y, a * ux - b * uy, a * uy + b * ux, 3, '#BO') : 0; return [ux, uy];
  }
  step() {
    if (this.done) return; const D = SL.SIMS.sumo; this.t++; if (this.t > 80) this.R = Math.max(.6, this.q.ring - (this.t - 80) * .026 * this.q.shrink);
    for (const q of this.p) { q.px = q.x; q.py = q.y; if (q.gone) continue; const [ux, uy] = this.sense(q, SX); let o; if (q.hand) o = q.hand(q, ux, uy); else o = think(D, q, SX); let ax = o[0], ay = o[1]; const L = Math.hypot(ax, ay); if (L > 1) { ax /= L; ay /= L; } const fx = ax * ux - ay * uy, fy = ax * uy + ay * ux; const u = this.g ? this.g.at(q.x, q.y) : '.', ac = u === '*' ? 4.5 : u === '~' ? 5 : 9; q.vx += fx * ac * DT; q.vy += fy * ac * DT; if (q.dash > 0) q.dash--; if (o[2] > .4 && q.dash === 0) { q.dash = this.q.rest; q.vx += fx * 5 * this.q.dash; q.vy += fy * 5 * this.q.dash; q.st.dash++; } const ke = u === '*' ? .935 : u === '~' ? .78 : .86; q.vx *= ke; q.vy *= ke; if (u === '^') { q.vx += fx * 2.2; q.vy += fy * 2.2; } }
    for (let s = 0; s < 2; s++) { for (const q of this.p) if (!q.gone) { q.x += q.vx * DT / 2; q.y += q.vy * DT / 2; if (this.g) this.g.hit(q, .55, .4); } for (let i = 0; i < this.p.length; i++) for (let j = i + 1; j < this.p.length; j++) { const a = this.p[i], b = this.p[j]; if (a.gone || b.gone) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01; if (d < 1.1) { const nx = dx / d, ny = dy / d, rv = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny, o = (1.1 - d) / 2; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; if (rv > 0) { const k = (rv * 1.15 + .4) * this.q.bounce; a.vx -= nx * k; a.vy -= ny * k; b.vx += nx * k; b.vy += ny * k; a.hit = [b.i, this.t]; b.hit = [a.i, this.t]; } } } }
    for (const q of this.p) if (!q.gone && (Math.hypot(q.x, q.y) > this.R + .25 || (this.g && this.g.at(q.x, q.y) === 'O'))) { q.gone = this.t; if (q.hit && this.t - q.hit[1] < 25) this.p[q.hit[0]].st.push++; }
    if (this.p.filter(q => !q.gone).length <= 1 || this.t >= this.T) this.done = true;
  }
  result() { const alive = this.p.filter(q => !q.gone).length, w = this.p.map(q => q.gone ? 0 : 1 / alive); if (!alive) { const m = Math.max(...this.p.map(q => q.gone)); this.p.forEach((q, i) => { w[i] = q.gone === m ? 1 / this.p.filter(z => z.gone === m).length : 0; }); } return { win: w, score: this.p.map((q, i) => w[i] + .25 * (q.gone ? q.gone / this.T : 1) + .15 * q.st.push), stats: this.p.map(q => ({ pushed: q.st.push, dashes: q.st.dash, lasted: (q.gone || this.t) / 10 })) }; }
}
const to = (X, k) => [X[k + 1] * 4, X[k + 2] * 4];
/* scripted wrestlers step around holes and posts */
const mind = f => (q, X) => { const o = f(q, X); if (!(X[20] || X[21] || X[22] || X[23])) return o; let [a, b, d] = o; if ((X[21] > .25 && a < 0) || (X[20] > .25 && a > 0)) { a *= X[X[21] > X[20] ? 21 : 20] > .55 ? -.4 : .1; if (Math.abs(b) < .5) b = X[22] > X[23] ? -.9 : .9; d = 0; } if ((X[22] > .35 && b > 0) || (X[23] > .35 && b < 0)) b *= -.3; return [a, b, d]; };
const SUMOLAY = {
  posts: SL.mkLay('Four posts', 14, 14, ['..............', '..............', '..............', '..............', '....#....#....', '..............', '..............', '..............', '..............', '....#....#....', '..............', '..............', '..............', '..............']),
  donut: SL.mkLay('Donut', 14, 14, ['..............', '..............', '..............', '..............', '..............', '......OO......', '.....OOOO.....', '.....OOOO.....', '......OO......', '..............', '..............', '..............', '..............', '..............']),
  rink: SL.mkLay('Ice rink', 14, 14, ['..............', '..............', '....******....', '...********...', '..**********..', '..**********..', '..****BB****..', '..****BB****..', '..**********..', '..**********..', '...********...', '....******....', '..............', '..............'])
};
SL.SIMS.sumo = { id: 'sumo', name: 'Sumo', LAYS: SUMOLAY, upgrade: w => SL.simUp(w, [20, 12, 3], [24, 12, 3]), IN: 24, HID: 12, OUT: 3, P: 24, K: 4, R: 60, seats: () => 3, opts: {}, RULES: [['ring', 'Size of the ring', 4, 6.8, .2, 6, ''], ['shrink', 'How fast it shrinks', 0, 3, .25, 1, '×'], ['dash', 'Dash power', 0, 2, .1, 1, '×'], ['rest', 'Rest after a dash', 5, 60, 5, 25, ' tenths of a second'], ['bounce', 'How hard they bounce', .3, 2.5, .1, 1, '×']], make: (o, w, s) => new Sumo(o, w, s), botNames: { charger: 'Charger', edge: 'Middle holder', dodger: 'Dodger' }, bots: {
  charger: mind((q, X) => { const [a, b] = to(X, 6), L = Math.hypot(a, b) || 1; return [a / L, b / L, X[0] < .7 && L < 2.5 ? 1 : 0]; }),
  edge: mind((q, X) => { const [a, b] = to(X, 6), L = Math.hypot(a, b) || 1; return X[0] > .35 ? [-1, 0, 0] : [a / L, b / L, L < 1.8 ? 1 : 0]; }),
  dodger: mind((q, X) => { const [a, b] = to(X, 6), L = Math.hypot(a, b) || 1; return X[0] > .6 ? [-1, .3, 0] : L < 2 ? [-a / L * .6 - .3, -b / L + .2, 0] : [-X[0], 0, 0]; }) } };

/* ---------- Signals: one can see the treasure but can't move; the others can move but can't see it ---------- */
const MAXP = 6, GX = new Float64Array(27);
class Signals {
  constructor(o, who, seed) {
    const Q = o.rules || {}, g = this.g = SL.ground('signals', o, 1, -6, -6), TT = g ? g.find('T').slice(0, MAXP) : [], P = this.P = TT.length > 1 ? TT.length : Q.spots ?? 4, SP = g ? g.find('S')[0] : null; this.Y = Q.sounds ?? 4; this.noise = Q.noise ?? 0; this.o = o; const r = this.rand = SL.mulberry(seed), D = SL.SIMS.signals; this.t = 0; this.T = 100; this.done = false; this.lead = Math.floor(seed / P) % 3; this.goal = seed % P; this.said = -1; this.log = []; this.heard = [-1, -1];
    this.pads = TT.length > 1 ? TT : P === 4 ? [[-4, -4], [4, -4], [4, 4], [-4, 4]] : Array.from({ length: P }, (_, i) => { const a = -Math.PI / 2 + i * TAU / P; return [Math.cos(a) * 4.4, Math.sin(a) * 4.4]; }); this.p = who.map((w, i) => Object.assign(seat(D, w, i), { x: i === this.lead ? 0 : (r() - .5) * 2, y: i === this.lead ? -.1 : 2 + (r() - .5), px: 0, py: 0, vx: 0, vy: 0, on: 0 })); if (g) for (const q of this.p) { if (SP) { q.x += SP[0]; q.y += SP[1]; } [q.x, q.y] = g.free(Math.max(-5.5, Math.min(5.5, q.x)), Math.max(-5.5, Math.min(5.5, q.y)), '#'); } for (const q of this.p) { q.px = q.x; q.py = q.y; }
  }
  sense(q, X) { X.fill(0); const L = q.i === this.lead, S = this.noise ? q.ear ?? -1 : this.said; X[0] = L ? 1 : -1; if (L) X[1 + this.goal] = 1; else if (!this.o.mute && S >= 0) X[7 + S] = 1; if (!L && !this.o.mute && this.heard[1] >= 0) X[13 + this.heard[1]] = .5; X[19] = q.x / 5; X[20] = q.y / 5; X[21] = this.t / this.T; X[22] = 1; if (this.g && !L) { X[23] = this.g.feel(q.x, q.y, 1, 0, 3, '#'); X[24] = this.g.feel(q.x, q.y, 0, 1, 3, '#'); X[25] = this.g.feel(q.x, q.y, -1, 0, 3, '#'); X[26] = this.g.feel(q.x, q.y, 0, -1, 3, '#'); } }
  step() {
    if (this.done) return; const D = SL.SIMS.signals, Y = this.Y; this.t++;
    for (const q of this.p) { q.px = q.x; q.py = q.y; if (q.hand || this.t % 5 === 1) { if (this.noise && q.i !== this.lead) q.ear = this.said < 0 ? -1 : this.rand() < this.noise ? Math.floor(this.rand() * Y) : this.said; if (q.hand) { if (q.hand(q, this) === false) continue; } else { this.sense(q, GX); SL.simNet(D, q.who.w, GX, q.mem, q.out); } if (q.i === this.lead) { let b = 0; for (let k = 1; k < Y; k++) if (q.out[2 + k] > q.out[2 + b]) b = k; if (b !== this.said) { this.heard = [b, this.said]; } this.said = b; if (this.log.length < 40) this.log.push(b); } }
      if (q.i === this.lead) continue; let vx = q.out[0], vy = q.out[1]; const L = Math.hypot(vx, vy); if (L > 1) { vx /= L; vy /= L; } const sp = this.g && this.g.at(q.x, q.y) === '~' ? 1.4 : 3; q.x = Math.max(-5.5, Math.min(5.5, q.x + vx * sp * DT)); q.y = Math.max(-5.5, Math.min(5.5, q.y + vy * sp * DT)); if (this.g) this.g.hit(q, .4); const g = this.pads[this.goal]; if (Math.hypot(q.x - g[0], q.y - g[1]) < 1.3) q.on++; }
    if (this.t >= this.T) this.done = true;
  }
  result() { const g = this.pads[this.goal], f = this.p.map(q => q.i === this.lead ? 0 : Math.hypot(q.x - g[0], q.y - g[1]) < 1.3 ? 1 : 0), n = f.reduce((a, b) => a + b, 0), near = this.p.reduce((a, q) => a + (q.i === this.lead ? 0 : Math.max(0, 1 - Math.hypot(q.x - g[0], q.y - g[1]) / 11)), 0) / 2, tm = this.p.reduce((a, q) => a + q.on, 0) / (2 * this.T); return { win: this.p.map(() => n / 2), score: this.p.map(() => n / 2 + .3 * near + .3 * tm), stats: this.p.map(q => ({ both: n === 2 ? 1 : 0 })), word: [this.lead, this.goal, this.log.length ? this.log[this.log.length - 1] : 0] }; }
}
const SIGLAY = {
  rooms: SL.mkLay('Two rooms', 12, 12, ['............', '.T........T.', '............', '............', '####....####', '.....S......', '............', '####....####', '............', '............', '.T........T.', '............']),
  corners: SL.mkLay('Round the corner', 12, 12, ['............', '.T.#....#.T.', '...#....#...', '...#....#...', '............', '.....S......', '............', '............', '...######...', '............', '.....T......', '............'])
};
SL.SIMS.signals = { id: 'signals', name: 'Signals', team: true, even: true, LAYS: SIGLAY, spots: o => { const m = SL.layOf('signals', o), n = m ? (m.t.match(/T/g) || []).length : 0; return n > 1 ? Math.min(6, n) : (o.rules || {}).spots ?? 4; }, IN: 27, HID: 12, OUT: 8, P: 24, K: 12, many: o => 3 * SL.SIMS.signals.spots(o), R: 96, seats: () => 3, opts: {}, RULES: [['spots', 'Places the treasure can be', 2, 6, 1, 4, ''], ['sounds', 'Different sounds they can make', 2, 6, 1, 4, ''], ['noise', 'Chance a listener mishears', 0, .5, .05, 0, '']], make: (o, w, s) => new Signals(o, w, s), bots: {},
  upgrade(w) { // from four spots and four sounds to room for six of each, then feelers for walls
    if (w.length === 23 * 12 + 144 + 12 + 96 + 8) return SL.simUp(w, [23, 12, 8], [27, 12, 8]); const I = 17, H = 12, O = 6, I2 = 23, O2 = 8; if (w.length !== I * H + H * H + H + H * O + O) return null; const v = new Float32Array(I2 * H + H * H + H + H * O2 + O2), to = i => i < 5 ? i : i < 9 ? i + 2 : i < 13 ? i + 4 : i + 6; let p = 0, q = 0;
    for (let j = 0; j < H; j++) { for (let i = 0; i < I; i++) v[q + to(i)] = w[p++]; q += I2; } for (let i = 0; i < H * H + H; i++) v[q++] = w[p++]; for (let k = 0; k < O * H; k++) v[q++] = w[p++]; q += (O2 - O) * H; for (let k = 0; k < O; k++) v[q++] = w[p++]; for (let k = O; k < O2; k++) v[q++] = -1; return SL.simUp(v, [23, 12, 8], [27, 12, 8]);
  } };

/* ---------- Trust: share or keep, over and over, with a memory of who did what ---------- */
const TX = new Float64Array(10);
class Trust {
  constructor(o, who, seed) { this.o = o; this.t = 0; this.done = false; const r = SL.mulberry(seed); const Q = o.rules || {}; this.q = { both: Q.both ?? 3, cheat: Q.cheat ?? 5, none: Q.none ?? 1, sucker: Q.sucker ?? 0 }; this.top = Math.max(1, this.q.both, this.q.cheat, this.q.none, this.q.sucker); this.slip = Q.slip ?? o.slip; this.T = (Q.rounds ?? 24) + Math.floor(r() * 12); this.rand = r; this.real = who.length; const M = SL.layOf('trust', o), all = M ? who.concat(M.ex.map(e => ({ bot: SL.SIMS.trust.bots[e[0]] ? e[0] : 'mirror' }))) : who; this.pos = M ? M.seats.concat(M.ex.map(e => [e[1], e[2]])) : [[7, 3], [2.8, 9.4], [11.2, 9.4]]; const cut = new Set((M ? M.cut : []).map(c => c[0] + ',' + c[1])); this.link = all.map((_, i) => all.map((_, j) => i !== j && !cut.has(i + ',' + j) && !cut.has(j + ',' + i))); this.deg = this.link.map(L => L.filter(Boolean).length); this.ask = null;
    this.p = all.map((w, i) => Object.assign(seat(SL.SIMS.trust, w, i), { pts: 0, mems: all.map(() => new Float64Array(SL.SIMS.trust.HID)), last: all.map(() => 0), gave: 0, n: 0, first: all.map(() => 1) })); this.now = []; this.hist = []; }
  step() {
    if (this.done) return; const D = SL.SIMS.trust, C = []; const me = this.p.find(q => q.hand); if (me && !me.hand.ready) { this.ask = me.i; return; } this.ask = null; // a person takes their time
    for (const q of this.p) { C.push([]); for (const b of this.p) { if (!this.link[q.i][b.i]) { C[q.i].push(0); continue; } const X = TX; X.fill(0); X[0] = q.last[b.i]; X[1] = b.last[q.i]; X[2] = b.n ? 2 * b.gave / b.n - 1 : 0; X[3] = (q.pts - b.pts) / (10 + this.t * 2); X[4] = q.n ? 2 * q.gave / q.n - 1 : 0; X[5] = this.t ? 0 : 1; X[6] = 1; const m = q.mem; let c; if (q.hand) c = q.hand(q, b, this); else if (q.bot) c = q.bot(q, X, b, this); else { q.mem = q.mems[b.i]; SL.simNet(D, q.who.w, X, q.mem, q.out); c = q.out[0] > 0 ? 1 : -1; q.mem = m; } if (this.slip && this.rand() < this.slip) c = -c; C[q.i].push(c); } }
    this.now = C; for (const q of this.p) for (const b of this.p) if (this.link[q.i][b.i]) { const a = C[q.i][b.i], z = C[b.i][q.i]; q.pts += a > 0 ? (z > 0 ? this.q.both : this.q.sucker) : z > 0 ? this.q.cheat : this.q.none; }
    for (const q of this.p) for (const b of this.p) if (this.link[q.i][b.i]) { q.last[b.i] = C[q.i][b.i]; q.n++; if (C[q.i][b.i] > 0) q.gave++; }
    this.hist.push(C); if (me) me.hand.ready = false; if (++this.t >= this.T) this.done = true;
  }
  result() { const P = this.p.slice(0, this.real), top = Math.max(...P.map(q => q.pts)), k = P.filter(q => q.pts === top).length, per = q => q.pts / (this.T * Math.max(1, this.deg[q.i])); return { win: P.map(q => per(q) / this.top), score: P.map(per), stats: P.map(q => ({ shares: q.gave / Math.max(1, q.n), points: per(q), top: q.pts === top ? 1 / k : 0 })) }; }
}
const TRUSTLAY = {
  village: { name: 'Village', w: 14, h: 13, seats: [[7, 2.5], [2.5, 6.5], [11.5, 6.5]], ex: [['mirror', 7, 6.5], ['kind', 4.5, 11], ['greedy', 9.5, 11]], cut: [[0, 4], [0, 5], [1, 5], [2, 4]] },
  chain: { name: 'Chain', w: 14, h: 13, seats: [[2.5, 3], [7, 6.5], [11.5, 10]], ex: [['grudge', 7, 2.5], ['fair', 7, 11]], cut: [[0, 2], [0, 4], [2, 3], [3, 4]] },
  shark: { name: 'Shark tank', w: 14, h: 13, seats: [[7, 3], [2.8, 9.4], [11.2, 9.4]], ex: [['greedy', 2.5, 3.5], ['greedy', 11.5, 3.5], ['greedy', 7, 11]], cut: [[3, 4], [3, 5], [4, 5]] }
};
SL.SIMS.trust = { id: 'trust', name: 'Trust', LAYS: TRUSTLAY, IN: 10, HID: 6, OUT: 1, P: 24, K: 8, R: 60, seats: () => 3, opts: { slip: .04 }, RULES: [['both', 'Points when both share', 0, 8, .5, 3, ''], ['cheat', 'Points for keeping while the other shares', 0, 10, .5, 5, ''], ['none', 'Points when both keep', 0, 6, .5, 1, ''], ['sucker', 'Points for sharing while the other keeps', -3, 4, .5, 0, ''], ['slip', 'Chance a choice slips', 0, .3, .01, .04, ''], ['rounds', 'Deals in a game, at least', 4, 60, 1, 24, '']], make: (o, w, s) => new Trust(o, w, s), botNames: { mirror: 'Copycat', kind: 'Always shares', greedy: 'Always keeps', grudge: 'Holds a grudge', fair: 'Forgiving copycat' }, bots: {
  mirror: (q, X) => X[5] ? 1 : X[1], kind: () => 1, greedy: () => -1, grudge: (q, X, b) => { if (X[1] < 0) q.m[b.i] = 1; return q.m[b.i] ? -1 : 1; }, fair: (q, X, b) => { const k = 'c' + b.i; q.m[k] = X[1] < 0 ? (q.m[k] || 0) + 1 : 0; return q.m[k] >= 2 ? -1 : 1; } } };
})(typeof window !== 'undefined' ? window : globalThis);
