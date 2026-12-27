/* Sim Lab: running simulations on the background thread. The page asks for one to be opened, run or paused; it gets progress back. */
(function (G) {
'use strict';
const SL = G.SL, now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const b64 = w => { const b = new Uint8Array(w.buffer, w.byteOffset, w.byteLength); if (typeof btoa === 'undefined') return Buffer.from(b).toString('base64'); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s); };
const f32 = t => { if (!t) return null; if (typeof atob === 'undefined') { const b = Buffer.from(t, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); } const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new Float32Array(b.buffer); };
SL.simB64 = b64; SL.simF32 = f32;
SL.simPackT = t => ({ gens: t.gen, opts: t.opts, brains: t.pops.map(p => p.best ? b64(p.best) : null), old: t.old.map(h => h.map(b64)), rates: t.rates, now: t.now, stats: t.stats || null, league: t.league || null });
SL.simPackE = e => { const s = e.save(); return { t: s.t, gone: s.gone, hist: s.hist, opts: e.opts, sp: s.sp, log: s.log, seeds: s.seeds.map(q => ({ f: q.f, b: q.b, g: q.g, s: q.s, w: b64(q.w) })) }; };
SL.simHost = function (post, par) {
  let T = null, E = null, id = null, run = false, sp = 1, acc = 0, last = 0, lastP = 0, on = false, watch = true, saved = 0, goal = Infinity;
  const crewOf = c => c.map(x => ({ name: x.name, traits: x.traits }));
  const tell = full => { if (T) post({ cmd: 'x', id, gen: T.gen, now: T.now, rates: T.rates, league: T.league || null, stats: T.stats || null, run, best: T.pops.map(p => full || p.sent !== p.best ? (p.sent = p.best) : undefined), ups: T.pops.map(p => p.at || 0) }); lastP = now(); };
  const frame = () => { let lost = '', hs = null; if (E.hero) { const h = E.C.find(c => c.id === E.hero.id); if (h) { hs = [h.e / (130 * h.b[1]), h.kids, h.ate, h.b[0]]; E.hero.kids = h.kids; } else { lost = `It died${E.hero.kids ? `, but left ${E.hero.kids} young` : ' without young'}.`; E.hero = null; } } const C = E.C, a = new Float32Array(C.length * 11), p = new Float32Array(E.P.length * 2); C.forEach((c, i) => { const k = i * 11; a[k + 9] = c.b[3] || 0; a[k + 10] = c.b[4] || 0; a[k] = c.x; a[k + 1] = c.y; a[k + 2] = c.a; a[k + 3] = c.f; a[k + 4] = c.b[0]; a[k + 5] = c.b[1]; a[k + 6] = c.b[2]; a[k + 7] = c.id; a[k + 8] = c.e / (130 * c.b[1]); }); E.P.forEach((q, i) => { p[2 * i] = q.x; p[2 * i + 1] = q.y; }); post({ cmd: 'xf', id, w: E.W, h: E.H, dark: E.opts.night ? Math.max(0, Math.min(1, (E.t % 600 - 330) / 40, (600 - E.t % 600) / 40)) : 0, hero: E.hero ? E.hero.id : 0, hs, lost, t: E.t, c: a, p, ev: E.ev.filter(e => E.t - e[2] < 4), run, hist: E.hist.length === E.sentH ? undefined : (E.sentH = E.hist.length, E.hist), now: E.census(), gone: E.gone, sea: E.season(), dry: E.dry, hitAt: E.hitAt && E.t - E.hitAt[3] < 12 ? E.hitAt : null, sp: now() - (E.spP || 0) > 900 ? (E.spP = now(), E.sp) : undefined, log: E.log }); lastP = now(); };
  const save = () => { if (T) { saved = T.gen; post({ cmd: 'xsave', id, data: SL.simPackT(T) }); } else if (E) { saved = E.t; post({ cmd: 'xsave', id, data: SL.simPackE(E) }); } };
  function loop() {
    on = false; if (!run) return;
    if (T) { T.par = par(); const g0 = T.gen; T.step(); if (T.gen >= goal) { run = false; goal = Infinity; } if (now() - lastP > 150 || !run) tell(); if (T.gen - saved >= 10 || !run) save(); }
    else if (E) { const t0 = now(), dt = Math.min(.1, (t0 - last) / 1000); last = t0; if (sp === 'max') { while (now() - t0 < 40) E.step(); } else { acc += dt * 5 * sp; let n = 0; while (acc >= 1 && now() - t0 < 40) { acc--; E.step(); n++; } if (acc > 20) acc = 0; } if (watch && now() - lastP > (sp === 'max' ? 120 : 45)) frame(); if (E.t - saved > 3000) save(); }
    kick(E && sp !== 'max' ? 12 : 0);
  }
  const kick = ms => { if (!on && run) { on = true; setTimeout(loop, ms || 0); } };
  return m => {
    if (m.cmd === 'xopen') {
      id = m.id; run = false; goal = Infinity; T = E = null; const s = m.state || {};
      if (id === 'wild') { E = new SL.Eco({ opts: m.opts || s.opts, t: s.t, hist: s.hist, gone: s.gone, seeds: s.seeds && s.seeds.map(q => ({ f: q.f, b: q.b, g: q.g, s: q.s, w: f32(q.w) })), sp: s.sp, log: s.log }); saved = E.t; frame(); }
      else { T = new SL.SimTrainer(id, crewOf(m.crew), { opts: m.opts || s.opts, gens: s.gens, rates: s.rates, brains: s.brains && s.brains.map(f32), old: s.old && s.old.map(h => h.map(f32)), par: par() }); saved = T.gen; tell(true); }
    } else if (m.id !== id) return;
    else if (m.cmd === 'xrun') { if (m.sp !== undefined) sp = m.sp; if (m.watch !== undefined) watch = m.watch; if (m.n) goal = T ? T.gen + m.n : Infinity; const was = run; if (m.run !== undefined) run = m.run; if (E && m.opts) Object.assign(E.opts, m.opts); if (was && !run) { save(); if (T) tell(); else if (E) frame(); } last = now(); kick(); }
    else if (m.cmd === 'xtake') { if (E) { E.hero = m.who ? { id: m.who, x: null, y: null } : null; frame(); } }
    else if (m.cmd === 'xsteer') { if (E && E.hero) { E.hero.x = m.x; E.hero.y = m.y; } }
    else if (m.cmd === 'xhit') { if (E) { E.strike(m.k); frame(); } }
    else if (m.cmd === 'xone') { if (E) { E.step(); frame(); } }
    else if (m.cmd === 'xclose') { if (run) save(); run = false; T = E = null; id = null; }
  };
};
})(typeof window !== 'undefined' ? window : globalThis);
