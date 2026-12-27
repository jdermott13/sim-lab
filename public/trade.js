/* Sim Lab: Merchants. The three walk from town to town with a cart: buy where it's cheap, sell where it's dear, and mind the bandits.
   A map is 10 × 12 squares: '.' grass, '=' road, 'f' forest, 'm' hills, 'w' water, 'x' a bandit camp, and B, C, T, S a town that makes bread, cloth, tools or spice. */
(function (G) {
'use strict';
const SL = G.SL, DT = .2, W = 10, H = 12, CS = 2, IN = 17, hyp = (a, b) => Math.sqrt(a * a + b * b), cl = (v, a, b) => v < a ? a : v > b ? b : v;
const GOODS = ['Bread', 'Cloth', 'Tools', 'Spice'], BASE = [4, 7, 11, 16], MAKE = 'BCTS', COST = { '.': 2, '=': 1, f: 3, m: 5, x: 2.4, B: 1, C: 1, T: 1, S: 1 }, NAMES = ['Oakham', 'Millbrook', 'Redford', 'Stonewell', 'Ashby', 'Fairport', 'Thornley'];
SL.GOODS = GOODS; const TR = SL.TRADE = { W, H, CS, BASE, MAKE, NAMES, N: 20, MAXT: 7 };
const lay = (name, L) => ({ name, w: W, h: H, t: L.join('') });
const LAYS = {
  valley: lay('Valley', ['..mm..f...', '.B====f.C.', '.=..=.ff=.', '.=..=...=.', 'f=ff=====.', 'x=f.=...=.', '.=..=.m.=.', '.T===.m.=.', 'f...=.mm=.', '....====S.', '.ww..=....', '.www.B....']),
  river: lay('The bridge', ['.B...==C..', '.=====....', '.=...=.f..', '.=...=.ff.', '.S...=..f.', 'wwwww=wwww', 'wwwww=wwww', '..x..=..T.', '..f..====.', 'ff...=..=.', '.C====..=.', '........B.']),
  pass: lay('Bandit pass', ['.C======B.', '.=......=.', '.=.mmm..=.', '.=mmxmm.=.', '.=m.=.m.=.', '.T==x===S.', '.=m.=.m.=.', '.=mm=mm.=.', '.=.m=m..=.', '.=..=...=.', '.B======C.', '..........']),
  coast: lay('Coast road', ['wwwwwwwwww', 'wS==..==Tw', 'w.w=..=w.w', 'www=..=www', 'ww.====.ww', 'w..=ff=..w', 'w.C=ff=B.w', 'w..=xx=..w', 'ww.====.ww', 'www.==.www', 'wwwC==Bwww', 'wwwwwwwwww'])
};
/* the quickest way between every two towns */
const RT = new Map();
TR.routes = function (m) {
  if (RT.has(m.t)) return RT.get(m.t); const t = m.t, N = W * H, T = []; for (let i = 0; i < N; i++) if (MAKE.includes(t[i])) T.push(i);
  const R = T.map(a => { const D = new Float64Array(N).fill(Infinity), from = new Int16Array(N).fill(-1), done = new Uint8Array(N); D[a] = 0; for (;;) { let b = -1, bd = Infinity; for (let i = 0; i < N; i++) if (!done[i] && D[i] < bd) { bd = D[i]; b = i; } if (b < 0) break; done[b] = 1; const x = b % W, y = Math.floor(b / W); for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = y + dy; if (!(dx || dy) || X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X, c = COST[t[j]]; if (!c) continue; if (dx && dy && (t[y * W + X] === 'w' || t[Y * W + x] === 'w')) continue; const v = bd + (c + COST[t[b]]) / 2 * hyp(dx, dy) * CS; if (v < D[j] - 1e-9) { D[j] = v; from[j] = b; } } }
    return T.map(e => { if (!isFinite(D[e])) return null; const P = []; for (let i = e; i >= 0; i = from[i]) P.unshift(i); const near = new Set(); for (const i of P) for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = i % W + dx, Y = Math.floor(i / W) + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && t[Y * W + X] === 'x' && !near.has(Y * W + X)) near.add(Y * W + X); } return { p: P, cost: D[e], camps: [...near] }; }); });
  const o = { T, R }; if (RT.size > 30) RT.clear(); RT.set(m.t, o); return o;
};
const mid = i => [(i % W + .5) * CS, (Math.floor(i / W) + .5) * CS], X = new Float64Array(IN), O = new Float64Array(3), NIL = new Float64Array(16);
class Trade {
  constructor(o, who, seed) {
    const Q = o.rules || {}; this.o = o; this.q = { time: Q.time ?? 150, gold: Q.gold ?? 40, cart: Q.cart ?? 10, risk: Q.risk ?? .4, swing: Q.swing ?? 1, speed: Q.speed ?? 1, guard: Q.guard ?? 6 }; let m = SL.layOf('market', o) || LAYS.valley; let r = TR.routes(m); if (r.T.length < 2 || !r.R.some((L, i) => L.some((z, j) => z && i !== j))) { m = LAYS.valley; r = TR.routes(m); } this.m = m; this.R = r.R; const rnd = this.r = SL.mulberry(seed); this.t = 0; this.T = Math.round(this.q.time / DT); this.done = false; this.ev = []; this.ask = -1;
    this.towns = r.T.map((i, k) => { const [x, y] = mid(i), g = MAKE.indexOf(m.t[i]); return { i: k, x, y, makes: g, name: NAMES[k % NAMES.length], st: GOODS.map((_, j) => TR.N * (j === g ? 1.7 + rnd() * .5 : .25 + rnd() * .4)), up: GOODS.map((_, j) => j === g ? 2 : .3 + rnd() * .35), ev: null }; });
    const open = this.towns.map((_, i) => i).filter(i => this.R[i].some((z, j) => z && j !== i)), S = open.slice(); for (let i = S.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [S[i], S[j]] = [S[j], S[i]]; }
    this.p = who.map((w, i) => { const D = SL.SIMS.market, at = S[i % S.length], T = this.towns[at]; return { i, who: w, bot: w.bot ? D.bots[w.bot] : null, m: {}, gold: this.q.gold, at, to: -1, x: T.x, y: T.y, px: T.x, py: T.y, face: Math.PI / 2, good: -1, n: 0, paid: 0, wait: 3 + i, path: null, k: 0, f: 0, guard: false, seen: this.towns.map(z => ({ p: z.st.map((s, g) => this.price(z, g)), t: 0 })), trips: 0, best: 0, robbed: 0, far: 0, idle: 0, guards: 0 }; });
  }
  price(T, g, more) { return BASE[g] * cl(Math.pow(2, (1 - (T.st[g] + (more || 0)) / TR.N) * 1.3), .35, 2.8); }
  look(q) { const T = this.towns[q.at], s = q.seen[q.at]; for (let g = 0; g < 4; g++) s.p[g] = this.price(T, g); s.t = this.t; }
  /* what it would cost to fill the cart here, and what that should fetch there, going by the last prices seen */
  plan(q, to, g) { const T = this.towns[q.at]; let n = 0, c = 0, e = 0; const there = q.seen[to].p[g], L0 = 1 - Math.log2(cl(there / BASE[g], .35, 2.8)) / 1.3; while (n < this.q.cart && T.st[g] - n >= 1) { const p = this.price(T, g, -n) * 1.04; if (c + p > q.gold) break; c += p; e += BASE[g] * cl(Math.pow(2, (1 - L0 - n / TR.N) * 1.3), .35, 2.8) * .96; n++; } return { n, c, e }; }
  options(q) { const L = []; for (let to = 0; to < this.towns.length; to++) { const R = this.R[q.at][to]; if (to === q.at || !R) continue; for (let g = -1; g < 4; g++) { if (g >= 0 && this.towns[q.at].st[g] < 1) continue; L.push([to, g]); } } return L; }
  sense(q, to, g, X) {
    const R = this.R[q.at][to], tm = R.cost / (3.2 * this.q.speed), s = q.seen[to], k = g < 0 ? null : this.plan(q, to, g), b = g < 0 ? 1 : BASE[g], here = g < 0 ? 0 : this.price(this.towns[q.at], g) / b, there = g < 0 ? 0 : s.p[g] / b; let ch = -9; for (let j = 0; j < 4; j++) ch = Math.max(ch, 1 - s.p[j] / BASE[j]); let go = 0, by = 0; for (const z of this.p) if (z !== q) { if (z.to === to) go++; if (z.at === q.at && z.to < 0) by++; }
    X[0] = tm / 15; X[1] = here / 2; X[2] = there / 2; X[3] = g < 0 ? 0 : (there - here) / 2; X[4] = k ? k.n / this.q.cart : 0; X[5] = k ? Math.tanh((k.e - k.c) / 80) : 0; X[6] = k ? Math.tanh((k.e - k.c) / (tm + 1.5) / 8) : 0; X[7] = Math.min(1, (this.t - s.t) * DT / 60); X[8] = R.camps.length / 2; X[9] = go / 2; X[10] = Math.tanh(q.gold / 200); const left = (this.T - this.t) * DT - tm; X[11] = left < 0 ? -1 : Math.min(1, left / 60); X[12] = g < 0 ? 1 : 0; X[13] = ch; X[14] = by / 2; X[15] = 1; X[16] = this.q.risk; return X;
  }
  choose(q) {
    if (q.hand) return q.hand(q, this); const L = this.options(q); if (!L.length) return null; let b = null, bv = -1e9; for (const [to, g] of L) { this.sense(q, to, g, X); let v; if (q.bot) v = q.bot(q, X, to, g, this); else { NIL.fill(0); SL.simNet(SL.SIMS.market, q.who.w, X, NIL, O); v = O; } if (v[0] > bv) { bv = v[0]; b = { to, good: g, much: v[1] ?? 1, guard: v[2] > 0 && X[8] > 0 }; } } return b;
  }
  step() {
    if (this.done) return; this.t++; const q0 = this.q, N = TR.N; this.ask = -1;
    for (const T of this.towns) { if (T.ev && T.ev.end <= this.t) { T.up[T.ev.g] = T.ev.was; T.ev = null; } for (let g = 0; g < 4; g++) T.st[g] += (T.up[g] * N - T.st[g]) * .009; }
    if (this.r() < .007 * q0.swing) { const T = this.towns[Math.floor(this.r() * this.towns.length)], g = Math.floor(this.r() * 4); if (!T.ev && g !== T.makes) { T.ev = { g, was: T.up[g], end: this.t + 180 }; T.up[g] = -.25; T.st[g] *= .3; this.ev.push([this.t, 'want', T.i, g]); } }
    for (const q of this.p) {
      q.px = q.x; q.py = q.y;
      if (q.to < 0) { if (q.wait > 0) { q.wait--; continue; } this.look(q); const c = this.choose(q); if (!c) { if (q.hand) { this.ask = q.i; } continue; } if (!this.R[q.at][c.to] || c.to === q.at) continue;
        const T = this.towns[q.at]; q.good = -1; q.n = 0; q.paid = 0; if (c.good >= 0) { const w = Math.round(q0.cart * cl(.5 + .5 * c.much, .1, 1)); while (q.n < w && T.st[c.good] >= 1) { const p = this.price(T, c.good) * 1.04; if (p > q.gold) break; q.gold -= p; q.paid += p; T.st[c.good]--; q.n++; } if (q.n) q.good = c.good; }
        q.guard = !!c.guard && q.gold >= q0.guard && this.R[q.at][c.to].camps.length > 0; if (q.guard) { q.gold -= q0.guard; q.guards++; } q.to = c.to; q.path = this.R[q.at][c.to]; q.k = 0; q.f = 0; q.met = {}; this.ev.push([this.t, 'go', q.i, q.at, q.to, q.good, q.n]); if (q.good < 0) q.idle++; }
      // along the road: a square's going sets the pace
      let mv = 3.2 * q0.speed * DT; const P = q.path.p; while (mv > 0 && q.k < P.length - 1) { const a = mid(P[q.k]), b = mid(P[q.k + 1]), d = hyp(b[0] - a[0], b[1] - a[1]), c = (COST[this.m.t[P[q.k]]] + COST[this.m.t[P[q.k + 1]]]) / 2 * d, r = (1 - q.f) * c; if (mv >= r) { mv -= r; q.k++; q.f = 0; } else { q.f += mv / c; mv = 0; } } const a = mid(P[q.k]), b = mid(P[Math.min(P.length - 1, q.k + 1)]); q.x = a[0] + (b[0] - a[0]) * q.f; q.y = a[1] + (b[1] - a[1]) * q.f; q.far += hyp(q.x - q.px, q.y - q.py); if (q.x !== q.px || q.y !== q.py) q.face = Math.atan2(q.y - q.py, q.x - q.px);
      for (const i of q.path.camps) if (!q.met[i]) { const c = mid(i); if (hyp(c[0] - q.x, c[1] - q.y) < 2.1) { q.met[i] = 1; if (q.guard) { if (this.r() < q0.risk) this.ev.push([this.t, 'safe', q.i]); } else if (this.r() < q0.risk && (q.n > 1 || q.gold > 8)) { const lost = Math.ceil(q.n / 2), g = Math.floor(q.gold * .25); q.n -= lost; q.gold -= g; q.robbed++; q.hit = this.t; this.ev.push([this.t, 'rob', q.i, lost, q.good, g]); if (!q.n) q.good = -1; } } }
      if (q.k >= P.length - 1) { q.at = q.to; q.to = -1; q.wait = 4; const T = this.towns[q.at]; q.x = T.x; q.y = T.y; if (q.n) { let sum = 0; const g = q.good, n = q.n; while (q.n > 0) { sum += this.price(T, g) * .96; T.st[g]++; q.n--; } q.gold += sum; q.trips++; q.best = Math.max(q.best, sum - q.paid); q.sold = [this.t, sum - q.paid]; this.ev.push([this.t, 'sell', q.i, q.at, g, n, Math.round(sum), Math.round(sum - q.paid)]); } q.good = -1; this.look(q); }
    }
    if (this.t >= this.T) this.done = true;
  }
  worth(q) { return q.gold + (q.n ? q.paid * q.n / Math.max(1, q.n) * .5 : 0); }
  result() { const v = this.p.map(q => this.worth(q)), top = Math.max(...v), n = v.filter(x => x === top).length; return { win: v.map(x => x === top ? 1 / n : 0), score: v.map(x => x / (this.q.time * 3) + (x === top ? .15 / n : 0)), stats: this.p.map((q, i) => ({ cash: v[i], trips: q.trips, best: q.best, robbed: q.robbed, guards: q.guards, idle: q.idle, far: q.far })) }; }
}
SL.SIMS.market = { id: 'market', name: 'Merchants', V: 2, IN, HID: 8, OUT: 3, P: 24, K: 4, R: 48, seats: () => 3, opts: { map: 'valley' }, LAYS, RULES: [['time', 'Seconds in a game', 60, 400, 10, 150, ''], ['gold', 'Gold to start with', 10, 200, 5, 40, ''], ['cart', 'Size of the cart', 3, 30, 1, 10, ''], ['speed', 'How fast they travel', .5, 2, .1, 1, '×'], ['risk', 'Chance bandits strike', 0, 1, .05, .4, ''], ['guard', 'Price of a guard', 0, 30, 1, 6, ''], ['swing', 'How often a town runs short', 0, 5, .5, 1, '×']], make: (o, w, s) => new Trade(o, w, s), upgrade: () => null,
  botNames: { wander: 'Wanderer', bigdeal: 'Big dealer', quick: 'Quick trader' }, bots: {
    wander: (q, X, to, g, G) => [(X[5] > 0 ? 1 : X[12] ? .2 : -1) + G.r() * .5, 1, 0],
    bigdeal: (q, X) => [X[12] ? X[13] * .1 : X[5], 1, X[4] > .5 ? 1 : 0],
    quick: (q, X) => [(X[12] ? X[13] * .08 / (1 + X[0]) : X[6]) - (X[11] < 0 ? 2 : 0), 1, X[4] > .4 && X[10] > .3 ? 1 : 0] } };
})(typeof window !== 'undefined' ? window : globalThis);
