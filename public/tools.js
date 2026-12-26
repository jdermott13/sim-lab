/* Sim Lab — testing tools: 200-start tests with a map of where runs end, brain history, crew scorecard,
   the vision legend and playing alongside the AIs. app.js hands in what it needs. */
(function (G) {
'use strict';
const SL = G.SL;
SL.labTools = function (A) {
  const { $, S, esc, pct, sheet, toast } = A;
  const WHY = { zapped: 'zapped by a drone', fell: 'fell into a pit', tagged: 'tagged', mauled: 'caught by an enemy', bled: 'not helped up in time', time: 'ran out of time' };
  const cap = s => s[0].toUpperCase() + s.slice(1), col = s => SL.COLORS[s], nm = s => `<b style="color:${col(s)}">${esc(S.crew[s].name)}</b>`;
  S.tests = S.tests || new Map(); S.histC = S.histC || new Map(); S.score = S.score || [];

  /* the brains each AI would use on this puzzle right now: its kept best, else its memory of the puzzle, else its everyday brain */
  function everyday(p, s) { const c = S.crew[s], team = SL.isTeamPz(p), w = team ? c.brainTeam || c.brain : c.brain || c.brainTeam; return w ? SL.fitBrain(w, p.goal === 'tag' ? 2 * SL.NW : SL.NW) : null; }
  function current(p) { const tr = S.tpid === p.id ? S.trainer : null; return [0, 1, 2].map(s => (tr && tr.pops[s].bestEver && tr.pops[s].bestEver.w) || A.memOf(p, s) || everyday(p, s)); }
  const margin = (k, n) => { const q = (k + 2) / (n + 4); return Math.round(196 * Math.sqrt(q * (1 - q) / (n + 4))); };

  /* ---------- test on 200 starts ---------- */
  function specFor(p, T, i, slot) {
    const role = s => p.goal === 'tag' ? (s === i % 3 ? 'seeker' : 'hider') : p.roles[s];
    const set = SL.effectiveMode(p) === 'race' ? [slot] : [0, 1, 2].filter(s => T.ws[s]);
    return { seed: SL.testSeeds(i + 1)[i], ban: Object.assign({}, p.banned || {}), specs: set.map(s => ({ slot: s, w: T.ws[s], role: role(s) })) };
  }
  async function runTest(p, ws, label) {
    if (S.testing) return null;
    if (!ws.some(Boolean)) { toast('<b>Nothing to test yet</b><div class="small">Train at least one generation first.</div>'); return null; }
    S.testing = { pid: p.id, k: 0 }; refresh();
    try {
      const T = { ws: ws.map(w => w ? Float32Array.from(w) : null), sig: A.pzSig(p), label, gen: S.trainer ? S.trainer.gen : 0 };
      T.res = await A.jobTh().job('test', { pz: A.litePz(p), ws: T.ws, n: 200 }, k => { if (S.testing) { S.testing.k = k; const b = $('#tP'); if (b) b.style.width = k / 2 + '%'; } });
      S.tests.set(p.id, T); return T;
    } catch (e) { toast('<b>The test didn’t finish</b><div class="small">Something went wrong while running it. Try again.</div>'); console.warn(e); return null; }
    finally { S.testing = null; refresh(); }
  }
  function headline(p, r) {
    const n = r.n, L = [], ln = (a, k) => L.push(`${a}: <b>${pct(k, n)}</b> <span class="muted">± ${margin(k, n)}</span>`), who = [0, 1, 2];
    if (p.goal === 'tag') return who.map(s => `${nm(s)} was it for <b>${r.it[s]}s</b> of each match on average`);
    if (p.goal === 'hide') return who.map(s => `${nm(s)} ${p.roles[s] === 'seeker' ? 'caught everyone' : 'was still free at the end'} in <b>${pct(r.ok[s], n)}</b> of matches`);
    const avg = f => { const t = r.times.filter(f).map(x => x[1]); return t.length ? (t.reduce((a, b) => a + b, 0) / t.length).toFixed(1) + 's' : null; };
    if (p.goal === 'survive') { if (r.mode !== 'race') ln('Everyone survived', r.team); who.forEach(s => ln(nm(s), r.ok[s])); }
    else if (r.mode === 'race') who.forEach(s => { ln(nm(s) + ' solved it', r.ok[s]); const t = avg(x => x[0] === s); if (t) L[L.length - 1] += ` · average ${t}`; });
    else if (r.mode === 'shared') { ln('Solved', r.team); const t = avg(() => true); if (t) L[0] += ` · average ${t}`; }
    else who.forEach(s => ln(nm(s) + ' won', r.ok[s]));
    return L;
  }
  function refresh() { const c = $('#tabc'); if (c && S.view === 'train' && S.tv.tab === 'te') { c.dataset.te = ''; testsTab(c); } }
  function testsTab(c) {
    if (c.dataset.te === '1') return; // drawn already: training updates mustn't rebuild it under your finger
    c.dataset.te = '1';
    const p = A.curPz(), T = S.tests.get(p.id), stale = T && T.sig !== A.pzSig(p), run = S.testing && S.testing.pid === p.id;
    const f = S.endF == null ? -1 : S.endF;
    c.innerHTML = `<h3 style="font-size:19px;margin:10px 0 4px">Test on 200 starts</h3>
      <p class="small muted" style="margin:0 0 8px">Plays each AI’s current best brain on 200 starts it has never trained or been rated on. It doesn’t affect training.</p>
      ${run ? `<div class="row"><div class="bar"><i id="tP" style="width:${S.testing.k / 2}%;background:var(--line)"></i></div><span class="small">Testing…</span></div>` : `<div class="row"><button class="pri" id="tGo" ${S.testing ? 'disabled' : ''}>${T ? 'Test again' : 'Test 200 starts'}</button>${T ? `<span class="small muted">${stale ? 'The puzzle has changed since this test.' : `Last test: ${esc(T.label)}`}</span>` : ''}</div>`}
      ${T && !stale ? `<div style="margin:10px 0">${headline(p, T.res).map(l => `<div>${l}</div>`).join('')}</div>${T.res.ends.length && p.goal !== 'tag' ? mapHtml(p, T, f) : ''}` : ''}
      <h3 style="font-size:19px;margin:22px 0 4px">Brain history</h3><div id="hist"><p class="small muted">Loading…</p></div>`;
    if ($('#tGo')) $('#tGo').onclick = () => { const tr = S.trainer; runTest(p, current(p), tr && tr.gen ? `brains at gen ${tr.gen} of this session` : 'saved brains'); };
    if (T && !stale && $('#dmap')) drawMap(p, T, f);
    c.querySelectorAll('[data-ef]').forEach(b => b.onclick = () => { S.endF = +b.dataset.ef; refresh(); });
    drawHist(p);
  }
  function mapHtml(p, T, f) {
    const E = T.res.ends.filter(e => f < 0 || e.s === f), by = {}; E.forEach(e => { by[e.why] = (by[e.why] || 0) + 1; });
    const B = 20, bins = new Array(B).fill(0); E.forEach(e => { bins[Math.min(B - 1, Math.floor(e.t / p.time * B))]++; }); const mx = Math.max(1, ...bins), peak = bins.indexOf(mx);
    return `<div class="row" style="margin-top:12px"><b class="disp" style="font-size:17px">Where runs go wrong</b></div>
      <div class="seg" style="margin:6px 0">${[-1, 0, 1, 2].map(s => `<button data-ef="${s}" class="${f === s ? 'on' : ''}" ${s >= 0 && f !== s ? `style="color:${col(s)}"` : ''}>${s < 0 ? 'All' : esc(S.crew[s].name)}</button>`).join('')}</div>
      <div class="small" style="margin-bottom:6px">${E.length ? Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${cap(WHY[k] || k)}: <b>${v}</b>`).join(' · ') : 'No failed runs here.'}</div>
      <div style="display:flex;justify-content:center"><canvas id="dmap" aria-label="Map of where runs ended" style="border-radius:6px;cursor:pointer"></canvas></div>
      <p class="small muted" style="margin:6px 0">Tap a spot to watch the run that ended there. Brighter red means more runs ended in that cell.</p>
      ${E.length ? `<div class="small" style="margin-top:8px"><b>When</b> · most often ${(peak * p.time / B).toFixed(0)}–${((peak + 1) * p.time / B).toFixed(0)}s in</div>
      <div style="display:flex;align-items:flex-end;gap:2px;height:52px;margin-top:4px" aria-hidden="true">${bins.map(v => `<div style="flex:1;height:${v ? Math.max(3, 52 * v / mx) : 1}px;background:${v ? 'var(--hot)' : 'rgba(143,208,255,.25)'};border-radius:2px 2px 0 0"></div>`).join('')}</div>
      <div class="row small muted" style="justify-content:space-between"><span>0s</span><span>${p.time}s</span></div>` : ''}`;
  }
  function drawMap(p, T, f) {
    const cv = $('#dmap'), cam = new SL.Cam(cv, p.w, p.h, A.fitCanvas(cv, p.w, p.h, .46)), draw = () => cam.draw(cv.getContext('2d'), A.DPR(), paint);
    const E = T.res.ends.filter(e => f < 0 || e.s === f);
    const paint = (ctx, c) => {
    SL.drawEditor(ctx, p, c, 0, A.names()); ctx.fillStyle = 'rgba(10,35,64,.5)'; ctx.fillRect(0, 0, p.w * c, p.h * c);
    const g = {}; E.forEach(e => { const k = Math.floor(e.x) + ',' + Math.floor(e.y); g[k] = (g[k] || 0) + 1; });
    const mx = Math.max(1, ...Object.values(g));
    for (const [k, v] of Object.entries(g)) { const [x, y] = k.split(',').map(Number); ctx.fillStyle = `rgba(255,60,90,${.12 + .55 * v / mx})`; ctx.fillRect(x * c, y * c, c, c); }
    for (const e of E) { ctx.fillStyle = col(e.s); ctx.globalAlpha = .85; ctx.beginPath(); if (e.why === 'time') ctx.rect(e.x * c - 2, e.y * c - 2, 4, 4); else ctx.arc(e.x * c, e.y * c, 2.4, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `700 ${Math.max(10, c * .4)}px "Chakra Petch", sans-serif`;
    for (const [k, v] of Object.entries(g)) if (v >= Math.max(5, mx * .25)) { const [x, y] = k.split(',').map(Number); ctx.lineWidth = 3; ctx.strokeStyle = '#0a2340'; ctx.strokeText(v, (x + .5) * c, (y + .5) * c); ctx.fillStyle = '#fff'; ctx.fillText(v, (x + .5) * c, (y + .5) * c); }
    ctx.textBaseline = 'alphabetic';
    };
    draw();
    SL.camTouch(cam, { moved: draw, tap: ev => {
      const [x, y] = cam.at(ev);
      const near = E.map(e => [Math.hypot(e.x - x, e.y - y), e]).filter(q => q[0] < 1.1).sort((a, b) => a[0] - b[0]); if (!near.length) return;
      // tapping the same spot again shows another run from it
      const pool = near.slice(0, 12), e = pool[(S.mapTap = (S.mapTap || 0) + 1) % pool.length][1];
      A.playSpec(specFor(p, T, e.i, e.s), `Test start ${e.i + 1} · ${S.crew[e.s].name} ${WHY[e.why] || e.why} at ${e.t.toFixed(1)}s`);
    } });
  }

  /* ---------- brain history ---------- */
  const MAXH = 20;
  async function histOf(pid) {
    let h = S.histC.get(pid); if (h) return h.p;
    h = { list: [] }; h.p = (async () => { const c = A.hist(pid); if (c) try { const q = await c.get(); h.list = q.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(e => e.b).sort((a, b) => a.t - b.t); } catch (e) { console.warn('history', e && e.code); } return h; })();
    S.histC.set(pid, h); return h.p;
  }
  function rateNow(tr, p) {
    if (p.goal === 'survive') { const n = SL.SURV_SEEDS.length; if (A.isTeam(tr) && tr.survTeamNow != null) return { txt: `everyone survives ${pct(tr.survTeamNow, n)}`, v: tr.survTeamNow / n }; const so = (tr.survSoloNow || []).filter(x => x != null); if (so.length) return { txt: `each survives ${pct(so.reduce((a, b) => a + b, 0) / so.length, n)}`, v: so.reduce((a, b) => a + b, 0) / so.length / n }; }
    else if (!tr.adv && tr.steady && tr.steady.some(Boolean)) { const T = tr.steady; return A.isTeam(tr) ? { txt: `team solves it ${pct(T[0].ok, T[0].n)}`, v: T[0].ok / T[0].n } : { txt: 'solves it ' + T.map(r => r ? pct(r.ok, r.n) : '–').join(' · '), v: null }; }
    else if (!tr.adv) { const t = tr.teamRecord ? tr.teamRecord.time : Math.min(...tr.pops.map(q => q.bestTime)) / 15; if (t < Infinity) return { txt: `best time that session ${(+t).toFixed(1)}s`, v: null }; }
    else if (p.goal === 'tag') { const t = tr.pops.map(q => q.bestTime / 15).filter(x => x < Infinity); if (t.length) return { txt: `least time as it ${Math.min(...t).toFixed(1)}s`, v: null }; }
    return { txt: `best score ${Math.max(...tr.pops.map(q => q.bestScore))}%`, v: null };
  }
  async function addHist(p, e) {
    const h = await histOf(p.id), last = h.list[h.list.length - 1];
    if (last && last.b.join() === e.b.join()) { if (e.pin && !last.pin) { last.pin = true; put(p.id, last); } return; }
    e.id = 'h' + e.t.toString(36); h.list.push(e); put(p.id, e);
    while (h.list.length > MAXH) { // thin out: drop the entry closest in training time to its neighbours, never the first, the last or a starred one
      let k = -1, bd = Infinity; for (let i = 1; i < h.list.length - 1; i++) { if (h.list[i].star) continue; const d = h.list[i + 1].g - h.list[i - 1].g; if (d < bd) { bd = d; k = i; } }
      if (k < 0) k = 0; const x = h.list.splice(k, 1)[0], c = A.hist(p.id); if (c) c.doc(x.id).delete().catch(() => { });
    }
    if (S.view === 'train' && S.tpid === p.id && $('#hist')) drawHist(p);
  }
  function put(pid, e) { const c = A.hist(pid); if (!c) return; const { id, ...d } = e; c.doc(id).set(d).catch(x => console.warn('history save', x && x.code)); }
  /* called at every save point: keeps a snapshot when the best brains changed, at most about every 100 generations */
  function keepHistory(tr, p, final) {
    if (!tr.pops.some(q => q.bestEver) || !p.mem || !p.mem.some(Boolean)) return;
    if (!final && tr.gen - (tr.histGen ?? 0) < 100) return;
    tr.histGen = tr.gen; const r = rateNow(tr, p);
    addHist(p, { t: Date.now(), g: p.gensTotal || tr.gen, r: r.txt, b: p.mem.slice(), sig: A.pzSig(p) });
  }
  const when = t => { const d = new Date(t), n = new Date(); return (d.toDateString() === n.toDateString() ? 'Today' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
  async function drawHist(p) {
    const h = await histOf(p.id), el = $('#hist'); if (!el || A.curPz() !== p) return;
    const now = (p.mem || []).join(), L = h.list.slice().reverse();
    el.innerHTML = `<p class="small muted" style="margin:0 0 6px">A snapshot is kept about every 100 generations when their best brains change (the latest ${MAXH}, spread over time). Star one to keep it for good.</p>` + (L.length ? `<div class="list">${L.map(e => `<div class="it" style="align-items:flex-start"><button data-hs="${e.id}" aria-label="${e.star ? 'Unstar' : 'Star'}" style="min-width:36px;padding:0;${e.star ? 'color:var(--c)' : 'opacity:.6'}">${e.star ? '★' : '☆'}</button><div class="sp"><b>${e.g} generation${e.g === 1 ? '' : 's'}</b>${e.b.join() === now ? ' <span class="tag ok">Current</span>' : ''}<div class="small">${esc(cap(e.r))}${e.sig !== A.pzSig(p) ? ' <span class="muted">(earlier layout)</span>' : ''}${e.test ? `<br>200-start test: ${esc(e.test)}` : ''}</div><div class="small muted">${esc(when(e.t))}</div></div><div class="row" style="flex-direction:column;align-items:stretch"><button data-ht="${e.id}">Test</button>${e.b.join() === now ? '' : `<button data-hr="${e.id}">Go back</button>`}</div></div>`).join('')}</div>` : '<p class="small muted">Nothing yet. Snapshots start with your next training session.</p>');
    const get = id => h.list.find(e => e.id === id);
    el.querySelectorAll('[data-hs]').forEach(b => b.onclick = () => { const e = get(b.dataset.hs); e.star = !e.star; put(p.id, e); drawHist(p); });
    el.querySelectorAll('[data-ht]').forEach(b => b.onclick = async () => {
      const e = get(b.dataset.ht), T = await runTest(p, e.b.map(x => SL.decodeBrain(x)), `brains from ${e.g} generations`); if (!T) return;
      const r = T.res; e.test = p.goal === 'tag' ? r.it.map((v, s) => `${S.crew[s].name} ${v}s as it`).join(', ') : p.goal === 'survive' && r.mode !== 'race' ? `everyone survived ${pct(r.team, r.n)}` : r.mode === 'shared' ? `solved ${pct(r.team, r.n)}` : r.ok.map((v, s) => `${S.crew[s].name} ${pct(v, r.n)}`).join(', ');
      put(p.id, e); refresh();
    });
    el.querySelectorAll('[data-hr]').forEach(b => b.onclick = () => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again'; return; }
      restore(p, get(b.dataset.hr));
    });
  }
  async function restore(p, e) {
    A.commitCareer(true); // what they know now is saved and kept in the history first
    if (p.mem && p.mem.some(Boolean)) await addHist(p, { t: Date.now(), g: p.gensTotal || 0, r: S.trainer ? rateNow(S.trainer, p).txt : 'before going back', b: p.mem.slice(), sig: A.pzSig(p) });
    A.dropTrainer(); S.consolQ = S.consolQ.filter(id => id !== p.id);
    p.mem = e.b.slice(); p.memAt = Date.now(); p.memPin = true; A.persist('pz', p);
    await A.openTrain(p.id);
    toast(`<b>Went back to the brains from ${e.g} generations</b><div class="small">Training on this puzzle continues from them. The brains you had are still in the history, and records stay.</div>`);
  }

  /* ---------- backups: everything a brain wipe clears, for all three AIs at once ----------
     Each backup is its own collection in the account (one document per AI and level); the list of backups is the document "backups". */
  const MAXB = 6;
  const sumOf = () => [S.crew.reduce((a, c) => a + (c.gens || 0), 0), S.puzzles.reduce((a, p) => a + (p.gensTotal || 0), 0)].join('/');
  const saveList = () => A.dbQueue('backups', { type: 'backups', data: { list: S.backups } });
  const dropBackup = async e => { S.backups = S.backups.filter(x => x !== e); saveList(); const c = A.bak(e.id); if (c) for (const d of (await c.get()).docs) await c.doc(d.id).delete(); };
  /* kind: 'you' (tapped), 'wipe' or 'restore' (made automatically). Resolves to { ok, why } */
  async function backup(kind, label) {
    S.backups = S.backups || [];
    if (!A.bak('x')) return { ok: false, why: 'your save isn’t available right now.' };
    // wiping all three in a row: the backup made before the first wipe already holds everything
    const last = S.backups[S.backups.length - 1]; if (kind === 'wipe' && last && last.kind === 'wipe' && last.after === sumOf() && Date.now() - last.t < 36e5) return { ok: true };
    try {
      if (S.trainer) A.commitCareer(true); await A.flushConsol();
      const id = 'b' + Date.now().toString(36), c = A.bak(id), docs = [];
      for (const x of S.crew) docs.push(['crew' + x.slot, { type: 'crew', data: A.serialCrew(x) }]);
      for (const p of S.puzzles) { const { d, spill } = A.pzDocs(p); docs.push(['p_' + p.id, { type: 'pz', data: d }]); spill.forEach((b, i) => { if (Object.keys(b).length) docs.push([`q${i}_${p.id}`, { type: 'pzb', b }]); }); }
      for (const [k, v] of docs) await c.doc(k).set(v);
      const back = await c.get(); if (back.docs.length !== docs.length) throw { code: 'incomplete' }; // read it back before calling it done
      const e = { id, t: Date.now(), kind, label, sum: sumOf(), lv: S.crew.map(x => SL.levelOf(x.xp)), nm: S.crew.map(x => x.name), n: S.puzzles.filter(p => p.mem && p.mem.some(Boolean)).length };
      S.backups.push(e); saveList();
      while (S.backups.length > MAXB) { const old = S.backups.find(x => x.kind !== 'you' && x !== e); if (!old) break; await dropBackup(old); } // only automatic ones are ever cleared out
      return { ok: true, e };
    } catch (x) { console.warn('backup', x && (x.code || x.message)); return { ok: false, why: x && x.code === 'quota_exceeded' ? 'the storage is full. Deleting an old backup makes room.' : 'saving it failed.' }; }
  }
  async function restoreBackup(e) {
    const c = A.bak(e.id); if (!c) return { ok: false, why: 'your save isn’t available right now.' };
    let docs; try { docs = (await c.get()).docs.map(d => [d.id, JSON.parse(JSON.stringify(d.data()))]); } catch (x) { return { ok: false, why: 'it couldn’t be read.' }; }
    const crew = docs.filter(d => d[1].type === 'crew').map(d => A.deCrew(d[1].data)); if (crew.length !== 3) return { ok: false, why: 'it’s incomplete.' };
    const b = await backup('restore', 'Before going back to a backup'); if (!b.ok) return { ok: false, why: `what you have now couldn’t be backed up first, because ${b.why}` };
    A.dropTrainer();
    const more = {}; for (const [, v] of docs) if (v.type === 'pzb') Object.assign(more, v.b);
    // names, personalities, layouts and settings stay as they are now; everything learned goes back
    for (const o of crew) { const x = S.crew[o.slot], have = new Set(x.tricks.map(t => t.id)); Object.assign(x, { brain: o.brain, brainTeam: o.brainTeam, xp: o.xp, gens: o.gens, solved: o.solved, skills: o.skills, tricks: x.tricks.concat(o.tricks.filter(t => !have.has(t.id))) }); }
    let gone = 0;
    for (const [, v] of docs) if (v.type === 'pz') {
      const o = A.unpack(v.data, more), p = S.puzzles.find(q => q.id === o.id); if (!p) { gone++; continue; }
      p.mem = o.mem || null; p.memAt = o.memAt; p.best = o.best || null; p.best0 = null; p.gensTotal = o.gensTotal; p.rates = o.rates || null; delete p.memPin; A.persist('pz', p);
    }
    A.persist('crew'); A.refreshHome(); return { ok: true, gone };
  }
  function openBackups(msg) {
    S.backups = S.backups || [];
    const can = !!A.bak('x'), L = S.backups.slice().reverse(), full = L.filter(e => e.kind === 'you').length >= MAXB - 1;
    const close = sheet(`<h3>Backups</h3>
      <p class="small muted" style="margin:0 0 10px">A backup keeps everything the crew has learned: every level’s brains, everyday brains, skills, XP and records. One is made for you before any wipe.</p>
      <div class="row"><button class="pri" id="bGo" ${can && !full ? '' : 'disabled'}>Back up now</button><span class="small" id="bMsg" style="flex:1">${esc(msg || (!can ? 'Your save isn’t available right now.' : full ? 'You have 5 backups. Delete one to make room.' : ''))}</span></div>
      <div class="list" style="margin-top:12px">${L.map(e => `<div class="it" style="display:block"><b>${esc(when(e.t))}</b><div class="small muted">${esc(e.label)} · ${e.n} trained level${e.n === 1 ? '' : 's'}</div><div class="small">${e.nm.map((n, i) => `${esc(n)} level ${e.lv[i]}`).join(' · ')}</div>
        <div class="row" style="margin-top:6px"><button data-br="${e.id}">Go back to this</button><button data-bd="${e.id}">Delete</button></div></div>`).join('') || '<p class="small muted">No backups yet.</p>'}</div>
      ${L.length ? '<p class="small muted">Going back replaces what they know now, which is backed up first. Names, personalities, layouts and settings don’t change.</p>' : ''}
      <div class="row" style="margin-top:14px"><span class="sp"></span><button id="bX">Close</button></div>`);
    const lock = t => { document.querySelectorAll('#overlay button').forEach(b => { b.disabled = true; }); $('#bMsg').textContent = t; }, sure = (b, t) => { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = t; return false; };
    const again = m => { if ($('#bMsg')) { close(); openBackups(m); } };
    $('#bX').onclick = close;
    $('#bGo').onclick = async () => { lock('Backing up…'); const r = await backup('you', 'Made by you'); again(r.ok ? 'Backed up.' : `Not backed up: ${r.why}`); };
    document.querySelectorAll('[data-br]').forEach(b => b.onclick = async () => { if (!sure(b, 'Tap again')) return; lock('Going back…'); const r = await restoreBackup(S.backups.find(e => e.id === b.dataset.br)); again(r.ok ? `Done. The crew is back to that backup.${r.gone ? ` ${r.gone} level${r.gone === 1 ? ' that was' : 's that were'} deleted since then ${r.gone === 1 ? 'was' : 'were'} skipped.` : ''}` : `Nothing changed: ${r.why}`); });
    document.querySelectorAll('[data-bd]').forEach(b => b.onclick = async () => { if (!sure(b, 'Tap again')) return; lock('Deleting…'); try { await dropBackup(S.backups.find(e => e.id === b.dataset.bd)); again('Deleted.'); } catch (x) { again('Couldn’t delete it. Try again.'); } });
  }

  /* ---------- crew scorecard ---------- */
  const NS = 40;
  function scoreItems() { return S.puzzles.filter(p => p.goal !== 'tag' && p.goal !== 'hide' && p.mem && p.mem.some(Boolean) && !SL.validate(p).length); }
  const cell = (p, r) => !r ? null : SL.effectiveMode(p) === 'shared' && (p.goal !== 'survive' || (p.surviveNeed || 'all') === 'all') ? r.team / r.n : r.ok.reduce((a, b) => a + b, 0) / (3 * r.n);
  function openScore() {
    const items = scoreItems(), draw = () => {
      const run = S.scoring, runs = S.score, last = runs[runs.length - 1], prev = runs[runs.length - 2];
      const row = (R, pid) => R && R.rows.find(x => x.pid === pid);
      const close = sheet(`<h3>Crew scorecard</h3>
        <p class="small muted" style="margin:0 0 10px">Every trained level on ${NS} starts, twice: once with each AI’s memory of that level, and once with its everyday solo or team brain. The everyday brain is where forgetting would show. Tag and hide & seek are left out, since they only play against each other.</p>
        ${run ? `<div class="row"><div class="bar"><i id="sP" style="width:${100 * run.k}%;background:var(--line)"></i></div><span class="small">Testing…</span></div>` : `<div class="row"><button class="pri" id="sGo" ${items.length ? '' : 'disabled'}>${last ? 'Run it again' : 'Run the scorecard'}</button>${last ? `<span class="small muted">Last run ${esc(when(last.t))}</span>` : ''}</div>`}
        ${!items.length ? '<p class="small">Train a level first, then come back.</p>' : ''}
        ${last ? `<div class="list" style="margin-top:12px">${items.filter(p => row(last, p.id)).map(p => {
          const r = row(last, p.id), q = row(prev, p.id), m = cell(p, r.mem), n = cell(p, r.now), pn = q && q.sig === r.sig ? cell(p, q.now) : null, same = !q || q.sig === r.sig;
          const se = pn == null || n == null ? 1 : Math.sqrt((pn * (1 - pn) + n * (1 - n) + .02) / NS), d = pn == null || n == null ? 0 : n - pn, big = Math.abs(d) > 2 * se && Math.abs(d) >= .1;
          const hist = runs.map(R => row(R, p.id)).filter(x => x && x.sig === r.sig).map(x => cell(p, x.now)).filter(v => v != null).slice(-10);
          return `<div class="it" style="display:block"><div class="row"><b class="sp">${esc(p.name)}</b>${big ? `<span class="tag" style="border-color:${d < 0 ? 'var(--hot)' : 'var(--go)'};color:${d < 0 ? '#ff8fa3' : 'var(--go)'}">${d < 0 ? 'Forgetting?' : 'Better'} ${d > 0 ? '+' : ''}${Math.round(100 * d)}</span>` : ''}</div>
            ${[['Memory of this level', m, 'var(--line)'], [`Everyday ${SL.isTeamPz(p) ? 'team' : 'solo'} brain`, n, 'var(--go)']].map(([l, v, c]) => `<div class="row small" style="margin-top:4px;flex-wrap:nowrap"><span class="muted" style="width:142px;flex:none">${l}</span><div class="bar"><i style="width:${v == null ? 0 : 100 * v}%;background:${c}"></i></div><b style="width:40px;text-align:right;flex:none">${v == null ? '–' : Math.round(100 * v) + '%'}</b></div>`).join('')}
            ${hist.length > 1 ? `<div class="small muted" style="margin-top:4px">Everyday brain over time: ${hist.map(v => Math.round(100 * v) + '%').join(' → ')}</div>` : !same ? '<div class="small muted" style="margin-top:4px">The level changed since the run before.</div>' : ''}</div>`;
        }).join('')}</div><p class="small muted">Scores are the share of starts solved or survived, by the team on team levels and averaged over the three AIs otherwise. With ${NS} starts, changes under about 20 points are often luck, so only bigger ones are flagged.</p>` : ''}
        <div class="row" style="margin-top:14px"><span class="sp"></span><button id="sX">Close</button></div>`);
      $('#sX').onclick = close;
      if ($('#sGo')) $('#sGo').onclick = async () => {
        S.scoring = { k: 0 }; draw();
        try {
          const rows = await A.jobTh().job('score', { n: NS, items: items.map(p => ({ pid: p.id, pz: A.litePz(p), mem: [0, 1, 2].map(s => A.memOf(p, s)), now: [0, 1, 2].map(s => everyday(p, s)) })) }, k => { if (S.scoring) S.scoring.k = k; const b = $('#sP'); if (b) b.style.width = 100 * k + '%'; });
          rows.forEach(r => { const p = S.puzzles.find(q => q.id === r.pid); r.sig = p ? A.pzSig(p) : ''; });
          S.score.push({ t: Date.now(), rows }); if (S.score.length > 20) S.score.shift();
          A.dbQueue('score', { type: 'score', data: { runs: S.score } });
        } catch (e) { console.warn(e); toast('<b>The scorecard didn’t finish</b><div class="small">Something went wrong while running it. Try again.</div>'); }
        S.scoring = null; if ($('#sX')) draw(); else toast('<b>Crew scorecard ready</b><div class="small">Open it from the home screen.</div>');
      };
    };
    draw();
  }

  /* ---------- vision legend, background chip ---------- */
  function legend() {
    const el = $('#legend'); if (!el) return; if (S.tv.see == null) { el.innerHTML = ''; return; }
    const K = SL.SEE_COLORS, p = A.curPz(), L = [['Wall', K.wall], ['Climbable', K.climb]];
    if (p.boxes.length) L.push(['Box', K.box]); if (p.boxes.some(b => b.heavy)) L.push(['Heavy box', K.heavy]); if (p.boxes.some(b => b.cargo)) L.push(['Cargo', K.cargo]);
    if (SL.effectiveMode(p) !== 'race') L.push([p.goal === 'tag' || p.goal === 'hide' ? 'Same side' : 'Teammate', K.mate]); if (p.goal === 'tag' || p.goal === 'hide') L.push(['Opponent', K.foe]); if (p.goal === 'horde') L.push(['Enemy', K.foe]); if (p.bars.length) L.push(['Barricade', K.board]);
    if (p.drones.length) L.push(['Drone', K.drone]); if (p.coins.length) L.push(['Coin', K.coin]); if (p.targets.length) L.push(['Target', K.target]); if (p.keys.length) L.push(['Key', K.key]); if (p.plats.length) L.push(['Platform', K.plat]); if (p.pits.length || p.traps.length) L.push(['Hole', K.hole]);
    if (p.levers.length) L.push(['Lever', K.lever]); if (p.teles.length) L.push(['Teleporter', K.tele]); if (p.belts.length) L.push(['Conveyor', K.belt]); if (p.mud.length) L.push(['Mud', K.mud]);
    L.push(['Compass', '#ff9de2']);
    el.innerHTML = `<div class="small" style="display:flex;flex-wrap:wrap;gap:4px 12px;margin:6px 0">${L.map(([n, c]) => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${c};margin-right:5px"></span>${n}</span>`).join('')}</div>`;
  }
  function updChip() {
    const el = $('#chip'); if (!el) return; const tr = S.trainer, p = tr && S.puzzles.find(q => q.id === S.tpid);
    const on = tr && p && !tr.finished && !tr.waiting && !S.tv.paused;
    if (!on) { if (el.innerHTML) el.innerHTML = ''; return; }
    const rs = tr.runStart || 0, k = tr.gen - rs, n = tr.runN || tr.cap;
    if (!el.firstChild) { el.innerHTML = `<div class="toast" style="border-color:var(--go);margin-top:12px"><div class="sp"><b id="chT"></b><div class="small muted" id="chG"></div><div class="bar" style="margin-top:6px"><i id="chB" style="background:var(--go)"></i></div></div><div class="row" style="flex-direction:column;gap:6px"><button id="chO">Watch</button><button id="chP">Stop</button></div></div>`;
      $('#chO').onclick = () => A.setView('train', S.tpid);
      $('#chP').onclick = () => { const t = S.trainer; if (!t) return; t.waiting = true; S.tv.paused = true; t.drive(false, 0); A.commitCareer(true); updChip(); toast('<b>Training stopped</b><div class="small">Progress is saved. Open the puzzle to carry on.</div>'); }; }
    $('#chT').textContent = 'Training ' + p.name; $('#chG').textContent = `Generation ${k} of ${n}`; $('#chB').style.width = Math.min(100, 100 * k / n) + '%';
  }

  /* ---------- play alongside ---------- */
  function openPlay() {
    const p = A.curPz(), race = SL.effectiveMode(p) === 'race', adv = p.goal === 'tag' || p.goal === 'hide';
    const close = sheet(`<h3>Play</h3><p style="margin:0 0 10px">${race ? 'You race the other two. Everyone gets their own copy of the puzzle, drawn together.' : adv ? 'Take over one of them in a match against the others’ best brains.' : 'Take over one of them and play as their teammate. The other two use their current best brains.'} Training waits while you play, and nothing you do teaches them or counts as a record.</p>
      <div class="fld"><span class="lbl">Play as</span><div class="chips">${S.crew.map((c, i) => `<button data-pa="${i}" style="color:${col(i)}">${esc(c.name)}${p.goal === 'hide' ? ` (${p.roles[i]})` : ''}</button>`).join('')}</div></div>
      <div class="row" style="margin-top:12px"><span class="sp"></span><button id="paX">Cancel</button></div>`);
    $('#paX').onclick = close;
    document.querySelectorAll('[data-pa]').forEach(b => b.onclick = () => { close(); startPlay(p, +b.dataset.pa); });
  }
  const KEYS = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' }, ACT = { Space: 'jump', KeyE: 'grab', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyQ: 'throw', KeyF: 'build', Digit1: 'p0', Digit2: 'p1', Digit3: 'p2', KeyX: 'fire', KeyR: 'reload' };
  function startPlay(p, slot) {
    const race = SL.effectiveMode(p) === 'race', t = p.tools, el = document.createElement('div'); el.id = 'playv';
    const btn = [t.shoot && ['fire', 'Fire'], t.shoot && ['reload', 'Reload'], t.jump && ['jump', 'Jump'], (t.grab || p.levers.length || p.bars.length || (p.revive && p.goal === 'horde') || (p.shops.length && p.goal === 'horde')) && ['grab', p.shops.length && p.goal === 'horde' ? 'Use / buy' : p.revive && p.goal === 'horde' && !race ? (p.bars.length ? 'Fix / revive' : 'Revive') : p.bars.length ? (t.grab && p.boxes.length ? 'Grab / fix' : 'Repair') : p.levers.length && !t.grab ? 'Pull' : 'Grab'], t.sprint && ['sprint', 'Sprint'], t.throw && ['throw', 'Throw'], t.build && ['build', 'Build'], ...(p.pings && !race ? [['p0', 'Ping 1'], ['p1', 'Ping 2'], ['p2', 'Ping 3']] : [])].filter(Boolean);
    el.style.cssText = 'position:fixed;inset:0;z-index:55;background:var(--bg);display:flex;flex-direction:column;padding:calc(6px + env(safe-area-inset-top)) 10px calc(10px + env(safe-area-inset-bottom));touch-action:none;user-select:none;-webkit-user-select:none';
    el.innerHTML = `<div class="row"><b class="disp sp" style="font-size:18px;color:${col(slot)}">You are ${esc(S.crew[slot].name)}</b><button id="plX">Exit</button></div>
      <div style="display:flex;justify-content:center;margin:6px 0"><canvas id="plC" aria-label="Game"></canvas></div><div id="plS" class="small" style="min-height:42px;text-align:center"></div>
      <div style="flex:1;display:flex;align-items:center;justify-content:space-between;gap:12px"><div id="plJ" aria-label="Joystick" style="width:140px;height:140px;border-radius:50%;border:2px solid rgba(143,208,255,.5);background:rgba(143,208,255,.08);position:relative;flex:none;touch-action:none"><i id="plK" style="position:absolute;left:44px;top:44px;width:52px;height:52px;border-radius:50%;background:var(--line);opacity:.85"></i></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;max-width:200px">${btn.map(([k, l]) => `<button data-pk="${k}" style="min-width:${k[0] === 'p' ? 58 : 88}px;min-height:${k[0] === 'p' ? 44 : 56}px;padding:0 6px;touch-action:none;${k[0] === 'p' ? 'border-color:' + SL.PING_COLORS[+k[1]] + ';font-size:14px' : ''}">${l}</button>`).join('')}</div></div>`;
    document.body.appendChild(el);
    const P = S.play = { p, slot, race, in: { x: 0, y: 0, held: {}, tap: {} }, acc: 0, el, cnt: 2.2, W: null, over: false }, I = P.in, F = SL.fields(p);
    const J = $('#plJ'), K = $('#plK'); let jid = null;
    const mv = e => { const r = J.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 56, y = (e.clientY - r.top - r.height / 2) / 56; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } I.x = x; I.y = y; K.style.transform = `translate(${x * 44}px,${y * 44}px)`; };
    J.onpointerdown = e => { jid = e.pointerId; J.setPointerCapture(jid); mv(e); }; J.onpointermove = e => { if (e.pointerId === jid) mv(e); };
    J.onpointerup = J.onpointercancel = () => { jid = null; I.x = I.y = 0; K.style.transform = ''; };
    const down = k => { I.held[k] = true; I.tap[k] = true; }, up = k => { I.held[k] = false; };
    el.querySelectorAll('[data-pk]').forEach(b => { b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); down(b.dataset.pk); b.classList.add('on'); }; b.onpointerup = b.onpointercancel = () => { up(b.dataset.pk); b.classList.remove('on'); }; b.oncontextmenu = e => e.preventDefault(); });
    const kd = {}, axis = () => { I.x = (kd.r ? 1 : 0) - (kd.l ? 1 : 0); I.y = (kd.d ? 1 : 0) - (kd.u ? 1 : 0); const m = Math.hypot(I.x, I.y); if (m > 1) { I.x /= m; I.y /= m; } };
    P.key = e => { const on = e.type === 'keydown'; if (KEYS[e.code]) { kd[KEYS[e.code]] = on; axis(); e.preventDefault(); } else if (ACT[e.code]) { if (on && !e.repeat) down(ACT[e.code]); if (!on) up(ACT[e.code]); e.preventDefault(); } else if (on && e.code === 'Escape') endPlay(); };
    addEventListener('keydown', P.key); addEventListener('keyup', P.key); $('#plX').onclick = endPlay;
    const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
    const human = (a, o) => {
      const m = Math.hypot(I.x, I.y); o.fill(0); const b = k => { const v = I.held[k] || I.tap[k] ? 1 : -1; I.tap[k] = false; return v; };
      if (m > .15) { const e = wrap(Math.atan2(I.y, I.x) - a.a); o[1] = Math.max(-1, Math.min(1, e / .53)); o[0] = Math.cos(e) * m; o[2] = Math.sin(e) * m; }
      o[3] = b('sprint'); o[4] = b('grab'); o[5] = b('jump'); o[6] = b('throw'); o[7] = b('build'); for (let k = 0; k < 3; k++) o[10 + k] = b('p' + k);
      o[13] = b('fire'); o[14] = b('reload');
    };
    P.start = () => {
      const ws = current(p).map(w => w || new Float32Array(p.goal === 'tag' ? 2 * SL.NW : SL.NW)), seed = (Math.random() * 1e9) | 0, it = Math.floor(Math.random() * 3), role = s => p.goal === 'tag' ? (s === it ? 'seeker' : 'hider') : p.roles[s], ban = p.banned || {};
      P.W = race ? new SL.Group([0, 1, 2].map(s => new SL.World(p, [{ slot: s, w: ws[s], role: role(s) }], seed, F, ban))) : new SL.World(p, [0, 1, 2].map(s => ({ slot: s, w: ws[s], role: role(s) })), seed, F, ban);
      P.W.agents.find(a => a.slot === slot).human = human; P.over = false; P.cnt = 2.2; P.acc = 0; I.tap = {};
    };
    P.c = A.fitCanvas($('#plC'), p.w, p.h, .56); P.cam = new SL.Cam($('#plC'), p.w, p.h, P.c); P.big = SL.bigLevel(p); P.start();
  }
  function endPlay() { const P = S.play; if (!P) return; removeEventListener('keydown', P.key); removeEventListener('keyup', P.key); P.el.remove(); S.play = null; }
  function playFrame(now, dt) {
    const P = S.play, W = P.W, cv = $('#plC'); if (!cv) { S.play = null; return; }
    if (P.cnt > 0) P.cnt -= dt; else if (!W.done) { P.acc += dt * 15; while (P.acc >= 1 && !W.done) { W.step(); P.acc--; } }
    const ctx = cv.getContext('2d'); if (P.big) { P.cam.follow(A.inView(W, P.slot), dt, true, P.camW !== W); P.camW = W; } // on a big level the view stays on you
    P.cam.draw(ctx, A.DPR(), (ctx, c) => SL.drawWorld(ctx, W, c, W.done ? 1 : Math.min(1, P.acc), now / 1000, { names: A.names().map((n, i) => i === P.slot ? 'You' : n) })); ctx.setTransform(A.DPR(), 0, 0, A.DPR(), 0, 0);
    if (P.cnt > 0) { ctx.fillStyle = '#fff'; ctx.font = '700 44px "Chakra Petch", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(P.cnt > 1.5 ? 'Ready' : P.cnt > .75 ? 'Set' : 'Go', P.p.w * P.c / 2, P.p.h * P.c / 2); }
    const st = $('#plS'), me = W.agents.find(a => a.slot === P.slot);
    if (W.done && !P.over) {
      P.over = true; const g = P.p.goal, R = W.results.slice().sort((a, b) => a.slot - b.slot);
      const say = r => { const n = r.slot === P.slot ? 'You' : esc(S.crew[r.slot].name), t = (r.time / 15).toFixed(1); return `<span style="color:${col(r.slot)}">${n}</span> ${g === 'tag' ? (r.itTime / 15).toFixed(1) + 's as it' : g === 'survive' ? (r.out ? `out at ${(r.outT / 15).toFixed(1)}s` : 'survived') : g === 'hide' ? (r.role === 'seeker' ? r.success ? 'caught everyone in ' + t + 's' : 'missed someone' : r.out ? 'caught' : 'got away') : P.race ? (r.success ? t + 's' : r.score + '%') : ''}`.trim(); };
      const team = !P.race && (g === 'reach' || g === 'deliver' || g === 'collect' || g === 'shoot' || g === 'horde') ? (R.some(r => r.success) ? `<b>Solved in ${(W.t / 15).toFixed(1)}s</b>` : '<b>Time’s up</b>') : '';
      st.innerHTML = `${team || R.map(say).join(' · ')}<div class="row" style="justify-content:center;margin-top:6px"><button class="pri" id="plA">Play again</button></div>`; st.dataset.v = ''; $('#plA').onclick = P.start;
    } else if (!W.done) {
      const mw = (W.worlds || [W]).find(w => w.agents.includes(me)); // in a race everyone has their own points
      const left = Math.max(0, Math.ceil((W.T - W.t) / 15)), txt = me.out ? `You’re out (${WHY[me.why] || me.why}). The others play on.` : `${SL.GOALS[P.p.goal]} · ${left}s left${W.agents && me.mag != null && P.p.tools.shoot ? ` · ${me.relT > 0 ? 'reloading' : `${me.mag} loaded${me.spare < 0 ? '' : `, ${me.spare} spare`}`}` : ''}${me.role ? me.role === 'seeker' ? ' · you’re the seeker' : '' : ''}${me.frozenT > 0 ? ' · frozen' : ''}${mw && mw.shops.length ? ` · ${mw.pts} points` : ''}${me.down ? ` · you’re down, ${Math.ceil(me.down / 15)}s left` : ''}`;
      if (st.dataset.v !== txt) { st.dataset.v = txt; st.textContent = txt.replace('you’re the seeker', P.p.goal === 'tag' ? 'you’re it' : 'you’re the seeker'); }
    }
  }
  async function dropHist(pid) { const h = await histOf(pid), c = A.hist(pid); S.histC.delete(pid); if (c) for (const e of h.list) c.doc(e.id).delete().catch(() => { }); }
  /* called after a wipe: if nothing is trained before the next wipe, one backup covers both */
  const wiped = () => { const e = S.backups && S.backups[S.backups.length - 1]; if (e && e.kind === 'wipe') { e.after = sumOf(); saveList(); } };
  return { wiped, backup, openBackups, dropHist, histOf, testsTab, keepHistory, openScore, legend, updChip, openPlay, playFrame, runTest, current };
};
})(typeof window !== 'undefined' ? window : globalThis);
