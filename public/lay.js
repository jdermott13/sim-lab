/* Sim Lab: maps for the simulations. A map is a small object { w, h, t, ... } that the level editor makes and a simulation reads.
   SL.Ground answers "what's here", stops things at walls, and gives the brains feelers. SL.simUp grows an older brain for new senses and actions. */
(function (G) {
'use strict';
const SL = G.SL, hyp = (a, b) => Math.sqrt(a * a + b * b);
SL.SIMS = SL.SIMS || {};
/* new senses and actions start with no influence, so an older brain plays as it did (quiet: new actions start switched off) */
SL.simUp = function (w, a, b) {
  const [I, H, O] = a, [I2, H2, O2] = b; if (H !== H2 || w.length !== I * H + H * H + H + O * H + O) return null; const v = new Float32Array(I2 * H + H * H + H + O2 * H + O2); let p = 0, q = 0;
  for (let j = 0; j < H; j++) { for (let i = 0; i < I; i++) v[q + i] = w[p++]; q += I2; } for (let i = 0; i < H * H + H + O * H; i++) v[q++] = w[p++]; q += (O2 - O) * H; for (let k = 0; k < O; k++) v[q++] = w[p++]; for (let k = O; k < O2; k++) v[q++] = -.5; return v;
};
const SOLID = { '#': 1, B: 1 };
SL.Ground = class {
  /* t: one character per square; s: how big a square is; ox, oy: where the map's corner is */
  constructor(m, s, ox, oy) { this.w = m.w; this.h = m.h; this.t = m.t; this.s = s || 1; this.ox = ox || 0; this.oy = oy || 0; this.any = /[^.]/.test(m.t); }
  at(x, y) { const i = Math.floor((x - this.ox) / this.s), j = Math.floor((y - this.oy) / this.s); return i < 0 || j < 0 || i >= this.w || j >= this.h ? '.' : this.t[j * this.w + i]; }
  /* push a round thing out of walls; its speed along the wall stays. Returns the kind of wall it met */
  hit(q, r, back, solid) {
    const s = this.s, S = solid || SOLID; let met = ''; const i0 = Math.floor((q.x - r - this.ox) / s), i1 = Math.floor((q.x + r - this.ox) / s), j0 = Math.floor((q.y - r - this.oy) / s), j1 = Math.floor((q.y + r - this.oy) / s);
    for (let j = Math.max(0, j0); j <= Math.min(this.h - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(this.w - 1, i1); i++) { const k = this.t[j * this.w + i]; if (!S[k]) continue; const x0 = this.ox + i * s, y0 = this.oy + j * s, cx = Math.max(x0, Math.min(x0 + s, q.x)), cy = Math.max(y0, Math.min(y0 + s, q.y)); let nx = q.x - cx, ny = q.y - cy, d = hyp(nx, ny), o;
      if (d >= r) continue; if (d < 1e-6) { const L = q.x - x0, R = x0 + s - q.x, U = q.y - y0, D = y0 + s - q.y, m = Math.min(L, R, U, D); nx = m === L ? -1 : m === R ? 1 : 0; ny = nx ? 0 : m === U ? -1 : 1; o = m + r; } else { nx /= d; ny /= d; o = r - d; }
      q.x += nx * o; q.y += ny * o; const b = k === 'B' ? 1.6 : back || 0, vn = (q.vx || 0) * nx + (q.vy || 0) * ny; if (vn < 0) { q.vx -= nx * vn * (1 + b); q.vy -= ny * vn * (1 + b); } if (k === 'B') { q.vx += nx * 2.5; q.vy += ny * 2.5; } met = k; }
    return met;
  }
  /* how close something is that way: 0 nothing within reach, 1 touching */
  feel(x, y, dx, dy, max, kinds) { const n = Math.ceil(max / (this.s * .5)); for (let k = 1; k <= n; k++) { const d = k * max / n; if (kinds.includes(this.at(x + dx * d, y + dy * d))) return 1 - (d - max / n) / max; } return 0; }
  /* the nearest open spot to a point */
  free(x, y, bad) { if (!bad.includes(this.at(x, y))) return [x, y]; for (let r = .5; r < 30; r += .5) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (X > this.ox + .3 && Y > this.oy + .3 && X < this.ox + this.w * this.s - .3 && Y < this.oy + this.h * this.s - .3 && !bad.includes(this.at(X, Y))) return [X, Y]; } return [x, y]; }
  find(k) { const L = []; for (let i = 0; i < this.t.length; i++) if (this.t[i] === k) L.push([this.ox + (i % this.w + .5) * this.s, this.oy + (Math.floor(i / this.w) + .5) * this.s]); return L; }
};
/* the map a game should use: one the person made, a ready-made one, or none */
SL.layOf = (id, o) => o.map === 'mine' && o.lay ? o.lay : ((id === 'wild' ? SL.ECO : SL.SIMS[id]).LAYS || {})[o.map] || null;
const L = (name, w, h, a, x) => Object.assign({ name, w, h, t: a.join('') }, x); SL.mkLay = L;
SL.ground = (id, o, s, ox, oy) => { const m = SL.layOf(id, o); if (!m || !m.t) return null; const g = new SL.Ground(m, s, ox, oy); return g.any ? g : null; };
})(typeof window !== 'undefined' ? window : globalThis);
