/* Sim Lab — app shell: storage, home, crew, builder, training view, tutorial. */
{
const SL = window.SL;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DPR = () => Math.min(2, window.devicePixelRatio || 1);
const clone = o => JSON.parse(JSON.stringify(o));

const S = {
  view: 'home', puzzles: [], crew: null, meta: { tut: false }, pid: null,
  trainer: null, tpid: null, ready: false, dirty: new Set(), undo: [], tool: 'wall', showIssues: false,
  tv: { gate: 1, mode: 'best', speed: 4, paused: false, follow: true, replay: null, spec: null, label: '', raceSlot: -1, acc: 0, racc: 0, hold: 0, tab: 'hl', open: [false, false, false] },
  toasts: [], toastOn: false
};
const names = () => S.crew.map(c => c.name);

/* ---------------- storage ---------------- */
const LS = 'simlab.v1';
/* a brain that appears several times in a save (records, replays, memory) is stored once, under a fingerprint of its content */
const finger = t => { let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = a * 33 ^ c; b = b * 31 ^ c; a |= 0; b |= 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
function pack(o) {
  const tab = {}, at = new Map();
  const walk = v => typeof v === 'string' ? (v.length > 2000 ? (at.has(v) || (at.set(v, finger(v)), tab[at.get(v)] = v), '\u0001' + at.get(v)) : v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  if (o.mem) walk(o.mem); // memories come first, so they always stay in the main document
  const r = walk(o); if (at.size) r._b = tab; return r;
}
function unpack(o, more) {
  if (!o || !o._b) return o; const tab = Object.assign({}, more, o._b);
  const walk = v => typeof v === 'string' ? (v[0] === '\u0001' ? tab[v.slice(1)] || null : v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  const { _b, ...rest } = o; const r = walk(rest);
  // a replay whose brain didn't make it into the save is dropped rather than shown wrong
  if (r.best) { const ok = x => x && x.spec && x.spec.specs.every(q => q.w); if (r.best.replays) r.best.replays = r.best.replays.map(x => ok(x) ? x : null); if (r.best.teamReplay && !ok(r.best.teamReplay)) r.best.teamReplay = null; if (r.best.surv) for (const e of [r.best.surv.team, ...r.best.surv.solo]) if (e) for (const k of ['spec', 'miss']) if (e[k] && !e[k].specs.every(q => q.w)) e[k] = null; }
  return r;
}
/* account documents hold at most 256 KB: brains beyond about 190 KB go to a second (and third) document beside the puzzle's */
function pzDocs(p) {
  const d = serialPuzzle(p), spill = [{}, {}]; let n = 0;
  if (d._b) { const keep = {}; for (const [k, v] of Object.entries(d._b)) { const slot = Math.floor(n / 190000); n += v.length; if (slot === 0) keep[k] = v; else spill[Math.min(1, slot - 1)][k] = v; } d._b = keep; }
  return { d, spill };
}
function savePz(p) {
  const { d, spill } = pzDocs(p);
  spill.forEach((b, i) => { const id = `pzb${i}_${p.id}`; if (Object.keys(b).length) { (S.spill = S.spill || new Set()).add(id); dbQueue(id, { type: 'pzb', b }); } else if (S.spill && S.spill.has(id)) { S.spill.delete(id); dbQueue(id, null); } });
  dbQueue('pz_' + p.id, { type: 'pz', data: d });
}
const serialPuzzle = p => { const o = clone(p); delete o.best0; return pack(o); };
const serialCrew = c => ({ slot: c.slot, name: c.name, preset: c.preset, custom: !!c.custom, traits: c.traits, brain: SL.encodeBrain(c.brain), brainTeam: SL.encodeBrain(c.brainTeam), xp: c.xp, gens: c.gens, solved: c.solved, tricks: c.tricks,
  skills: Object.fromEntries(Object.entries(c.skills || {}).filter(([, v]) => v && v.w).map(([k, v]) => [k, { w: SL.encodeBrain16(v.w), pz: v.pz, gen: v.gen }])) });
const deCrew = o => Object.assign({ xp: 0, gens: 0, solved: [], tricks: [] }, o, { brain: SL.decodeBrain(o.brain), brainTeam: SL.decodeBrain(o.brainTeam), traits: Object.assign({}, SL.PRESETS.methodical, o.traits),
  skills: Object.fromEntries(Object.entries(o.skills || {}).map(([k, v]) => [k, { w: SL.decodeBrain(v.w), pz: v.pz, gen: v.gen }]).filter(([, v]) => v.w)) });
/* a second copy in local storage, for when the real save can't be reached. Writing it takes a moment, so once the real save is live it's only refreshed on leaving */
function saveLocal(leaving) {
  if (S.frozen || (dbLive && !leaving)) return;
  try { localStorage.setItem(LS, JSON.stringify({ puzzles: S.puzzles.map(serialPuzzle), crew: S.crew.map(serialCrew), meta: S.meta })); } catch (e) { }
}
function loadLocal() {
  try { const j = JSON.parse(localStorage.getItem(LS)); if (j && j.crew && j.puzzles) { j.puzzles = j.puzzles.map(p => unpack(p)); return j; } } catch (e) { }
  return null;
}
let col = null, dbLive = false, db = null, uid0 = null;
const pend = new Map(), chain = new Map();
function dbQueue(id, data) {
  if (!dbLive || S.frozen) return;
  clearTimeout(pend.get(id) && pend.get(id).t);
  const t = setTimeout(() => {
    pend.delete(id);
    const prev = chain.get(id) || Promise.resolve();
    chain.set(id, prev.then(() => data === null ? col.doc(id).delete() : col.doc(id).set(data)).catch(e => { console.warn('save failed', e && e.code); if (!S.saveWarned && e && (e.code === 'invalid_argument' || e.code === 'quota_exceeded')) { S.saveWarned = true; toast(`<b style="color:var(--hot)">Couldn’t save</b><div class="small">Part of your lab is too big to store (${esc(id)}). It’s still on this screen, but it may not be here next time.</div>`); } }));
  }, 500);
  pend.set(id, { t });
}
const settle = async () => { while (pend.size) await new Promise(r => setTimeout(r, 120)); await Promise.all(chain.values()); };
function persist(kind, obj) {
  saveLocal();
  if (!dbLive) S.dirty.add(kind === 'pz' || kind === 'pzdel' ? 'pz_' + obj.id : kind);
  if (kind === 'pz') savePz(obj);
  else if (kind === 'pzdel') { dbQueue('pz_' + obj.id, null); for (const i of [0, 1]) if (S.spill && S.spill.has(`pzb${i}_${obj.id}`)) dbQueue(`pzb${i}_${obj.id}`, null); tools.dropHist(obj.id); recap.drop(obj.id); }
  else if (kind === 'crew') for (const c of S.crew) dbQueue('crew' + c.slot, { type: 'crew', data: serialCrew(c) });
  else if (kind === 'meta') dbQueue('meta', { type: 'meta', data: S.meta });
}
function pushAll() {
  for (const p of S.puzzles) savePz(p);
  for (const c of S.crew) dbQueue('crew' + c.slot, { type: 'crew', data: serialCrew(c) });
  dbQueue('meta', { type: 'meta', data: S.meta });
}
/* the app waits for the account save before showing the tutorial or allowing edits (max 8s) */
/* one-time: races now share start A, so Sage's and Jinx's old race records from other starts aren't comparable */
function migrateSameStart() {
  if (S.meta.sameStart1) return;
  for (const p of S.puzzles) {
    if (SL.effectiveMode(p) !== 'race' || !p.best || p.best.adv) continue;
    const a = p.spawns[0];
    for (const s of [1, 2]) {
      const sp = p.spawns[s]; if (sp && a && sp.x === a.x && sp.y === a.y) continue;
      if (p.best.firsts) p.best.firsts[s] = null;
      if (p.best.records) p.best.records[s] = null;
    }
    delete p.best.bestTime; delete p.best.bestBy;
    (p.best.records || []).forEach((t, k) => { if (t != null && (p.best.bestTime == null || t < p.best.bestTime)) { p.best.bestTime = t; p.best.bestBy = k; } });
    persist('pz', p);
  }
  S.meta.sameStart1 = true; persist('meta');
}
/* one-time: "everyone" now means all in the zone at the same moment, so older solves on those puzzles don't count */
function migrateAllAtOnce() {
  if (S.meta.allAtOnce1) return;
  for (const p of S.puzzles) if (p.goal === 'reach' && p.mode === 'shared' && p.teamNeed === 'all' && p.best) { p.best = null; persist('pz', p); }
  for (const p of S.puzzles) if (p.id === 'starter4') { p.blurb = 'All three have to be in the zone at the same time, but the door only opens while its plate is pressed. Something heavy needs to stay on it.'; persist('pz', p); }
  S.meta.allAtOnce1 = true; persist('meta');
}
/* exploits are banned by default, so cards only show the exceptions */
function banTags(p) {
  const b = p.banned || {}, extra = Object.keys(b).filter(k => b[k] && !SL.EXPLOITS[k] && SL.TRICKS[k]), allowed = Object.keys(SL.EXPLOITS).filter(k => !b[k]);
  return (extra.length ? `<span class="tag" style="border-color:var(--hot);color:#ff8fa3">${extra.map(k => esc(SL.TRICKS[k][0])).join(', ')} banned</span>` : '')
    + (allowed.length ? `<span class="tag" style="border-color:#ffd166;color:#ffd166">Exploit allowed: ${allowed.map(k => esc(SL.TRICKS[k][0])).join(', ')}</span>` : '');
}
/* exploits are banned by default: each exploit is banned once on every existing puzzle (new exploits added later get the same treatment) */
function migrateExploitBans() {
  const done = new Set(S.meta.exploitBans || []), todo = Object.keys(SL.EXPLOITS).filter(k => !done.has(k));
  if (!todo.length) return;
  for (const p of S.puzzles) {
    const need = todo.filter(k => !(p.banned || {})[k]); if (!need.length) continue;
    p.banned = Object.assign({}, p.banned); need.forEach(k => { p.banned[k] = true; }); persist('pz', p);
  }
  S.meta.exploitBans = [...done, ...todo]; persist('meta');
}
/* one-time (Dec 20): the user asked to start completely fresh. Progress is wiped; names, personalities, puzzle layouts and settings stay */
function migrateFreshStart() {
  if (S.meta.fresh1) return;
  for (const c of S.crew) Object.assign(c, { brain: null, brainTeam: null, xp: 0, gens: 0, solved: [], tricks: [], skills: {} });
  for (const p of S.puzzles) { p.best = null; p.mem = null; delete p.memAt; delete p.best0; persist('pz', p); }
  S.consolQ = []; S.consol = null; heroBrains = null;
  S.meta.fresh1 = true; persist('crew'); persist('meta');
}
/* one-time (Dec 20): tag became swap tag and hide & seek became tag-out with sight-only compasses, so old results don't carry over */
function migrateTagRules() {
  if (S.meta.tagRules2) return;
  const blurbs = { starter7: ['One seeker, two runners. The seeker learns to hunt, the runners learn to dodge.', 'Classic tag: whoever gets tagged is it, frozen for 2 seconds while the others scatter. Spend the least time as it.'],
    starter8: ['Hiders get a head start in the room. Will they learn to block the doorways?', 'Hiders get a head start. The seeker only knows what it can see, so the less a hider is seen the better. Will they learn to block the doorways?'] };
  for (const p of S.puzzles) {
    if (p.goal !== 'tag' && p.goal !== 'hide') continue;
    p.best = null; delete p.best0;
    const b = blurbs[p.id]; if (b && p.blurb === b[0]) p.blurb = b[1];
    persist('pz', p);
  }
  S.meta.tagRules2 = true; persist('meta');
}
/* one-time (Dec 24): the shooting-range levels join labs made before shooting existed */
function migrateRange() {
  if (!S.meta.bars2) { // repairs got slower (Dec 25): Board Up gets sturdier windows to stay fair, unless its boards were changed by hand
    const p = S.puzzles.find(q => q.id === 'starter13'); if (p && p.bars.length && p.bars.every(b => (b.n || 4) === 4)) { p.bars.forEach(b => { b.n = 6; }); persist('pz', p); }
    const h = S.puzzles.find(q => q.id === 'starter19'), n = SL.starterPuzzles().find(q => q.id === 'starter19'); // Safe House: more bullets and a fourth round, unless its rules were changed by hand
    if (h && n && h.horde && h.horde.rounds === 3 && h.horde.first === 4 && h.horde.more === 2 && h.gun && h.gun.mag === 5 && h.gun.spare === 0 && h.time === 75) { h.horde = n.horde; h.gun = n.gun; h.time = n.time; h.blurb = n.blurb; persist('pz', h); }
    S.meta.bars2 = true; persist('meta');
  }
  const ln = S.puzzles.find(q => q.id === 'starter22'); if (ln && !ln.gensTotal && ln.horde && ln.horde.rounds === 8 && ln.horde.first === 4) { ln.horde.rounds = 5; persist('pz', ln); } // its goal round came down the evening it arrived
  const want = [!S.meta.range1 && 'shoot', !S.meta.horde1 && 'horde', !S.meta.boards1 && 'boards', !S.meta.rescue1 && 'rescue', !S.meta.shop1 && 'shop', !S.meta.house1 && 'house', !S.meta.final1 && 'final', !S.meta.boss1 && 'boss'].filter(Boolean); if (!want.length) return;
  for (const p of SL.starterPuzzles()) if (want.includes(p.goal === 'horde' && (p.horde.boss || (p.gun && p.gun.kind)) ? 'boss' : p.horde && (p.horde.kinds || p.horde.win === 'endless') ? 'final' : p.shops.some(q => q.kind === 'door') ? 'house' : p.shops.length ? 'shop' : p.horde && p.horde.all && p.goal === 'horde' ? 'rescue' : p.bars.length ? 'boards' : p.goal) && !S.puzzles.some(q => q.id === p.id)) { S.puzzles.push(p); if (S.meta.pzOrder) S.meta.pzOrder.push(p.id); persist('pz', p); }
  S.meta.range1 = S.meta.horde1 = S.meta.boards1 = S.meta.rescue1 = S.meta.shop1 = S.meta.house1 = S.meta.final1 = S.meta.boss1 = true; persist('meta');
}
function markReady() {
  if (S.ready) return;
  S.ready = true;
  migrateSameStart();
  migrateAllAtOnce();
  migrateExploitBans();
  for (const p of S.puzzles) {
    const b = p.best; if (!b) continue;
    const L = pzSigLegacy(p), N = pzSig(p); if (L === N) continue;
    let ch = false; const fix = o => { if (o && o.sig === L) { o.sig = N; ch = true; } };
    (b.replays || []).forEach(fix); fix(b.teamReplay); fix(b.surv);
    if (ch) persist('pz', p);
  }
  for (const p of S.puzzles) if (p.droneSpeed) { (p.drones || []).forEach(d => { d.sp = +((d.sp || 1) * p.droneSpeed).toFixed(2); }); delete p.droneSpeed; persist('pz', p); }
  migrateFreshStart();
  migrateTagRules();
  migrateRange();
  const v = $('#veil'); if (v) v.remove();
  if (S.view === 'home') renderHome();
  setTimeout(() => move.onOpen(), 400);
}
async function connectDb() {
  const timer = setTimeout(markReady, 8000);
  const give = () => { clearTimeout(timer); markReady(); };
  try {
    if (!window.claude || !window.claude.use) return give();
    const [d, u] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!d || !u) return give();
    const uid = await u.id(); if (!uid) return give();
    db = d; uid0 = uid; col = d.collection('data/users/' + uid);
    let unsub = null, done = false;
    unsub = col.onSnapshot(snap => {
      if (done || snap.metadata.fromCache) return;
      done = true; dbLive = true;
      if (snap.empty) pushAll();
      else {
        const pz = [], crew = [];
        let meta = null;
        const more = {}; S.spill = new Set();
        for (const doc of snap.docs) { const v = doc.data(); if (v && v.type === 'pzb') { Object.assign(more, v.b); S.spill.add(doc.id); } }
        for (const doc of snap.docs) {
          const v = doc.data(); if (!v) continue;
          if (v.type === 'pz') pz.push(unpack(clone(v.data), more));
          else if (v.type === 'backups') S.backups = clone(v.data.list || []);
          else if (v.type === 'rival') (S.rivals = S.rivals || {})[v.data.id] = clone(v.data);
          else if (v.type === 'sim') (S.sims = S.sims || {})[v.data.id] = clone(v.data);
          else if (v.type === 'score') S.score = clone(v.data.runs || []);
          else if (v.type === 'crew') crew[v.data.slot] = deCrew(clone(v.data));
          else if (v.type === 'meta') meta = clone(v.data);
        }
        // the save wins; only things changed on this visit before it arrived are layered on top
        const local = new Map(S.puzzles.map(p => [p.id, p]));
        let list = pz.length ? pz : S.puzzles;
        for (const id of S.dirty) {
          if (!id.startsWith('pz_')) continue;
          const pid = id.slice(3), lp = local.get(pid);
          list = list.filter(p => p.id !== pid);
          if (lp) list.push(lp);
        }
        S.puzzles = sortPz(list);
        if (crew.filter(Boolean).length === 3 && !(S.trainer && S.dirty.has('crew'))) S.crew = crew;
        if (meta) { const tut = S.meta.tut || meta.tut; S.meta = Object.assign({}, meta, S.dirty.has('meta') ? S.meta : {}, { tut }); }
        sortPz(S.puzzles);
        saveLocal();
        for (const id of S.dirty) {
          if (id === 'meta') dbQueue('meta', { type: 'meta', data: S.meta });
          else if (id === 'crew' && S.trainer) for (const c of S.crew) dbQueue('crew' + c.slot, { type: 'crew', data: serialCrew(c) });
          else if (id.startsWith('pz_')) { const lp = local.get(id.slice(3)); lp ? savePz(lp) : dbQueue(id, null); }
        }
      }
      S.dirty.clear();
      give();
      if (S.view === 'home') renderHome();
      if (unsub) setTimeout(() => unsub(), 0);
    }, () => give());
  } catch (e) { give(); }
}
const sortPz = list => list.forEach(p => { p.pits = p.pits || []; p.traps = p.traps || []; p.plats = p.plats || []; p.bridges = p.bridges || []; for (const k of ['keys', 'levers', 'belts', 'teles', 'mud', 'targets', 'gates', 'bars', 'shops']) p[k] = p[k] || []; }) || list.sort((a, b) => {
  // your own order (kept in the settings document) comes first; levels from before that use their old position
  const O = S.meta.pzOrder || [], ia = O.indexOf(a.id), ib = O.indexOf(b.id);
  if (ia >= 0 || ib >= 0) return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib) || 0;
  return (a.order ?? 1e9) - (b.order ?? 1e9) || String(a.id).localeCompare(String(b.id));
});
const saveOrder = () => { S.meta.pzOrder = S.puzzles.map(p => p.id); persist('meta'); };

function boot() {
  const j = loadLocal();
  if (j) { S.crew = j.crew.map(deCrew); S.meta = Object.assign(S.meta, j.meta); S.puzzles = sortPz(j.puzzles); }
  else { S.puzzles = SL.starterPuzzles(); S.crew = SL.starterCrew(); }
  connectDb();
}

/* ---------------- views ---------------- */
function setView(v, pid) {
  if (S.view === 'train' && v !== 'train') { S.play = null; const t = S.trainer, on = t && !t.finished && !t.waiting && !S.tv.paused; commitCareer(!on); } // a running session keeps training while you're elsewhere in the app
  S.view = v; if (pid !== undefined) S.pid = pid;
  if (S.view !== 'sim') sims.leave();
  for (const id of ['home', 'build', 'train', 'sim', 'simb', 'arena']) $('#' + id).classList.toggle('hide', id !== v);
  window.scrollTo(0, 0);
  if (v === 'home') renderHome(); else if (v === 'build') renderBuild(); else if (v === 'sim') sims.render(); else if (v === 'simb') simed.render(); else if (v === 'arena') arena.render(); else renderTrain();
}
const curPz = () => S.puzzles.find(p => p.id === S.pid);

/* ---------- home ---------- */
const HERO = SL.fromMap([
  '..............',
  '..b....-...b..',
  '..>..A....@...',
  '.....--...@..o',
  '...o.....B....',
  '.C.....b...--.',
  '..............'], { goal: 'collect', mode: 'shared', time: 20, tools: { sprint: true, grab: true, jump: true } });
let hero = null, heroSeed = 1, heroBrains = null;
function heroWorld() {
  if (!heroBrains) { const t = new SL.Trainer(HERO, S.crew, { P: 1, seed: 99, noRate: true }); heroBrains = [0, 1, 2].map(s => t.pops[s].members[0]); }
  const specs = [0, 1, 2].map(s => ({ slot: s, w: S.crew[s].brain || heroBrains[s] }));
  hero = { W: new SL.World(HERO, specs, heroSeed++), acc: 0, c: 0 };
}

function renderTop() {
  const tb = $('#topbar');
  if (S.view === 'home') {
    tb.innerHTML = `<h1>Sim Lab</h1><span class="sp"></span><button class="ghost" id="tutB">Guide</button>`;
    $('#tutB').onclick = () => SL.openGuide({ $, sheet, esc, tutorial: () => openTutorial(0) });
  } else if (S.view === 'sim') sims.top(tb); else if (S.view === 'simb') simed.top(tb); else if (S.view === 'arena') arena.top(tb);
  else if (S.view === 'build') {
    const p = curPz();
    tb.innerHTML = `<button class="icon ghost" id="back" aria-label="Back to lab">←</button>
      <input id="pzName" type="text" value="${esc(p.name)}" aria-label="Puzzle name" style="flex:1;background:transparent;border:0;border-bottom:1.5px solid rgba(143,208,255,.4);min-height:40px;font:700 19px 'Chakra Petch';padding:0 2px">
      <button class="icon" id="setB" aria-label="Puzzle settings">⚙</button><button class="pri" id="goB">Train</button>`;
    $('#back').onclick = () => setView('home');
    $('#pzName').oninput = e => { p.name = e.target.value.slice(0, 40) || 'Untitled'; persist('pz', p); };
    $('#setB').onclick = openSettings;
    $('#goB').onclick = startTrainingFromBuilder;
  } else {
    const p = curPz();
    tb.innerHTML = `<button class="icon ghost" id="back" aria-label="Back to lab">←</button><h1 style="font-size:20px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</h1><span class="status" id="stat"></span>`;
    $('#back').onclick = () => setView('home');
  }
}

function pzStatus(p) {
  const b = p.best;
  if (!b) return `<span class="tag">Untrained</span>`;
  if (b.adv && p.goal === 'tag') {
    const R = b.records || [], have = [0, 1, 2].filter(s => R[s] != null);
    if (!have.length) return '';
    const best = have.reduce((a, s) => R[s] < R[a] ? s : a, have[0]);
    return `<span class="tag">Least time as it ${R[best]}s · ${esc(S.crew[best] ? S.crew[best].name : '')}</span>`;
  }
  if (b.adv) {
    const R = b.records || [], hs = [0, 1, 2].filter(s => p.roles[s] !== 'seeker' && R[s] != null), sk = p.roles.indexOf('seeker');
    const long = hs.length ? hs.reduce((a, s) => R[s] > R[a] ? s : a, hs[0]) : -1, nm = s => esc(S.crew[s] ? S.crew[s].name : '');
    return `<span class="tag">Seeker wins ${b.seekerWin}%</span>${p.goal === 'hide' && long >= 0 ? `<span class="tag">Longest survival vs record seeker ${R[long]}s · ${nm(long)}</span>` : ''}${p.goal === 'hide' && sk >= 0 && R[sk] != null ? `<span class="tag">Fastest catch ${R[sk]}s · ${nm(sk)}</span>` : ''}`;
  }
  if (p.goal === 'survive' && b.surv && b.surv.sig === pzSig(p) && ((b.surv.team && b.surv.team.n === SL.SURV_SEEDS.length) || b.surv.solo.some(r => r && r.n === SL.SURV_SEEDS.length))) {
    const t = b.surv.team, so = b.surv.solo, best = [0, 1, 2].filter(s => so[s] && so[s].n === SL.SURV_SEEDS.length).sort((x, y) => so[y].ok - so[x].ok)[0];
    return `${t && t.n === SL.SURV_SEEDS.length ? `<span class="tag${t.ok / t.n >= .5 ? ' ok' : ''}">Everyone survives ${pct(t.ok, t.n)} of the time</span>` : `<span class="tag${so[best].ok / so[best].n >= .5 ? ' ok' : ''}">Survives ${pct(so[best].ok, so[best].n)} of the time · ${esc(S.crew[best] ? S.crew[best].name : '')}</span>`}`;
  }
  if (p.goal === 'survive' && rateNowOf(p)) { const v = rateNowOf(p).v, all = (p.surviveNeed || (p.mode === 'shared' ? 'all' : 'self')) === 'all'; return `<span class="tag${v[0] >= .5 ? ' ok' : ''}">${all ? `Everyone survives ${Math.round(100 * v[0])}% of the time` : `Survives ${v.map((x, i) => `<b style="color:${SL.COLORS[i]};font-weight:600">${x == null ? '–' : Math.round(100 * x) + '%'}</b>`).join(' · ')}`}</span>`; }
  if (p.goal === 'survive' && b.teamRecord != null) return `<span class="tag${b.solvedGen >= 0 ? ' ok' : ''}">Team record: ${tSurvTxt(p, b.teamRecord)}</span>`;
  const rate = rateNowOf(p), pc = v => v == null ? '–' : pct(v, 1);
  if (rate && b.solvedGen >= 0) {
    const team = SL.effectiveMode(p) === 'shared', vs = rate.v.filter(v => v != null), good = vs.length && vs.reduce((a, c) => a + c, 0) / vs.length >= .5;
    return `<span class="tag${good ? ' ok' : ''}">${team ? `Team solves it ${pc(rate.v[0])} of the time` : `Solves it ${rate.v.map((v, i) => `<b style="color:${SL.COLORS[i]};font-weight:600">${pc(v)}</b>`).join(' · ')}`}</span>`
      + (b.teamRecord != null ? `<span class="tag">Team record ${b.teamRecord}s</span>` : b.bestTime != null ? `<span class="tag">Record ${b.bestTime}s · ${esc(S.crew[b.bestBy] ? S.crew[b.bestBy].name : '')}</span>` : '');
  }
  if (b.solvedGen >= 0 && b.teamRecord != null) return `<span class="tag">Solved before</span><span class="tag">Team record ${b.teamRecord}s</span>`;
  if (b.solvedGen >= 0) return `<span class="tag">Solved before</span>${b.bestTime != null ? `<span class="tag">Record ${b.bestTime}s · ${esc(S.crew[b.bestBy] ? S.crew[b.bestBy].name : '')}</span>` : ''}`;
  return `<span class="tag">Best ${b.top}%</span>`;
}
function renderHome() {
  renderTop();
  const h = $('#home');
  h.innerHTML = `
  <section class="hero" id="heroBox"><canvas id="heroC" aria-label="Your crew roaming the test tank"></canvas>
    <div class="cap"><p>Your crew, roaming the test tank. Build a puzzle and watch them learn it.</p></div></section>
  <div class="sec"><h3>Your crew</h3><span class="muted small">tap to tune a personality</span></div>
  <div class="crew">${S.crew.map((c, i) => `<div class="ai" data-ai="${i}" role="button" tabindex="0" style="border-color:${SL.COLORS[i]}66">
      <canvas data-av="${i}"></canvas><b style="color:${SL.COLORS[i]}">${esc(c.name)}</b>
      <div class="small muted">${esc(c.custom ? 'Custom' : (SL.PRESETS[c.preset] || {}).label || 'Custom')}</div>
      <div class="small">Lv ${SL.levelOf(c.xp)} · ${c.tricks.length} trick${c.tricks.length === 1 ? '' : 's'}</div></div>`).join('')}</div>
  <div id="chip"></div>
  <div class="row" style="margin-top:10px"><button id="scoreB">Crew scorecard</button><button id="bakB">Backups</button><button id="movB">Save &amp; move</button><button id="planB">Training plan</button></div>
  <div class="sec"><h3>Simulations</h3><span class="muted small">their own worlds and brains</span></div>
  <div id="simCards"></div>
  <div id="mapCards"></div>
  <div class="sec"><h3>Arena</h3></div>
  <div class="pz" style="grid-template-columns:minmax(0,1fr) auto;align-items:center"><div><h4>Campaigns, cups and trophies</h4><p id="arL" style="margin:2px 0 0"></p></div><button class="pri" id="arB">Open</button></div>
  <div class="sec" style="flex-wrap:wrap"><h3 style="flex:1 0 100%">Puzzles</h3>${S.puzzles.length > 1 ? '<button id="ordB">Reorder</button>' : ''}<button id="genB">Generate</button><span class="sp"></span><button class="pri" id="newPz" style="white-space:nowrap">+ New level</button></div>
  <div class="pzl">${S.puzzles.map(p => `<article class="pz"><canvas data-th="${esc(p.id)}"></canvas><div>
      <h4>${esc(p.name)}</h4><p>${esc(p.blurb || SL.GOALS[p.goal])}</p>
      <div><span class="tag">${esc(p.goal === 'survive' ? ((p.surviveNeed || (p.mode === 'shared' ? 'all' : 'self')) === 'all' ? 'Survive as a team' : 'Survive alone') + ' · ' + p.time + 's' : SL.GOALS[p.goal])}</span><span class="tag">${esc(SL.MODES[SL.effectiveMode(p)])}</span>${varyOn(p) && !SL.varyWhy(p) ? '<span class="tag">5 variations</span>' : ''}<span data-st="${esc(p.id)}">${pzStatus(p)}</span>${banTags(p)}</div>
      <div class="row" style="margin-top:6px"><button class="pri" data-train="${esc(p.id)}">Train</button><button data-edit="${esc(p.id)}">Edit</button><button data-clone="${esc(p.id)}">Clone</button></div></div></article>`).join('')}</div>
  <p class="small muted" style="margin:22px 0 30px">Training runs on this device. It keeps going while you look around in Sim Lab, and pauses when you leave the app. Your puzzles and your crew's brains are saved ${window.SIMLAB_ALONE ? 'on this device. “Save &amp; move” keeps a copy somewhere safe' : 'to your account'}.</p>`;
  h.querySelectorAll('[data-av]').forEach(cv => SL.drawAvatar(cv, +cv.dataset.av, 56));
  h.querySelectorAll('[data-th]').forEach(cv => { const p = S.puzzles.find(q => q.id === cv.dataset.th); if (p) SL.drawThumb(cv, p); });
  h.querySelectorAll('[data-ai]').forEach(el => { el.onclick = () => openCrew(+el.dataset.ai); el.onkeydown = e => { if (e.key === 'Enter') openCrew(+el.dataset.ai); }; });
  h.querySelectorAll('[data-train]').forEach(b => b.onclick = () => openTrain(b.dataset.train));
  h.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { S.undo = []; S.showIssues = false; setView('build', b.dataset.edit); });
  h.querySelectorAll('[data-clone]').forEach(b => b.onclick = () => { const p = S.puzzles.find(q => q.id === b.dataset.clone); if (!p) return; const q = clonePz(p); setView('home'); toast(`<b>Cloned as “${esc(q.name)}”</b><div class="small">Same layout and settings, no records or memories yet.</div>`); });
  if (S.ready) setTimeout(() => { if (S.view === 'home') rateMissing(); }, 1500);
  sims.cards($('#simCards')); simed.cards($('#mapCards')); $('#scoreB').onclick = () => tools.openScore(); $('#bakB').onclick = () => tools.openBackups(); $('#movB').onclick = () => move.open(); $('#planB').onclick = () => plan.open(); plan.chip(); tools.updChip();
  if ($('#ordB')) $('#ordB').onclick = openOrder;
  $('#arL').textContent = arena.line(); $('#arB').onclick = () => setView('arena'); if (S.ready) setTimeout(() => { if (S.view === 'home') arena.check(); }, 2500);
  $('#genB').onclick = () => gen.open();
  $('#newPz').onclick = () => simed.choose(() => {
    const p = SL.blankPuzzle(12, 16); p.name = 'My puzzle ' + (1 + Math.max(0, ...S.puzzles.map(q => +((/^My puzzle (\d+)$/.exec(q.name) || [])[1] || 0))));
    S.puzzles.push(p); persist('pz', p); saveOrder(); S.undo = []; S.showIssues = false; setView('build', p.id);
  });
  heroWorld(); sizeHero();
  if (!S.ready) { if (!$('#veil')) { const v = document.createElement('div'); v.id = 'veil'; v.className = 'sheet-bg'; v.style.alignItems = 'center'; v.innerHTML = '<div class="disp" style="font-size:20px">Loading your lab…</div>'; document.body.appendChild(v); } }
  else if (!S.meta.tut && !$('#overlay').innerHTML) openTutorial(0);
}
function sizeHero() {
  const box = $('#heroBox'), cv = $('#heroC'); if (!box || !cv || !hero) return;
  const w = box.clientWidth, c = w / HERO.w;
  cv.width = Math.round(w * DPR()); cv.height = Math.round(c * HERO.h * DPR());
  cv.style.width = w + 'px'; cv.style.height = (c * HERO.h) + 'px'; hero.c = c;
}

/* ---------- crew sheet ---------- */
function sheet(html, onClose) {
  const o = $('#overlay');
  o.innerHTML = `<div class="sheet-bg" id="sbg"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`;
  const close = () => { o.innerHTML = ''; onClose && onClose(); };
  $('#sbg').onclick = e => { if (e.target.id === 'sbg') close(); };
  return close;
}
/* put levels in your own order: drag a row by its handle, or use the arrows */
function openOrder() {
  let moved = false; const close = sheet(`<div class="sheet-top"><h3>Reorder levels</h3><button class="pri" id="oX">Done</button></div><p class="small muted" style="margin:0 0 6px">Drag the handle, or tap the arrows.</p><div id="ordL"></div>`, () => { if (moved && S.view === 'home') renderHome(); });
  $('#oX').onclick = close; const L = $('#ordL');
  const move = (a, b) => { if (b < 0 || b >= S.puzzles.length || a === b) return false; S.puzzles.splice(b, 0, S.puzzles.splice(a, 1)[0]); moved = true; return true; };
  const draw = focus => {
    L.innerHTML = S.puzzles.map((p, i) => `<div class="ordr" data-oi="${i}"><button class="hnd" data-oh="${i}" aria-hidden="true" tabindex="-1">⠿</button><span class="sp">${esc(p.name)}</span><button class="icon" data-ou="${i}" aria-label="Move ${esc(p.name)} up" ${i ? '' : 'disabled'}>↑</button><button class="icon" data-od="${i}" aria-label="Move ${esc(p.name)} down" ${i < S.puzzles.length - 1 ? '' : 'disabled'}>↓</button></div>`).join('');
    L.querySelectorAll('[data-ou]').forEach(b => b.onclick = () => { const i = +b.dataset.ou; if (move(i, i - 1)) { saveOrder(); draw(['ou', i - 1]); } });
    L.querySelectorAll('[data-od]').forEach(b => b.onclick = () => { const i = +b.dataset.od; if (move(i, i + 1)) { saveOrder(); draw(['od', i + 1]); } });
    L.querySelectorAll('[data-oh]').forEach(b => { b.onpointerdown = e => drag(e, +b.dataset.oh); });
    if (focus) { const f = L.querySelector(`[data-${focus[0]}="${focus[1]}"]`); if (f && !f.disabled) f.focus({ preventScroll: true }); }
  };
  /* the row follows your finger while the others slide out of the way; near the top or bottom edge the list scrolls */
  const drag = (e, from) => {
    e.preventDefault(); const rows = [...L.children], el = rows[from], h = el.offsetHeight, box = document.querySelector('.sheet'), y0 = e.clientY, s0 = box.scrollTop; let to = from, y = y0, raf = 0;
    el.setPointerCapture(e.pointerId); el.classList.add('drag');
    const place = () => { const dy = y - y0 + box.scrollTop - s0; el.style.transform = `translateY(${dy}px)`; to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / h))); rows.forEach((r, i) => { if (r !== el) r.style.transform = i > from && i <= to ? `translateY(${-h}px)` : i < from && i >= to ? `translateY(${h}px)` : ''; }); };
    const loop = () => { const r = box.getBoundingClientRect(), v = y < r.top + 90 ? -6 : y > r.bottom - 60 ? 6 : 0; if (v) { box.scrollTop += v; place(); } raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
    el.onpointermove = ev => { y = ev.clientY; place(); };
    const end = ok => { cancelAnimationFrame(raf); el.onpointermove = el.onpointerup = el.onpointercancel = null; if (ok && move(from, to)) saveOrder(); draw(); };
    el.onpointerup = () => end(true); el.onpointercancel = () => end(false);
  };
  draw();
}
function openCrew(i) {
  const c = S.crew[i];
  const draw = () => {
    const lv = SL.levelOf(c.xp), next = 20 * lv * lv, prev = 20 * (lv - 1) * (lv - 1);
    const close = sheet(`<div class="row"><canvas id="cav"></canvas><div class="sp"><h3 style="color:${SL.COLORS[i]};margin:0">${esc(c.name)}</h3>
        <div class="small muted">Level ${lv} · ${c.xp} XP · ${c.gens} generations trained · ${c.solved.length} puzzle${c.solved.length === 1 ? '' : 's'} solved</div>
        <div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, 100 * (c.xp - prev) / Math.max(1, next - prev))}%;background:${SL.COLORS[i]}"></i></div></div></div>
      <div class="fld"><label for="cn">Name</label><input id="cn" type="text" maxlength="16" value="${esc(c.name)}"></div>
      <div class="fld"><span class="lbl">Personality</span><div class="chips">${Object.entries(SL.PRESETS).map(([k, p]) => `<button data-pre="${k}" class="${!c.custom && c.preset === k ? 'on' : ''}">${p.label}</button>`).join('')}</div>
        <span class="note">Pick a starting type, then tweak the sliders. Changes apply live, even mid-training.</span></div>
      ${SL.TRAITS.map(([k, label, desc]) => `<div class="fld"><label for="t_${k}">${label} <span class="muted small" id="v_${k}">${Math.round(c.traits[k] * 100)}</span></label>
        <input type="range" id="t_${k}" min="0" max="100" value="${Math.round(c.traits[k] * 100)}"><span class="note">${desc}</span></div>`).join('')}
      <div class="fld"><span class="lbl">Trophy case</span><div class="chips">${c.tricks.length ? c.tricks.map(t => `<span class="tag" title="${esc((SL.TRICKS[t.id] || [])[1])}">${esc((SL.TRICKS[t.id] || [t.id])[0])}${SL.EXPLOITS[t.id] ? ' · exploit' : ''}${c.skills && c.skills[t.id] ? ' · skill saved' : ''}</span>`).join('') : '<span class="note">No tricks discovered yet. They show up here as this AI finds them.</span>'}</div></div>
      <div class="fld"><span class="lbl">Brain</span><span class="note">${brainNote(c, i)}</span>
        <div class="row"><button id="rb" ${c.brain || c.brainTeam || memCount(i) ? '' : 'disabled'}>Reset brain</button><span id="rbc" class="small"></span></div></div>
      <div class="row" style="margin-top:14px"><span class="sp"></span><button class="pri" id="cd">Done</button></div>`, () => { persist('crew'); if (S.view === 'home') renderHome(); });
    SL.drawAvatar($('#cav'), i, 60);
    $('#cn').oninput = e => { c.name = e.target.value.slice(0, 16) || 'AI'; };
    document.querySelectorAll('[data-pre]').forEach(b => b.onclick = () => {
      const p = SL.PRESETS[b.dataset.pre]; c.preset = b.dataset.pre; c.custom = false;
      for (const [k] of SL.TRAITS) c.traits[k] = p[k];
      close(); draw();
    });
    for (const [k] of SL.TRAITS) $('#t_' + k).oninput = e => {
      c.traits[k] = +e.target.value / 100; c.custom = true; $('#v_' + k).textContent = e.target.value;
      document.querySelectorAll('[data-pre]').forEach(b => b.classList.remove('on'));
    };
    $('#rb').onclick = async () => {
      if ($('#rb').dataset.sure) {
        if (S.trainer) { commitCareer(true); dropTrainer(); }
        $('#rb').disabled = true; await flushConsol();
        if ($('#rb').dataset.sure !== 'nobackup') { // everything a wipe clears is backed up first
          $('#rb').textContent = 'Backing up…'; const b = await tools.backup('wipe', `Before wiping ${c.name}`);
          if (!b.ok) { $('#rb').disabled = false; $('#rb').dataset.sure = 'nobackup'; $('#rb').textContent = 'Wipe without a backup'; $('#rbc').textContent = `Couldn’t make a backup first: ${b.why} Nothing has been wiped yet.`; return; }
        }
        c.brain = null; c.brainTeam = null; c.solved = []; c.xp = 0; c.gens = 0; c.skills = {};
        for (const p of S.puzzles) if (p.rates) { if (p.mem && p.mem.some((m, k) => m && k !== i) && SL.effectiveMode(p) === 'race') p.rates.L.forEach(e => { e.v[i] = null; if (e.x) e.x[i] = null; }); else delete p.rates; }
        for (const p of S.puzzles) if (p.mem && p.mem[i]) { p.mem[i] = null; if (!p.best) persist('pz', p); }
        for (const p of S.puzzles) if (p.best) {
          if (p.best.firsts) p.best.firsts[i] = null;
          if (p.best.records) p.best.records[i] = null;
          if (p.best.bestBy === i) {
            delete p.best.bestTime; delete p.best.bestBy;
            (p.best.records || []).forEach((t, k) => { if (t != null && (p.best.bestTime == null || t < p.best.bestTime)) { p.best.bestTime = t; p.best.bestBy = k; } });
          }
          persist('pz', p);
        }
        persist('crew'); tools.wiped(); heroBrains = null; close(); draw();
        $('#rbc').textContent = 'Brain wiped. Back to level 1, and its first-solve baselines will be set again. Trophies kept. To undo this, open Backups on the home screen.'; $('#rb').disabled = true; return;
      }
      $('#rb').dataset.sure = 1; $('#rb').textContent = 'Tap again to wipe';
      $('#rbc').textContent = 'It forgets everything it learned, including its solo and team brains, its puzzle memories and its saved skills, drops to level 1 with 0 XP, and its first-solve baselines and record times are cleared. Trophies stay. Your whole crew is backed up first, so you can undo this from Backups on the home screen.';
    };
    $('#cd').onclick = close;
  };
  draw();
}

/* ---------- tutorial ---------- */
const TUT = [
  ['Welcome to the lab', 'You design puzzles. Three AIs learn to beat them by pure trial and error: no instructions, just a score and a lot of attempts.'],
  ['Meet the crew', 'Bolt, Sage and Jinx each have a personality. Curiosity, caution, patience, teamwork, tool love and flair change how they experiment and what they get rewarded for. Tap one to tune it.'],
  ['How they learn', 'Each AI has a small brain that sees the world through vision rays. Every generation, 20 variations of it try the puzzle. The best ones survive and mutate. After each round it works out why it failed (stuck, blocked by a wall, zapped…) and changes how it tries next.'],
  ['Build puzzles', 'Tap Edit or New puzzle. Pick a piece from the tray, tap or drag on the grid. Walls come in three heights: low walls can be jumped onto, walls need a boost from a box, big walls can never be climbed. Set the goal and mode with the gear button.'],
  ['Watch them train', '“Top runs” shows each generation\'s top run while the next generation trains. Record runs are on each AI\'s card. “Every try” shows each real attempt, slowed down. Tap an AI card to see the stats behind its thoughts. New tricks pop up as they are discovered, and Highlights keeps a replay of every breakthrough.'],
  ['Team rethinks', 'In shared puzzles, if the team as a whole stops improving for 20 generations, all three try something new together: part of each population becomes a joint experiment that always plays together. If it beats the usual plan, they all switch.'],
  ['Memory', 'Each AI has a solo brain for races and solo puzzles, a team brain for team puzzles, and a memory of its best brain on every puzzle it has trained on. Coming back to a puzzle starts from that memory, so it never has to relearn it. After a session it rehearses the puzzles it remembers, and its solo or team brain only changes if it stays at least as good on all of them.'],
  ['Keeping the best', 'An AI always keeps its best brain. When it tries a new idea and the idea loses, it checks each quarter of the run (each leg) to see whether the failed idea was faster on any of them. If one was, it teaches itself just that part, and keeps the result only if it tests better.'],
  ['Lab tools', 'While training, Vision shows what an AI senses, Play lets you take over one of them, and the Tests tab runs the crew on 200 fresh starts with a map of where things go wrong. Brain history keeps earlier brains so you can go back to one. The Crew scorecard on the home screen checks every level at once.'],
  ['Training plans', 'Training plan on the home screen trains a list of levels by itself, one after another. It moves on when they’re good enough or stop improving, and carries over what they’ve learned. The zombie levels are set up as one, from the shooting range to The Long Night.'],
  ['Simulations', 'Kingdoms, Wild, Signals, Sumo and Trust are worlds of their own, with small separate brains. Nothing in them touches the puzzle brains. In Kingdoms and Sumo you can play against the crew. The gear button in Kingdoms sets peace, seasons, sieges and an order for each king.'],
  ['The Arena', 'Campaigns over a map of provinces, cups between every AI you have, saved crews to swap with friends, and trophies. The Guide button at the top explains everything in more detail.'],
  ['Career mode', 'Brains, levels and discovered tricks carry over from puzzle to puzzle, so your crew gets smarter the more you train them. Have fun breaking things.']
];
function openTutorial(i) {
  const [t, b] = TUT[i];
  const close = sheet(`<div class="tut"><div class="small muted">${i + 1} of ${TUT.length}</div><h3>${t}</h3><p>${b}</p>
    <div class="row" style="margin-top:16px"><button class="ghost" id="tsk">${i === TUT.length - 1 ? 'Close' : 'Skip'}</button><span class="sp"></span>
    ${i ? '<button id="tpv">Back</button>' : ''}<button class="pri" id="tnx">${i === TUT.length - 1 ? 'Start' : 'Next'}</button></div></div>`,
    () => { if (!S.meta.tut) { S.meta.tut = true; persist('meta'); } });
  $('#tsk').onclick = close;
  if (i) $('#tpv').onclick = () => openTutorial(i - 1);
  $('#tnx').onclick = () => { if (i < TUT.length - 1) openTutorial(i + 1); else close(); };
}

/* ---------------- builder ---------------- */
const TOOLS = [
  { id: 'copy', label: 'Copy' },
  { id: 'wall', label: 'Wall', paint: 1 }, { id: 'low', label: 'Low wall', paint: 1 }, { id: 'big', label: 'Big wall', paint: 1 },
  { id: 'zone', label: 'Goal zone', paint: 1 }, { id: 'erase', label: 'Erase', paint: 1 },
  { id: 'box', label: 'Box' }, { id: 'cargo', label: 'Cargo' }, { id: 'heavy', label: 'Heavy box' }, { id: 'ramp', label: 'Ramp' }, { id: 'coin', label: 'Coin' }, { id: 'drone', label: 'Drone' }, { id: 'target', label: 'Target' }, { id: 'gate', label: 'Enemy gate' }, { id: 'bar', label: 'Barricade' }, { id: 'shop', label: 'Buy spot' },
  { id: 'plate1', label: 'Plate A' }, { id: 'door1', label: 'Door A' }, { id: 'plate2', label: 'Plate B' }, { id: 'door2', label: 'Door B' },
  { id: 'plate3', label: 'Plate C' }, { id: 'door3', label: 'Door C' },
  { id: 'pit', label: 'Pit', paint: 1 }, { id: 'bridge', label: 'Bridge', paint: 1 }, { id: 'trap', label: 'Trapdoor' }, { id: 'plat', label: 'Platform' }, { id: 'timer', label: 'Timer' },
  { id: 'lever', label: 'Lever' }, { id: 'key', label: 'Key' }, { id: 'lock', label: 'Locked door' }, { id: 'belt', label: 'Conveyor', paint: 1 }, { id: 'tele', label: 'Teleporter' }, { id: 'mud', label: 'Mud', paint: 1 },
  { id: 'spawn0' }, { id: 'spawn1' }, { id: 'spawn2' }
];
const HINTS = {
  copy: 'Copy: tap a piece to pick it up with all its settings, then tap empty squares to place copies.',
  wall: 'Wall: too tall to jump from the floor, but climbable from a box or low wall.', low: 'Low wall: can be jumped onto.', big: 'Big wall: nothing gets over it.',
  zone: 'Paint the goal zone. Drag to paint, drag from a zone cell to erase.', erase: 'Drag to clear cells.',
  box: 'Box: can be pushed, carried, thrown and stood on.', cargo: 'Cargo box: what “Deliver cargo” puzzles count.', ramp: 'Ramp: walk up it without jumping. Tap again to rotate.',
  coin: 'Coin: tap again to remove. Coins can sit on low walls and regular walls (not big walls).', drone: 'Drone: zaps anything low. Tap an empty cell to place one; tap a drone to set its direction, speed and timer, or remove it.',
  pit: 'Pit: anyone who walks in falls and is out. Jump across a 1-cell pit, or push a box in to fill it. Drag to paint, tap again to remove.',
  bridge: 'Bridge: a walkway at wall height. AIs walk on it from a wall, or jump onto it from a low wall or box; anyone at floor level walks underneath. Drag to paint, tap again to remove. Coins placed on a bridge sit on the deck.',
  trap: 'Trapdoor: floor that opens into a pit on a timer (2s open, 2s shut to start). Tap again to remove; use the Timer tool to change it.',
  plat: 'Platform: tap a cell to place one, then tap cells to add stops along its route. Tap a platform to select it.',
  shop: 'Buy spot (horde levels): bullets, a stronger gun, or a paid door that blocks the way until someone buys it. The team shares one purse of points. Tap one to choose what it sells and the price.',
  bar: 'Barricade: put it in a doorway or window. Nobody gets through while a board is up, but bullets do. Enemies break the boards; an AI standing next to it and holding grab puts them back. Tap one to change its boards or remove it.',
  gate: 'Enemy gate: where the horde comes from. Tap again to remove. Keep gates at least 3 cells from the start points. Enemies slowly climb boxes and walls; only big walls, shut doors and pits stop them.',
  target: 'Target: what “Shoot targets” levels are about. Tap an empty cell to place one; tap a target to make it move, take more hits, or remove it.',
  timer: 'Timer: tap a door, drone, platform or trapdoor to set when it runs.',
  heavy: 'Heavy box: only moves while two AIs push it the same way. Can’t be carried. Tap a box or cargo to make it heavy, tap again to make it normal.',
  lever: 'Lever: an AI next to it flips it with its grab button. On = doors of its letter open and anything linked to that letter runs. Tap a lever for its letter, or to make it need two AIs.',
  key: 'Key: picked up by walking over it. Tap again to change its letter (A, B, C), then once more to remove. An AI that’s knocked out drops its keys.',
  lock: 'Locked door: opens for good when an AI brings a key with the same letter. Tap again to change its letter, then once more to remove.',
  belt: 'Conveyor: slides AIs and boxes along. Drag to lay one in the direction you drag; tap a piece to turn it. Use Erase to remove.',
  tele: 'Teleporter: pads work in pairs with the same letter. Step on one, come out of the other. Tap again to change its letter, then once more to remove.',
  mud: 'Mud: AIs move at less than half speed in it and can’t sprint. Drag to paint, tap again to remove. Jumping over it isn’t slowed.',
  plate: 'Plate: while something stands on it, doors of the same letter open.', door: 'Door: opens while a matching plate is pressed.', spawn: 'Start point. In races everyone starts here; in shared and team puzzles each AI has its own.'
};
function objAt(p, x, y) {
  return { box: p.boxes.findIndex(b => b.x === x && b.y === y), ramp: p.ramps.findIndex(b => b.x === x && b.y === y), coin: p.coins.findIndex(b => b.x === x && b.y === y), drone: p.drones.findIndex(b => b.x === x && b.y === y), target: p.targets.findIndex(b => b.x === x && b.y === y), gate: p.gates.findIndex(b => b.x === x && b.y === y), bar: p.bars.findIndex(b => b.x === x && b.y === y), shop: p.shops.findIndex(b => b.x === x && b.y === y) };
}
function clearObjs(p, x, y, keepCoin) {
  p.boxes = p.boxes.filter(b => b.x !== x || b.y !== y); p.ramps = p.ramps.filter(b => b.x !== x || b.y !== y);
  p.drones = p.drones.filter(b => b.x !== x || b.y !== y); p.targets = p.targets.filter(b => b.x !== x || b.y !== y); p.gates = p.gates.filter(b => b.x !== x || b.y !== y); p.bars = p.bars.filter(b => b.x !== x || b.y !== y); p.shops = p.shops.filter(b => b.x !== x || b.y !== y); p.keys = (p.keys || []).filter(b => b.x !== x || b.y !== y); if (!keepCoin) p.coins = p.coins.filter(b => b.x !== x || b.y !== y);
}
function clearHole(p, x, y) { const i = y * p.w + x; p.pits = (p.pits || []).filter(q => q !== i); p.traps = (p.traps || []).filter(q => q.x !== x || q.y !== y); }
const clearBridge = (p, x, y) => { const i = y * p.w + x; p.bridges = (p.bridges || []).filter(q => q !== i); };
const platAt = (p, x, y) => (p.plats || []).findIndex(q => q.route && q.route[0] && q.route[0].x === x && q.route[0].y === y);
function clearOverlay(p, x, y) { for (const k of ['levers', 'belts', 'teles']) p[k] = (p[k] || []).filter(b => b.x !== x || b.y !== y); p.mud = (p.mud || []).filter(q => q !== y * p.w + x); p.plates = p.plates.filter(b => b.x !== x || b.y !== y); p.doors = p.doors.filter(b => b.x !== x || b.y !== y); }
const spawnAt = (p, x, y) => p.spawns.findIndex(s => s && s.x === x && s.y === y);
/* ---------- copying a piece with its settings ---------- */
// what can be copied, in the order a tap looks for it: the list it's in, and its name
const COPY = [['drones', () => 'Drone'], ['shops', o => ({ ammo: 'Bullets for sale', gun: 'Stronger gun for sale', shot: 'Shotgun for sale', rapid: 'Machine gun for sale', rifle: 'Long rifle for sale', armor: 'Extra health for sale', door: 'Paid door' })[o.kind || 'ammo']], ['targets', () => 'Target'], ['gates', () => 'Enemy gate'], ['bars', () => 'Barricade'], ['boxes', o => (o.heavy ? 'Heavy ' : '') + (o.cargo ? 'cargo' : 'box')], ['ramps', () => 'Ramp'], ['coins', () => 'Coin'], ['keys', o => 'Key ' + 'ABC'[o.ch - 1]], ['levers', o => 'Lever ' + 'ABC'[o.ch - 1]], ['teles', () => 'Teleporter'], ['doors', o => (o.lock ? 'Locked door ' : 'Door ') + 'ABC'[o.ch - 1]], ['plates', o => 'Plate ' + 'ABC'[o.ch - 1]], ['traps', () => 'Trapdoor'], ['plats', () => 'Platform'], ['belts', () => 'Conveyor']];
function pieceAt(p, x, y) { for (const [k] of COPY) { const o = k === 'plats' ? p.plats[platAt(p, x, y)] : (p[k] || []).find(q => q.x === x && q.y === y); if (o) return { k, o }; } return null; }
function pieceText({ k, o }) {
  const L = [COPY.find(q => q[0] === k)[1](o)], v = o.axis === 'v' ? 'up and down' : 'side to side';
  if (k === 'drones') L.push(v, `${(o.sp || 1).toFixed(2)}× speed`);
  if (k === 'targets') { if (o.move) L.push(v, `${(o.sp || 1).toFixed(2)}× speed`); L.push(`${o.hp || 1} hit${(o.hp || 1) > 1 ? 's' : ''}`); }
  if (k === 'bars') L.push(`${o.n || 4} board${(o.n || 4) > 1 ? 's' : ''}`);
  if (k === 'shops') L.push(`${o.cost == null ? SL.SHOP[o.kind || 'ammo'] : o.cost} points`);
  if (k === 'levers' && o.two) L.push('takes two AIs');
  if (k === 'plats') L.push(`${o.route.length} stop${o.route.length > 1 ? 's' : ''}`);
  if (o.tm) L.push(k === 'traps' ? `open ${o.tm.on}s, shut ${o.tm.off}s` : `timer ${o.tm.on}s on, ${o.tm.off}s off`);
  if (o.lk) L.push('runs while ' + 'ABC'[o.lk - 1]);
  return L.join(' · ');
}
function pickCopy(k, o) { S.clip = { k, o: clone(o) }; S.tool = 'copy'; S.platSel = null; document.querySelectorAll('#tray .tool').forEach(x => x.classList.toggle('on', x.dataset.tool === 'copy')); setHint(); updPlatBar(); drawEd(); }
/* tap a piece: pick it up. Tap an empty square: put a copy there, by the same rules as the piece's own tool */
function placeCopy(p, x, y) {
  const hit = pieceAt(p, x, y); if (hit) { pickCopy(hit.k, hit.o); return false; }
  if (!S.clip) { toast(spawnAt(p, x, y) >= 0 ? 'Start points can’t be copied.' : 'Tap a piece first, like a drone or a door.'); return false; }
  const { k, o } = S.clip;
  if (k === 'plats') {
    const dx = x - o.route[0].x, dy = y - o.route[0].y, route = o.route.map(q => ({ ...q, x: q.x + dx, y: q.y + dy }));
    if (p.tiles[y * p.w + x] >= 1) return false;
    if (route.some(q => q.x < 0 || q.y < 0 || q.x >= p.w || q.y >= p.h)) { toast('Its route wouldn’t fit there.'); return false; }
    p.plats.push({ ...clone(o), route }); return true;
  }
  const tool = k === 'boxes' ? (o.heavy ? 'heavy' : o.cargo ? 'cargo' : 'box') : k === 'doors' ? (o.lock ? 'lock' : 'door' + o.ch) : k === 'plates' ? 'plate' + o.ch : { drones: 'drone', shops: 'shop', targets: 'target', gates: 'gate', bars: 'bar', ramps: 'ramp', coins: 'coin', keys: 'key', levers: 'lever', teles: 'tele', traps: 'trap', belts: 'belt' }[k];
  if (!place(p, tool, x, y, 'add')) { if (spawnAt(p, x, y) >= 0) toast('That’s a start point.'); return false; }
  const n = p[k].find(q => q.x === x && q.y === y); if (!n) return false;
  const c = clone(o); if (k === 'teles') delete c.ch; // pads come in pairs, so a copy takes the next free letter
  Object.assign(n, c, { x, y }); return true;
}
function place(p, tool, x, y, paintMode) {
  const i = y * p.w + x;
  if (tool === 'copy') return placeCopy(p, x, y);
  const free = () => { clearOverlay(p, x, y); clearHole(p, x, y); clearBridge(p, x, y); p.tiles[i] = 0; };
  switch (true) {
    case tool === 'erase': { p.tiles[i] = 0; p.zone = p.zone.filter(z => z !== i); clearOverlay(p, x, y); clearObjs(p, x, y); clearHole(p, x, y); clearBridge(p, x, y); const k = platAt(p, x, y); if (k >= 0) { p.plats.splice(k, 1); S.platSel = null; } break; }
    case tool === 'heavy': {
      const o = objAt(p, x, y);
      if (o.box >= 0) { const b = p.boxes[o.box]; if (b.heavy) delete b.heavy; else b.heavy = true; }
      else { if (spawnAt(p, x, y) >= 0) return false; free(); clearObjs(p, x, y); p.boxes.push({ x, y, heavy: true }); }
      break;
    }
    case tool === 'key' || tool === 'lock' || tool === 'tele': { // tap again: next letter, then remove
      const L = tool === 'key' ? p.keys : tool === 'tele' ? p.teles : p.doors, k = L.findIndex(q => q.x === x && q.y === y && (tool !== 'lock' || q.lock));
      if (k >= 0) { if (L[k].ch < 3) L[k].ch++; else L.splice(k, 1); break; }
      if (tool !== 'key' && spawnAt(p, x, y) >= 0) return false;
      if (tool === 'key') { if (p.tiles[i] > 1) p.tiles[i] = 0; p.doors = p.doors.filter(b => b.x !== x || b.y !== y); clearHole(p, x, y); clearObjs(p, x, y); p.keys.push({ x, y, ch: 1 }); break; }
      free(); clearObjs(p, x, y);
      if (tool === 'lock') { p.zone = p.zone.filter(z => z !== i); p.doors.push({ x, y, ch: 1, lock: true }); }
      else { const ch = [1, 2, 3].find(c => p.teles.filter(q => q.ch === c).length === 1) || [1, 2, 3].find(c => !p.teles.some(q => q.ch === c)); if (!ch) { toast('All three letters already have a pair of pads.'); return false; } p.teles.push({ x, y, ch }); }
      break;
    }
    case tool === 'lever': {
      const k = p.levers.findIndex(q => q.x === x && q.y === y); if (k >= 0) { setTimeout(() => openLever(p, k), 0); return false; }
      if (spawnAt(p, x, y) >= 0) return false;
      free(); clearObjs(p, x, y); p.levers.push({ x, y, ch: 1 }); break;
    }
    case tool === 'belt': {
      const q = p.belts.find(q => q.x === x && q.y === y);
      if (q) { if (paintMode === 'turn') q.dir = (q.dir + 1) % 4; break; }
      p.tiles[i] = 0; clearOverlay(p, x, y); clearHole(p, x, y); p.belts.push({ x, y, dir: S.beltDir || 0 }); break;
    }
    case tool === 'mud': {
      const has = p.mud.includes(i);
      if (paintMode === 'del' || has) { if (paintMode !== 'add' || !has) p.mud = p.mud.filter(q => q !== i); break; }
      p.tiles[i] = 0; clearOverlay(p, x, y); clearHole(p, x, y); p.mud.push(i); break;
    }
    case tool === 'pit': {
      if (spawnAt(p, x, y) >= 0) return false;
      const has = p.pits.includes(i);
      if (paintMode === 'del' || has) { if (paintMode !== 'add' || !has) p.pits = p.pits.filter(q => q !== i); break; }
      clearOverlay(p, x, y); clearObjs(p, x, y); clearHole(p, x, y); p.tiles[i] = 0; p.pits.push(i); break;
    }
    case tool === 'bridge': {
      const has = p.bridges.includes(i);
      if (paintMode === 'del' || has) { if (paintMode !== 'add' || !has) clearBridge(p, x, y); break; }
      // a bridge spans floor or a pit: walls and doors/plates on the cell go
      p.tiles[i] = 0; clearOverlay(p, x, y); p.bridges.push(i); break;
    }
    case tool === 'trap': {
      if (spawnAt(p, x, y) >= 0) return false;
      if (p.traps.some(q => q.x === x && q.y === y)) { clearHole(p, x, y); break; }
      clearOverlay(p, x, y); clearObjs(p, x, y); clearHole(p, x, y); p.tiles[i] = 0; p.traps.push({ x, y, tm: { on: 2, off: 2, start: 0 } }); break;
    }
    case tool === 'plat': {
      if (S.platSel != null && p.plats[S.platSel]) {
        const R = p.plats[S.platSel].route, L = R[R.length - 1];
        if (L.x === x && L.y === y) return false;
        if (R.length >= 12) { toast('A route can have up to 12 stops.'); return false; }
        R.push({ x, y }); break;
      }
      const k = platAt(p, x, y);
      if (k >= 0) { S.platSel = k; break; }
      if (p.tiles[i] >= 1) return false;
      p.plats.push({ route: [{ x, y }], loop: false, wait: 1, raised: false }); S.platSel = p.plats.length - 1; break;
    }
    case tool === 'timer': {
      const kind = timerTarget(p, x, y);
      if (!kind) { toast('Tap a door, drone, platform or trapdoor to give it a timer.'); return false; }
      setTimeout(() => openTimer(p, kind), 0); return false;
    }
    case tool === 'low' || tool === 'wall' || tool === 'big': {
      if (spawnAt(p, x, y) >= 0) return false;
      p.tiles[i] = tool === 'low' ? 1 : tool === 'wall' ? 2 : 3; clearOverlay(p, x, y); clearHole(p, x, y); clearBridge(p, x, y); clearObjs(p, x, y, tool !== 'big');
      if (tool !== 'low') p.zone = p.zone.filter(z => z !== i); break;
    }
    case tool === 'zone': if (paintMode === 'add') { if (!p.zone.includes(i)) p.zone.push(i); if (p.tiles[i] > 1) p.tiles[i] = 0; } else p.zone = p.zone.filter(z => z !== i); break;
    case tool === 'box' || tool === 'cargo': {
      const o = objAt(p, x, y), want = tool === 'cargo';
      if (o.box >= 0) { if (!!p.boxes[o.box].cargo === want) p.boxes.splice(o.box, 1); else p.boxes[o.box].cargo = want; }
      else { if (spawnAt(p, x, y) >= 0) return false; free(); clearObjs(p, x, y); p.boxes.push(want ? { x, y, cargo: true } : { x, y }); }
      break;
    }
    case tool === 'ramp': { const o = objAt(p, x, y); if (o.ramp >= 0) p.ramps[o.ramp].dir = (p.ramps[o.ramp].dir + 1) % 4; else { if (spawnAt(p, x, y) >= 0) return false; free(); clearObjs(p, x, y); p.ramps.push({ x, y, dir: 3 }); } break; }
    case tool === 'coin': { const o = objAt(p, x, y); if (o.coin >= 0) p.coins.splice(o.coin, 1); else { if (p.tiles[i] > 2) p.tiles[i] = 0; clearOverlay(p, x, y); clearHole(p, x, y); clearObjs(p, x, y); p.coins.push({ x, y }); } break; }
    case tool === 'shop': { const o = objAt(p, x, y); if (o.shop >= 0) { const k = o.shop; setTimeout(() => openShop(p, k), 0); return false; } if (spawnAt(p, x, y) >= 0) return false; free(); clearObjs(p, x, y); p.zone = p.zone.filter(z => z !== i); p.shops.push({ x, y, kind: 'ammo' }); break; }
    case tool === 'bar': { const o = objAt(p, x, y); if (o.bar >= 0) { const k = o.bar; setTimeout(() => openBar(p, k), 0); return false; } if (spawnAt(p, x, y) >= 0) return false; free(); clearObjs(p, x, y); p.zone = p.zone.filter(z => z !== i); p.bars.push({ x, y }); break; }
    case tool === 'gate': { const o = objAt(p, x, y); if (o.gate >= 0) p.gates.splice(o.gate, 1); else { if (spawnAt(p, x, y) >= 0) return false; free(); clearObjs(p, x, y); p.gates.push({ x, y }); } break; }
    case tool === 'target': {
      const o = objAt(p, x, y); if (o.target >= 0) { const k = o.target; setTimeout(() => openTarget(p, k), 0); return false; }
      if (spawnAt(p, x, y) >= 0) return false; free(); clearObjs(p, x, y); p.targets.push({ x, y }); break;
    }
    case tool === 'drone': {
      const o = objAt(p, x, y);
      if (o.drone >= 0) { const k = o.drone; setTimeout(() => openDrone(p, k), 0); return false; }
      free(); clearObjs(p, x, y); p.drones.push({ x, y, axis: 'h' });
      break;
    }
    case tool.startsWith('plate'): free(); clearObjs(p, x, y, true); p.plates.push({ x, y, ch: +tool.slice(5) }); break;
    case tool.startsWith('door'): if (spawnAt(p, x, y) >= 0) return false; free(); clearObjs(p, x, y); p.zone = p.zone.filter(z => z !== i); p.doors.push({ x, y, ch: +tool.slice(4) }); break;
    case tool.startsWith('spawn'): { const s = +tool.slice(5); if (spawnAt(p, x, y) >= 0) return false; if (p.tiles[i] > 0) p.tiles[i] = 0; clearOverlay(p, x, y); clearObjs(p, x, y); p.spawns[s] = { x, y }; break; }
  }
  return true;
}
let bc = 0;
function renderBuild() {
  renderTop();
  const p = curPz();
  const b = $('#build');
  const issues = SL.validate(p);
  b.innerHTML = `<div class="stage"><canvas id="ed" aria-label="Puzzle grid"></canvas></div>
    <div class="row" id="edCam" style="display:none;margin:0 0 6px"></div>
    <div id="platBar"></div>
    <p class="hint" id="hint"></p>
    <div class="tray scroll" id="tray">${TOOLS.filter(t => !(SL.effectiveMode(p) === 'race' && (t.id === 'spawn1' || t.id === 'spawn2'))).map(t => `<button class="tool ${S.tool === t.id ? 'on' : ''}" data-tool="${t.id}"><canvas data-ic="${t.id}"></canvas><span>${esc(t.id.startsWith('spawn') ? (SL.effectiveMode(p) === 'race' ? 'Start (all)' : S.crew[+t.id.slice(5)].name + ' start') : t.label)}</span></button>`).join('')}</div>
    ${S.showIssues && issues.length ? `<div class="issues">${issues.map(esc).join('<br>')}</div>` : ''}
    <div class="row" style="margin:6px 0 30px"><button id="un" ${S.undo.length ? '' : 'disabled'}>Undo</button><button id="clr">Clear grid</button><span class="sp"></span>
    <span class="small muted">${esc(SL.GOALS[p.goal])} · ${esc(SL.MODES[SL.effectiveMode(p)])} · ${p.time}s</span></div>`;
  b.querySelectorAll('[data-ic]').forEach(cv => SL.drawIcon(cv, { id: cv.dataset.ic }));
  b.querySelectorAll('[data-tool]').forEach(el => el.onclick = () => { S.tool = el.dataset.tool; if (S.tool !== 'plat') S.platSel = null; b.querySelectorAll('.tool').forEach(x => x.classList.toggle('on', x === el)); setHint(); updPlatBar(); drawEd(); });
  $('#un').onclick = () => { const prev = S.undo.pop(); if (prev) { Object.assign(p, prev); if (S.platSel != null && !(p.plats || [])[S.platSel]) S.platSel = null; persist('pz', p); invalidate(p); renderBuild(); } };
  $('#clr').onclick = () => {
    if (!$('#clr').dataset.sure) { $('#clr').dataset.sure = 1; $('#clr').textContent = 'Tap again to clear'; return; }
    snap(p); const n = SL.blankPuzzle(p.w, p.h);
    Object.assign(p, { tiles: n.tiles, zone: [], plates: [], doors: [], boxes: [], ramps: [], coins: [], drones: [], spawns: n.spawns, pits: [], traps: [], plats: [], bridges: [], keys: [], levers: [], belts: [], teles: [], mud: [], targets: [], gates: [], bars: [], shops: [] }); S.platSel = null;
    persist('pz', p); invalidate(p); renderBuild();
  };
  setHint();
  updPlatBar();
  layoutEditor();
  let painting = false, mode = 'add', last = -1, pend = null;
  const inside = e => { const q = edCam.at(e), x = Math.floor(q[0]), y = Math.floor(q[1]); return x < 0 || y < 0 || x >= p.w || y >= p.h ? null : [x, y]; };
  const start = ([x, y]) => {
    snap(p);
    const t = TOOLS.find(q => q.id === S.tool);
    mode = (S.tool === 'zone' && p.zone.includes(y * p.w + x)) || (S.tool === 'pit' && (p.pits || []).includes(y * p.w + x)) || (S.tool === 'bridge' && (p.bridges || []).includes(y * p.w + x)) || (S.tool === 'mud' && p.mud.includes(y * p.w + x)) ? 'del' : S.tool === 'belt' ? 'turn' : 'add';
    if (!place(p, S.tool, x, y, mode)) S.undo.pop();
    last = y * p.w + x; painting = !!(t && t.paint); drawEd(); changed(); updPlatBar();
  };
  // nothing is placed until the finger lifts or draws on, so starting a pinch never leaves a stray piece behind
  SL.camTouch(edCam, {
    down: e => { pend = inside(e); painting = false; },
    move: e => {
      const q = inside(e); if (!q) return; const [x, y] = q, i = y * p.w + x;
      if (pend) { const t = TOOLS.find(k => k.id === S.tool); if (!(t && t.paint) || i === pend[1] * p.w + pend[0]) return; const s0 = pend; pend = null; start(s0); }
      if (!painting || i === last) return;
      if (S.tool === 'belt') { // lay it in the direction of the drag
        const dx = x - last % p.w, dy = y - Math.floor(last / p.w), d = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3); mode = 'add'; S.beltDir = d;
        place(p, 'belt', x, y, 'add'); for (const b of p.belts) if ((b.x === x && b.y === y) || b.y * p.w + b.x === last) b.dir = d;
      } else place(p, S.tool, x, y, mode);
      last = i; drawEd();
    },
    up: () => { if (pend) start(pend); else if (painting) changed(); pend = null; painting = false; },
    cancel: () => { if (painting) { const prev = S.undo.pop(); if (prev) Object.assign(p, prev); changed(); drawEd(); } pend = null; painting = false; },
    moved: () => { drawEd(); updEdCam(); }
  });
  const changed = () => { persist('pz', p); invalidate(p); $('#un').disabled = !S.undo.length; };
}
/* route editing bar for the selected platform */
function updPlatBar() {
  const el = $('#platBar'); if (!el) return;
  const p = curPz(), q = S.platSel != null ? (p.plats || [])[S.platSel] : null;
  if (S.tool === 'copy' && S.clip) {
    el.innerHTML = `<div class="issues" style="border-color:#ffd166;color:#ffe7a8"><div class="row"><span style="flex:1"><b>Copying:</b> ${esc(pieceText(S.clip))}<span class="small" style="display:block">Tap empty squares to place it, or tap another piece to copy that one.</span></span><button id="cpX">Clear</button></div></div>`;
    $('#cpX').onclick = () => { S.clip = null; setHint(); updPlatBar(); }; return;
  }
  if (!q || S.tool !== 'plat') { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="issues" style="border-color:#ffd166;color:#ffe7a8"><b>Platform ${S.platSel + 1}</b> · ${q.route.length} stop${q.route.length === 1 ? '' : 's'} · ${q.loop ? 'loops' : 'back and forth'} · ${q.raised ? 'box height' : 'floor level'}${q.tm ? ' · timed' : ''}<div class="small">Tap cells to add stops along its route.</div>
    <div class="row" style="margin-top:6px"><button id="pbU" ${q.route.length > 1 ? '' : 'disabled'}>Remove last stop</button><button id="pbS">Settings</button><span class="sp"></span><button class="pri" id="pbD">Done</button></div></div>`;
  $('#pbU').onclick = () => { snap(p); q.route.pop(); persist('pz', p); invalidate(p); drawEd(); updPlatBar(); };
  $('#pbS').onclick = () => openPlat(p, S.platSel);
  $('#pbD').onclick = () => { S.platSel = null; drawEd(); updPlatBar(); };
}
function timerTarget(p, x, y) {
  const d = p.doors.find(q => q.x === x && q.y === y); if (d) return { k: 'door', o: d, name: 'Door ' + 'ABC'[d.ch - 1] };
  const t = (p.traps || []).find(q => q.x === x && q.y === y); if (t) return { k: 'trap', o: t, name: 'Trapdoor' };
  const dr = p.drones.find(q => q.x === x && q.y === y); if (dr) return { k: 'drone', o: dr, name: 'Drone' };
  const k = platAt(p, x, y); if (k >= 0) return { k: 'plat', o: p.plats[k], name: 'Platform ' + (k + 1) };
  return null;
}
const TLABEL = { door: ['Open for', 'Shut for'], trap: ['Open (a hole) for', 'Shut for'], plat: ['Moving for', 'Stopped for'], drone: ['Patrolling for', 'Hovering for'] };
function openTimer(p, T) {
  const o = T.o, always = T.k === 'trap';
  const draw = () => {
    const tm = o.tm, L = TLABEL[T.k], num = (id, v, lbl) => `<label class="fld"><span class="lbl">${lbl}</span><span class="row"><input type="number" id="${id}" min="0" max="60" step="0.5" value="${v}" style="width:90px"> <span class="muted">seconds</span></span></label>`;
    const close = sheet(`<h3 style="margin:0 0 4px">Timer · ${esc(T.name)}</h3>
      ${always ? '' : `<label class="chk"><input type="checkbox" id="tOn" ${tm ? 'checked' : ''}> <span>Run on a timer</span></label>`}
      ${tm ? `${num('tA', tm.on, L[0])}${num('tB', tm.off, L[1])}${num('tS', tm.start || 0, 'Start partway through the cycle by')}
        ${T.k === 'door' ? `<div class="fld"><span class="lbl">Plates</span>
          <label class="chk"><input type="radio" name="tmd" value="or" ${o.tmode !== 'timer' ? 'checked' : ''}> <span>A plate or the timer opens it</span></label>
          <label class="chk"><input type="radio" name="tmd" value="timer" ${o.tmode === 'timer' ? 'checked' : ''}> <span>Only the timer (plates ignored)</span></label></div>` : ''}
        <p class="small muted">${T.k === 'plat' ? 'While stopped it stays put, even mid-route; its stop waits still apply while moving.' : T.k === 'drone' ? 'A hovering drone still zaps anything it touches.' : T.k === 'trap' ? 'Anyone on it when it opens falls. A box pushed in fills it for good.' : 'Like plate doors, it won’t shut on a box wedged in the doorway.'}</p>` : `<p class="small muted">${T.k === 'door' ? 'Without a timer this door opens only while a matching plate is pressed.' : T.k === 'plat' ? 'Without a timer it keeps moving along its route.' : 'Without a timer it patrols nonstop.'}</p>`}
      <div class="row" style="margin-top:8px"><span class="sp"></span><button class="pri" id="tDone">Done</button></div>`, () => { persist('pz', p); invalidate(p); drawEd(); updPlatBar(); });
    const save = () => { persist('pz', p); invalidate(p); drawEd(); };
    if ($('#tOn')) $('#tOn').onchange = e => { snap(p); o.tm = e.target.checked ? { on: 2, off: 2, start: 0 } : null; if (!o.tm) delete o.tmode; save(); close(); draw(); };
    const nv = (id, k) => { const el = $('#' + id); if (el) el.onchange = () => { o.tm[k] = Math.max(k === 'start' ? 0 : 0.5, Math.min(60, +el.value || 0)); el.value = o.tm[k]; save(); }; };
    nv('tA', 'on'); nv('tB', 'off'); nv('tS', 'start');
    document.querySelectorAll('[name=tmd]').forEach(r => r.onchange = () => { o.tmode = r.value; save(); });
    $('#tDone').onclick = () => close();
  };
  draw();
}
function openShop(p, k) {
  const d = p.shops[k]; if (!d) return; let snapped = false; const sn = () => { if (!snapped) { snap(p); snapped = true; } };
  const T = { ammo: ['Bullets', 'Fills the buyer’s magazine and spare bullets. Can be bought again and again.'], gun: ['Stronger gun', 'Each bullet counts as two hits, the magazine is twice as big and it fires faster. Each AI buys its own.'], shot: ['Shotgun', 'Five pellets at once, but only at close range. Slower to fire. Each AI carries one bought gun.'], rapid: ['Machine gun', 'Fires twice as fast from a magazine three times the size, less accurately. Each AI carries one bought gun.'], rifle: ['Long rifle', 'Three hits of damage from far away, and it goes through up to three enemies. Very slow. Each AI carries one bought gun.'], armor: ['Extra health', 'Fills the buyer’s health and lets it take two more hits. Each AI buys its own, once.'], door: ['Paid door', 'Blocks the way for AIs, enemies and bullets until someone pays. Paid doors side by side open together. An enemy gate behind one stays shut in until then.'] };
  const draw = () => {
    const kind = d.kind || 'ammo', cost = d.cost == null ? SL.SHOP[kind] : d.cost;
    const close = sheet(`<h3 style="margin:0 0 4px">Buy spot ${k + 1}</h3><div class="fld"><span class="lbl">What it sells</span><div class="chips">${Object.keys(T).map(n => `<button data-sk="${n}" class="${kind === n ? 'on' : ''}">${T[n][0]}</button>`).join('')}</div><span class="note">${T[kind][1]}</span></div>
      <div class="fld"><label for="sCost">Price: <span id="sCostv">${cost}</span> points</label><input type="range" id="sCost" min="50" max="2000" step="50" value="${cost}"><span class="note">A hit earns 10, bringing an enemy down 50 more, a board put back 10, a revive 100. Points only buy things; they never count toward an AI’s score.</span></div>
      <div class="row" style="margin-top:8px"><button id="sDel">Remove</button><button id="cpB">Copy</button><span class="sp"></span><button class="pri" id="sDone2">Done</button></div>`, () => { persist('pz', p); invalidate(p); drawEd(); });
    document.querySelectorAll('[data-sk]').forEach(b => b.onclick = () => { sn(); d.kind = b.dataset.sk; delete d.cost; draw(); drawEd(); });
    $('#sCost').oninput = e => { sn(); d.cost = +e.target.value; $('#sCostv').textContent = d.cost; }; $('#cpB').onclick = () => { close(); pickCopy('shops', d); }; $('#sDel').onclick = () => { sn(); p.shops.splice(k, 1); close(); }; $('#sDone2').onclick = () => close();
  };
  draw();
}
function openBar(p, k) {
  const d = p.bars[k]; if (!d) return; let snapped = false; const sn = () => { if (!snapped) { snap(p); snapped = true; } };
  const draw = () => {
    const close = sheet(`<h3 style="margin:0 0 4px">Barricade ${k + 1}</h3><div class="fld"><span class="lbl">Boards</span><div class="seg">${[1, 2, 3, 4, 5, 6].map(n => `<button data-bn="${n}" class="${(d.n || 4) === n ? 'on' : ''}">${n}</button>`).join('')}</div><span class="note">One enemy needs 3 seconds a board, two need half that, and only two fit at once. An AI needs 2 seconds to put one back, and extra helpers at the same barricade don’t speed it up. So it can keep up with one enemy, but two always get through in the end.</span></div>
      <div class="row" style="margin-top:8px"><button id="bDel">Remove</button><button id="cpB">Copy</button><span class="sp"></span><button class="pri" id="bDone">Done</button></div>`, () => { persist('pz', p); invalidate(p); drawEd(); });
    document.querySelectorAll('[data-bn]').forEach(b => b.onclick = () => { sn(); if (b.dataset.bn === '4') delete d.n; else d.n = +b.dataset.bn; draw(); drawEd(); });
    $('#cpB').onclick = () => { close(); pickCopy('bars', d); }; $('#bDel').onclick = () => { sn(); p.bars.splice(k, 1); close(); }; $('#bDone').onclick = () => close();
  };
  draw();
}
/* one target's settings: still or sliding, speed (normal 1.5 cells/s), hits it takes, remove */
function openTarget(p, k) {
  const d = p.targets[k]; if (!d) return; let snapped = false; const sn = () => { if (!snapped) { snap(p); snapped = true; } };
  const draw = () => {
    const v0 = d.sp || 1, how = d.move ? (d.axis === 'v' ? 'v' : 'h') : 'n';
    const close = sheet(`<h3 style="margin:0 0 4px">Target ${k + 1}</h3>
      <div class="fld"><span class="lbl">Moves</span><div class="seg">${[['n', 'Stands still'], ['h', 'Side to side'], ['v', 'Up and down']].map(([v, t]) => `<button data-tm="${v}" class="${how === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      ${d.move ? `<div class="fld"><label for="tsp">Speed: <span id="tspv">${v0.toFixed(2)}× (${(1.5 * v0).toFixed(1)} cells/s)</span></label><input type="range" id="tsp" min="0.5" max="3" step="0.25" value="${v0}"><span class="note">An AI walks 3 cells/s. Bullets fly 12.</span></div>` : ''}
      <div class="fld"><span class="lbl">Hits it takes</span><div class="seg">${[1, 2, 3, 4, 5].map(n => `<button data-th="${n}" class="${(d.hp || 1) === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div class="row" style="margin-top:8px"><button id="tDel">Remove</button><button id="cpB">Copy</button><span class="sp"></span><button class="pri" id="tDone">Done</button></div>`, () => { persist('pz', p); invalidate(p); drawEd(); });
    document.querySelectorAll('[data-tm]').forEach(b => b.onclick = () => { sn(); if (b.dataset.tm === 'n') { delete d.move; delete d.axis; delete d.sp; } else { d.move = true; d.axis = b.dataset.tm; } draw(); drawEd(); });
    document.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { sn(); if (b.dataset.th === '1') delete d.hp; else d.hp = +b.dataset.th; draw(); drawEd(); });
    if ($('#tsp')) $('#tsp').oninput = e => { sn(); const v = +e.target.value; if (v === 1) delete d.sp; else d.sp = v; $('#tspv').textContent = `${v.toFixed(2)}× (${(1.5 * v).toFixed(1)} cells/s)`; };
    $('#cpB').onclick = () => { close(); pickCopy('targets', d); }; $('#tDel').onclick = () => { sn(); p.targets.splice(k, 1); close(); }; $('#tDone').onclick = () => close();
  };
  draw();
}
/* one drone's settings: direction, speed (normal 2.2 cells/s), timer, remove */
function openDrone(p, k) {
  const d = p.drones[k]; if (!d) return;
  const v0 = d.sp || 1;
  const close = sheet(`<h3 style="margin:0 0 4px">Drone ${k + 1}</h3>
    <div class="fld"><span class="lbl">Patrols</span><div class="seg"><button data-dax="h" class="${d.axis !== 'v' ? 'on' : ''}">Side to side</button><button data-dax="v" class="${d.axis === 'v' ? 'on' : ''}">Up and down</button></div></div>
    <div class="fld"><label for="dsp">Speed: <span id="dspv">${v0.toFixed(2)}× (${(2.2 * v0).toFixed(1)} cells/s)</span></label><input type="range" id="dsp" min="0.25" max="2" step="0.05" value="${v0}">
      <span class="note">1× is the normal speed. For comparison, an AI walks 3 cells/s and sprints about 5.</span></div>
    ${linkFld(d)}
    <p class="small muted">${d.tm ? `Timer: patrols ${d.tm.on}s, hovers ${d.tm.off}s.` : 'No timer: it patrols nonstop.'}</p>
    <div class="row" style="margin-top:8px"><button id="dT">Timer…</button><button id="dDel">Remove</button><button id="cpB">Copy</button><span class="sp"></span><button class="pri" id="dDone">Done</button></div>`,
    () => { persist('pz', p); invalidate(p); drawEd(); });
  let snapped = false; const sn = () => { if (!snapped) { snap(p); snapped = true; } };
  document.querySelectorAll('[data-dax]').forEach(b => b.onclick = () => { sn(); d.axis = b.dataset.dax; document.querySelectorAll('[data-dax]').forEach(x => x.classList.toggle('on', x === b)); drawEd(); });
  $('#dsp').oninput = e => { sn(); const v = +e.target.value; if (v === 1) delete d.sp; else d.sp = v; $('#dspv').textContent = `${v.toFixed(2)}× (${(2.2 * v).toFixed(1)} cells/s)`; drawEd(); };
  bindLink(d, sn);
  $('#dT').onclick = () => { close(); openTimer(p, { k: 'drone', o: d, name: 'Drone ' + (k + 1) }); };
  $('#cpB').onclick = () => { close(); pickCopy('drones', d); }; $('#dDel').onclick = () => { sn(); p.drones.splice(k, 1); close(); };
  $('#dDone').onclick = () => close();
}
/* "runs only while a letter is on" choice for drones and platforms */
const linkFld = o => `<div class="fld"><span class="lbl">Switch</span><div class="seg">${[0, 1, 2, 3].map(c => `<button data-lk="${c}" class="${(o.lk | 0) === c ? 'on' : ''}">${c ? 'While ' + 'ABC'[c - 1] : 'Always on'}</button>`).join('')}</div><span class="note">A letter is on while its plate is pressed or its lever is flipped.</span></div>`;
const bindLink = (o, first) => document.querySelectorAll('[data-lk]').forEach(b => b.onclick = () => { first && first(); const v = +b.dataset.lk; if (v) o.lk = v; else delete o.lk; document.querySelectorAll('[data-lk]').forEach(x => x.classList.toggle('on', x === b)); drawEd(); });
function openLever(p, k) {
  const l = p.levers[k]; if (!l) return; snap(p);
  const close = sheet(`<h3 style="margin:0 0 4px">Lever</h3>
    <div class="fld"><span class="lbl">Letter</span><div class="seg">${[1, 2, 3].map(c => `<button data-lc="${c}" class="${l.ch === c ? 'on' : ''}">${'ABC'[c - 1]}</button>`).join('')}</div><span class="note">Flipping it on opens doors with this letter and runs drones or platforms linked to it. Flipping it again turns it off.</span></div>
    <label class="chk"><input type="checkbox" id="l2" ${l.two ? 'checked' : ''}> <span>Takes two AIs, pulling within a second of each other</span></label>
    <div class="row" style="margin-top:8px"><button id="lDel">Remove</button><button id="cpB">Copy</button><span class="sp"></span><button class="pri" id="lDone">Done</button></div>`, () => { persist('pz', p); invalidate(p); drawEd(); });
  document.querySelectorAll('[data-lc]').forEach(b => b.onclick = () => { l.ch = +b.dataset.lc; document.querySelectorAll('[data-lc]').forEach(x => x.classList.toggle('on', x === b)); drawEd(); });
  $('#l2').onchange = e => { if (e.target.checked) l.two = true; else delete l.two; drawEd(); };
  $('#cpB').onclick = () => { close(); pickCopy('levers', l); }; $('#lDel').onclick = () => { p.levers.splice(k, 1); close(); }; $('#lDone').onclick = close;
}
function openPlat(p, k) {
  const q = p.plats[k]; if (!q) return;
  const close = sheet(`<h3 style="margin:0 0 4px">Platform ${k + 1}</h3>
    <div class="fld"><span class="lbl">Route</span>
      <label class="chk"><input type="radio" name="pl" value="0" ${q.loop ? '' : 'checked'}> <span>Back and forth (reverses at the last stop)</span></label>
      <label class="chk"><input type="radio" name="pl" value="1" ${q.loop ? 'checked' : ''}> <span>Loop (returns to the start)</span></label></div>
    <label class="fld"><span class="lbl">Wait at each stop</span><span class="row"><input type="number" id="pw" min="0" max="10" step="0.5" value="${q.wait ?? 1}" style="width:90px"> <span class="muted">seconds</span></span></label>
    <div class="fld"><span class="lbl">Height</span>
      <label class="chk"><input type="radio" name="ph" value="0" ${q.raised ? '' : 'checked'}> <span>Floor level: carries AIs and boxes over pits</span></label>
      <label class="chk"><input type="radio" name="ph" value="1" ${q.raised ? 'checked' : ''}> <span>Box height: a moving step to climb on</span></label></div>
    ${linkFld(q)}
    <p class="small muted">${q.route.length} stop${q.route.length === 1 ? '' : 's'}${q.tm ? ` · timer: moves ${q.tm.on}s, stops ${q.tm.off}s` : ''}. It moves about 1.6 cells per second.</p>
    <div class="row"><button id="pT">Timer…</button><button id="pX">Delete</button><button id="cpB">Copy</button><span class="sp"></span><button class="pri" id="pD">Done</button></div>`, () => { persist('pz', p); invalidate(p); drawEd(); updPlatBar(); });
  document.querySelectorAll('[name=pl]').forEach(r => r.onchange = () => { q.loop = r.value === '1'; drawEd(); });
  document.querySelectorAll('[name=ph]').forEach(r => r.onchange = () => { q.raised = r.value === '1'; drawEd(); });
  $('#pw').onchange = e => { q.wait = Math.max(0, Math.min(10, +e.target.value || 0)); e.target.value = q.wait; };
  bindLink(q);
  $('#pT').onclick = () => { close(); openTimer(p, { k: 'plat', o: q, name: 'Platform ' + (k + 1) }); };
  $('#cpB').onclick = () => { close(); pickCopy('plats', q); }; $('#pX').onclick = () => { snap(p); p.plats.splice(k, 1); S.platSel = null; close(); };
  $('#pD').onclick = () => close();
}
function snap(p) { S.undo.push(clone({ w: p.w, h: p.h, tiles: p.tiles, zone: p.zone, plates: p.plates, doors: p.doors, boxes: p.boxes, ramps: p.ramps, coins: p.coins, drones: p.drones, spawns: p.spawns, pits: p.pits || [], traps: p.traps || [], plats: p.plats || [], bridges: p.bridges || [], keys: p.keys, levers: p.levers, belts: p.belts, teles: p.teles, mud: p.mud, targets: p.targets, gates: p.gates, bars: p.bars, shops: p.shops })); if (S.undo.length > 60) S.undo.shift(); }
function setHint() { const t = S.tool; $('#hint').textContent = t === 'copy' && S.clip ? '' : HINTS[t] || HINTS[t.replace(/\d$/, '')] || ''; }
function fitCanvas(cv, w, h, maxHFrac) {
  const avail = cv.parentElement.clientWidth - 4;
  const maxH = Math.max(260, window.innerHeight * maxHFrac);
  const c = Math.max(8, Math.floor(Math.min(avail / w, maxH / h)));
  cv.style.width = c * w + 'px'; cv.style.height = c * h + 'px';
  cv.width = Math.round(c * w * DPR()); cv.height = Math.round(c * h * DPR());
  return c;
}
/* one camera per screen. It keeps its place when the screen is redrawn, and starts over on another level or size */
let edCam = null, tvCam = null;
function camFor(old, cv, p, fit) { if (old && old.pid === p.id && old.w === p.w && old.h === p.h) return old.on(cv, fit); const m = new SL.Cam(cv, p.w, p.h, fit); m.pid = p.id; return m; }
function layoutEditor() { const p = curPz(), cv = $('#ed'); if (!cv) return; bc = fitCanvas(cv, p.w, p.h, .58); edCam = camFor(edCam, cv, p, bc); drawEd(); updEdCam(); }
function updEdCam() {
  const el = $('#edCam'); if (!el || !edCam) return; const big = SL.bigLevel(curPz()), show = big || edCam.z > 1.01; el.style.display = show ? '' : 'none'; if (!show) return;
  if (!el.firstChild) { el.innerHTML = '<button class="icon" data-ez="-1" aria-label="Zoom out">−</button><button class="icon" data-ez="1" aria-label="Zoom in">+</button><button data-ez="0">Whole level</button><span class="small muted">Or use two fingers</span>'; el.querySelectorAll('[data-ez]').forEach(b => b.onclick = () => { const k = +b.dataset.ez; if (k) edCam.zoom(edCam.z * (k > 0 ? 1.5 : 1 / 1.5)); else edCam.reset(); drawEd(); updEdCam(); }); }
  el.querySelector('[data-ez="-1"]').disabled = edCam.z <= 1.01; el.querySelector('[data-ez="1"]').disabled = edCam.z >= edCam.maxZ - .01;
}
function drawEd() { const p = curPz(), cv = $('#ed'); if (!cv) return; SL.selPlat = S.platSel; edCam.draw(cv.getContext('2d'), DPR(), (ctx, c) => SL.drawEditor(ctx, p, c, performance.now() / 1000, names())); }
function invalidate(p) { p.best = p.best ? p.best : null; if (S.tpid === p.id) { commitCareer(true); dropTrainer(); } }
function startTrainingFromBuilder() {
  const p = curPz(); const issues = SL.validate(p);
  if (issues.length) { S.showIssues = true; renderBuild(); return; }
  openTrain(p.id);
}

/* ---------- variations: five extra layouts of a level, made automatically ---------- */
const varyOn = p => !!(p.vary && p.vary.on);
function varyFld(p) {
  if (p.goal === 'tag' || p.goal === 'hide') return '';
  const why = SL.varyWhy(p);
  return `<div class="fld"><span class="lbl">Variations</span><label class="chk"><input type="checkbox" id="vary" ${varyOn(p) ? 'checked' : ''}> <span>Practice on 5 variations too</span></label><div id="varyBox"></div>
    <span class="note">${why ? esc(why) + (varyOn(p) ? ' They’ll switch on by themselves if that changes.' : '') : 'They also practice on five rearranged versions, so they learn the idea instead of one layout. Records only count on your level. Training takes about twice as long.'}</span></div>`;
}
function drawVary(p) {
  const el = $('#varyBox'); if (!el) return; el.innerHTML = ''; el.className = '';
  if (!varyOn(p) || SL.varyWhy(p)) return;
  if (SL.validate(p).length) { el.className = 'small muted'; el.textContent = 'Finish the level first and the variations will show up here.'; return; }
  const V = SL.variations(p) || [];
  el.className = 'varyg'; el.innerHTML = V.map((_, i) => `<button data-vs="${i}" aria-label="Swap variation ${i + 1}"><canvas></canvas><span>Swap</span></button>`).join('');
  el.querySelectorAll('[data-vs]').forEach((b, i) => {
    SL.drawThumb(b.querySelector('canvas'), V[i]);
    b.onclick = () => { const was = varyLook(V[i]); for (let k = 0; k < 6; k++) { p.vary.seeds[V[i].varySeed] = 1 + Math.floor(Math.random() * 1e9); const n = (SL.variations(p) || [])[i]; if (n && varyLook(n) !== was) break; } persist('pz', p); drawVary(p); };
  });
}
const varyLook = q => JSON.stringify([q.w, q.h, q.tiles, q.zone, q.boxes, q.coins, q.spawns[0], q.ramps, q.plates, q.doors, q.drones, q.pits, q.traps, q.plats, q.bridges, q.keys, q.levers, q.belts, q.teles, q.mud, q.targets, q.gates, q.bars, q.shops]);

/* ---------- settings sheet ---------- */
function openSettings() {
  const p = curPz();
  const adv = () => p.goal === 'tag' || p.goal === 'hide';
  const draw = () => {
    const close = sheet(`<div class="sheet-top"><h3>Puzzle settings</h3><button class="pri" id="sdone">Done</button></div>
      <div class="fld"><label for="sg">Goal</label><select id="sg">${Object.entries(SL.GOALS).map(([k, v]) => `<option value="${k}" ${p.goal === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      ${p.goal === 'tag' ? `<div class="fld"><span class="lbl">How tag works</span><span class="note">A random AI starts as it. Whoever gets tagged becomes it and is frozen for 2 seconds while the old it runs away. Each AI tries to spend the least time as it.</span></div>
        <div class="fld"><label for="sp">Head start before the first it can move: <span id="spv">${p.prep}</span>s</label><input type="range" id="sp" min="0" max="10" value="${p.prep}"></div>
        <label class="chk"><input type="checkbox" id="terr" ${p.territory !== false ? 'checked' : ''}> <span>Territory scoring</span></label>
        <span class="note">Runners score for how much of the arena they can reach before it can, going around walls, so a corner counts as trapped even when it's far away. It scores for shrinking that room, which rewards herding.</span>`
      : adv() ? `<div class="fld"><span class="lbl">Roles</span>${[0, 1, 2].map(s => `<div class="row"><span style="color:${SL.COLORS[s]};font-weight:600;width:80px">${esc(S.crew[s].name)}</span>
          <div class="seg"><button data-role="${s}:seeker" class="${p.roles[s] === 'seeker' ? 'on' : ''}">Seeker</button><button data-role="${s}:hider" class="${p.roles[s] !== 'seeker' ? 'on' : ''}">Hider</button></div></div>`).join('')}
          <span class="note">Seekers win by tagging every hider. Nobody can see through walls: each side only knows where the other is while it's in view, then where it was last seen. Hiders also score for every moment they stay unseen.</span></div>
        <div class="fld"><label for="sp">Head start for hiders: <span id="spv">${p.prep}</span>s</label><input type="range" id="sp" min="0" max="10" value="${p.prep}"></div>`
      : `<div class="fld"><span class="lbl">Mode</span><div class="seg">${Object.entries(SL.MODES).map(([k, v]) => `<button data-mode="${k}" class="${p.mode === k ? 'on' : ''}">${v}</button>`).join('')}</div>
          <span class="note">${{ race: 'Each AI gets its own copy of the puzzle. First to solve wins.', shared: 'All three in one arena, rewarded as a team.', teams: 'All three in one arena, each for itself.' }[p.mode]}</span></div>`}
      ${varyFld(p)}
      ${p.goal === 'reach' && p.mode === 'shared' ? `<div class="fld"><span class="lbl">Team goal</span><div class="seg"><button data-need="any" class="${p.teamNeed !== 'all' ? 'on' : ''}">Anyone reaches it</button><button data-need="all" class="${p.teamNeed === 'all' ? 'on' : ''}">Everyone in it at once</button></div></div>` : ''}
      ${p.goal === 'deliver' ? `<div class="fld"><label for="dn">Cargo needed in zone (0 = all)</label><input type="number" id="dn" min="0" max="9" value="${p.deliverNeed || 0}"></div>` : ''}
      ${p.goal === 'survive' ? `<div class="fld"><span class="lbl">Who has to survive</span><div class="seg"><button data-sv="self" class="${(p.surviveNeed || (p.mode === 'shared' ? 'all' : 'self')) === 'self' ? 'on' : ''}">Alone</button><button data-sv="all" class="${(p.surviveNeed || (p.mode === 'shared' ? 'all' : 'self')) === 'all' ? 'on' : ''}">Team</button></div>
        <span class="note">${(p.surviveNeed || (p.mode === 'shared' ? 'all' : 'self')) === 'all' ? 'All three share one arena, and it only counts if every one of them survives.' : 'Each AI is scored on its own survival.'}</span></div>
        <div class="fld"><label for="sdur">Survive for (seconds)</label><input type="number" id="sdur" inputmode="numeric" min="5" max="180" value="${p.time}"><span class="note">Any length from 5 to 180 seconds. Longer runs train more slowly.</span></div>`
      : p.goal === 'horde' ? (() => { const h = Object.assign({}, SL.HORDE, p.horde), sl = (k, t, a, b, s, v) => `<label for="h_${k}">${t}: <span id="h_${k}v">${v}</span></label><input type="range" id="h_${k}" min="${a}" max="${b}" step="${s}" value="${h[k]}">`;
        return `<div class="fld"><span class="lbl">How they win</span><div class="seg"><button data-hw="clear" class="${h.win !== 'hold' && h.win !== 'endless' ? 'on' : ''}">Clear rounds</button><button data-hw="hold" class="${h.win === 'hold' ? 'on' : ''}">Hold out</button><button data-hw="endless" class="${h.win === 'endless' ? 'on' : ''}">Endless</button></div><span class="note">${h.win === 'endless' ? 'The rounds never stop. It counts as solved once they get through the goal round, and they keep playing to see how far they can go. Every fifth round enemies take one more hit.' : h.win === 'hold' ? 'Stay alive until time’s up. New waves arrive on schedule, whether or not the last one is dealt with.' : 'Bring down every enemy in every round before time’s up.'}</span></div>
        <div class="fld"><label class="chk"><input type="checkbox" id="hRef" ${h.refill === false ? '' : 'checked'}> <span>Free bullets every round</span></label><span class="note">${h.refill === false ? 'Off: the only way to get more is a buy spot that sells bullets.' : 'Spare bullets refill with each new round. Turn off to make bullets something they have to buy.'}</span>
        ${p.shops.length ? `<label for="hPts">Points to start with: <span id="hPtsv">${h.pts || 0}</span></label><input type="range" id="hPts" min="0" max="2000" step="50" value="${h.pts || 0}">` : ''}</div>
        ${p.mode === 'race' ? '' : `<div class="fld"><span class="lbl">Who has to make it</span><div class="seg"><button data-ha="any" class="${h.all ? '' : 'on'}">Anyone</button><button data-ha="all" class="${h.all ? 'on' : ''}">Everyone</button></div><span class="note">${h.all ? 'If one of them is lost for good, the run is over.' : 'The team makes it if at least one is still standing.'}</span>
        <label class="chk"><input type="checkbox" id="hRev" ${p.revive ? 'checked' : ''}> <span>Downs and revives</span></label><span class="note">${p.revive ? 'Out of health, an AI goes down for 15 seconds instead of being out. It can crawl slowly and can’t be hurt. A teammate next to it gets it up by holding grab for 3 seconds. If all three are down, it’s over.' : 'Out of health means out for the rest of the run.'}</span>
        ${p.revive ? `<label class="chk"><input type="checkbox" id="hHurt" ${h.hurt ? 'checked' : ''}> <span>One starts on the ground</span></label><span class="note">A different one from run to run. Good practice for learning to help.</span>` : ''}</div>`}
        <div class="fld"><span class="lbl">The horde</span>${sl('rounds', h.win === 'hold' ? 'Waves' : h.win === 'endless' ? 'Goal round' : 'Rounds to clear', 1, 12, 1, h.rounds)}${sl('first', 'Enemies in round 1', 1, 15, 1, h.first)}${sl('more', 'More each round', 0, 8, 1, h.more)}${sl('hp', 'Hits each one takes', 1, 5, 1, h.hp)}${sl('sp', 'Their speed', .5, 2.5, .25, h.sp + '×')}
        <label for="hBoss">A boss every <span id="hBossv">${h.boss ? h.boss + ' rounds' : '… never'}</span></label><input type="range" id="hBoss" min="0" max="6" step="1" value="${h.boss || 0}"><span class="note">${h.boss ? 'One giant leads that round. It takes a lot of hits, hits for two, and speeds up when it’s badly hurt. Bringing it down pays 400 points.' : 'Slide right to add one.'}</span><label class="chk"><input type="checkbox" id="hKind" ${h.kinds ? 'checked' : ''}> <span>Runners and brutes</span></label><span class="note">${h.kinds ? 'Small fast ones join from round 2. Big slow ones join from round 3: they take three times the hits, don’t flinch, and hit for two.' : 'Off: every enemy is the same.'}</span>
        <span class="note"><span id="hSum">${SL.hordeSize(h)} enemies ${h.win === 'endless' ? 'up to the goal round' : 'in all'}.</span> 1× is half an AI’s walking pace, and they get 8% faster every round. ${h.win === 'hold' ? '' : 'Clearing a round heals everyone standing by one hit.'} ${p.mode === 'race' ? 'Each AI faces its own horde alone.' : 'The team makes it as long as someone is still standing. Bullets pass through teammates.'}</span></div>
        <div class="fld"><label for="sdur">Time limit (seconds)</label><input type="number" id="sdur" inputmode="numeric" min="10" max="${h.win === 'endless' ? 300 : 180}" value="${p.time}"><span class="note">Up to ${h.win === 'endless' ? 300 : 180}. Long games train more slowly.</span></div>`; })()
      : `<div class="fld"><label for="st">Time limit: <span id="stv">${p.time}</span>s</label><input type="range" id="st" min="10" max="${SL.bigLevel(p) || p.time > 60 ? 120 : 60}" step="5" value="${p.time}"></div>`}
      <div class="fld"><label for="sc">Generation limit</label><input type="number" id="sc" inputmode="numeric" min="1" max="5000" value="${p.genCap}"><span class="note">Any number from 1 to 5000.</span></div>
      ${adv() ? '' : `<label class="chk"><input type="checkbox" id="ss" ${p.stopOnSolve ? 'checked' : ''}> Stop when solved</label>`}
      ${p.drones.length || p.goal === 'survive' || p.goal === 'horde' ? `<div class="fld"><span class="lbl">Health</span><div class="seg">${[1, 2, 3, 4, 5].map(n => `<button data-hp="${n}" class="${(p.health || 1) === n ? 'on' : ''}">${n} hit${n > 1 ? 's' : ''}</button>`).join('')}</div><span class="note">${(p.health || 1) > 1 ? `${p.goal === 'horde' ? 'An enemy’s touch or a drone' : 'A drone'} hit takes one off, then nothing can hurt that AI for 1.5 seconds. It’s out after ${p.health} hits. Staying healthier scores better.` : p.goal === 'horde' ? 'One touch and an AI is out.' : 'One drone hit and an AI is out.'} Pits are always deadly. Changing this starts new survival ratings.</span></div>` : ''}
      ${SL.effectiveMode(p) !== 'race' ? `<div class="fld"><span class="lbl">Communication</span><label class="chk"><input type="checkbox" id="png" ${p.pings ? 'checked' : ''}> <span>Pings</span></label><span class="note">Each AI gets three buttons that send three different pings. Teammates sense which ping it was and where it came from, even through walls. Nobody tells them what a ping means: they have to work that out.</span></div>` : ''}
      <div class="fld"><span class="lbl">Tools the AIs can use</span>
        ${[['sprint', 'Sprint'], ['grab', 'Push, grab & drag'], ['jump', 'Jump & climb'], ['build', 'Build blocks'], ['throw', 'Throw'], ['shoot', 'Shoot']].map(([k, l]) => `<label class="chk"><input type="checkbox" data-tl="${k}" ${p.tools[k] ? 'checked' : ''}> ${l}</label>`).join('')}</div>
      ${p.tools.build ? `<div class="fld"><label for="sb">Blocks each AI can build: <span id="sbv">${p.buildBlocks}</span></label><input type="range" id="sb" min="1" max="6" value="${p.buildBlocks}"></div>` : ''}
      ${p.tools.shoot ? (() => { const g = Object.assign({ mag: 6, spare: 18, reload: 1.5 }, p.gun); return `<div class="fld"><span class="lbl">The gun</span>
        <div class="chips" id="gKind">${[['', 'Pistol'], ...Object.entries(SL.WEAPONS).map(([k, w]) => [k, w.name])].map(([k, t]) => `<button data-gk="${k}" class="${(g.kind || '') === k ? 'on' : ''}">${t}</button>`).join('')}</div>
        <label for="gm">Bullets per magazine: <span id="gmv">${g.mag}</span></label><input type="range" id="gm" min="1" max="30" value="${g.mag}">
        <label class="chk"><input type="checkbox" id="gu" ${g.spare === -1 ? 'checked' : ''}> <span>Never runs out of bullets</span></label>
        ${g.spare === -1 ? '' : `<label for="gs">Spare bullets: <span id="gsv">${g.spare}</span></label><input type="range" id="gs" min="0" max="90" value="${g.spare}">`}
        <label for="gr">Reload time: <span id="grv">${g.reload}</span>s</label><input type="range" id="gr" min="0.5" max="4" step="0.5" value="${g.reload}">
        <span class="note">About three shots a second. Shots spread more the faster the shooter moves, and walls, low walls and boxes stop them. Fewer bullets reward careful aim.</span></div>`; })() : ''}
      ${(() => { const T = SL.tricksFor(p), off = T.filter(k => (p.banned || {})[k]).length, name = k => esc(SL.TRICKS[k][0]);
        return `<div class="fld"><button id="trk" aria-expanded="${!!S.trkOpen}" style="text-align:left">${S.trkOpen ? '▾' : '▸'} Tricks allowed · ${off ? `${off} of ${T.length} banned` : `all ${T.length}`}</button>
        ${S.trkOpen ? `<span class="note">Only tricks this level could show. Untick one to ban it here. Exploits are unintended discoveries and start banned.</span>
        ${T.sort((a, b) => (!!SL.EXPLOITS[b] - !!SL.EXPLOITS[a]) || SL.TRICKS[a][0].localeCompare(SL.TRICKS[b][0])).map(k => `<label class="chk" style="align-items:flex-start"><input type="checkbox" data-bx="${k}" ${(p.banned || {})[k] ? '' : 'checked'} style="margin-top:3px;flex:none"><span>${name(k)}${SL.EXPLOITS[k] ? ' <span class="tag" style="border-color:var(--hot);color:#ff8fa3">Exploit</span>' : ''}<br><span class="small muted">If banned: ${esc(SL.BAN_TEXT[k].charAt(0).toLowerCase() + SL.BAN_TEXT[k].slice(1))}</span></span></label>`).join('')}` : ''}</div>`; })()}
      <div class="fld"><span class="lbl">Grid size</span><div class="row">
        <select id="gw" aria-label="Width">${Array.from({ length: 25 }, (_, i) => i + 8).map(n => `<option ${p.w === n ? 'selected' : ''}>${n}</option>`).join('')}</select> wide ×
        <select id="gh" aria-label="Height">${Array.from({ length: 31 }, (_, i) => i + 10).map(n => `<option ${p.h === n ? 'selected' : ''}>${n}</option>`).join('')}</select> tall</div>${SL.bigLevel(p) ? '<span class="note">Bigger than the screen: pinch to zoom, two fingers to move around. Long walks need a longer time limit, and training takes longer.</span>' : ''}</div>
      <div class="fld"><span class="lbl">Records</span><span class="note">Clears solve history, record times and first-solve baselines for this puzzle. Brains and trophies are kept.</span><div class="row"><button id="rr" ${p.best ? '' : 'disabled'}>Reset records</button><span id="rrc" class="small"></span></div></div>
      <div class="row" style="margin-top:16px"><button id="dup">Duplicate</button><button id="del">Delete</button></div>`,
      () => { persist('pz', p); invalidate(p); renderBuild(); });
    const re = () => { persist('pz', p); close(); draw(); };
    if ($('#vary')) $('#vary').onchange = e => { if (e.target.checked) p.vary = p.vary && p.vary.seeds ? { on: true, seeds: p.vary.seeds } : SL.newVary(); else p.vary = Object.assign(p.vary || SL.newVary(), { on: false }); persist('pz', p); drawVary(p); };
    drawVary(p);
    $('#trk').onclick = () => { S.trkOpen = !S.trkOpen; const y = document.querySelector('.sheet').scrollTop; re(); document.querySelector('.sheet').scrollTop = y; };
    $('#sg').onchange = e => { p.goal = e.target.value; if (p.goal === 'shoot' || p.goal === 'horde') p.tools.shoot = true; if (p.goal === 'horde' && p.time < 60) p.time = 60; if (p.goal !== 'horde' && p.goal !== 'survive' && p.time > 60) p.time = 60; re(); };
    if (p.goal === 'horde' && p.mode !== 'race') { const hs = (k, v) => { p.horde = Object.assign({}, SL.HORDE, p.horde); if (v) p.horde[k] = true; else delete p.horde[k]; re(); };
      document.querySelectorAll('[data-ha]').forEach(b => b.onclick = () => hs('all', b.dataset.ha === 'all')); $('#hRev').onchange = e => { p.revive = e.target.checked; re(); }; if ($('#hHurt')) $('#hHurt').onchange = e => hs('hurt', e.target.checked); }
    if (p.goal === 'horde') { $('#hRef').onchange = e => { p.horde = Object.assign({}, SL.HORDE, p.horde); if (e.target.checked) delete p.horde.refill; else p.horde.refill = false; re(); }; if ($('#hPts')) $('#hPts').oninput = e => { p.horde = Object.assign({}, SL.HORDE, p.horde, { pts: +e.target.value }); if (!p.horde.pts) delete p.horde.pts; $('#hPtsv').textContent = e.target.value; }; }
    if (p.goal === 'horde') document.querySelectorAll('[data-hw]').forEach(b => b.onclick = () => { p.horde = Object.assign({}, SL.HORDE, p.horde); if (b.dataset.hw !== 'clear') p.horde.win = b.dataset.hw; else delete p.horde.win; if (p.horde.win === 'endless' && p.time < 120) p.time = 180; if (p.horde.win !== 'endless') p.time = Math.min(180, p.time); re(); });
    if ($('#hBoss')) { $('#hBoss').oninput = e => { p.horde = Object.assign({}, SL.HORDE, p.horde); if (+e.target.value) p.horde.boss = +e.target.value; else delete p.horde.boss; $('#hBossv').textContent = +e.target.value ? e.target.value + ' rounds' : '… never'; }; $('#hBoss').onchange = re; }
    if ($('#hKind')) $('#hKind').onchange = e => { p.horde = Object.assign({}, SL.HORDE, p.horde); if (e.target.checked) p.horde.kinds = true; else delete p.horde.kinds; re(); };
    if (p.goal === 'horde') for (const k of Object.keys(SL.HORDE)) $('#h_' + k).oninput = e => { p.horde = Object.assign({}, SL.HORDE, p.horde, { [k]: +e.target.value }); $('#h_' + k + 'v').textContent = e.target.value + (k === 'sp' ? '×' : ''); $('#hSum').textContent = SL.hordeSize(p.horde) + (p.horde.win === 'endless' ? ' enemies up to the goal round.' : ' enemies in all.'); };
    const gset = (id, k) => { const el = $('#' + id); if (el) el.oninput = e => { p.gun = Object.assign({ mag: 6, spare: 18, reload: 1.5 }, p.gun, { [k]: +e.target.value }); $('#' + id + 'v').textContent = e.target.value; }; }; gset('gm', 'mag'); gset('gs', 'spare'); gset('gr', 'reload');
    document.querySelectorAll('[data-gk]').forEach(b => b.onclick = () => { p.gun = Object.assign({ mag: 6, spare: 18, reload: 1.5 }, p.gun); if (b.dataset.gk) p.gun.kind = b.dataset.gk; else delete p.gun.kind; re(); });
    if ($('#gu')) $('#gu').onchange = e => { p.gun = Object.assign({ mag: 6, reload: 1.5 }, p.gun, { spare: e.target.checked ? -1 : 18 }); re(); };
    document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { p.mode = b.dataset.mode; re(); });
    document.querySelectorAll('[data-role]').forEach(b => b.onclick = () => { const [s, r] = b.dataset.role.split(':'); p.roles[+s] = r; re(); });
    document.querySelectorAll('[data-sv]').forEach(b => b.onclick = () => { p.surviveNeed = b.dataset.sv; if (b.dataset.sv === 'all') p.mode = 'shared'; re(); });
    if ($('#sdur')) $('#sdur').oninput = e => { const v = Math.round(+e.target.value); if (v >= 5) p.time = Math.min(p.goal === 'horde' && (p.horde || {}).win === 'endless' ? 300 : 180, v); };
    document.querySelectorAll('[data-hp]').forEach(b => b.onclick = () => { p.health = +b.dataset.hp; re(); });
    if ($('#png')) $('#png').onchange = e => { p.pings = e.target.checked; };
    document.querySelectorAll('[data-need]').forEach(b => b.onclick = () => { p.teamNeed = b.dataset.need; re(); });
    document.querySelectorAll('[data-bx]').forEach(b => b.onchange = () => { p.banned = Object.assign({}, p.banned); if (!b.checked) p.banned[b.dataset.bx] = true; else delete p.banned[b.dataset.bx]; });
    document.querySelectorAll('[data-tl]').forEach(b => b.onchange = () => { p.tools[b.dataset.tl] = b.checked; if (b.dataset.tl === 'build' || b.dataset.tl === 'shoot') re(); });
    const rng = (id, key, vid) => { const el = $('#' + id); if (el) el.oninput = e => { p[key] = +e.target.value; $('#' + vid).textContent = e.target.value; }; };
    rng('st', 'time', 'stv');
    $('#sc').oninput = e => { const v = Math.round(+e.target.value); if (v >= 1) p.genCap = Math.min(5000, v); }; rng('sp', 'prep', 'spv'); rng('sb', 'buildBlocks', 'sbv');
    if ($('#dn')) $('#dn').oninput = e => { p.deliverNeed = Math.max(0, Math.min(9, +e.target.value | 0)); };
    if ($('#ss')) $('#ss').onchange = e => { p.stopOnSolve = e.target.checked; };
    if ($('#terr')) $('#terr').onchange = e => { p.territory = e.target.checked; };
    const resize = () => {
      const nw = +$('#gw').value, nh = +$('#gh').value, n = SL.blankPuzzle(nw, nh), ok = (x, y) => x < nw && y < nh;
      snap(p);
      for (let y = 0; y < Math.min(p.h, nh); y++) for (let x = 0; x < Math.min(p.w, nw); x++) n.tiles[y * nw + x] = p.tiles[y * p.w + x];
      p.zone = p.zone.map(i => [i % p.w, Math.floor(i / p.w)]).filter(([x, y]) => ok(x, y)).map(([x, y]) => y * nw + x);
      for (const k of ['plates', 'doors', 'boxes', 'ramps', 'coins', 'drones', 'traps']) p[k] = (p[k] || []).filter(o => ok(o.x, o.y));
      p.pits = (p.pits || []).map(i => [i % p.w, Math.floor(i / p.w)]).filter(([x, y]) => ok(x, y)).map(([x, y]) => y * nw + x);
      p.bridges = (p.bridges || []).map(i => [i % p.w, Math.floor(i / p.w)]).filter(([x, y]) => ok(x, y)).map(([x, y]) => y * nw + x);
      for (const k of ['keys', 'levers', 'belts', 'teles', 'targets', 'gates', 'bars', 'shops']) p[k] = p[k].filter(b => ok(b.x, b.y));
      p.mud = p.mud.map(i => [i % p.w, Math.floor(i / p.w)]).filter(([x, y]) => ok(x, y)).map(([x, y]) => y * nw + x);
      p.plats = (p.plats || []).map(q => Object.assign(q, { route: q.route.filter(r => ok(r.x, r.y)) })).filter(q => q.route.length); S.platSel = null;
      p.spawns = p.spawns.map((s, i) => s && ok(s.x, s.y) ? s : n.spawns[i]);
      p.tiles = n.tiles; p.w = nw; p.h = nh; re();
    };
    $('#gw').onchange = resize; $('#gh').onchange = resize;
    $('#rr').onclick = () => {
      if (!$('#rr').dataset.sure) { $('#rr').dataset.sure = 1; $('#rr').textContent = 'Tap again to reset'; return; }
      if (S.tpid === p.id) { dropTrainer(); }
      p.best = null; p.best0 = null; persist('pz', p);
      $('#rr').disabled = true; $('#rr').textContent = 'Records reset'; $('#rrc').textContent = '';
    };
    $('#dup').onclick = () => { const q = clonePz(p); close(); S.pid = q.id; renderBuild(); };
    $('#del').onclick = () => {
      if (!$('#del').dataset.sure) { $('#del').dataset.sure = 1; $('#del').textContent = 'Tap again to delete'; return; }
      S.puzzles = S.puzzles.filter(q => q !== p); persist('pzdel', p); if (S.tpid === p.id) { dropTrainer(); }
      $('#overlay').innerHTML = ''; setView('home');
    };
    $('#sdone').onclick = close;
  };
  draw();
}

/* ---------------- training ---------------- */
/* training runs on its own thread; tests and memory consolidation run on a second one */
/* how many processor cores training may use. What the AIs learn is the same either way */
const CORES = Math.max(1, navigator.hardwareConcurrency || 2), power = () => S.meta.power || 'normal', coresFor = k => k === 'cool' ? 1 : k === 'full' ? Math.min(8, CORES) : Math.max(1, Math.min(4, Math.ceil(CORES / 2)));
const powerNote = () => { const n = coresFor(power()); return `Uses ${n} of this device’s ${CORES} processor core${CORES === 1 ? '' : 's'}. ${power() === 'cool' ? 'Slowest, but easiest on heat and battery.' : power() === 'full' ? 'Fastest, but it warms the phone up and uses more battery.' : 'A balance of speed, heat and battery.'} They learn exactly the same either way.`; };
const setPower = () => { if (S.th) S.th.post({ cmd: 'cores', k: coresFor(power()) - 1 }); if (S.sth) S.sth.post({ cmd: 'cores', k: coresFor(power()) - 1 }); };
const trainTh = () => { if (!S.th) { S.th = new SL.Thread(m => { if (S.trainer) { S.trainer.apply(m); } }); setPower(); } return S.th; };
const jobTh = () => S.jth || (S.jth = new SL.Thread());
function dropTrainer() { if (S.trainer) S.trainer.stop(); S.sharing = false; S.trainer = null; S.tpid = null; }
const litePz = p => { const { best, best0, mem, rates, ...r } = p; return clone(r); };
async function openTrain(pid, quiet) { // quiet: the training plan moving on, without pulling you out of another screen
  const p = S.puzzles.find(q => q.id === pid);
  const issues = SL.validate(p);
  if (issues.length) { if (quiet) return; S.showIssues = true; setView('build', pid); return; }
  if (S.tpid !== pid || !S.trainer) {
    commitCareer(true);
    if (S.consolP) { // a just-finished session must be consolidated before its brains are used again
      const v = document.createElement('div'); v.className = 'sheet-bg'; v.style.alignItems = 'center'; v.innerHTML = '<div class="disp" style="font-size:20px;text-align:center">Finishing the last session’s memories…</div>'; if (!quiet) document.body.appendChild(v);
      try { await flushConsol(); } finally { v.remove(); }
      if (!S.puzzles.includes(p)) return;
    }
    dropTrainer();
    p.best0 = p.best ? clone(p.best) : null;
    S.trainer = new SL.Mirror(trainTh(), p, S.crew, { starts: startsFor(p), tagSeed: tagSeedFor(p), survSeed: survSeedFor(p), prev: p.best0 && !p.best0.adv ? { times: [0, 1, 2].map(s => p.best0.records && p.best0.records[s] != null ? p.best0.records[s] : null), team: p.best0.teamRecord ?? null } : null });
    S.trainer.baseGens = p.gensTotal ?? (p.best0 && p.best0.gens) ?? 0;
    S.tpid = pid; S.trainer.committed = { gen: 0, solved: [false, false, false], tricks: new Set() };
    Object.assign(S.tv, { gate: 1, follow: true, replay: null, spec: null, label: '', raceSlot: SL.effectiveMode(p) === 'race' ? -2 : -1, ev: null, acc: 0, racc: 0, hold: 0, paused: false, open: [false, false, false] });
  }
  // a new session loads paused (the Ready panel starts it); one already running in the background just comes back on screen
  if (!S.trainer.finished && !(S.trainer.runN && !S.tv.paused)) { S.tv.paused = true; S.trainer.waiting = true; }
  if (!quiet || S.view === 'train') setView('train', pid);
}
/* how often they solve each level, kept with the level: p.rates = { sig, L: [{ g: generations trained in all, v: share per AI, x: on variations }] } */
const ratesOf = p => p.rates && p.rates.sig === pzSig(p) ? p.rates.L : [];
const rateNowOf = p => { const L = ratesOf(p); return L.length ? L[L.length - 1] : null; };
function allRates(tr, p) {
  const old = ratesOf(p).filter(e => e.g < tr.baseGens || (e.g === tr.baseGens && !tr.rates.length));
  return old.concat(tr.rates.map(e => Object.assign({}, e, { g: e.g + tr.baseGens })));
}
function saveRates(tr, p) {
  if (!tr.rates.length) return; const L = allRates(tr, p);
  while (L.length > 80) { let k = 1, bd = Infinity; for (let i = 1; i < L.length - 1; i++) { const d = L[i + 1].g - L[i - 1].g; if (d < bd) { bd = d; k = i; } } L.splice(k, 1); }
  p.rates = { sig: pzSig(p), L };
}
/* levels trained before ratings existed (or edited since) get rated quietly on the test thread, so home cards show a real number */
async function rateMissing() {
  if (S.rating) return; S.rating = true;
  try {
    for (const p of S.puzzles.slice()) {
      const surv = p.goal === 'survive', best = p.best;
      if (p.goal === 'tag' || p.goal === 'hide' || (surv && best && best.surv && best.surv.sig === pzSig(p)) || !p.mem || !p.mem.some(Boolean) || rateNowOf(p) || S.tpid === p.id || SL.validate(p).length) continue;
      const mem = p.memAt, r = await jobTh().job('rate', { pz: litePz(p), ws: [0, 1, 2].map(s => memOf(p, s)), surv });
      if (p.memAt !== mem || !S.puzzles.includes(p) || S.tpid === p.id) continue; // trained or changed meanwhile
      p.rates = { sig: pzSig(p), L: [{ g: p.gensTotal ?? (p.best && p.best.gens) ?? 0, v: r.v.map(v => v == null ? null : +v.toFixed(3)) }] };
      persist('pz', p); const el = document.querySelector(`[data-st="${CSS.escape(p.id)}"]`); if (el && S.view === 'home') el.innerHTML = pzStatus(p);
    }
  } catch (e) { console.warn('rating', e && e.message); }
  S.rating = false;
}
function commitCareer(final) {
  const tr = S.trainer; if (!tr) return;
  const cm = tr.committed, p = S.puzzles.find(q => q.id === S.tpid);
  const newGens = tr.gen - cm.gen;
  let changed = false;
  for (let s = 0; s < 3; s++) {
    const c = S.crew[s], pop = tr.pops[s];
    if (newGens > 0 && s === 0 && p) { p.gensTotal = (p.gensTotal ?? (p.best0 && p.best0.gens) ?? 0) + newGens; delete p.memPin; }
    if (newGens > 0) { c.xp += newGens; c.gens += newGens; changed = true; }
    if (pop.solvedGen >= 0 && !cm.solved[s]) { cm.solved[s] = true; c.xp += 40; if (p && !c.solved.includes(p.id)) c.solved.push(p.id); changed = true; }
    for (const t of pop.tricks) {
      const key = s + ':' + t; if (cm.tricks.has(key)) continue; cm.tricks.add(key);
      if (!c.tricks.some(x => x.id === t)) { c.tricks.push({ id: t, pz: p ? p.name : '', gen: 0 }); c.xp += 15; changed = true; }
    }
    // the puzzle's own memory always holds the latest best; the solo/team brain changes only after consolidation
    if (pop.bestEver && newGens > 0 && p) { p.mem = p.mem || [null, null, null]; p.mem[s] = SL.encodeBrain(pop.bestEver.w); p.memAt = Date.now(); tr.consolNeeded = true; changed = true; }
  }
  cm.gen = tr.gen;
  if (final && tr.consolNeeded && p) { tr.consolNeeded = false; if (p.goal !== 'tag') { S.consolQ.push(p.id); setTimeout(kickConsol, 50); } }
  if (p && tr.gen > 0) {
    const adv = tr.adv, h = tr.history;
    const solvedPops = tr.pops.map((q, s) => [q.solvedGen, s]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0]);
    const seekerSlot = p.roles.indexOf('seeker');
    p.best = adv ? { adv: true, seekerWin: Math.round(100 * (tr.pops[seekerSlot].winRate || 0)), gens: tr.gen }
      : { solvedGen: solvedPops.length ? solvedPops[0][0] : -1, solvedBy: solvedPops.length ? solvedPops[0][1] : -1, top: Math.max(...tr.pops.map(q => q.bestScore)), gens: tr.gen };
    if (adv && p.goal === 'tag') {
      // least time as it: the lower record wins, kept while the layout and settings are unchanged
      const old = p.best0 && p.best0.recRoles === 'swap' ? p.best0 : {}, sig = pzSig(p);
      p.best.recRoles = 'swap';
      p.best.records = [0, 1, 2].map(s => { const a = old.records && old.records[s], b = tr.pops[s].bestTime < Infinity ? +(tr.pops[s].bestTime / 15).toFixed(1) : null; return a != null && b != null ? Math.min(a, b) : (a ?? b); });
      p.best.replays = [0, 1, 2].map(s => {
        const pop = tr.pops[s], o = old.replays && old.replays[s] && old.replays[s].sig === sig ? old.replays[s] : null;
        const t = pop.bestTime < Infinity && pop.recordSpec ? +(pop.bestTime / 15).toFixed(1) : null;
        return t != null && (!o || t <= o.time) ? { time: t, sig, spec: encSpec(pop.recordSpec) } : o;
      });
    }
    if (adv && p.goal === 'hide') {
      // records: each hider's longest survival, the seeker's fastest catch; kept while the roles stay the same
      // the trainer started from the saved records (and re-tests hiders when the seeker improves), so its values are the records
      const sig = pzSig(p);
      p.best.recRoles = 'vsRec|' + p.roles.join();
      p.best.records = [0, 1, 2].map(s => tr.pops[s].bestTime < Infinity ? +(tr.pops[s].bestTime / 15).toFixed(1) : null);
      p.best.replays = [0, 1, 2].map(s => tr.pops[s].bestTime < Infinity && tr.pops[s].recordSpec ? { time: +(tr.pops[s].bestTime / 15).toFixed(1), sig, spec: encSpec(tr.pops[s].recordSpec) } : null);
    }
    if (!adv) {
      const old = p.best0 || {};
      let bt = Infinity, bb = -1; tr.pops.forEach((q, s) => { if (q.bestTime < bt) { bt = q.bestTime; bb = s; } });
      if (bt < Infinity && (old.bestTime == null || bt / 15 < old.bestTime)) { p.best.bestTime = +(bt / 15).toFixed(1); p.best.bestBy = bb; }
      else if (old.bestTime != null) { p.best.bestTime = old.bestTime; p.best.bestBy = old.bestBy; }
      p.best.firsts = [0, 1, 2].map(s => (old.firsts && old.firsts[s]) || (tr.pops[s].solvedGen >= 0 && tr.pops[s].firstTime ? { time: +tr.pops[s].firstTime.toFixed(1), gen: tr.pops[s].solvedGen + 1 } : null));
      const sig = pzSig(p);
      p.best.replays = [0, 1, 2].map(s => {
        const pop = tr.pops[s], o = old.replays && old.replays[s] && old.replays[s].sig === sig ? old.replays[s] : null;
        const t = pop.bestTime < Infinity && pop.recordSpec ? +(pop.bestTime / 15).toFixed(1) : null;
        if (t != null && (!o || t <= o.time)) return { time: t, sig, spec: encSpec(pop.recordSpec) };
        return o;
      });
      p.best.records = [0, 1, 2].map(s => { const a = old.records && old.records[s], b = tr.pops[s].bestTime < Infinity ? +(tr.pops[s].bestTime / 15).toFixed(1) : null; return a != null && b != null ? Math.min(a, b) : (a ?? b); });
      if (old.solvedGen >= 0) Object.assign(p.best, { solvedGen: old.solvedGen, solvedBy: old.solvedBy });
      if (isTeam(tr)) {
        const tRec = tr.teamRecord, oldT = old.teamRecord;
        p.best.teamFirst = old.teamFirst || tr.teamFirst || null;
        p.best.teamRecord = tRec && (oldT == null || tBetter(p.goal, tRec.time, oldT)) ? tRec.time : (oldT ?? null);
        const oRep = old.teamReplay && old.teamReplay.sig === sig ? old.teamReplay : null;
        p.best.teamReplay = tRec && (!oRep || tRec.time === oRep.time || tBetter(p.goal, tRec.time, oRep.time)) && (oldT == null || tRec.time === oldT || tBetter(p.goal, tRec.time, oldT)) ? { time: tRec.time, sig, spec: encSpec(tRec.spec) } : oRep;
      }
      if (p.goal === 'survive') {
        // survival rates on the fixed test starts (only comparable while the layout is unchanged); the trainer started from the saved ones
        const enc = r => r ? { ok: r.ok, n: r.n, gen: r.gen, spec: r.spec ? encSpec(r.spec) : null, miss: r.miss ? encSpec(r.miss) : null } : null;
        p.best.surv = { sig, team: enc(tr.survTeam), solo: tr.survSolo.map(enc) };
      }
    }
    saveRates(tr, p);
    persist('pz', p);
  }
  if (changed) persist('crew');
  if (p && tr.gen > 0) tools.keepHistory(tr, p, final);
  heroBrains = heroBrains || null;
}

let tc = 0;
function renderTrain() {
  renderTop();
  const t = $('#train'), tr = S.trainer, p = curPz(), race = tr.mode === 'race';
  t.innerHTML = `<div class="stage"><canvas id="tcv" aria-label="Training arena"></canvas></div>
    <div class="row" id="tvCam" style="display:none;margin:0 0 4px"></div><div class="caption" id="cap"></div><div id="toastSlot"></div>
    <div id="startp"></div><div id="endp"></div>
    <div class="ctl nowrap"><button class="icon" id="pp" aria-label="Pause or play">${S.tv.paused ? '▶' : '⏸'}</button>
      <div class="seg" id="spd">${[1, 2, 4, 16, 64, 'max'].map(v => `<button data-sp="${v}" class="${S.tv.speed === v ? 'on' : ''}">${v === 'max' ? 'Max' : v + '×'}</button>`).join('')}</div>
      <button id="moreB" class="${S.tv.more ? 'on' : ''}" aria-expanded="${!!S.tv.more}">More</button></div>
    <div class="ctl ${S.tv.more ? '' : 'hide'}" id="moreC">
      <div class="seg" id="vm"><button data-vm="best" class="${S.tv.mode === 'best' ? 'on' : ''}">Top runs</button><button data-vm="every" class="${S.tv.mode === 'every' ? 'on' : ''}">Every try</button></div>
      <button id="seeB" style="font-size:14px">Vision: off</button><button id="playB" style="font-size:14px">Play</button>
      ${!tr.adv && p.goal !== 'survive' ? `<button id="shareB" style="font-size:14px" class="${tr.shareCfg ? 'on' : ''}">${tr.shareCfg ? 'Sharing every 10 gens' : 'Share knowledge'}</button>` : ''}
      <button id="pb" class="${S.meta.pauseBig !== false ? 'on' : ''}" style="font-size:14px" title="Pause training when an AI solves the puzzle, finds a trick, borrows a shortcut or a new idea wins (not at Max)">Pause for big moments</button>
      <div class="row" style="width:100%"><span class="small muted">Power</span><div class="seg" role="group" aria-label="Training power">${[['cool', 'Cool'], ['normal', 'Normal'], ['full', 'Full']].map(([k, l]) => `<button data-pw="${k}" class="${power() === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <span class="small muted" id="pwN">${powerNote()}</span>
      <button id="rcSo" style="font-size:14px">Recap so far</button></div>
    <div class="row"><button id="live" class="pri hide" style="font-size:14px;margin:4px 0">Back to live</button></div>
    ${isTeam(tr) ? '<div id="ts"></div>' : ''}
    ${race ? `<div class="ctl" id="rs"><div class="seg"><button data-rs="-2" class="${S.tv.raceSlot === -2 ? 'on' : ''}">All</button><button data-rs="-1" class="${S.tv.raceSlot === -1 ? 'on' : ''}">Leader</button>${S.crew.map((c, i) => `<button data-rs="${i}" class="${S.tv.raceSlot === i ? 'on' : ''}" style="color:${S.tv.raceSlot === i ? '' : SL.COLORS[i]}">${esc(c.name)}</button>`).join('')}</div><span id="raceRec"></span></div>` : ''}
    <div id="legend"></div><div id="lvl" class="small muted"></div>
    <div id="cards">${S.crew.map((c, i) => `<div class="card" data-card="${i}" style="border-color:${SL.COLORS[i]}55">
      <div class="hd"><canvas data-av="${i}"></canvas><b style="color:${SL.COLORS[i]}">${esc(c.name)}</b><span class="small muted">Lv ${SL.levelOf(c.xp)}${p.goal === 'hide' ? ' · ' + (p.roles[i] === 'seeker' ? 'Seeker' : 'Hider') : ''}</span>
        <div class="bar"><i id="bar${i}" style="width:0;background:${SL.COLORS[i]}"></i></div><span id="pct${i}" class="disp" style="min-width:42px;text-align:right">–</span></div>
      <p class="say" id="say${i}">Getting ready…</p><div id="more${i}"></div></div>`).join('')}</div>
    <div class="seg tabs" id="tabs"><button data-tab="hl" class="${S.tv.tab === 'hl' ? 'on' : ''}">Highlights</button><button data-tab="ch" class="${S.tv.tab === 'ch' ? 'on' : ''}">Progress</button><button data-tab="tk" class="${S.tv.tab === 'tk' ? 'on' : ''}">Tricks</button><button data-tab="te" class="${S.tv.tab === 'te' ? 'on' : ''}">Tests</button></div>
    <div id="tabc" style="margin-bottom:40px"></div>`;
  t.querySelectorAll('[data-av]').forEach(cv => SL.drawAvatar(cv, +cv.dataset.av, 30));
  $('#pp').onclick = () => { if (S.trainer.waiting) startRun(); else setPaused(!S.tv.paused); };
  $('#moreB').onclick = () => { S.tv.more = !S.tv.more; $('#moreC').classList.toggle('hide', !S.tv.more); $('#moreB').classList.toggle('on', S.tv.more); $('#moreB').setAttribute('aria-expanded', S.tv.more); };
  if ($('#shareB')) $('#shareB').onclick = openShare;
  const seeTxt = () => { const b = $('#seeB'); b.textContent = 'Vision: ' + (S.tv.see == null ? 'off' : S.crew[S.tv.see].name); b.classList.toggle('on', S.tv.see != null); tools.legend(); };
  $('#seeB').onclick = () => { S.tv.see = S.tv.see == null ? 0 : S.tv.see < 2 ? S.tv.see + 1 : null; seeTxt(); }; 
  $('#playB').onclick = () => tools.openPlay();
  document.querySelectorAll('[data-pw]').forEach(b => b.onclick = () => { S.meta.power = b.dataset.pw; persist('meta'); setPower(); document.querySelectorAll('[data-pw]').forEach(x => x.classList.toggle('on', x === b)); $('#pwN').textContent = powerNote(); });
  $('#pb').onclick = () => { S.meta.pauseBig = S.meta.pauseBig === false; persist('meta'); $('#pb').classList.toggle('on', S.meta.pauseBig !== false); };
  t.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { S.tv.speed = b.dataset.sp === 'max' ? 'max' : +b.dataset.sp; t.querySelectorAll('[data-sp]').forEach(x => x.classList.toggle('on', x === b)); });
  t.querySelectorAll('[data-vm]').forEach(b => b.onclick = () => { S.tv.mode = b.dataset.vm; S.tv.follow = true; S.tv.replay = null; t.querySelectorAll('[data-vm]').forEach(x => x.classList.toggle('on', x === b)); });
  $('#live').onclick = () => { S.tv.follow = true; S.tv.replay = null; S.tv.teamView = 'latest'; updTeamRow(); };
  updTeamRow();
  t.querySelectorAll('[data-rs]').forEach(b => b.onclick = () => { S.tv.raceSlot = +b.dataset.rs; S.tv.follow = true; S.tv.replay = null; S.tv.mode = 'best'; renderTrain(); });
  t.querySelectorAll('[data-card]').forEach(el => el.onclick = () => { const i = +el.dataset.card; S.tv.open[i] = !S.tv.open[i]; updCards(); });
  t.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tv.tab = b.dataset.tab; t.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b)); updTab(); });
  $('#rcSo').onclick = () => recap.open(tr, true);
  seeTxt(); layoutTrain(); updCards(); updTab(); updStatus(); updEnd(); updStart(); updRaceRec();
}
function layoutTrain() { const cv = $('#tcv'); if (!cv) return; const p = curPz(); tc = fitCanvas(cv, p.w, p.h, .52); const was = tvCam; tvCam = camFor(tvCam, cv, p, tc);
  if (tvCam !== was) S.tv.cam = SL.bigLevel(p) ? 'all' : 'level';
  SL.camTouch(tvCam, { moved: () => { if (S.tv.cam !== 'free') { S.tv.cam = tvCam.z > 1.01 ? 'free' : 'level'; updTvCam(); } } }); updTvCam();
}
/* what the camera watches: everyone, one AI, or the whole level. Dragging or pinching takes over */
function updTvCam() {
  const el = $('#tvCam'); if (!el) return; const p = curPz(), show = SL.bigLevel(p) || S.tv.cam !== 'level'; el.style.display = show ? '' : 'none'; if (!show) { el.innerHTML = ''; return; }
  el.innerHTML = `<span class="small muted">Camera</span><div class="seg" role="group" aria-label="Camera">${[['all', 'All'], [0, esc(S.crew[0].name)], [1, esc(S.crew[1].name)], [2, esc(S.crew[2].name)], ['level', 'Map']].map(([k, l]) => `<button data-cm="${k}" class="${S.tv.cam === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  el.querySelectorAll('[data-cm]').forEach(b => b.onclick = () => { S.tv.cam = /\d/.test(b.dataset.cm) ? +b.dataset.cm : b.dataset.cm; if (S.tv.cam === 'level') tvCam.reset(); updTvCam(); });
}
/* the AIs a camera should keep in view: whoever is still in, or everyone if nobody is */
const inView = (W, who) => { const A = (W.worlds ? W.worlds.flatMap(w => w.agents) : W.agents).filter(a => who === 'all' || a.slot === who), L = A.filter(a => !a.out); return L.length ? L : A; };
function updStatus() {
  const el = $('#stat'), tr = S.trainer; if (!el || !tr) return;
  el.className = 'status' + (tr.finished ? ' ok' : '');
  const rs = tr.runStart || 0, rn = tr.runN || tr.cap;
  el.textContent = tr.finished ? 'Done' : tr.waiting ? 'Ready' : S.tv.paused ? 'Paused' : `Gen ${Math.min(rn, tr.gen - rs + 1)} / ${rn}${rs ? ' · ' + (tr.gen + 1) + ' total' : ''}`;
}
/* survive, solo scoring: each AI's survival rate on the fixed test starts, with a survival and a miss to watch */
function survLine(s) {
  const tr = S.trainer, r = tr.survSolo && tr.survSolo[s]; if (!r) return '';
  return `<div class="base">Record: survived ${survTxt(r, tr.survSoloNow && tr.survSoloNow[s])}</div><div class="row" style="margin-top:6px">${r.spec ? `<button data-sw="${s}">Watch a survival</button>` : ''}${r.miss ? `<button data-sm="${s}">Watch a miss</button>` : ''}</div>`;
}
function bindSurv(m, s) {
  const r = S.trainer.survSolo && S.trainer.survSolo[s]; if (!r) return;
  const a = m.querySelector('[data-sw]'), b = m.querySelector('[data-sm]');
  if (a) a.onclick = e => { e.stopPropagation(); playSpec(r.spec, `${S.crew[s].name}'s record brain · a test start it survived (${pct(r.ok, r.n)} of test starts)`); };
  if (b) b.onclick = e => { e.stopPropagation(); playSpec(r.miss, `${S.crew[s].name}'s record brain · a test start it didn't survive`); };
}
/* whether training is still helping (timed puzzles, once solved); team levels also get their solve rate here, since it belongs to all three */
const LEVEL_OFF = 1000; // in 3,000-generation tests, real gains still came after 600 quiet generations
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function updLevel() {
  const el = $('#lvl'), tr = S.trainer; if (!el || !tr) return;
  const T = tr.steady; let html = '';
  if (T && T.some(r => r && r.ok) && !tr.adv) {
    const team = isTeam(tr), who = team ? [0] : [0, 1, 2].filter(s => T[s]), last = Math.max(...who.map(s => T[s].since)), quiet = last < 0 ? tr.gen : tr.gen - 1 - last, all = team || T.every(r => r && r.ok);
    const note = quiet >= LEVEL_OFF && all ? `<b style="color:var(--ink)">Leveled off:</b> no better brain in ${plural(quiet, 'generation')}. More training won't replace a good brain with a worse one, but it may not gain much.`
      : last < 0 ? (tr.gen ? `No better brain yet this session (${plural(tr.gen, 'generation')}).` : '')
      : `Still improving. Last better brain: ${team ? 'the team' : who.filter(s => T[s].since === last).map(s => esc(S.crew[s].name)).join(' and ')}, ${quiet < 1 ? 'just now' : plural(quiet, 'generation') + ' ago'}.`;
    html = (team ? `<div style="color:var(--ink);font-size:15px">The team solves it <b>${pct(T[0].ok, T[0].n)}</b> of the time${T[0].since >= 0 && T[0].from !== T[0].ok ? ` <span class="muted">(${pct(T[0].from, T[0].n)} when this session began)</span>` : ''}</div>` : '') + note;
  }
  if (el.dataset.v !== html) { el.dataset.v = html; el.innerHTML = html; el.style.margin = html ? '6px 0' : '0'; }
}
/* a card's facts on timed levels: how often it solves the level, then its record */
function cardLine(s) {
  const tr = S.trainer, st = tr.steady && tr.steady[s], rec = recordOf(s), L = [];
  if (st) L.push(`Solves it <b style="color:var(--ink)">${pct(st.ok, st.n)}</b> of the time${st.since >= 0 && st.from !== st.ok ? ` (${pct(st.from, st.n)} when this session began)` : ''}${st.t != null ? `, in ${st.t}s on average` : ''}${tr.nvar ? `, variations ${pct(st.vok, st.n)}` : ''}`);
  if (rec != null) L.push(`Fastest single run ${rec}s`);
  return L.join(' · ') || (tr.gen ? 'Not solved yet.' : '');
}
function updCards() {
  const tr = S.trainer; if (!tr || !$('#cards')) return;
  updLevel();
  for (let s = 0; s < 3; s++) {
    const r = tr.pops[s].refl;
    if (!r) {
      if (tr.ready) { const f = tr.startFrom[s], t = f ? `Starting from ${f.label}.` : 'Starting from scratch.', e = $('#say' + s); if (e.textContent !== t) { e.textContent = t; e.style.height = 'auto'; } }
      if (tr.pz.goal === 'survive') { const m0 = $('#more' + s), h = survLine(s); if (h && m0.dataset.v !== h) { m0.dataset.v = h; m0.innerHTML = h; bindSurv(m0, s); } continue; }
      if (isTeam(tr)) continue;
      const rr = recordReplay(s), rec = recordOf(s), m0 = $('#more' + s);
      const st = tr.steady && tr.steady[s]; if (st) { $('#pct' + s).textContent = pct(st.ok, st.n); $('#bar' + s).style.width = 100 * st.ok / st.n + '%'; }
      const line = tr.adv ? (rec != null ? 'Record: ' + recLabel(tr.pz, s, rec) : SL.recKind(tr.pz, s) === 'long' ? 'No record yet: hider records start once the seeker has caught everyone.' : '') : cardLine(s);
      const html0 = (line ? `<div class="small muted" style="margin-top:4px">${line}</div>` : '') + (rr ? `<div class="row" style="margin-top:8px"><button data-wr="${s}">Watch record run</button></div>` : '');
      if (m0.dataset.v === html0) continue; m0.dataset.v = html0; m0.innerHTML = html0;
      const wr = m0.querySelector('[data-wr]');
      if (wr) wr.onclick = e => { e.stopPropagation(); playSpec(rr.spec, `${S.crew[s].name}'s record run · ${recLabel(tr.pz, s, rr.time)}`); };
      continue;
    }
    // once solved, the bar and number are how often its best brain solves the level; before that, how far its best run got
    const team = isTeam(tr), allRec = team ? null : recordOf(s), st = !team && tr.steady && tr.steady[s], share = st ? 100 * st.ok / st.n : r.score;
    $('#bar' + s).style.width = share + '%'; $('#pct' + s).textContent = team && r.success ? '✓' : Math.round(share) + '%';
    { const q = '“' + r.line + '”', el = $('#say' + s); if (el.textContent !== q) { el.textContent = q; el.style.height = ''; } }
    const m = $('#more' + s);
    const base = tr.pz.goal === 'survive' ? survLine(s) : tr.adv ? `<div class="base">${allRec != null ? 'Record: ' + recLabel(tr.pz, s, allRec) : SL.recKind(tr.pz, s) === 'long' ? 'No record yet: waiting for the seeker to catch everyone once.' : 'No record yet.'}</div>` : team ? '' : `<div class="base">${cardLine(s)}</div>`;
    $('[data-card="' + s + '"]').classList.toggle('open', !!S.tv.open[s]);
    if (!S.tv.open[s]) { const html = `${base}<div class="plan">${esc(r.planText)} <span class="muted">· tap for more</span></div>`; if (m.dataset.v !== html) { m.dataset.v = html; m.innerHTML = html; bindSurv(m, s); } continue; }
    m.dataset.v = '';
    const t = r.tools, pop = tr.pops[s];
    const tech = S.tv.tech && S.tv.tech[s], rowS = (a, b) => `<span>${a}</span><b>${b}</b>`, diag = x => x.reason === 'faster' && !x.record ? 'Best time this session' : SL.REASONS[x.reason] || x.reason;
    m.innerHTML = `${base}<div class="plan">${esc(r.planText)}</div><div class="stats">
      ${rowS('This generation', `${esc(diag(r))}${tr.adv ? '' : r.success ? ` · ${r.time}s` : ` · ${r.score}%`}`)}
      ${tr.adv ? rowS('Win rate', r.winRate + '%') : ''}
      ${rowS('Trying', pop.exploring ? 'A new idea (' + plural(pop.exploring.left, 'gen') + ' left), best kept safe' : 'Small changes to its best')}
      ${tr.mode === 'shared' && !tr.adv && !(tr.team && tr.team.off) ? rowS('Team', tr.team && tr.team.exp ? 'Team experiment running (' + Math.max(0, tr.team.exp.left ?? tr.team.exp.window) + ' gens left)' : 'Stuck for ' + ((tr.team && tr.team.stall) || 0) + ' of 20 gens before a team rethink') : ''}
      ${pop.trying && tr.gen - pop.trying.gen <= 12 ? rowS('Trying skills', pop.trying.ids.map(id => SL.TRICKS[id][0]).join(', ')) : ''}
      ${rowS('Tricks here', [...pop.tricks].map(k => SL.TRICKS[k][0]).join(', ') || 'none yet')}
      ${!tech ? '' : `
      ${tr.steady && tr.steady[s] ? rowS('Best brain', `since ${tr.steady[s].since >= 0 ? 'gen ' + (tr.steady[s].since + 1) : 'before this session'}`) : ''}
      ${r.bestTime != null ? rowS('Best this session', (tr.adv ? recLabel(tr.pz, s, r.bestTime) : r.bestTime + 's') + (pop.recordGen != null ? ' · gen ' + (pop.recordGen + 1) : '')) : ''}
      ${rowS('Raw fitness', r.fitness)}${rowS('Mutation size', r.sigma)}
      ${rowS('Patience used', `${r.stall} of ${r.patience} gens`)}
      ${rowS('Extra rewards', Object.entries(r.boosts).filter(([, v]) => v > .05).map(([k, v]) => k + ' +' + v).join(', ') || 'none')}
      ${rowS('Highest point', ['floor', 'low', 'wall top'][r.maxElev] || 'floor')}
      ${rowS('Jumps · time holding', `${t.jumps} · ${t.hold ? Math.round(t.hold / 15 * 10) / 10 + 's' : 'none'}`)}
      ${rowS('Pushes · builds · throws', `${t.push} · ${t.builds} · ${t.throws}`)}
      ${r.borrow ? rowS('Last borrowing', `Gen ${r.borrow.gen + 1}: a losing idea was ${r.borrow.saved}s faster on part ${r.borrow.leg} of 4. ${r.borrow.ok ? 'It learned that part and kept it.' : 'It learned that part, but it tested worse.'}`) : ''}
      ${rowS('Skills saved', Object.keys(S.crew[s].skills || {}).length)}
      ${tr.pz.pings ? rowS('Pings in its last top run', r.pings ? r.pings.map((n, k) => `${k + 1}: ${n}`).join(' · ') : 'none') : ''}`}</div>
      <button data-tech="${s}" style="min-height:36px;font-size:13px;margin-top:8px">${tech ? 'Hide technical details' : 'Technical details'}</button>
      <div class="small" style="margin-top:10px"><b>Recent improvements</b>${(pop.reflLog || []).length ? '' : '<div class="muted" style="margin-top:4px">None yet. Thoughts from runs that got better land here.</div>'}${(pop.reflLog || []).slice(0, 3).map(x => `<div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(143,208,255,.15)"><span class="muted">Gen ${x.gen + 1} · ${esc(diag(x))}</span><br><i>“${esc(x.line)}”</i></div>`).join('')}</div>
      ${team ? '' : `<div class="row" style="margin-top:8px">${recordReplay(s) ? `<button data-wr="${s}">Watch record run</button>` : ''}<button data-wb="${s}">Watch latest top run</button></div>`}`;
    m.querySelector('[data-tech]').onclick = e => { e.stopPropagation(); (S.tv.tech = S.tv.tech || [])[s] = !tech; updCards(); };
    bindSurv(m, s);
    if (m.querySelector('[data-wb]')) m.querySelector('[data-wb]').onclick = e => { e.stopPropagation(); const sp = tr.pops[s].lastSpec; if (sp) playSpec(sp, `Gen ${r.gen + 1} top run · ${S.crew[s].name}`); };
    const wr = m.querySelector('[data-wr]');
    if (wr) wr.onclick = e => { e.stopPropagation(); const rr = recordReplay(s); if (rr) playSpec(rr.spec, `${S.crew[s].name}'s record run · ${recLabel(tr.pz, s, rr.time)}`); };
  }
}
const isTeam = tr => tr && tr.mode === 'shared' && !tr.adv;
/* survive puzzles: the team record is the longest time everyone stayed alive, so higher is better */
const tBetter = (goal, a, b) => goal === 'survive' ? a > b : a < b;
const tSurvTxt = (p, t) => t >= p.time ? `everyone survived all ${p.time}s` : `all three alive for ${t}s`;
/* team record: best of this session and the one saved with the puzzle (replay only while the puzzle is unchanged) */
function teamRec() {
  const tr = S.trainer, p = tr && S.puzzles.find(q => q.id === S.tpid); if (!tr || !p) return null;
  const saved = p.best0 && p.best0.teamReplay && p.best0.teamReplay.sig === pzSig(p) ? p.best0.teamReplay : null;
  const savedTime = p.best0 && p.best0.teamRecord != null ? p.best0.teamRecord : null;
  const sess = tr.teamRecord;
  if (sess && (savedTime == null || sess.time === savedTime || tBetter(p.goal, sess.time, savedTime))) return { time: sess.time, spec: sess.spec };
  if (savedTime != null) return { time: savedTime, spec: saved ? decSpec(saved.spec) : null };
  return null;
}
const teamFirst = () => { const tr = S.trainer, p = tr && S.puzzles.find(q => q.id === S.tpid); return (p && p.best0 && p.best0.teamFirst) || (tr && tr.teamFirst) || null; };
/* team puzzles: a Watching row (latest team run / team record) with the record summary under it */
function updTeamRow() {
  const el = $('#ts'), tr = S.trainer; if (!el || !isTeam(tr)) return;
  const rec = teamRec(), f = teamFirst(), onRec = !S.tv.follow && S.tv.teamView === 'record';
  const surv = tr.pz.goal === 'survive', sr = surv ? tr.survTeam : null;
  if (sr) {
    const onMiss = !S.tv.follow && S.tv.teamView === 'miss';
    const html = `<div class="ctl"><div class="seg"><button data-tw="latest" class="${S.tv.follow ? 'on' : ''}">Latest team run</button><button data-tw="record" class="${onRec ? 'on' : ''}" ${sr.spec ? '' : 'disabled'}>A survival</button>${sr.miss ? `<button data-tw="miss" class="${onMiss ? 'on' : ''}">A miss</button>` : ''}</div></div><div class="small" style="margin:0 0 6px">Team record: everyone survived <b>${survTxt(sr, tr.survTeamNow)}</b>${f ? ` · first time everyone survived: gen ${f.gen}` : ''}</div>`;
    if (el.dataset.v === html) return;
    el.dataset.v = html; el.innerHTML = html;
    el.querySelector('[data-tw="latest"]').onclick = () => { S.tv.follow = true; S.tv.replay = null; S.tv.teamView = 'latest'; S.tv.mode = 'best'; document.querySelectorAll('[data-vm]').forEach(x => x.classList.toggle('on', x.dataset.vm === 'best')); updTeamRow(); };
    el.querySelector('[data-tw="record"]').onclick = () => { if (sr.spec) { playSpec(sr.spec, `Team record brains · a test start where everyone survived (${pct(sr.ok, sr.n)} of test starts)`); S.tv.teamView = 'record'; updTeamRow(); } };
    const mb = el.querySelector('[data-tw="miss"]'); if (mb) mb.onclick = () => { playSpec(sr.miss, `Team record brains · a test start where someone got zapped (${pct(sr.n - sr.ok, sr.n)} missed)`); S.tv.teamView = 'miss'; updTeamRow(); };
    return;
  }
  const sum = rec && surv ? `Team record: <b>${tSurvTxt(tr.pz, rec.time)}</b>${f ? ` · first time everyone survived: gen ${f.gen}` : ''}${rec.spec ? '' : ' · set before replays were saved'}`
    : rec ? `Team record <b>${rec.time}s</b>${f ? ` · first solve ${f.time}s (gen ${f.gen})${f.time > rec.time ? ' → <b>' + (f.time / rec.time).toFixed(1) + '× faster</b>' : ''}` : ''}${rec.spec ? '' : ' · set before replays were saved'}`
    : tr.pz.goal === 'survive' ? 'Shared goal: all three survive.' : 'Not solved as a team yet.';
  const html = `<div class="ctl"><div class="seg"><button data-tw="latest" class="${S.tv.follow ? 'on' : ''}">Latest team run</button><button data-tw="record" class="${onRec ? 'on' : ''}" ${rec && rec.spec ? '' : 'disabled'}>Team record</button></div></div><div class="small" style="margin:0 0 6px">${sum}</div>`;
  if (el.dataset.v === html) return;
  el.dataset.v = html; el.innerHTML = html;
  el.querySelector('[data-tw="latest"]').onclick = () => { S.tv.follow = true; S.tv.replay = null; S.tv.teamView = 'latest'; S.tv.mode = 'best'; document.querySelectorAll('[data-vm]').forEach(x => x.classList.toggle('on', x.dataset.vm === 'best')); updTeamRow(); };
  el.querySelector('[data-tw="record"]').onclick = () => { const r = teamRec(); if (r && r.spec) { playSpec(r.spec, tr.pz.goal === 'survive' ? `Team record run · ${tSurvTxt(tr.pz, r.time)}` : `Team record run · ${r.time}s`); S.tv.teamView = 'record'; updTeamRow(); } };
}
function updRaceRec() {
  updTeamRow(); const e = $('#raceRec'), tr = S.trainer; if (!e || !tr) return;
  const have = [0, 1, 2].filter(s => recordReplay(s)).length;
  if (have < 2) { e.innerHTML = ''; return; }
  if ($('#raceAll')) return; e.innerHTML = '<button id="raceAll" style="font-size:14px">Records</button>';
  $('#raceAll').onclick = () => {
    const now = [0, 1, 2].map(s => recordReplay(s)).filter(Boolean);
    playSpec({ multi: now.map(r => r.spec) }, 'Record runs side by side: ' + [0, 1, 2].map(s => { const r = recordReplay(s); return r ? S.crew[s].name + ' ' + r.time + 's' : null; }).filter(Boolean).join(', '));
  };
}
function playSpec(spec, label) {
  S.tv.teamView = null;
  S.tv.mode = 'best'; S.tv.follow = false; S.tv.spec = spec; S.tv.label = label; S.tv.replay = S.trainer.replayWorld(spec); S.tv.racc = 0; S.tv.hold = 0;
  document.querySelectorAll('[data-vm]').forEach(x => x.classList.toggle('on', x.dataset.vm === 'best'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function updTab() {
  const c = $('#tabc'), tr = S.trainer; if (!c || !tr) return;
  if (S.tv.tab === 'te') return tools.testsTab(c);
  c.dataset.te = '';
  if (S.tv.tab !== 'ch') c.dataset.ck = '';
  if (S.tv.tab === 'ch') {
    const R0 = tr.adv ? [] : allRates(tr, curPz()), canT = timeMode(tr), kind = R0.length && S.tv.chart !== 'time' ? 'rate' : canT ? 'time' : 'score', surv = tr.pz.goal === 'survive', oneLine = kind === 'rate' && isTeam(tr);
    const span = kind === 'rate' ? tr.baseGens + tr.gen - R0[0].g : tr.history.length, ranges = [100, 500, 2000].filter(n => n < span * .8), rg = ranges.includes(S.tv.chartN) ? S.tv.chartN : 0, on = s => S.tv.chartAi == null || S.tv.chartAi === s;
    // the buttons are only rebuilt when something about them changes, so training updates never swap them out under your finger
    const key = [kind, canT, R0.length > 0, ranges.join(), rg, S.tv.chartAi, oneLine, R0.some(e => e.x)].join('|');
    if (!$('#chart') || c.dataset.ck !== key) {
      c.dataset.ck = key;
      const seg = (attr, L, cur) => `<div class="seg">${L.map(([v, t]) => `<button data-${attr}="${v}" ${attr === 'cn' ? `aria-label="${v ? `Last ${v} generations` : 'All generations'}"` : ''} class="${v === cur ? 'on' : ''}">${t}</button>`).join('')}</div>`;
      c.innerHTML = `<div class="ctl">${R0.length && canT ? seg('ckind', [['rate', 'How often'], ['time', 'How fast']], kind) : ''}${ranges.length ? seg('cn', [[0, 'All'], ...ranges.map(n => [n, String(n)])], rg) : ''}</div>
        ${oneLine ? '' : `<div class="ctl"><div class="seg"><button data-cai="-1" class="${S.tv.chartAi == null ? 'on' : ''}">Everyone</button>${S.crew.map((x, i) => `<button data-cai="${i}" class="${S.tv.chartAi === i ? 'on' : ''}" style="${S.tv.chartAi === i ? '' : 'color:' + SL.COLORS[i]}">${esc(x.name)}</button>`).join('')}</div></div>`}
        <svg id="chart" data-kind="${kind}" role="img"></svg><p class="small muted" id="chartNote"></p>`;
      c.querySelectorAll('[data-ckind]').forEach(b => b.onclick = () => { S.tv.chart = b.dataset.ckind; updTab(); });
      c.querySelectorAll('[data-cn]').forEach(b => b.onclick = () => { S.tv.chartN = +b.dataset.cn; updTab(); });
      c.querySelectorAll('[data-cai]').forEach(b => b.onclick = () => { const v = +b.dataset.cai; S.tv.chartAi = v < 0 || S.tv.chartAi === v ? null : v; updTab(); });
    }
    const who = oneLine ? [0] : [0, 1, 2].filter(on), svg = $('#chart');
    const per = kind === 'rate' ? (drawRateChart(svg, tr, R0, who, rg), 0) : drawRunChart(svg, tr, kind, who, rg), solo = who.length === 1 && !oneLine;
    let note = kind === 'rate' ? `How often ${oneLine ? 'the team' : 'each AI’s best brain'} ${surv ? 'survives' : 'solves this level'}. It moves when a better brain takes over.${R0.some(e => e.x) ? ' Dashed: on the variations.' : ''}`
      : `${kind === 'time' ? 'Finish times this session: higher is faster.' : tr.adv ? 'Match scores this session.' : 'How far their best run got each generation. 100% means solved.'} ${per > 1 ? `Each point is the typical result over ${per} generations.${solo ? ' The shaded area is where most of them landed.' : ' Tap a name to see how much one AI varies.'}` : ''}${solo && kind === 'time' ? ' The dotted line is its best so far.' : ''}`;
    note = (rg ? `The last ${rg} generations. ` : '') + note.trim();
    if ($('#chartNote').textContent !== note) { $('#chartNote').textContent = note; svg.setAttribute('aria-label', note); }
  } else if (S.tv.tab === 'hl') {
    // everyday entries (session bests, dropped ideas, checkpoints, tricks it already knew) wait behind a button
    const minor = h => ['check', 'best', 'sess', 'revert', 'borrowSrc'].includes(h.kind) || (h.kind === 'trick' && h.label.startsWith('Known'));
    const every = tr.highlights.slice().reverse(), main = every.filter(h => !minor(h)), list = (S.tv.allHl ? every : main).slice(0, S.tv.allHl ? 40 : 12), more = every.length - main.length;
    c.innerHTML = (list.length ? `<div class="list">${list.map((h, k) => `<div class="it"><span class="dot" style="background:${SL.COLORS[h.slot]}"></span><div class="sp"><b>Gen ${h.gen + 1}</b> · ${esc(S.crew[h.slot].name)} · ${esc(h.label)}</div><button data-hl="${k}">Watch</button></div>`).join('')}</div>`
      : `<p class="muted">Breakthroughs show up here with a replay: first solves, new records, new tricks and ideas that worked.</p>`)
      + (more || every.length > list.length ? `<button id="allHl" style="font-size:14px;margin-top:10px">${S.tv.allHl ? 'Show only the big moments' : 'Show everything'}</button>` : '');
    if ($('#allHl')) $('#allHl').onclick = () => { S.tv.allHl = !S.tv.allHl; updTab(); };
    c.querySelectorAll('[data-hl]').forEach(b => b.onclick = () => { const h = list[+b.dataset.hl]; playSpec(h.spec, `Gen ${h.gen + 1} · ${S.crew[h.slot].name} · ${h.label}`); });
  } else {
    const d = tr.discoveries.slice().reverse();
    const pz = curPz(), ban = pz.banned || {};
    c.innerHTML = d.length ? `<div class="list">${d.map((x, k) => `<div class="it"><span class="dot" style="background:${SL.COLORS[x.slot]}"></span><div class="sp"><b>${esc(SL.TRICKS[x.trick][0])}</b>${SL.EXPLOITS[x.trick] ? ' <span class="tag" style="border-color:var(--hot);color:#ff8fa3">Exploit</span>' : ''}${x.known ? ' <span class="tag">Already knew it</span>' : ' <span class="tag ok">New</span>'} · ${esc(S.crew[x.slot].name)}, gen ${x.gen + 1}<div class="small muted">${esc(SL.TRICKS[x.trick][1])}</div>
        <div class="row" style="margin-top:4px"><button data-ban="${x.trick}" class="${ban[x.trick] ? '' : 'on'}" style="min-height:34px;font-size:13px">${ban[x.trick] ? 'Banned on this puzzle' : 'Allowed on this puzzle'}</button><span class="small muted">${ban[x.trick] ? esc(SL.BAN_TEXT[x.trick]) : 'Tap to ban'}</span></div></div><button data-tk="${k}">Watch</button></div>`).join('')}</div>
        <p class="small muted">Bans apply to everyone on this puzzle from the next generation. Replays keep the rules they were recorded with.</p>`
      : `<p class="muted">Nothing discovered yet. Tricks like climbing boxes, holding doors and building forts appear here when an AI first pulls one off.</p>`;
    c.querySelectorAll('[data-ban]').forEach(b => b.onclick = () => {
      const t = b.dataset.ban; pz.banned = Object.assign({}, pz.banned); if (pz.banned[t]) delete pz.banned[t]; else pz.banned[t] = true;
      persist('pz', pz); updTab();
    });
    c.querySelectorAll('[data-tk]').forEach(b => b.onclick = () => { const x = d[+b.dataset.tk]; playSpec(x.spec, `${SL.TRICKS[x.trick][0]} · ${S.crew[x.slot].name}, gen ${x.gen + 1}`); });
  }
}
// first-ever solve per AI on this puzzle: kept forever as the baseline
/* record-run replays: kept with the puzzle; only valid while the puzzle is unchanged */
/* layout signature: key order doesn't matter (the account save can return keys in a different order) */
const stableStr = v => Array.isArray(v) ? '[' + v.map(stableStr).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stableStr(v[k])).join(',') + '}' : JSON.stringify(v ?? null);
function pzSig(p) { return pzSigOf(p, stableStr); }
function pzSigLegacy(p) { return pzSigOf(p, v => JSON.stringify(v)); }
function pzSigOf(p, str0) {
  const extra = (p.pits || []).length || (p.traps || []).length || (p.plats || []).length ? [p.pits, p.traps, p.plats] : [];
  if ((p.bridges || []).length) extra.push(p.bridges);
  for (const k of ['keys', 'levers', 'belts', 'teles', 'mud']) if ((p[k] || []).length) extra.push([k, p[k]]);
  if (p.goal === 'horde') extra.push(['horde', p.gates, Object.assign({}, SL.HORDE, p.horde)]); if (p.goal === 'horde' && p.revive && p.mode !== 'race') extra.push('revive'); if (p.goal === 'horde' && p.shops.length) extra.push(['shops', p.shops]);
  if ((p.bars || []).length) extra.push(['bars2', p.bars]); // 2: slower repairs since Dec 25, so older replays and ratings no longer count
  if ((p.targets || []).length) extra.push(['targets', p.targets]); if (p.tools.shoot) extra.push(['gun', p.gun || null]);
  if ((p.health || 1) > 1) extra.push('hp' + p.health);
  if (p.pings) extra.push('pings');
  const str = str0([p.w, p.h, p.tiles, p.zone, p.plates, p.doors, p.boxes, p.ramps, p.coins, p.drones, p.spawns, p.goal, p.mode, p.roles, p.teamNeed, p.time, p.prep, p.buildBlocks, p.deliverNeed, p.tools, ...extra]);
  let h = 5381; for (let i = 0; i < str.length; i++) h = (h * 33 + str.charCodeAt(i)) | 0;
  return String(h >>> 0);
}
const encSpec = sp => ({ seed: sp.seed, ban: sp.ban || {}, specs: sp.specs.map(x => ({ slot: x.slot, role: x.role || null, w: SL.encodeBrain(x.w) })) });
const decSpec = sp => ({ seed: sp.seed, ban: sp.ban || {}, specs: sp.specs.map(x => ({ slot: x.slot, role: x.role, w: SL.decodeBrain(x.w) })) });
/* a copy of a level: same layout and settings, placed right after the original, with no records, replays or AI memories */
function clonePz(p) {
  const q = clone(p); q.id = SL.blankPuzzle().id;
  const names = new Set(S.puzzles.map(x => x.name)); let nm = p.name + ' copy', k = 2; while (names.has(nm)) nm = `${p.name} copy ${k++}`; q.name = nm;
  q.best = null; delete q.best0; delete q.mem; delete q.memAt; delete q.rates;
  q.cloneOf = p.id; delete q.gensTotal; delete q.memPin; delete q.first; delete q.recapAt;
  let i = S.puzzles.indexOf(p); while (S.puzzles[i + 1] && S.puzzles[i + 1].cloneOf === p.id) i++;
  S.puzzles.splice(i + 1, 0, q);
  saveOrder(); persist('pz', q); return q;
}
/* saved tag records go into the trainer, so the seeker's record brain stays the hiders' benchmark across sessions */
/* survive: saved survival rates, kept only while the puzzle is unchanged */
function survSeedFor(p) {
  const b = p.best; if (p.goal !== 'survive' || !b) return null;
  const v = b.surv && b.surv.sig === pzSig(p) ? b.surv : null;
  const dec = r => r && r.n === SL.SURV_SEEDS.length ? { ok: r.ok, n: r.n, gen: -1, spec: r.spec ? decSpec(r.spec) : null, miss: r.miss ? decSpec(r.miss) : null } : null;
  return { team: v ? dec(v.team) : null, solo: v ? v.solo.map(dec) : [null, null, null], solved: [0, 1, 2].map(s => !!(b.firsts && b.firsts[s]) || b.solvedGen >= 0) };
}
const pct = (a, n) => (a < n && a / n >= .99 ? Math.floor(1000 * a / n) / 10 : Math.round(100 * a / n)) + '%'; // 100% only means every single one
const survTxt = (r, now) => `${pct(r.ok, r.n)} of ${r.n} test starts${now != null && now !== r.ok ? ` · current best brains ${pct(now, r.n)}` : ''}`;
function tagSeedFor(p) {
  const b = p.best; if (p.goal !== 'hide' || !b || b.recRoles !== 'vsRec|' + p.roles.join() || !b.replays) return null;
  const sig = pzSig(p);
  return [0, 1, 2].map(s => { const r = b.replays[s]; return r && r.sig === sig ? { time: Math.round(r.time * 15), spec: decSpec(r.spec) } : null; });
}
/* is record a better than record b, for this AI on this puzzle? (longest survival for tag hiders, otherwise fastest) */
const recBetter = (p, s, a, b) => b == null || (SL.recKind(p, s) === 'long' ? a >= b : a <= b);
const recLabel = (p, s, t) => p.goal === 'tag' ? `${t}s as it` : SL.recKind(p, s) === 'long' ? `survived ${t}s vs the record seeker` : p.goal === 'hide' ? `caught everyone in ${t}s` : `${t}s`;
function recordReplay(s) {
  const tr = S.trainer, p = tr && S.puzzles.find(q => q.id === S.tpid); if (!tr || !p) return null;
  const pop = tr.pops[s], sess = pop.recordSpec && pop.bestTime < Infinity ? { spec: pop.recordSpec, time: +(pop.bestTime / 15).toFixed(1) } : null;
  const saved = p.best0 && p.best0.replays && p.best0.replays[s];
  const okSaved = saved && saved.sig === pzSig(p) ? { spec: decSpec(saved.spec), time: saved.time } : null;
  if (p.goal === 'hide') return sess;
  if (sess && (!okSaved || recBetter(p, s, sess.time, okSaved.time))) return sess;
  return okSaved && okSaved.spec.specs.every(x => x.w) ? okSaved : null;
}
function firstOf(s) {
  const tr = S.trainer, p = tr && S.puzzles.find(q => q.id === S.tpid);
  const saved = p && p.best0 && p.best0.firsts && p.best0.firsts[s];
  if (saved) return saved;
  const pop = tr && tr.pops[s];
  return pop && pop.solvedGen >= 0 && pop.firstTime ? { time: +pop.firstTime.toFixed(1), gen: pop.solvedGen + 1, session: true } : null;
}
function recordOf(s) {
  const tr = S.trainer, p = tr && S.puzzles.find(q => q.id === S.tpid);
  const a = p && p.best0 && p.best0.records ? p.best0.records[s] : null, pop = tr && tr.pops[s];
  const b = pop && pop.bestTime < Infinity ? +(pop.bestTime / 15).toFixed(1) : null;
  if (p && p.goal === 'hide') return b;
  return a != null && b != null ? (recBetter(p, s, b, a) ? b : a) : (a ?? b);
}
const gain = (first, rec) => first && rec && rec < first.time ? (first.time / rec).toFixed(1) + '× faster' : '';
function timeMode(tr) { return !tr.adv && tr.pz.goal !== 'survive' && tr.times && tr.times.some(r => r.some(v => v != null)); }
/* ---------- knowledge sharing ---------- */
function leaderSlot(tr) {
  let t = 0;
  tr.pops.forEach((q, s) => { const a = q.bestTime, b = tr.pops[t].bestTime; if (a < b || (a === b && q.bestScore > tr.pops[t].bestScore)) t = s; });
  return t;
}
function openShare() {
  const tr = S.trainer; if (!tr) return;
  const cfg = tr.shareCfg || { teacher: 'leader', repeat: false };
  const pick = { teacher: cfg.teacher, repeat: !!tr.shareCfg };
  const ready = tr.pops.some(q => q.bestEver);
  const lead = leaderSlot(tr);
  const draw = () => {
    const close = sheet(`<h3>Share knowledge</h3>
      <p class="small muted" style="margin:0 0 8px">The others watch the teacher's best run and study only the parts where the teacher was faster, while keeping their own moves everywhere else. A lesson is kept only if it beats their own best. If it doesn't, they keep experimenting with it.</p>
      <div class="fld"><span class="lbl">Teacher</span><div class="chips">
        <button data-tc="leader" class="${pick.teacher === 'leader' ? 'on' : ''}">Fastest (now ${esc(S.crew[lead].name)})</button>
        ${S.crew.map((c, i) => `<button data-tc="${i}" class="${pick.teacher === i ? 'on' : ''}" style="${pick.teacher === i ? '' : 'color:' + SL.COLORS[i]}">${esc(c.name)}</button>`).join('')}</div></div>
      <label class="chk"><input type="checkbox" id="rep" ${pick.repeat ? 'checked' : ''}> Repeat every 10 generations</label>
      ${ready ? '' : '<p class="small" style="color:#ff8fa3">Run at least one generation first so there\'s a best run to learn from.</p>'}
      <div class="row" style="margin-top:14px">${tr.shareCfg ? '<button id="stopS">Stop sharing</button>' : ''}<span class="sp"></span><button class="pri" id="goS" ${ready ? '' : 'disabled'}>Share now</button></div>`);
    document.querySelectorAll('[data-tc]').forEach(b => b.onclick = () => { pick.teacher = b.dataset.tc === 'leader' ? 'leader' : +b.dataset.tc; close(); draw(); });
    $('#rep').onchange = e => { pick.repeat = e.target.checked; };
    if ($('#stopS')) $('#stopS').onclick = () => { tr.shareCfg = null; close(); renderTrain(); };
    $('#goS').onclick = () => { tr.shareCfg = pick.repeat ? { teacher: pick.teacher } : null; close(); renderTrain(); doShare(pick.teacher); };
  };
  draw();
}
function doShare(teacher) {
  const tr = S.trainer; if (!tr || S.sharing) return;
  const t = teacher === 'leader' ? leaderSlot(tr) : teacher;
  if (!tr.pops[t].bestEver) return;
  S.sharing = true;
  const capEl = $('#cap'); if (capEl) { capEl.dataset.v = ''; capEl.textContent = `Lesson in progress: the others are studying ${S.crew[t].name}'s best run…`; }
  tr.share(t, res => {
    S.sharing = false; if (S.trainer !== tr) return;
    const parts = res.map(r => `<div class="small"><b style="color:${SL.COLORS[r.s]}">${esc(S.crew[r.s].name)}</b>: ${r.ok ? 'learned it, now ' + (r.dt != null && r.dt > 0 ? fmtS(r.dt) + 's faster' : 'better') : r.why === 'nothing' ? `${esc(S.crew[t].name)} wasn't faster anywhere` : r.why === 'no-brain' ? 'no best run yet' : 'not better yet, still experimenting with it'}</div>`).join('');
    const okOne = res.find(r => r.ok);
    toast(`<b style="color:${SL.COLORS[t]}">Lesson from ${esc(S.crew[t].name)}</b>${parts}`, okOne ? okOne.spec : null, okOne ? `Learned from ${S.crew[t].name} · ${S.crew[okOne.s].name}` : '');
    updCards(); updTab(); updStatus();
  });
}
const fmtS = v => (Math.round(v * 10) / 10).toFixed(1);
function updStart() {
  const e = $('#startp'), tr = S.trainer; if (!e || !tr) return;
  if (!tr.waiting) { e.innerHTML = ''; return; }
  const p = curPz(), fresh = tr.gen === 0;
  const def = fresh ? (p.genCap || 150) : Math.max(1, tr.cap - tr.gen);
  e.innerHTML = `<div class="endp" style="border-color:var(--line);background:rgba(143,208,255,.07)">
    <div class="row"><input id="startN" type="number" inputmode="numeric" min="1" max="5000" value="${def}" aria-label="Generations to run" class="gens"><label for="startN" class="sp">${fresh ? 'generations' : 'more gens'}</label>
    <button class="pri" id="startB">${fresh ? 'Start' : 'Resume'}</button></div>
    ${tr.adv ? '' : `<label class="chk small" style="min-height:36px;margin-top:4px"><input type="checkbox" id="stopEarly" ${p.stopOnSolve && !(p.best && p.best.solvedGen >= 0) && !tr.pops.some(q => q.solvedGen >= 0) ? 'checked' : ''}> <span>Stop early once ${tr.mode === 'race' ? 'all three solve it' + (tr.nvar ? ' and most variations' : '') : 'they solve it'}</span></label>`}
    ${tr.nvar && fresh ? `<div class="small muted">Practicing on ${plural(tr.nvar, 'variation')} too.</div>` : ''}
    ${fresh && p.recapAt ? '<button id="rcLast" style="width:100%;margin-top:8px;font-size:14px">▶ Last recap</button>' : ''}</div>`;
  if ($('#rcLast')) $('#rcLast').onclick = () => recap.openLast(p);
  $('#startB').onclick = startRun;
}
function startRun() {
  const tr = S.trainer; if (!tr || !tr.waiting) return;
  const el = $('#startN'); const n = Math.min(5000, Math.max(1, Math.round(+(el && el.value) || 0) || 1));
  const se = $('#stopEarly');
  tr.keepGoing = !(se && se.checked);
  tr.cap = tr.gen + n; tr.runStart = tr.gen; tr.runN = n; tr.waiting = false;
  setPaused(false); updStart(); updStatus(); tr.shownReady = true;
}
function updEnd() {
  const e = $('#endp'), tr = S.trainer; if (!e || !tr) return;
  if (!tr.finished) { e.innerHTML = ''; return; }
  const p = curPz();
  const ran = tr.gen - (tr.runStart || 0), solved = tr.pops.some(q => q.solvedGen >= 0), first = solved && !(p.best0 && p.best0.solvedGen >= 0);
  const msg = p.goal === 'tag' ? S.crew.map((c, i) => `${esc(c.name)} was it for under a third of the match ${Math.round(100 * (tr.pops[i].winRate || 0))}% of the time`).join('<br>')
    : tr.adv ? S.crew.map((c, i) => `${esc(c.name)} (${p.roles[i] === 'seeker' ? 'seeker' : 'hider'}) won ${Math.round(100 * (tr.pops[i].winRate || 0))}% of the last round`).join('<br>')
    : ''; // the recap line below says the rest
  e.innerHTML = `<div class="endp"><h3>${first ? 'Solved for the first time!' : 'Round finished'}</h3>
    <div class="small muted">Ran ${plural(ran, 'generation')}${tr.runN && ran < tr.runN ? ` of ${tr.runN} (stopped early)` : ''}${tr.gen > ran ? `, ${tr.gen} this session` : ''}. Everything they learned is saved.</div>${msg ? `<div class="small" style="margin-top:4px">${msg}</div>` : ''}
    <div id="rcLine" class="small" style="margin-top:6px"></div><button id="rcB" class="pri" style="width:100%;margin-top:8px">▶ Watch the recap</button>
    <div class="row" style="margin-top:8px"><input id="moreN" type="number" inputmode="numeric" min="1" max="5000" value="${S.moreN || 50}" aria-label="Generations to run" class="gens"><label for="moreN" class="sp">more gens</label>
      <button class="pri" id="more">Keep training</button></div></div>`;
  recap.finish(tr); $('#rcB').onclick = () => recap.open(tr); recap.line(tr, $('#rcLine'));
  $('#moreN').oninput = e => { const v = Math.round(+e.target.value); if (v >= 1) S.moreN = Math.min(5000, v); };
  $('#more').onclick = () => { tr.runStart = tr.gen; tr.runN = S.moreN || 50; tr.extend(S.moreN || 50); S.tv.paused = false; $('#pp').textContent = '⏸'; updEnd(); updStatus(); };
}

/* ---------- progress charts ---------- */
const CH = { H: 220, L: 40, B: 22 };
/* round grid values for whatever range is showing */
function ticks(lo, hi, unit) {
  const st = [1, 2, 5, 10, 20, 25, 50].map(k => k * unit).find(k => (hi - lo) / k <= 4) || 50 * unit, out = [];
  for (let v = Math.ceil(lo / st - 1e-6) * st; v <= hi + 1e-6; v += st) out.push(+v.toFixed(3)); return out;
}
function chartFrame(W, y, vals, fmtV, a, b) {
  const { H, L } = CH;
  return vals.map(v => `<line x1="${L}" x2="${W - 4}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(143,208,255,.2)"/><text x="${L - 6}" y="${y(v) + 4}" fill="#9fbfdf" font-size="12" text-anchor="end">${fmtV(v)}</text>`).join('')
    + `<text x="${W - 4}" y="${H - 4}" fill="#9fbfdf" font-size="12" text-anchor="end">gen ${b.toLocaleString()}</text><text x="${L}" y="${H - 4}" fill="#9fbfdf" font-size="12">gen ${a.toLocaleString()}</text>`;
}
/* how often they solve it, over all training. Steps, not slopes: the rate only changes when a new brain takes over */
function drawRateChart(svg, tr, R0, who, range) {
  const { H, L, B } = CH, W = svg.clientWidth || 340, end = tr.baseGens + tr.gen, g0 = range ? Math.max(R0[0].g, end - range) : R0[0].g, g1 = Math.max(g0 + 1, end);
  const lines = []; let lo = 1, hi = 0;
  for (const k of ['x', 'v']) for (const s of who) {
    const P = []; let v0 = null;
    for (const e of R0) { const v = e[k] ? e[k][s] : null; if (e.g <= g0) { v0 = v; continue; } if (!P.length) P.push([g0, v0]); P.push([e.g, v]); }
    if (!P.length) P.push([g0, v0]); P.push([g1, P[P.length - 1][1]]);
    P.forEach(q => { if (q[1] != null) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); } }); lines.push([k, s, P]);
  }
  // zoom to what's showing, but never tighter than 20 points, so small changes don't look huge
  lo = Math.floor(lo * 10 - .2) / 10; hi = Math.ceil(hi * 10 + .2) / 10; if (hi - lo < .2) { lo = Math.max(0, lo - .1); hi = lo + .3; } lo = Math.max(0, lo); hi = Math.min(1, hi); if (hi - lo < .2) lo = Math.max(0, hi - .2);
  const x = g => L + (W - L - 8) * (g - g0) / (g1 - g0), y = v => 8 + (H - B - 8) * (hi - v) / (hi - lo);
  let g = chartFrame(W, y, ticks(lo * 100, hi * 100, 5).map(v => v / 100), v => Math.round(v * 100) + '%', g0, g1);
  if (tr.gen && tr.baseGens > g0) { const X = x(tr.baseGens), r = X > W - 90; g += `<line x1="${X}" x2="${X}" y1="8" y2="${H - B}" stroke="rgba(143,208,255,.35)" stroke-dasharray="2 4"/><text x="${X + (r ? -4 : 4)}" y="${H - B - 6}" fill="#9fbfdf" font-size="11" text-anchor="${r ? 'end' : 'start'}">this session</text>`; }
  for (const [k, s, P] of lines) {
    let d = '', pv = null; for (const [G, v] of P) { if (v == null) { if (pv != null) d += `H${x(G).toFixed(1)}`; } else d += pv == null ? `M${x(G).toFixed(1)} ${y(v).toFixed(1)}` : `H${x(G).toFixed(1)}V${y(v).toFixed(1)}`; pv = v; }
    if (d) g += `<path d="${d}" fill="none" stroke="${isTeam(tr) ? 'var(--go)' : SL.COLORS[s]}" stroke-width="${k === 'v' ? 2.6 : 1.5}" ${k === 'x' ? 'stroke-dasharray="4 4" stroke-opacity=".8"' : ''}/>`;
  }
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = g;
}
/* finish times or scores, one value per generation. Long sessions are grouped so there are never more than about 45 points:
   each point is the middle value of its group, and with one AI showing, the band covers the middle 80%. Returns the group size */
function drawRunChart(svg, tr, kind, who, range) {
  const { H, L, B } = CH, W = svg.clientWidth || 340, D = kind === 'time' ? tr.times : tr.history, n = D.length, a = range ? Math.max(0, n - range) : 0, m = Math.max(1, n - a);
  const per = [1, 2, 5, 10, 20, 25, 50, 100, 200].find(k => m / k <= 45) || 200, solo = who.length === 1, q = (A, f) => A[Math.min(A.length - 1, Math.max(0, Math.round(f * (A.length - 1))))];
  const S0 = who.map(s => {
    const pts = []; let best = Infinity; for (let i = 0; i < a; i++) if (D[i][s] != null) best = Math.min(best, D[i][s]);
    for (let i = a; i < n; i += per) { const v = []; for (let k = i; k < Math.min(n, i + per); k++) if (D[k][s] != null) v.push(D[k][s]); if (v.length) best = Math.min(best, ...v); v.sort((p, r) => p - r); pts.push({ g: Math.min(n, i + per / 2 + .5), mid: v.length ? q(v, .5) : null, lo: q(v, .1), hi: q(v, .9), best }); }
    return { s, pts };
  });
  const vals = S0.flatMap(o => o.pts.flatMap(p => p.mid == null ? [] : solo ? [p.mid, p.lo, p.hi, ...(kind === 'time' ? [p.best] : [])] : [p.mid])), t = kind === 'time';
  let lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals) : 100;
  if (t) { const pad = Math.max(.3, (hi - lo) * .08); lo = Math.max(0, lo - pad); hi += pad; if (hi - lo < 2) hi = lo + 2; } else { lo = Math.max(0, Math.floor(lo / 10 - .2) * 10); hi = Math.min(100, Math.ceil(hi / 10 + .2) * 10); if (hi - lo < 20) lo = Math.max(0, hi - 20); }
  const x = g => L + (W - L - 8) * (m < 2 ? .5 : Math.min(1, Math.max(0, (g - a - 1) / (m - 1)))), y = v => 8 + (H - B - 8) * (t ? (v - lo) / (hi - lo) : (hi - v) / (hi - lo));
  let g = chartFrame(W, y, ticks(lo, hi, t && hi - lo < 5 ? .5 : 1), v => t ? v + 's' : v + '%', a + 1, Math.max(a + 2, n));
  const path = (P, f) => { let d = '', on = false; for (const p of P) { const v = f(p); if (v == null || !isFinite(v)) { on = false; continue; } d += `${on ? 'L' : 'M'}${x(p.g).toFixed(1)} ${y(v).toFixed(1)}`; on = true; } return d; };
  for (const { s, pts } of S0) {
    const c = SL.COLORS[s], has = pts.filter(p => p.mid != null);
    if (solo && per > 1 && has.length > 1) g += `<path d="${path(has, p => p.lo)}${path(has.slice().reverse(), p => p.hi).replace('M', 'L')}Z" fill="${c}" fill-opacity=".18"/>`;
    g += `<path d="${path(pts, p => p.mid)}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (solo && t) g += `<path d="${path(pts, p => p.best)}" fill="none" stroke="${c}" stroke-width="1.3" stroke-opacity=".85" stroke-dasharray="1 3" stroke-linecap="round"/>`;
  }
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = g; return per;
}

/* ---------- memory: puzzle memories, solo/team brains, consolidation ---------- */
const memOf = (p, s) => p && p.mem && p.mem[s] ? SL.decodeBrain(p.mem[s]) : null;
const memCount = s => S.puzzles.filter(p => p.mem && p.mem[s]).length;
function brainNote(c, i) {
  const n = memCount(i);
  if (!c.brain && !c.brainTeam && !n) return 'Fresh. It will start learning from scratch on its first puzzle.';
  return `Solo brain: ${c.brain ? 'trained' : 'fresh'} · Team brain: ${c.brainTeam ? 'trained' : c.brain ? 'not yet (borrows the solo brain)' : 'fresh'} · Remembers ${n} puzzle${n === 1 ? '' : 's'}. Coming back to a puzzle starts from its memory, and its solo or team brain only changes when that won't make it forget an old puzzle.`;
}
/* candidate starting brains for a session: this puzzle's memory, the matching solo/team brain, and up to 3 other memories of the same kind */
function startsFor(p) {
  const team = SL.isTeamPz(p), kind = team ? 'team' : 'solo', other = team ? 'solo' : 'team';
  return [0, 1, 2].map(s => {
    const c = S.crew[s], L = [], m = memOf(p, s);
    if (m) L.push({ w: m, src: 'mem', label: p.memPin ? 'the brain you restored' : 'its memory of this puzzle' });
    if (m && p.memPin) return L;
    const cb = team ? c.brainTeam : c.brain, ob = team ? c.brain : c.brainTeam;
    if (cb) L.push({ w: cb, src: 'career', label: `its ${kind} brain` });
    else if (ob) L.push({ w: ob, src: 'career', label: `its ${other} brain (no ${kind} brain yet)` });
    S.puzzles.filter(q => q !== p && q.mem && q.mem[s] && SL.isTeamPz(q) === team).sort((a, b) => (b.memAt || 0) - (a.memAt || 0)).slice(0, 3)
      .forEach(q => { const w = memOf(q, s); if (w) L.push({ w, src: 'other', label: `its memory of ${q.name}` }); });
    // shooting and staying alive carry over between solo and team zombie levels, so those also try the latest ones of the other kind
    const zed = q => q.goal === 'horde' || q.goal === 'shoot'; if (zed(p)) S.puzzles.filter(q => q !== p && zed(q) && q.mem && q.mem[s] && SL.isTeamPz(q) !== team).sort((a, b) => (b.memAt || 0) - (a.memAt || 0)).slice(0, 2).forEach(q => { const w = memOf(q, s); if (w) L.push({ w, src: 'other', label: `its memory of ${q.name}` }); });
    return L;
  });
}
S.consolQ = []; S.consol = null; S.consolP = null;
function consolJob(pid) {
  const p = S.puzzles.find(q => q.id === pid); if (!p || !p.mem) return null;
  const team = SL.isTeamPz(p);
  const pool = S.puzzles.filter(q => q.mem && SL.isTeamPz(q) === team && q.goal !== 'tag');
  const items = pool.map(q => ({ pz: litePz(q), name: q.name, ws: [0, 1, 2].map(s => memOf(q, s)), isNew: q === p }));
  return { pid, team, items, slots: [0, 1, 2].filter(s => p.mem[s]), i: 0, results: [] };
}
function consolDone(J) {
  persist('crew'); heroBrains = null;
  // only worth a pop-up when an everyday brain picked something up; otherwise nothing changed for the player
  const lines = J.results.filter(r => r.kept !== 'old' && r.n > 1 && r.gained && r.gained.length).map(r => `<b style="color:${SL.COLORS[r.s]}">${esc(S.crew[r.s].name)}</b> can now do ${esc(r.gained.join(', '))} with its everyday ${J.team ? 'team' : 'solo'} brain too.`);
  if (!lines.length) return;
  const el = document.createElement('div'); el.id = 'consolS'; el.className = 'toast'; el.setAttribute('role', 'status');
  el.innerHTML = `<div class="sp"><b>Lessons carried over</b>${lines.map(l => `<div class="small" style="margin-top:4px">${l}</div>`).join('')}</div><div class="row"><button data-x>OK</button></div>`;
  placePop(el);
  const gone = () => { if (el.isConnected) el.remove(); };
  el.querySelector('[data-x]').onclick = gone; setTimeout(gone, 12000);
}
function kickConsol() {
  if (S.consolP || !S.consolQ.length) return S.consolP;
  return S.consolP = (async () => {
    while (S.consolQ.length) {
      const J = S.consol = consolJob(S.consolQ.shift()); if (!J) continue;
      try {
        for (; J.i < J.slots.length; J.i++) {
          const s = J.slots[J.i], c = S.crew[s], p = J.items.find(it => it.isNew);
          const v = await jobTh().job('consolidate', { slot: s, old: J.team ? c.brainTeam : c.brain, fresh: p.ws[s], items: J.items, seed: (Math.random() * 1e9) | 0 });
          if (v.w) { if (J.team) c.brainTeam = Float32Array.from(v.w); else c.brain = Float32Array.from(v.w); }
          J.results.push(Object.assign({ s }, v));
        }
        consolDone(J);
      } catch (e) { console.warn('consolidation failed', e); }
      S.consol = null;
    }
  })().finally(() => { S.consolP = null; S.consol = null; });
}
/* pop-ups go under the arena when it's on screen, otherwise they float at the bottom */
function placePop(el) {
  const slot = $('#toastSlot'), r = slot && slot.getBoundingClientRect();
  if (slot && r.top > 60 && r.top < window.innerHeight - 80) slot.prepend(el);
  else { el.classList.add('float'); document.body.appendChild(el); }
}
/* wait for all pending consolidation (before brains are reused or wiped) */
async function flushConsol() { while (S.consolQ.length || S.consolP) await kickConsol(); }

/* ---------- toasts ---------- */
const pauseBig = () => S.meta.pauseBig !== false && S.tv.speed !== 'max' && !(S.trainer && S.trainer.planned); // a training plan never stops for pop-ups
function toast(html, spec, label, big) { S.toasts.push({ html, spec, label, big: !!big }); if (!S.toastOn) nextToast(); }
function nextToast() {
  const t = S.toasts.shift(); if (!t) { S.toastOn = false; return; }
  S.toastOn = true;
  if (S.toasts.length > 2) { const n = S.toasts.length + 1, big = t.big || S.toasts.some(x => x.big); S.toasts = []; t.html = `<b>${n} big moments at once!</b><div class="small">See the Highlights and Tricks tabs below.</div>`; t.spec = null; t.big = big; }
  const hold = t.big && pauseBig() && S.view === 'train';
  if (hold) setPaused(true);
  const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status');
  el.innerHTML = `<div class="sp">${t.html}${hold ? '<div class="small muted">Training paused so you can take a look.</div>' : ''}</div><div class="row" style="flex-direction:column;gap:6px">${t.spec ? '<button data-w>Watch</button>' : ''}${hold ? '<button class="pri" data-c>Continue</button>' : ''}</div>`;
  // pop-ups sit under the arena, never on top of it; if that spot is scrolled away, they float at the bottom of the screen
  const slot = $('#toastSlot'), r = slot && slot.getBoundingClientRect();
  if (slot && r.top > 60 && r.top < window.innerHeight - 80) slot.appendChild(el);
  else { el.classList.add('float'); document.body.appendChild(el); }
  let gone = false;
  const done = () => { if (gone) return; gone = true; el.remove(); nextToast(); };
  if (t.spec) el.querySelector('[data-w]').onclick = () => { playSpec(t.spec, t.label); done(); };
  if (hold) el.querySelector('[data-c]').onclick = () => { setPaused(false); done(); };
  else setTimeout(done, 6500);
}
function setPaused(v) { S.tv.paused = v; const b = $('#pp'); if (b) b.textContent = v ? '▶' : '⏸'; updStatus(); }
/* repaint cards, lists and chart at a calm rate instead of every generation (stops the page jumping at high speed) */
function flushUI(now) {
  const tr = S.trainer; if (!tr || !S.uiDirty || S.view !== 'train') return;
  const fast = S.tv.speed === 'max' || S.tv.speed >= 16 || S.tv.mode === 'every';
  if (!tr.finished && now - (S.lastFlush || 0) < (fast ? 500 : 150)) return;
  S.lastFlush = now; S.uiDirty = false;
  updCards(); updStatus(); updRaceRec();
  const tabEvery = fast ? 1500 : 400;
  if (tr.finished || now - (S.lastTab || 0) > tabEvery) { S.lastTab = now; updTab(); }
}
function handleEvents() {
  const tr = S.trainer; if (!tr) return;
  const evs = tr.drain(); if (!evs.length) return;
  let gen = false;
  for (const e of evs) {
    if (e.type === 'gen') gen = true;
    else if (e.type === 'trick') {
      const c = S.crew[e.slot], careerNew = !e.d.known && !c.tricks.some(x => x.id === e.trick);
      c.skills = c.skills || {};
      if (!c.skills[e.trick] && e.d && e.d.spec) {
        const me = e.d.spec.specs.find(x => x.slot === e.slot);
        const pz0 = S.puzzles.find(q => q.id === S.tpid);
        if (me && me.w) { c.skills[e.trick] = { w: Float32Array.from(SL.fitBrain(me.w, SL.NW)), pz: pz0 ? pz0.name : '', gen: e.gen + 1 }; if (!careerNew) persist('crew'); tr.th.post({ cmd: 'skill', tid: tr.tid, slot: e.slot, id: e.trick, skill: c.skills[e.trick] }); }
      }
      if (careerNew) {
        // into the trophy case (career memory) right away, not at the next checkpoint
        const p = S.puzzles.find(q => q.id === S.tpid);
        c.tricks.push({ id: e.trick, pz: p ? p.name : '', gen: e.gen + 1 }); c.xp += 15;
        if (tr.committed) tr.committed.tricks.add(e.slot + ':' + e.trick);
        persist('crew');
      }
      if (careerNew && S.view === 'train') toast(`<b style="color:${SL.COLORS[e.slot]}">${esc(c.name)} discovered ${esc(SL.TRICKS[e.trick][0])}</b><div class="small">${esc(SL.TRICKS[e.trick][1])} · gen ${e.gen + 1}</div>`, e.d.spec, `${SL.TRICKS[e.trick][0]} · ${c.name}, gen ${e.gen + 1}`, true);
    } else if (e.type === 'solved' && S.view === 'train' && !((S.puzzles.find(q => q.id === S.tpid) || {}).best0 || {}).solvedGen >= 0) {
      const sp = tr.pops[e.slot].lastSpec;
      toast(`<b style="color:var(--go)">${tr.mode === 'race' ? esc(S.crew[e.slot].name) + ' solved it!' : 'Team solved it!'}</b><div class="small">Generation ${e.gen + 1}</div>`, sp, `Solved · gen ${e.gen + 1}`, true);
    } else if (e.type === 'strategy' && S.view === 'train' && !S.toastOn) {
      toast(`<b style="color:${SL.COLORS[e.slot]}">${esc(S.crew[e.slot].name)} switched strategy</b><div class="small">Something different is working better. Gen ${e.gen + 1}</div>`, tr.pops[e.slot].lastSpec, `New strategy · ${S.crew[e.slot].name}, gen ${e.gen + 1}`);
    } else if (e.type === 'borrowed' && S.view === 'train') {
      toast(`<b style="color:${SL.COLORS[e.slot]}">${esc(S.crew[e.slot].name)} borrowed a shortcut</b><div class="small">Leg ${e.leg + 1} of a failed idea was ${e.saved}s faster, so it learned just that part. Gen ${e.gen + 1}</div>`, e.spec, `Borrowed shortcut · ${S.crew[e.slot].name}, gen ${e.gen + 1}`, true);
    } else if (e.type === 'breakthrough' && S.view === 'train') {
      toast(`<b style="color:${SL.COLORS[e.slot]}">${esc(S.crew[e.slot].name)}'s new idea paid off</b><div class="small">It passed the test and is its best brain now. Gen ${e.gen + 1}</div>`, tr.pops[e.slot].lastSpec, `New approach · ${S.crew[e.slot].name}, gen ${e.gen + 1}`, true);
    } else if (e.type === 'teamRethink' && S.view === 'train') {
      toast(`<b>Team rethink</b><div class="small">The team has been stuck for 20 generations, so all three are trying something new together for the next 20, while their usual plan keeps running.</div>`);
    } else if (e.type === 'teamBreakthrough' && S.view === 'train') {
      toast(`<b style="color:var(--go)">Team experiment worked!</b><div class="small">The new joint plan beat the old one, so all three are switching to it. Gen ${e.gen + 1}</div>`, e.spec, `Team experiment that won · gen ${e.gen + 1}`, true);
    } else if (e.type === 'skillWorked' && S.view === 'train') {
      toast(`<b style="color:${SL.COLORS[e.slot]}">${esc(S.crew[e.slot].name)}'s ${esc(SL.TRICKS[e.skill][0])} skill paid off</b><div class="small">An idea that started from that saved skill beat the old best${e.team ? ' for the team' : ''}. Gen ${e.gen + 1}</div>`, e.spec, `Skill paid off: ${SL.TRICKS[e.skill][0]}`, true);
    } else if (e.type === 'tagRetest' && S.view === 'train') {
      toast(`<b style="color:${SL.COLORS[e.slot]}">${esc(S.crew[e.slot].name)}'s record re-tested</b><div class="small">The seeker set a faster catch, so its best survival run faced the new record seeker: ${e.from.toFixed(1)}s → ${e.to.toFixed(1)}s.</div>`);
    } else if (e.type === 'survGroup' && S.view === 'train') {
      const up = e.before == null || e.after >= e.before;
      const line = e.before == null ? `Everyone survives <b>${pct(e.after, e.n)}</b> of the ${e.n} test starts` : `Everyone survives <b>${pct(e.before, e.n)} → ${pct(e.after, e.n)}</b> of the ${e.n} test starts`;
      const each = e.beforeEach == null ? `each AI on its own ${pct(e.afterEach, 3 * e.n)}` : `each AI on its own ${pct(e.beforeEach, 3 * e.n)} → ${pct(e.afterEach, 3 * e.n)}`;
      toast(`<b style="color:var(--go)">${e.record ? 'New team record' : e.names.length === 1 ? 'Better brain for the team' : 'Team changed brains together'}</b><div class="small">${esc(e.names.join(', '))} switched${e.names.length === 1 ? ' to a better brain' : ' at once'}. ${line}, ${each}.${e.record ? ` Previous record ${pct(e.prevRec, e.n)}.` : up ? '' : ' A small dip on these starts: the change won its own test, but the rating is a different sample.'} Gen ${e.gen + 1}</div>`, e.record && S.trainer.survTeam ? S.trainer.survTeam.spec : null, 'Team record brains · a test start where everyone survived');
    } else if (e.type === 'survRate' && S.view === 'train') {
      const tr = S.trainer, r = e.team ? tr.survTeam : tr.survSolo[e.slot];
      toast(e.team ? `<b style="color:var(--go)">New team record: everyone survived ${pct(e.ok, e.n)} of test starts</b><div class="small">Up from ${pct(e.prev, e.n)}, confirmed on a second set of starts. Gen ${e.gen + 1}</div>` : `<b style="color:${SL.COLORS[e.slot]}">${esc(S.crew[e.slot].name)}: new record, survived ${pct(e.ok, e.n)} of test starts</b><div class="small">Up from ${pct(e.prev, e.n)}, confirmed on a second set of starts. Gen ${e.gen + 1}</div>`, r && (r.spec || r.miss), 'Record brains on a test start');
    } else if (e.type === 'teamRecord' && S.view === 'train') {
      if (e.surv) toast(`<b style="color:var(--go)">New team record: ${tSurvTxt(S.trainer.pz, e.time)}</b><div class="small">All three stayed alive longer than ever. Gen ${e.gen + 1}</div>`, S.trainer.teamRecord && S.trainer.teamRecord.spec, `Team record run · ${tSurvTxt(S.trainer.pz, e.time)}`);
      else toast(`<b style="color:var(--go)">New team record: ${e.time}s</b><div class="small">All three in the zone faster than ever. Gen ${e.gen + 1}</div>`, S.trainer.teamRecord && S.trainer.teamRecord.spec, `Team record run · ${e.time}s`);
    } else if (e.type === 'teamOff' && S.view === 'train' && e.cancelled) {
      toast(`<b>Team rethinks off</b><div class="small">The puzzle is solved, so the experiment was wrapped up and all variations now refine the winning plan.</div>`);
    } else if (e.type === 'teamRevert' && S.view === 'train') {
      toast(`<b>Team experiment dropped</b><div class="small">It didn't beat the usual plan. They'll try again if they stall. Gen ${e.gen + 1}</div>`);
    } else if (e.type === 'done') { commitCareer(true); recap.finish(tr); if (S.view === 'train') updEnd(); else if (!tr.planned) toast(`<b style="color:var(--go)">Training finished: ${esc((S.puzzles.find(q => q.id === S.tpid) || {}).name || '')}</b><div class="small">${tr.gen} generations. Open the puzzle to see how they did.</div>`); }
  }
  if (gen && tr.gen - tr.committed.gen >= 25) commitCareer(false);
  if (gen && S.view === 'train') {
    S.uiDirty = true;
    }
  if (gen && tr.shareCfg && tr.gen - (tr.lastShare || 0) >= 10 && !tr.finished) { tr.lastShare = tr.gen; doShare(tr.shareCfg.teacher); }
}

const recap = SL.labRecap({ $, S, esc, pct, sheet, persist, encSpec, decSpec, curPz, names, fitCanvas, inView, DPR, pzSig, isTeam, allRates, plural, histOf: pid => tools.histOf(pid), col: pid => db && uid0 && dbLive ? db.collection('data/users/' + uid0 + '/recap/' + pid) : null });
const tools = SL.labTools({ $, S, esc, pct, sheet, toast, persist, encSpec, decSpec, memOf, litePz, jobTh, playSpec, setView, openTrain, commitCareer, dropTrainer, curPz, names, DPR, fitCanvas, inView, pzSig, unpack, isTeam, recordOf, serialCrew, deCrew, pzDocs, flushConsol: () => flushConsol(), refreshHome: () => { heroBrains = null; if (S.view === 'home') renderHome(); }, bak: id => db && uid0 && dbLive ? db.collection('data/users/' + uid0 + '/backup/' + id) : null, hist: pid => db && uid0 ? db.collection('data/users/' + uid0 + '/hist/' + pid) : null, dbQueue, setPaused: v => setPaused(v), updStart: () => updStart() });

const sub = k => id => db && uid0 && dbLive ? db.collection('data/users/' + uid0 + '/' + k + '/' + id) : null;
const sims = SL.labSims({ editor: () => simed, persist, won: id => arena.won(id), $, S, esc, pct, sheet, toast, fitCanvas, DPR, setView, dbQueue, renderTop, simTh: on => { if (!S.sth) { S.sth = new SL.Thread(m => sims.got(m)); setPower(); } return S.sth; } });
const sendFile = async (blob, name) => { try { if (!window.SIMLAB_ALONE) { const dl = await window.claude.use('downloads'); if (!dl) throw 0; await dl.save({ filename: name, data: await blob.text() }); return; } const f = new File([blob], name, { type: 'application/json' }); if (navigator.canShare && /iP(hone|ad)|Android/.test(navigator.userAgent) && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }).catch(() => { }); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { toast('This view can’t save files.'); } };
const simed = SL.labSimEdit({ $, S, esc, sheet, toast, persist, setView, renderTop, DPR, sims });
const arena = SL.labArena({ $, S, esc, sheet, toast, persist, sims, setView, renderTop, DPR, dbQueue, rateNowOf, sendFile });
const gen = SL.labGen({ $, S, esc, sheet, toast, persist, saveOrder, setView, DPR });
const plan = SL.labPlan({ $, S, esc, sheet, toast, persist, rateNowOf, plural, openTrain, refresh: () => { if (S.view === 'train') { const b = $('#pp'); if (b) b.textContent = S.tv.paused ? '▶' : '⏸'; updStart(); updEnd(); updStatus(); } } });
const move = SL.labMove({ $, S, esc, sheet, toast, commitCareer, dropTrainer, settle, flushConsol: () => flushConsol(), main: () => dbLive ? col : null, root: () => p => db.collection('data/users/' + uid0 + '/' + p), hist: sub('hist'), rec: sub('recap'), bak: sub('backup') });

/* ---------------- main loop ---------------- */
let lastT = performance.now();
function latestSpec() {
  const tr = S.trainer; let s = S.tv.raceSlot;
  if (isTeam(tr) && tr.teamLast) {
    const L = tr.teamLast, rec = teamRec();
    return { spec: L.spec, label: `Gen ${L.gen + 1} best team run${L.success && tr.pz.goal !== 'survive' ? ' · ' + L.time + 's' : ' · ' + L.score + '%'}${rec ? ` (team record ${rec.time}s)` : ''}` };
  }
  if (s === -2 && tr.mode === 'race') {
    const multi = [0, 1, 2].map(q => tr.pops[q].lastSpec).filter(Boolean);
    if (multi.length) return { spec: { multi }, label: `Gen ${tr.gen} top runs, all three in one arena (they can't see each other)` };
    s = -1;
  }
  if (s < 0) {
    const better = (a, b) => !b || (a.success !== b.success ? a.success : a.success && !tr.adv && tr.pz.goal !== 'survive' ? a.time < b.time : a.score > b.score);
    s = 0; for (let q = 1; q < 3; q++) { const a = tr.pops[q].refl, b = tr.pops[s].refl; if (a && better(a, b)) s = q; }
  }
  const rec = !tr.adv && tr.pz.goal !== 'survive' ? recordOf(s) : null;
  return { spec: tr.pops[s].lastSpec, label: `Gen ${tr.gen} top run${tr.mode === 'race' ? ' · ' + S.crew[s].name : ''}${rec != null ? ` (record ${rec}s, see its card)` : ''}` };
}
function frame(now) {
  const dt = Math.min(.1, (now - lastT) / 1000); lastT = now;
  const tsec = now / 1000;
  if (S.view === 'home' && hero && $('#heroC')) {
    hero.acc += dt * 15;
    while (hero.acc >= 1) { hero.W.step(); hero.acc--; if (hero.W.done) { heroWorld(); sizeHero(); break; } }
    const cv = $('#heroC'), ctx = cv.getContext('2d'); ctx.setTransform(DPR(), 0, 0, DPR(), 0, 0);
    if (hero.c) SL.drawWorld(ctx, hero.W, hero.c, Math.min(1, hero.acc), tsec, { names: names() });
  }
  if (S.view === 'build') {
    const p = curPz(); if (p && (p.drones.length || (p.keys || []).length || (p.teles || []).length)) drawEd();
  }
  const tr = S.trainer;
  if (S.play) { if (tr) tr.drive(false, 0); tools.playFrame(now, dt); requestAnimationFrame(frame); return; }
  if (tr && S.tpid) {
    const sp = S.tv.speed === 'max' ? 200 : S.tv.speed, on = S.view === 'train', every = on && S.tv.mode === 'every';
    const go = !S.tv.paused && !tr.waiting && !tr.finished && !S.sharing;
    // how far the background thread may get: at watching speeds it stays one generation ahead of the screen; at Max, or while
    // you're elsewhere in the app, it runs flat out. In "Every try" it waits until you've seen the whole generation
    tr.drive(go, every ? (S.tv.ev ? S.tv.ev.until : tr.gen) : on && S.tv.speed !== 'max' ? S.tv.gate : Infinity);
    if (every && go) {
      let E = S.tv.ev; if (!E) E = S.tv.ev = { until: tr.gen, want: tr.gen, asked: false, specs: null, i: 0, W: null };
      if (!E.specs) {
        if (!E.asked && tr.gen >= E.want) { E.asked = true; tr.askEps(); }
        if (E.asked && tr.eps) { E.specs = tr.eps.specs; E.gen = tr.eps.gen; E.i = 0; E.W = E.specs.length ? tr.epWorld(E.specs[0]) : null; if (!E.W) { E.specs = null; E.asked = false; } }
      } else {
        S.tv.acc += dt * 15 * sp; const t0 = performance.now();
        while (S.tv.acc >= 1 && E.specs) {
          S.tv.acc--; E.W.step();
          if (E.W.done) { E.i++; if (E.i < E.specs.length) E.W = tr.epWorld(E.specs[E.i]); else { E.specs = null; E.asked = false; E.until = E.want = E.gen + 1; } }
          if (performance.now() - t0 > 12) { S.tv.acc = Math.min(S.tv.acc, 1); break; }
        }
      }
    } else if (!every) S.tv.ev = null;
    handleEvents();
    if (tr.ready && !tr.shownReady && on) { tr.shownReady = true; updStart(); updCards(); updTeamRow(); updRaceRec(); }
    flushUI(now);
    if (S.view === 'train' && $('#tcv')) {
      const cv = $('#tcv'), ctx = cv.getContext('2d');
      let W, f = 1, cap = '';
      if (S.tv.mode === 'every') {
        const E = S.tv.ev; W = E && E.W; f = S.tv.speed !== 'max' && sp <= 4 ? Math.min(1, S.tv.acc) : 1;
        cap = tr.finished ? 'Training finished. Switch to Top runs or open a highlight to replay.' : !W ? 'Getting this generation’s attempts…' : `Gen ${(E.gen ?? tr.gen) + 1} · attempt ${Math.min(E.i + 1, 20)} of ${E.specs ? E.specs.length : 20} · ${names().join(', ')}`;
      } else {
        if (!S.tv.replay) {
          const ls = S.tv.follow ? latestSpec() : null;
          if (ls && ls.spec) { S.tv.spec = ls.spec; S.tv.label = ls.label; S.tv.replay = tr.replayWorld(ls.spec); S.tv.racc = 0; S.tv.gate = tr.gen + 1; }
        }
        W = S.tv.replay;
        if (W && (!S.tv.paused || (tr.waiting && !S.tv.follow))) {
          if (!W.done) { S.tv.racc += dt * 15 * Math.min(sp, 64); while (S.tv.racc >= 1 && !W.done) { W.step(); S.tv.racc--; } }
          else { S.tv.hold += dt; if (S.tv.hold > 1.2) { S.tv.hold = 0; S.tv.replay = S.tv.follow ? null : tr.replayWorld(S.tv.spec); S.tv.racc = 0; } }
        }
        f = W && !W.done && sp <= 4 ? Math.min(1, S.tv.racc) : 1;
        if (S.tv.speed === 'max') S.tv.gate = tr.gen + 1;
        cap = W ? `${S.tv.follow ? '' : 'Replay: '}${S.tv.label}${S.tv.follow ? (S.tv.speed !== 'max' ? ' · next generation trains while you watch' : '') : ' · training waits while you watch this'}` : 'Generation 1 is running… the first champion appears in a moment.';
      }
      if (tr.waiting && (S.tv.follow || S.tv.mode !== 'best')) cap = !tr.ready ? 'Getting the crew ready…' : tr.gen === 0 ? 'Not started yet. Set the generations below and tap Start.' : 'Paused. Tap Resume below to continue.';
      if (W && (S.tv.cam === 'all' || typeof S.tv.cam === 'number')) { tvCam.follow(inView(W, S.tv.cam), dt, S.tv.cam !== 'all', S.tv.camW !== W || W.t < 2); S.tv.camW = W; }
      tvCam.draw(ctx, DPR(), (ctx, c) => W ? SL.drawWorld(ctx, W, c, f, tsec, { names: names(), see: S.tv.see }) : SL.drawEditor(ctx, curPz(), c, tsec, names()));
      const capEl = $('#cap');
      const capHtml = esc(cap);
      if (capEl.dataset.v !== capHtml) { capEl.dataset.v = capHtml; capEl.innerHTML = capHtml; }
      const lv = $('#live'), replaying = !S.tv.follow && S.tv.mode === 'best';
      if (lv && lv.classList.contains('hide') === replaying) { lv.classList.toggle('hide', !replaying); updTeamRow(); }
      if (now % 500 < 20) updStatus();
    }
  }
  if (S.view === 'home' && now - (S.chipT || 0) > 400) { S.chipT = now; tools.updChip(); }
  if (S.view === 'sim') sims.frame(now, dt);
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => { if (S.view === 'build') layoutEditor(); else if (S.view === 'train') { layoutTrain(); updTab(); } else if (S.view === 'sim') sims.layout(); else if (S.view === 'simb') simed.layout(); else if (S.view === 'arena') arena.resize(); else sizeHero(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { commitCareer(false); saveLocal(true); } });

function start(data) {
  boot();
  const v = data && data.view, pid = data && data.pid;
  if (v === 'build' && S.puzzles.some(p => p.id === pid)) setView('build', pid);
  else setView('home');
  requestAnimationFrame(frame);
}
window.claude?.hot?.snapshot?.(() => ({ view: S.view === 'train' ? 'home' : S.view, pid: S.pid }));
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
}
