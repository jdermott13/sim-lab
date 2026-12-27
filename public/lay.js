/* Sim Lab: maps for the simulations. A map is a small object { w, h, t, ... } that the level editor makes and a simulation reads.
   SL.Ground answers "what's here", stops things at walls, and gives the brains feelers. SL.simUp grows an older brain for new senses and actions. */
(function (G) {
'use strict';
const SL = G.SL, hyp = (a, b) => Math.sqrt(a * a + b * b);
SL.SIMS = SL.SIMS || {};
/* new senses and actions start with no influence, so an older brain plays as it did (quiet: new actions start switched off) */
SL.simUp = function (w, a, b) {
  const [I, H, O] = a, [I2, H2, O2] = b; if (H !== H2 || w.length !== I * H + H * H + H + O * H + O) return null; const v = new Float32Array(I2 * H + H * H + H + O2 * H + O2); let p = 0, q = 0;
  for (let j = 0; j < H; j++) { for (let i = 0; i < I; i++) v[q + i] = w[p++]; q += I2; } for (let i = 0; i < H * H + H + O * H; i++) v[q++] = w[p++]; q += (O2 - O) * H; for (let k = 0; k < O; k++) v[q++] = w[p++]; for (let k = O; k < O2; k++) v[q++] = b[3] ?? -.5; return v;
};
const SOLID = { '#': 1, B: 1 };
/* timed and moving pieces: g and h are walls that take turns being up; M slides sideways and N up and down, two squares each way */
const MOVES = /[ghMN]/, PER = 60;
SL.Ground = class {
  /* t: one character per square; s: how big a square is; ox, oy: where the map's corner is */
  constructor(m, s, ox, oy) { this.w = m.w; this.h = m.h; this.t = m.t; this.s = s || 1; this.ox = ox || 0; this.oy = oy || 0; this.any = /[^.]/.test(m.t); this.now = 0; this.live = MOVES.test(m.t); this.mv = []; if (this.live) { for (let i = 0; i < m.t.length; i++) if (m.t[i] === 'M' || m.t[i] === 'N') this.mv.push({ k: m.t[i], i: i % m.w, j: Math.floor(i / m.w), x: 0, y: 0, ph: i * 1.7 % 6.28 }); this.tick(0); } }
  /* pace: how many steps a round takes, for simulations with a slower clock */
  tick(t, pace) { if (!this.live) return; const P = pace || PER; this.now = t; this.P = P; this.flip = Math.floor(t / (P / 2)) % 2; for (const b of this.mv) { const d = 2 * Math.sin(t / P * 4.2 + b.ph); b.x = this.ox + (b.i + (b.k === 'M' ? d : 0)) * this.s; b.y = this.oy + (b.j + (b.k === 'N' ? d : 0)) * this.s; b.x = Math.max(this.ox, Math.min(this.ox + (this.w - 1) * this.s, b.x)); b.y = Math.max(this.oy, Math.min(this.oy + (this.h - 1) * this.s, b.y)); } }
  kind(k) { return k === 'g' ? (this.flip ? '.' : '#') : k === 'h' ? (this.flip ? '#' : '.') : k === 'M' || k === 'N' ? '.' : k; }
  at(x, y) { const i = Math.floor((x - this.ox) / this.s), j = Math.floor((y - this.oy) / this.s); if (i < 0 || j < 0 || i >= this.w || j >= this.h) return '.'; const k = this.t[j * this.w + i]; if (!this.live) return k; for (const b of this.mv) if (x >= b.x && y >= b.y && x < b.x + this.s && y < b.y + this.s) return '#'; return this.kind(k); }
  /* push a round thing out of walls; its speed along the wall stays. Returns the kind of wall it met */
  hit(q, r, back, solid) {
    const s = this.s, S = solid || SOLID; let met = ''; const i0 = Math.floor((q.x - r - this.ox) / s), i1 = Math.floor((q.x + r - this.ox) / s), j0 = Math.floor((q.y - r - this.oy) / s), j1 = Math.floor((q.y + r - this.oy) / s);
    for (let j = Math.max(0, j0); j <= Math.min(this.h - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(this.w - 1, i1); i++) { let k = this.t[j * this.w + i]; if (this.live) k = this.kind(k); if (S[k] && this.push(q, r, back, this.ox + i * s, this.oy + j * s, k)) met = k; }
    if (this.live) for (const b of this.mv) if (this.push(q, r, back, b.x, b.y, '#')) met = '#'; return met;
  }
  push(q, r, back, x0, y0, k) {
    const s = this.s, cx = Math.max(x0, Math.min(x0 + s, q.x)), cy = Math.max(y0, Math.min(y0 + s, q.y)); let nx = q.x - cx, ny = q.y - cy, d = hyp(nx, ny), o; if (d >= r) return false; if (d < 1e-6) { const L = q.x - x0, R = x0 + s - q.x, U = q.y - y0, D = y0 + s - q.y, m = Math.min(L, R, U, D); nx = m === L ? -1 : m === R ? 1 : 0; ny = nx ? 0 : m === U ? -1 : 1; o = m + r; } else { nx /= d; ny /= d; o = r - d; }
    q.x += nx * o; q.y += ny * o; const b = k === 'B' ? 1.6 : back || 0, vn = (q.vx || 0) * nx + (q.vy || 0) * ny; if (vn < 0) { q.vx -= nx * vn * (1 + b); q.vy -= ny * vn * (1 + b); } if (k === 'B') { q.vx += nx * 2.5; q.vy += ny * 2.5; } return true;
  }
  /* how close something is that way: 0 nothing within reach, 1 touching */
  feel(x, y, dx, dy, max, kinds) { const n = Math.ceil(max / (this.s * .5)); for (let k = 1; k <= n; k++) { const d = k * max / n; if (kinds.includes(this.at(x + dx * d, y + dy * d))) return 1 - (d - max / n) / max; } return 0; }
  /* the nearest open spot to a point. Places where something moves count as taken */
  free(x, y, bad) { const no = (a, b) => { const i = Math.floor((a - this.ox) / this.s), j = Math.floor((b - this.oy) / this.s), k = i < 0 || j < 0 || i >= this.w || j >= this.h ? '.' : this.t[j * this.w + i]; return bad.includes(k) || (bad.includes('#') && MOVES.test(k)); }; if (!no(x, y)) return [x, y]; for (let r = .5; r < 30; r += .5) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (X > this.ox + .3 && Y > this.oy + .3 && X < this.ox + this.w * this.s - .3 && Y < this.oy + this.h * this.s - .3 && !no(X, Y)) return [X, Y]; } return [x, y]; }
  find(k) { const L = []; for (let i = 0; i < this.t.length; i++) if (this.t[i] === k) L.push([this.ox + (i % this.w + .5) * this.s, this.oy + (Math.floor(i / this.w) + .5) * this.s]); return L; }
};
/* the map a game should use: one the person made, a ready-made one, or none */
SL.layOf = (id, o) => o.map === 'mine' && o.lay ? o.lay : ((id === 'wild' ? SL.ECO : SL.SIMS[id]).LAYS || {})[o.map] || null;
const L = (name, w, h, a, x) => Object.assign({ name, w, h, t: a.join('') }, x); SL.mkLay = L;
SL.ground = (id, o, s, ox, oy) => { const m = SL.layOf(id, o); if (!m || !m.t) return null; const g = new SL.Ground(m, s, ox, oy); return g.any ? g : null; };
/* how big the world is: the map says, or the simulation's own size */
SL.sizeOf = (id, o, w, h) => { const m = SL.layOf(id, o); return m && m.w && m.t ? [m.w, m.h] : [w, h]; };
})(typeof window !== 'undefined' ? window : globalThis);
