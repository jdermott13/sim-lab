/* Sim Lab: playing training games on several processor cores.
   A trainer knows which games it needs before it plays them (same brains, same starts, no luck between them), so helpers can play
   them in any order. The trainer still reads the results in its own order, so what the AIs learn is identical to the last bit.
   Two ways to share the work:
   - shared memory: the trainer hands out a list and waits for it. Covers everything, exams included. Needs a site that sends the
     right headers (the Cloudflare version does).
   - messages: works anywhere, but only for the generation's own games. */
(function (G) {
'use strict';
const SL = G.SL, NW = SL.NW, enc = new TextEncoder(), dec = new TextDecoder();
/* results as text: JSON, plus the few values JSON can't hold */
const T0 = '\u0002', num = v => Number.isFinite(v) && !Object.is(v, -0) ? v : T0 + (Number.isNaN(v) ? 'n' : v === Infinity ? 'i' : v === -Infinity ? 'j' : 'z');
const pack = v => typeof v === 'number' ? num(v) : v === undefined ? T0 + 'u' : v === null || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(pack) : ArrayBuffer.isView(v) ? { [T0]: v.constructor.name, v: Array.from(v, num) } : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)]));
const S1 = { n: NaN, i: Infinity, j: -Infinity, z: -0, u: undefined };
const unpack = v => typeof v === 'string' ? (v[0] === T0 ? S1[v[1]] : v) : v === null || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(unpack) : v[T0] ? G[v[T0]].from(v.v.map(unpack)) : (() => { for (const k in v) v[k] = unpack(v[k]); return v; })();
SL.packRes = r => JSON.stringify(pack(r)); SL.unpackRes = t => unpack(JSON.parse(t));

/* a list of games as text plus one block of brain weights. L: [{ specs, sd, v }] */
function describe(tr, L) {
  if (tr.simId) { const ws = [], at = new Map(), items = L.map(g => [g.sd, g.who.map(q => { if (!q.w) return q.bot; if (!at.has(q.w)) { at.set(q.w, ws.length); ws.push(q.w); } return q.ai == null ? at.get(q.w) : [at.get(q.w), q.ai]; })]); return { text: JSON.stringify({ sim: tr.simId, opts: tr.opts, items, len: ws.map(w => w.length) }), ws }; }
  const ws = [], at = new Map(), pz = [], pat = new Map();
  const items = L.map(g => { const key = g.v || tr; if (!pat.has(key)) { pat.set(key, pz.length); pz.push(key.parText || (key.parText = JSON.stringify(Object.assign({}, key.pz, { mem: null, best: null, rates: null })))); }
    return [g.sd, pat.get(key), g.specs.map(q => { if (!at.has(q.w)) { at.set(q.w, ws.length); ws.push(q.w); } return [q.slot, at.get(q.w), q.role ?? null]; })]; });
  return { text: JSON.stringify({ pz, ban: tr.ban, items, len: ws.map(w => w.length) }), ws };
}
const levels = new Map(); // helper side: levels it has already prepared
const level = t => { let l = levels.get(t); if (!l) { if (levels.size > 24) levels.clear(); const pz = JSON.parse(t); levels.set(t, l = { pz, F: SL.fields(pz) }); } return l; };
function play(job, i, w) {
  if (job.sim) { const [sd, who] = job.items[i]; return SL.simPlay(job.sim, job.opts, who.map(q => typeof q === 'number' ? { w: w(q) } : Array.isArray(q) ? { w: w(q[0]), ai: q[1] } : { bot: q }), sd); }
  const [sd, p, sp] = job.items[i], l = level(job.pz[p]), W = new SL.World(l.pz, sp.map(([slot, k, role]) => ({ slot, w: w(k), role })), sd, l.F, job.ban); let n = 0;
  while (!W.done && n < 20000) { W.step(); n++; } return W.results;
}

/* ---- shared memory ---- */
const HEAD = 16, MAXI = 4096, TEXT = 3 << 20, WTS = 128, WL = 2 * NW, AREA = 3 << 20; // a tag brain is two brains long
const lay = k => { const i32 = 4 * (HEAD + 2 * MAXI), text = i32, w = text + TEXT, res = w + WTS * WL * 4; return { text, w, res, size: res + k * AREA }; };
SL.helperLoop = function (sab, me, k) { // never returns: sleeps until there's a new list
  const C = new Int32Array(sab), O = lay(k), B = new Uint8Array(sab), bw = (i, n) => new Float32Array(sab, O.w + i * WL * 4, n); let seq = 0;
  for (;;) {
    Atomics.wait(C, 0, seq); seq = Atomics.load(C, 0); if (C[7]) return;
    const n = C[3]; let job = null, off = O.res + me * AREA; const end = off + AREA;
    for (;;) {
      const i = Atomics.add(C, 1, 1); if (i >= n) break;
      try {
        if (!job) job = JSON.parse(dec.decode(B.slice(O.text, O.text + C[4])));
        const b = enc.encode(SL.packRes(play(job, i, q => bw(q, job.len[q])))); if (off + b.length > end) throw 0;
        B.set(b, off); C[HEAD + 2 * i] = off; C[HEAD + 2 * i + 1] = b.length; off += b.length;
      } catch (e) { C[HEAD + 2 * i + 1] = -1; } // the trainer plays this one itself
      Atomics.add(C, 2, 1); Atomics.notify(C, 2);
    }
    Atomics.add(C, 5, 1); Atomics.notify(C, 5);
  }
};
/* trainer side. games(tr, L) → results for each game, in order */
class Shared {
  constructor(k, url) { this.k = k; this.sab = new SharedArrayBuffer(lay(k).size); this.C = new Int32Array(this.sab); this.B = new Uint8Array(this.sab); this.up = 0; this.ws = Array.from({ length: k }, (_, i) => { const w = new Worker(url); w.onmessage = () => { this.up++; }; w.onerror = () => { this.dead = true; }; w.postMessage({ helper: 'shared', sab: this.sab, me: i, k }); return w; }); }
  get ready() { return !this.dead && this.up === this.k; }
  games(tr, L) {
    if (!this.ready || L.length < 3 || L.length > MAXI) return null;
    const d = describe(tr, L), t = enc.encode(d.text); if (t.length > TEXT || d.ws.length > WTS || d.ws.some(w => w.length > WL)) return null;
    const C = this.C, O = lay(this.k), k = this.k; this.B.set(t, O.text); d.ws.forEach((w, i) => new Float32Array(this.sab, O.w + i * WL * 4, w.length).set(w));
    for (let i = 0; i < L.length; i++) C[HEAD + 2 * i + 1] = 0;
    C[1] = 0; C[2] = 0; C[3] = L.length; C[4] = t.length; C[5] = 0; Atomics.add(C, 0, 1); Atomics.notify(C, 0);
    const out = new Array(L.length); let mine = 0;
    for (;;) { const i = Atomics.add(C, 1, 1); if (i >= L.length) break; out[i] = tr.playGame(L[i]); mine++; } // the trainer's own core helps too
    for (;;) { const n = Atomics.load(C, 5); if (n >= k) break; if (Atomics.wait(C, 5, n, 20000) === 'timed-out') { this.dead = true; break; } }
    for (let i = 0; i < L.length; i++) if (!out[i]) { const n = C[HEAD + 2 * i + 1]; out[i] = n > 0 ? SL.unpackRes(dec.decode(this.B.slice(C[HEAD + 2 * i], C[HEAD + 2 * i] + n))) : tr.playGame(L[i]); }
    return out;
  }
  stop() { this.dead = true; this.C[7] = 1; Atomics.add(this.C, 0, 1); Atomics.notify(this.C, 0); this.ws.forEach(w => setTimeout(() => w.terminate(), 200)); }
}
/* ---- messages ---- */
SL.helperPlay = m => { const job = JSON.parse(m.text); return m.is.map(i => [i, SL.packRes(play(job, i, q => m.ws[q]))]); };
class Posted {
  constructor(k, url) { this.k = k; this.up = 0; this.idle = []; this.ws = Array.from({ length: k }, () => { const w = new Worker(url); w.onmessage = e => { if (e.data.up) { this.up++; this.idle.push(w); } else this.got(w, e.data); }; w.onerror = () => this.fail(); w.postMessage({ helper: 'post' }); return w; }); }
  get ready() { return !this.dead && this.up > 0; }
  fail() { this.dead = true; if (this.cur) { const c = this.cur; this.cur = null; c.done(null); } }
  start(tr, L, done) { const d = describe(tr, L), ord = L.map((_, i) => i); this.cur = { d, ord, left: L.length, out: new Array(L.length), done, id: (this.n = (this.n || 0) + 1) }; while (this.idle.length && ord.length) this.feed(this.idle.pop()); }
  feed(w) { const c = this.cur; if (!c || !c.ord.length) { this.idle.push(w); return; } const is = c.ord.splice(0, Math.max(1, Math.ceil(c.ord.length / (3 * this.k)))); w.postMessage({ play: 1, id: c.id, text: c.d.text, ws: c.d.ws, is }); }
  got(w, m) { const c = this.cur; if (c && m.id === c.id) { for (const [i, t] of m.r) { c.out[i] = SL.unpackRes(t); c.left--; } } this.feed(w); if (c && this.cur === c && !c.left) { this.cur = null; c.done(c.out); } }
  drop() { this.cur = null; }
  stop() { this.dead = true; this.ws.forEach(w => w.terminate()); }
}
SL.makePar = function (k, url) { if (k < 1 || typeof Worker === 'undefined') return null; try { return G.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined' ? { kind: 'shared', p: new Shared(k, url) } : { kind: 'post', p: new Posted(k, url) }; } catch (e) { return null; } };
})(typeof window !== 'undefined' ? window : globalThis);
