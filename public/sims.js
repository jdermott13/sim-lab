/* Sim Lab: simulations. Worlds with their own rules, senses and small brains, where the same three AIs learn by the same trial and error.
   A simulation is described in SL.SIMS[id]: how to set up a game, what its players sense and do, and scripted opponents that never change.
   SL.SimTrainer evolves the brains. Everything here runs on the background thread as well as on the page. */
(function (G) {
'use strict';
const SL = G.SL; SL.SIMS = SL.SIMS || {};
/* a small brain with memory: senses → hidden layer (which also sees its own last state) → actions */
SL.simSize = d => d.IN * d.HID + d.HID * d.HID + d.HID + d.HID * d.OUT + d.OUT + (d.tail ? SL.simSize(d.tail) : 0); // tail: a second small brain behind the first, for a second kind of body
const HB = new Float64Array(64), NZ = new Int32Array(256);
SL.simNet = function (d, w, x, mem, out) {
  const I = d.IN, H = d.HID, O = d.OUT, h = HB, nz = NZ; let p = 0, m = 0; for (let i = 0; i < I; i++) if (x[i] !== 0) nz[m++] = i; // most senses are silent most of the time, and nothing times anything is nothing
  for (let j = 0; j < H; j++) { let s = 0; for (let k = 0; k < m; k++) { const i = nz[k]; s += w[p + i] * x[i]; } p += I; h[j] = s; }
  for (let j = 0; j < H; j++) { let s = 0; for (let k = 0; k < H; k++) s += w[p++] * mem[k]; h[j] += s; }
  for (let j = 0; j < H; j++) h[j] = Math.tanh(h[j] + w[p++]);
  for (let j = 0; j < H; j++) mem[j] = h[j];
  for (let k = 0; k < O; k++) { let s = 0; for (let j = 0; j < H; j++) s += w[p++] * h[j]; out[k] = s; }
  for (let k = 0; k < O; k++) out[k] = Math.tanh(out[k] + w[p++]);
};
SL.simOpts = (id, o) => Object.assign({}, SL.SIMS[id].opts, o || {});
/* who the scripted players are. Newer ones stay out of a simulation that was trained before they existed, so its rating keeps meaning the same */
SL.botsOf = (id, o) => { const d = SL.SIMS[id], B = Object.keys(d.bots || {}); return d.first && o && o.foes === 'old' ? B.filter(b => d.first.includes(b)) : B; };
/* one whole game. who: per seat { w } (a brain), { bot } (a scripted player) */
SL.simPlay = (id, opts, who, seed) => { const g = SL.SIMS[id].make(opts, who, seed); while (!g.done) g.step(); return g.result(); };

/* how they learn, for games with opponents:
   - every generation, all 24 variations of an AI face the same opponents on the same starts: the other AIs' best brains, their older
     selves (so nobody forgets how to beat last week's plan), and scripted players
   - a new best has to win a fresh exam against the best so far
   - the rating is measured against scripted players only. They never change, so it can't be fooled by everyone improving at once */
const seeded = a => { const f = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; return f; };
SL.SIMRULES = { wild: [['food', 'Food', .4, 3, .1, 1.6, '×'], ['mut', 'How different the young are', .2, 3, .1, 1, '×'], ['meat', 'What a catch is worth', .3, 2.5, .1, 1, '×'], ['tire', 'What moving costs', .3, 2.5, .1, 1, '×'], ['life', 'How long they live', .3, 3, .1, 1, '×']] };
SL.SimTrainer = class {
  constructor(id, crew, o) {
    o = o || {}; const d = this.d = SL.SIMS[id]; this.id = this.simId = id; this.crew = crew; this.opts = SL.simOpts(id, o.opts); this.rng = seeded(o.seed || (Date.now() & 0x7fffffff)); this.par = o.par || null;
    this.P = d.P || 24; this.K = d.many ? d.many(this.opts) : d.K || 3; this.N = SL.simSize(d); this.gen = o.gens || 0; this.rates = (o.rates || []).slice(); this.log = []; this.old = [0, 1, 2].map(s => ((o.old || [])[s] || []).map(w => this.fit1(w)).filter(Boolean));
    this.bots = SL.botsOf(id, this.opts); const F = SL.SIMS[id].first; this.easy = F && F.length < this.bots.length ? F : null; // most practice games are against the simpler scripted players; the tests use them all
    this.pops = [0, 1, 2].map(s => {
      const t = crew[s].traits, sig = .08 + .22 * t.curiosity, b = o.brains && o.brains[s] ? this.fit1(o.brains[s]) : null;
      return { sig0: sig, sig, stall: 0, best: b, M: Array.from({ length: this.P }, (_, i) => b && i < this.P * .75 ? (i ? this.mut(b, sig) : Float32Array.from(b)) : this.fresh()) };
    });
    this.now = null; if (this.pops.some(p => p.best)) this.rate();
  }
  fit1(w) { return w.length === this.N ? Float32Array.from(w) : this.d.upgrade ? this.d.upgrade(w) : null; }
  g() { let u = 0; while (!u) u = this.rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * this.rng()); }
  fresh() { const w = new Float32Array(this.N); for (let i = 0; i < this.N; i++) w[i] = this.g() * .5; return w; }
  mut(w, sig) { const c = Float32Array.from(w), rate = this.rng() < .5 ? .08 : .25; for (let i = 0; i < this.N; i++) if (this.rng() < rate) c[i] += this.g() * sig; return c; }
  mix(a, b) { const c = Float32Array.from(a), H = this.d.HID, I = this.d.IN; for (let j = 0; j < H; j++) if (this.rng() < .5) for (let i = 0; i < I; i++) c[j * I + i] = b[j * I + i]; return c; }
  seed() { return (this.rng() * 1e9) | 0; }
  playGame(g) { return SL.simPlay(this.id, this.opts, g.who, g.sd); }
  /* many games at once, on other cores when there are any */
  games(L) { const R = this.par && this.par.games && this.par.games(this, L); return R || L.map(g => this.playGame(g)); }
  /* who sits where: AI s with brain w, against company (one entry per other seat). Seats rotate so no corner is an advantage */
  seat(s, w, co, r) { const n = this.d.seats(this.opts), who = new Array(n), at = r % n; let k = 0; for (let i = 0; i < n; i++) who[i] = i === at ? { w, ai: s } : co[k].self ? { w, ai: co[k++].ai } : co[k++]; return { who, at }; }
  company(s) {
    const n = this.d.seats(this.opts) - 1, o = [0, 1, 2].filter(q => q !== s && this.pops[q].best), L = [];
    if (this.d.team && this.rng() < .5) return [0, 1, 2].filter(q => q !== s).slice(0, n).map(q => ({ self: 1, ai: q })); // practice with copies of itself: speaking and listening have to grow together
    if (this.d.team) return [0, 1, 2].filter(q => q !== s).slice(0, n).map(q => ({ w: this.pops[q].best || this.pops[q].M[0], ai: q }));
    for (let i = 0; i < n; i++) { const r = this.rng(), H = this.old.flatMap((h, q) => h.map(w => ({ w, ai: q }))); L.push(o.length && r < .45 ? (q => ({ w: this.pops[q].best, ai: q }))(o[Math.floor(this.rng() * o.length)]) : H.length && r < .65 ? H[Math.floor(this.rng() * H.length)] : this.bots.length ? { bot: (B => B[Math.floor(this.rng() * B.length)])(this.easy && this.rng() < .65 ? this.easy : this.bots) } : { w: this.pops[(s + 1 + i) % 3].M[0], ai: (s + 1 + i) % 3 }); }
    return L;
  }
  step() { // one generation
    const P = this.P, K = this.K, L = [], idx = [];
    for (let s = 0; s < 3; s++) { const b0 = this.seed() % 1e7 * K, T = Array.from({ length: K }, (_, i) => ({ co: this.company(s), sd: this.d.even ? b0 + i : this.seed(), r: this.d.even ? 0 : Math.floor(this.rng() * 6) })); this.pops[s].M.forEach((w, k) => T.forEach(t => { const q = this.seat(s, w, t.co, t.r); L.push({ who: q.who, sd: t.sd }); idx.push([s, k, q.at]); })); }
    const R = this.games(L), F = [0, 1, 2].map(() => new Float64Array(P)); this.style = this.style || [null, null, null];
    R.forEach((r, i) => { const [s, k, at] = idx[i]; F[s][k] += r.score[at] / K; });
    for (let s = 0; s < 3; s++) {
      const pop = this.pops[s], ord = Array.from(F[s], (_, i) => i).sort((a, b) => F[s][b] - F[s][a]), tr = this.crew[s].traits; pop.fit = F[s][ord[0]];
      const top = pop.M[ord[0]]; let up = false;
      if (!pop.best) { pop.best = Float32Array.from(top); up = true; } else if (this.exam(s, top, pop.best)) { pop.best = Float32Array.from(top); up = true; }
      if (up) { pop.stall = 0; pop.sig = pop.sig0; pop.at = this.gen + 1; } else if (++pop.stall > 6 + 20 * tr.patience) { pop.stall = 0; pop.sig = pop.sig > pop.sig0 * 1.5 ? pop.sig0 * .5 : pop.sig * 1.6; } // stuck: bigger steps for a while, then finer ones
      const E = ord.slice(0, Math.ceil(P / 4)).map(k => pop.M[k]), next = [Float32Array.from(pop.best), Float32Array.from(top)], pick = () => E[Math.floor(this.rng() * this.rng() * E.length)];
      if (this.d.team) for (const q of [0, 1, 2]) if (q !== s && this.pops[q].best) next.push(this.mut(this.pops[q].best, pop.sig * .4)); // the families mix, so one language can spread
      while (next.length < P) { const r = this.rng(); next.push(r < .06 * (1 + tr.curiosity) && this.gen < 60 ? this.fresh() : r < .3 ? this.mut(this.mix(pick(), pick()), pop.sig * .6) : r < .5 ? this.mut(pop.best, pop.sig) : this.mut(pick(), pop.sig)); }
      pop.M = next; pop.up = up;
    }
    this.gen++;
    if (this.gen % 15 === 0) for (let s = 0; s < 3; s++) { const h = this.old[s]; h.push(Float32Array.from(this.pops[s].best)); if (h.length > 6) h.splice(1 + Math.floor(this.rng() * (h.length - 2)), 1); }
    if (this.gen % 10 === 0 || !this.now) this.rate();
  }
  exam(s, a, b) {
    let d = 0, dd = 0, n = 0; if (a.every((v, i) => v === b[i])) return false;
    for (const N of [12, 36]) {
      const L = [], b0 = this.seed() % 1e7 * this.K; for (let i = 0; i < N; i++) { const co = this.company(s), sd = this.d.even ? b0 + i : this.seed(), r = this.d.even ? 0 : i; for (const w of [a, b]) { const q = this.seat(s, w, co, r); L.push({ who: q.who, sd, at: q.at }); } }
      const R = this.games(L); for (let i = 0; i < N; i++) { const x = R[2 * i].score[L[2 * i].at] - R[2 * i + 1].score[L[2 * i + 1].at]; d += x; dd += x * x; n++; }
      if (d <= (N === 12 ? 0 : 1.3 * Math.sqrt(Math.max(0, dd - d * d / n)))) return false;
    }
    return true;
  }
  /* the steady rating: the same games every time */
  rate() {
    const n = this.d.seats(this.opts), L = [], N = this.d.R || 48; const B = this.bots;
    for (let s = 0; s < 3; s++) for (let i = 0; i < N; i++) { const co = this.d.team ? [1, 2].map(q => ({ w: this.pops[q].best || this.pops[q].M[0], ai: q })) : Array.from({ length: n - 1 }, (_, k) => ({ bot: B[(i + k * (1 + Math.floor(i / B.length))) % B.length] })); if (this.d.team && s) break; const q = this.seat(s, this.pops[s].best || this.pops[s].M[0], co, i); L.push({ who: q.who, sd: this.d.even ? i : 777001 + i * 7919, at: q.at, s }); }
    const R = this.games(L), v = [0, 0, 0], st = [{}, {}, {}], c = [0, 0, 0];
    R.forEach((r, i) => { const g = L[i]; (this.d.team ? [0, 1, 2] : [g.s]).forEach(s => { const at = this.d.team ? g.who.findIndex(q => q.ai === s) : g.at; v[s] += r.win[at]; c[s]++; const x = r.stats && r.stats[at]; if (x) for (const k in x) st[s][k] = (st[s][k] || 0) + x[k]; }); });
    this.now = v.map((x, s) => +(x / c[s]).toFixed(3)); this.stats = st.map((x, s) => Object.fromEntries(Object.entries(x).map(([k, y]) => [k, +(y / c[s]).toFixed(3)])));
    // and against each other: a small league, for bragging rights
    if (!this.d.team) { const LG = []; for (let i = 0; i < 24; i++) LG.push({ who: Array.from({ length: n }, (_, k) => { const s = (i + k * (1 + (i >> 1) % 2)) % 3; return { w: this.pops[s].best || this.pops[s].M[0], ai: s }; }), sd: 555001 + i * 104729 }); const w = [0, 0, 0], m = [0, 0, 0]; this.games(LG).forEach((r, i) => LG[i].who.forEach((q, k) => { w[q.ai] += r.win[k]; m[q.ai]++; })); this.league = w.map((x, s) => +(x / m[s]).toFixed(3)); }
    const e = { g: this.gen, v: this.now.slice() }; if (this.rates.length && this.rates[this.rates.length - 1].g === e.g) this.rates.pop(); this.rates.push(e);
    while (this.rates.length > 160) this.rates.splice(1 + 2 * Math.floor(Math.random() * 60), 1);
  }
};
})(typeof window !== 'undefined' ? window : globalThis);
