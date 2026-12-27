/* Sim Lab — background training and test jobs.
   SL.host(post) runs trainers and jobs and answers messages. It lives in worker.js (off the screen's thread); if the browser
   won't start a worker, the page runs the same host itself in short slices.
   SL.Mirror is the page's copy of the trainer: same fields the screens read, refreshed by snapshots from the host. */
(function (G) {
'use strict';
const SL = G.SL;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/* ---------- jobs: anything that plays many matches ---------- */
SL.testSeeds = n => Array.from({ length: n }, (_, i) => ((i + 1001) * 2654435761) % 999999937); // never used in training or ratings
/* play a set of brains on n starts. Returns per-AI success, where and why runs ended, and finish times */
SL.testRuns = function* (o) {
  const pz = o.pz, mode = SL.effectiveMode(pz), F = SL.fields(pz), ban = pz.banned || {}, adv = pz.goal === 'tag' || pz.goal === 'hide';
  const seeds = o.seeds || SL.testSeeds(o.n || 200), out = { n: seeds.length, ok: [0, 0, 0], team: 0, times: [], ends: [], it: [0, 0, 0], score: [0, 0, 0], mode, goal: pz.goal };
  const who = [0, 1, 2].filter(s => o.ws[s]);
  for (let i = 0; i < seeds.length; i++) {
    const role = s => pz.goal === 'tag' ? (s === i % 3 ? 'seeker' : 'hider') : pz.roles[s];
    const sets = mode === 'race' ? who.map(s => [s]) : [who];
    let all = true, tmax = 0;
    for (const set of sets) {
      const W = new SL.World(pz, set.map(s => ({ slot: s, w: o.ws[s], role: role(s) })), seeds[i], F, ban);
      while (!W.done) W.step();
      for (const r of W.results) {
        // surviving is each AI's own; other shared goals are the team's
        const good = pz.goal === 'survive' ? !r.out : r.success;
        if (good) out.ok[r.slot]++; else all = false;
        out.score[r.slot] += r.score; if (r.itTime != null) out.it[r.slot] += r.itTime / 15;
        if (!good || r.out) out.ends.push({ s: r.slot, i, x: r.ex, y: r.ey, t: (r.out ? r.outT : r.time) / 15, why: r.out ? r.why : 'time' });
        if (good && !adv && pz.goal !== 'survive') { tmax = Math.max(tmax, r.time / 15); if (mode === 'race') out.times.push([r.slot, r.time / 15]); }
      }
    }
    if (all) { out.team++; if (mode !== 'race' && tmax) out.times.push([-1, tmax]); }
    yield i + 1;
  }
  out.score = out.score.map(v => Math.round(v / seeds.length)); out.it = out.it.map(v => +(v / seeds.length).toFixed(1));
  return out;
};
const JOBS = {
  test: o => SL.testRuns(o),
  /* the steady rating of a level's saved brains, for the home cards */
  rate: function* (o) { const r = yield* SL.testRuns({ pz: o.pz, ws: o.ws, n: 200, seeds: o.surv ? SL.SURV_SEEDS : SL.STEADY_SEEDS }); return { v: o.surv ? (SL.effectiveMode(o.pz) !== 'race' && (o.pz.surviveNeed || (o.pz.mode === 'shared' ? 'all' : 'self')) === 'all' ? [0, 1, 2].map(() => r.team / r.n) : r.ok.map(k => k / r.n)) : SL.effectiveMode(o.pz) === 'shared' ? [0, 1, 2].map(() => r.team / r.n) : r.ok.map((k, s) => o.ws[s] ? k / r.n : null) }; },
  /* crew scorecard: every level, once with the crew's current solo/team brains and once with that level's own memory */
  score: function* (o) {
    const rows = [], N = o.items.length; let k = 0;
    for (const it of o.items) {
      const row = { pid: it.pid }; let steps = 0;
      for (const key of ['now', 'mem']) {
        if (!it[key].some(Boolean)) { row[key] = null; continue; }
        const g = SL.testRuns({ pz: it.pz, ws: it[key], n: o.n }); let r;
        while (!(r = g.next()).done) { steps++; yield (k + Math.min(.99, steps / (2 * o.n))) / N; }
        const v = r.value; row[key] = { team: v.team, ok: v.ok, n: v.n, score: v.score, it: v.it };
      }
      rows.push(row); k++; yield k / N;
    }
    return rows;
  },
  consolidate: function* (o) {
    o.items.forEach(it => { it.F = SL.fields(it.pz); }); return yield* SL.consolidateSteps(o);
  }
};

/* ---------- the host ---------- */
SL.host = function (post, slice, url) {
  let par = null, away = false, cores = 0; // helpers on other processor cores (par.js)
  function setCores(k) { k = url ? Math.max(0, k | 0) : 0; if (k === cores) return; cores = k; if (par) par.p.stop(); par = k && SL.makePar ? SL.makePar(k, url) : null; away = false; if (T) T.par = par && par.kind === 'shared' ? par.p : null; }
  /* without shared memory: send this generation's games out and wait for the answers */
  function sendOut() {
    if (!par || par.kind !== 'post' || !par.p.ready || away || T.got || T.ei || !T.world || T.world.t) return away;
    const t = T, g = T.gen; away = true; par.p.start(T, T.epGames(), R => { away = false; if (R && T === t && T.gen === g && !T.ei && !T.got) T.takeGames(R); kick(); }); return away;
  }
  let T = null, tid = 0, run = false, gate = 0, last = null, lastPost = 0, loopOn = false, epsFor = -1;
  const jobs = [];
  const fresh = () => ({ hl: 0, di: 0, hist: 0, times: 0, rates: 0, refs: {}, ids: new WeakMap(), nid: 1 });
  const once = (key, obj, out) => { if (last.refs[key] !== obj) { last.refs[key] = obj; out[key] = obj || null; } }; // only send what changed
  function snapshot() {
    const o = { cmd: 'snap', tid, gen: T.gen, ei: Math.min(T.ei, T.P), nvar: T.vars.length, steady: T.steady, cap: T.cap, finished: T.finished, solved: T.solved, ref: {}, at: now() };
    o.pops = T.pops.map((p, s) => {
      once('lastSpec' + s, p.lastSpec, o.ref); once('recordSpec' + s, p.recordSpec, o.ref); once('bestEver' + s, p.bestEver, o.ref);
      return { refl: p.refl, bestTime: p.bestTime, bestScore: p.bestScore, solvedGen: p.solvedGen, firstTime: p.firstTime, tricks: p.tricks, reflLog: p.reflLog, exploring: p.exploring, trying: p.trying, recordGen: p.recordGen, winRate: p.winRate };
    });
    for (const k of ['survTeam', 'teamRecord', 'teamLast', 'teamFirst', 'roundFirst', 'roundTop']) once(k, T[k], o.ref);
    for (let s = 0; s < 3; s++) once('survSolo' + s, T.survSolo && T.survSolo[s], o.ref);
    o.survTeamNow = T.survTeamNow; o.survSoloNow = T.survSoloNow || null;
    o.team = T.team ? { off: T.team.off, stall: T.team.stall, count: T.team.count, exp: T.team.exp ? { left: T.team.exp.left, window: T.team.exp.window } : null } : null;
    // highlights get trimmed, so send the order plus only the ones the page hasn't seen
    o.hlOrder = T.highlights.map(h => { let id = last.ids.get(h); if (!id) { id = last.nid++; last.ids.set(h, id); (o.hlNew = o.hlNew || []).push([id, h]); } return id; });
    o.disc = T.discoveries.slice(last.di); last.di = T.discoveries.length;
    o.hist = T.history.slice(last.hist); last.hist = T.history.length;
    o.times = T.times ? T.times.slice(last.times) : null; last.times = T.times ? T.times.length : 0;
    o.rates = T.rates.slice(last.rates); last.rates = T.rates.length;
    o.events = T.drain().map(e => e.type === 'gen' ? { type: 'gen', gen: e.gen } : e);
    lastPost = now(); return o;
  }
  const busy = () => T && run && !T.finished && T.gen < gate;
  function loop() {
    loopOn = false;
    if (busy() && !sendOut()) {
      const t0 = now(), g0 = T.gen;
      while (busy() && !away && now() - t0 < slice) { const g1 = T.gen; for (let i = 0; i < 40 && !T.finished && T.gen < gate && T.gen === g1; i++) T.tick(); if (T.gen !== g1 && !T.finished) sendOut(); }
      if (T.finished || T.gen >= gate || (T.gen !== g0 && now() - lastPost > 90) || (last.pend && now() - lastPost > 90)) { last.pend = false; post(snapshot()); }
      else if (T.gen !== g0) last.pend = true;
    }
    for (let k = 0; k < jobs.length && k < 1; k++) {
      const J = jobs[0], t0 = now(); let r;
      try { do { r = J.g.next(); } while (!r.done && now() - t0 < slice); } catch (e) { jobs.shift(); post({ cmd: 'job', id: J.id, error: String(e && e.message || e) }); break; }
      if (r.done) { jobs.shift(); post({ cmd: 'job', id: J.id, value: r.value }); }
      else if (now() - (J.p || 0) > 120) { J.p = now(); post({ cmd: 'prog', id: J.id, value: r.value }); }
    }
    kick();
  }
  function kick() { if (!loopOn && ((busy() && !away) || jobs.length)) { loopOn = true; setTimeout(loop, 0); } }
  const xs = SL.simHost ? SL.simHost(post, () => par && par.kind === 'shared' ? par.p : null) : null;
  return function (m) {
    if (m.cmd[0] === 'x' && xs) { xs(m); return; }
    if (m.cmd === 'cores') setCores(m.k);
    else if (m.cmd === 'start') {
      if (par && par.kind === 'post') par.p.drop(); away = false;
      tid = m.tid; T = new SL.Trainer(m.pz, m.crew, Object.assign({}, m.opt, { par: par && par.kind === 'shared' ? par.p : null })); last = fresh(); run = false; gate = 0;
      const s = snapshot(); s.startFrom = T.startFrom.map(f => f && { label: f.label, n: f.n, src: f.src }); post(s);
    } else if (m.cmd === 'stop') { if (m.tid === tid) { T = null; run = false; } }
    else if (m.cmd === 'job') jobs.push({ id: m.id, g: JOBS[m.kind](m.o) });
    else if (m.cmd === 'unjob') { const i = jobs.findIndex(j => j.id === m.id); if (i >= 0) jobs.splice(i, 1); }
    else if (T && m.tid === tid) {
      if (m.cmd === 'run') { run = m.run; gate = m.gate; if (m.cap != null) { T.cap = m.cap; T.keepGoing = m.keepGoing; } }
      else if (m.cmd === 'extend') { T.extend(m.n); last.pend = true; post(snapshot()); }
      else if (m.cmd === 'share') { const res = T.share(m.t); const s = snapshot(); s.shared = res.map(r => ({ s: r.s, ok: r.ok, dt: r.dt, why: r.why, spec: r.ok ? r.spec : null })); s.teacher = m.t; post(s); }
      else if (m.cmd === 'crew') T.crew.forEach((c, s) => Object.assign(c, m.crew[s])); // sliders and known tricks apply live
      else if (m.cmd === 'skill') { const c = T.crew[m.slot]; (c.skills = c.skills || {})[m.id] = m.skill; }
      else if (m.cmd === 'ban') T.pz.banned = m.banned;
      else if (m.cmd === 'eps') post({ cmd: 'eps', tid, gen: T.gen, specs: T.finished ? [] : T.eps.filter(e => !e.v && !e.h).map(e => T.specOf(e)), race: T.mode === 'race' });
    }
    kick();
  };
};

/* ---------- page side ---------- */
/* one background thread (or the in-page stand-in) */
SL.Thread = class {
  constructor(onmsg) {
    this.on = onmsg; this.q = null; this.jobs = new Map(); this.nj = 1;
    const local = why => { this.local = true; this.w = null; const h = SL.host(m => setTimeout(() => this.got(m), 0), 9); this.post = m => setTimeout(() => h(typeof structuredClone === 'function' ? structuredClone(m) : m), 0); (this.sent || []).forEach(m => this.post(m)); this.sent = null; };
    try {
      if (G.SIMLAB_NOWORKER || typeof Worker === 'undefined') throw 0;
      this.w = new Worker('worker.js'); this.sent = [];
      this.w.onmessage = e => { if (e.data && e.data.cmd === 'ready') { this.sent = null; return; } this.got(e.data); };
      this.w.onerror = () => { if (this.sent) { try { this.w.terminate(); } catch (e) { } local(); } else console.warn('background training stopped'); }; // it never started: run in the page instead
      this.post = m => { if (this.sent) this.sent.push(m); this.w.postMessage(m); };
    } catch (e) { this.sent = null; local(); }
  }
  got(m) {
    if (m.cmd === 'job' || m.cmd === 'prog') { const j = this.jobs.get(m.id); if (!j) return; if (m.cmd === 'prog') { j.prog && j.prog(m.value); return; } this.jobs.delete(m.id); m.error ? j.rej(new Error(m.error)) : j.res(m.value); return; }
    this.on && this.on(m);
  }
  job(kind, o, prog) { const id = this.nj++; const p = new Promise((res, rej) => { this.jobs.set(id, { res, rej, prog }); }); this.post({ cmd: 'job', id, kind, o }); p.id = id; return p; }
  cancel(id) { this.jobs.delete(id); this.post({ cmd: 'unjob', id }); }
};
let tids = 1;
const liteCrew = c => ({ traits: Object.assign({}, c.traits), preset: c.preset, custom: c.custom, name: c.name, tricks: c.tricks.map(t => ({ id: t.id })) });
SL.Mirror = class {
  constructor(thread, pz, crew, opt) {
    this.th = thread; this.tid = tids++; this.pz = pz; this.crew = crew; this.F = SL.fields(pz); this.mode = SL.effectiveMode(pz);
    this.adv = pz.goal === 'tag' || pz.goal === 'hide'; this.teamPz = SL.isTeamPz(pz);
    this.gen = 0; this.ei = 0; this.cap = pz.genCap || 150; this.finished = false; this.solved = null; this.history = []; this.times = null;
    this.highlights = []; this.discoveries = []; this.events = []; this.rates = []; this.startFrom = [null, null, null]; this.survSolo = [null, null, null];
    this.pops = [0, 1, 2].map(() => ({ refl: null, lastSpec: null, bestTime: Infinity, bestScore: 0, solvedGen: -1, tricks: new Set() }));
    this.nvar = (SL.variations(pz) || []).length;
    this.hl = new Map(); this.ready = false; this.sentRun = '';
    const pc = JSON.parse(JSON.stringify(Object.assign({}, pz, { mem: null, best: pz.best ? { solvedGen: pz.best.solvedGen } : null })));
    this.th.post({ cmd: 'start', tid: this.tid, pz: pc, crew: crew.map(c => Object.assign(liteCrew(c), { brain: c.brain, brainTeam: c.brainTeam, skills: c.skills || {}, slot: c.slot })), opt });
    this.crewKey = JSON.stringify(crew.map(liteCrew)); this.banKey = JSON.stringify(pz.banned || {});
  }
  apply(o) {
    if (o.tid !== this.tid) return;
    if (o.cmd === 'eps') { this.eps = { gen: o.gen, specs: o.specs }; return; }
    Object.assign(this, { gen: o.gen, ei: o.ei, finished: o.finished, solved: o.solved, survTeamNow: o.survTeamNow, survSoloNow: o.survSoloNow, team: o.team, nvar: o.nvar, steady: o.steady });
    if (o.startFrom) { this.startFrom = o.startFrom; this.ready = true; }
    o.pops.forEach((p, s) => Object.assign(this.pops[s], p));
    for (const [k, v] of Object.entries(o.ref)) { const m = /^(lastSpec|recordSpec|bestEver|survSolo)(\d)$/.exec(k); if (!m) this[k] = v; else if (m[1] === 'survSolo') this.survSolo[+m[2]] = v; else this.pops[+m[2]][m[1]] = v; }
    for (const [id, h] of (o.hlNew || [])) this.hl.set(id, h);
    this.highlights = o.hlOrder.map(id => this.hl.get(id)).filter(Boolean); if (this.hl.size > 200) { const keep = new Set(o.hlOrder); for (const id of this.hl.keys()) if (!keep.has(id)) this.hl.delete(id); }
    this.discoveries.push(...o.disc); this.history.push(...o.hist); this.rates.push(...o.rates); if (o.times) (this.times = this.times || []).push(...o.times);
    this.events.push(...o.events); this.fresh = true;
    if (o.shared) { const cb = this.shareCb; this.shareCb = null; cb && cb(o.shared, o.teacher); }
  }
  /* tell the host to train (or not), and how far it may get before waiting for the page */
  drive(run, gate) {
    const k = run + '|' + (gate === Infinity ? 'inf' : gate) + '|' + this.cap + '|' + !!this.keepGoing; if (k !== this.sentRun) { this.sentRun = k; this.th.post({ cmd: 'run', tid: this.tid, run, gate, cap: this.cap, keepGoing: !!this.keepGoing }); }
    const ck = JSON.stringify(this.crew.map(liteCrew)); if (ck !== this.crewKey) { this.crewKey = ck; this.th.post({ cmd: 'crew', tid: this.tid, crew: this.crew.map(liteCrew) }); }
    const bk = JSON.stringify(this.pz.banned || {}); if (bk !== this.banKey) { this.banKey = bk; this.th.post({ cmd: 'ban', tid: this.tid, banned: JSON.parse(bk) }); }
  }
  extend(n) { this.cap = this.gen + n; this.finished = false; this.keepGoing = true; this.sentRun = ''; this.th.post({ cmd: 'extend', tid: this.tid, n }); }
  share(t, cb) { this.shareCb = cb; this.th.post({ cmd: 'share', tid: this.tid, t }); }
  askEps() { this.eps = null; this.th.post({ cmd: 'eps', tid: this.tid }); }
  stop() { this.th.post({ cmd: 'stop', tid: this.tid }); this.dead = true; }
  drain() { const e = this.events; this.events = []; return e; }
  replayWorld(spec) {
    if (spec.multi) return new SL.Group(spec.multi.map(sp => this.replayWorld(sp)));
    return new SL.World(this.pz, spec.specs, spec.seed, this.F, spec.ban || {});
  }
  epWorld(spec) { return this.mode === 'race' ? new SL.Group(spec.specs.map(x => new SL.World(this.pz, [x], spec.seed, this.F, spec.ban || {}))) : this.replayWorld(spec); }
};
})(typeof window !== 'undefined' ? window : globalThis);
