/* Sim Lab: cups and the campaign. No drawing here: just who plays whom, and what carries over. Works on any simulation in SL.SIMS that has winners. */
(function (G) {
'use strict';
const SL = G.SL, A = SL.Arena = {};
A.games = () => Object.keys(SL.SIMS).filter(id => !SL.SIMS[id].team);
/* ---- cups: everyone plays the same number of games in every sport, in shuffled groups; then the best three play a final ----
   an entrant: { name, col, w: { [game]: brain or null }, bot: { [game]: scripted name } } */
A.cup = function (E, games, rounds, seed) {
  const r = SL.mulberry(seed), L = [], shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  for (const id of games) { const can = E.map((e, i) => i).filter(i => E[i].w && E[i].w[id] || E[i].bot && E[i].bot[id]), n = SL.SIMS[id].seats(SL.simOpts(id)); if (can.length < n) continue; for (let k = 0; k < rounds; k++) { const S = shuffle(can.slice()); while (S.length % n) S.push(S[Math.floor(r() * can.length)]); for (let q = 0; q < S.length; q += n) { const g = S.slice(q, q + n); if (new Set(g).size < g.length) { const rest = can.filter(i => !g.includes(i)); for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) if (g[a] === g[b]) g[a] = rest.length ? rest.splice(Math.floor(r() * rest.length), 1)[0] : g[a]; } L.push({ id, who: g, seed: (r() * 1e9) | 0 }); } } }
  return { list: L, table: E.map(() => ({ p: 0, n: 0, w: 0, by: {} })) };
};
A.optsFor = (id, o) => { const q = SL.simOpts(id, o); if (id === 'kingdom') { q.kings = 3; q.last = false; q.time = 120; } delete q.orders; return q; };
A.seat = (e, id) => e.w && e.w[id] ? { w: e.w[id], name: e.name, col: e.col } : { bot: e.bot[id], name: e.name, col: e.col };
A.playCup = function (C, E, m, opts) {
  const n = SL.SIMS[m.id].seats(opts), who = m.who.slice(0, n).map(i => A.seat(E[i], m.id)); while (who.length < n) who.push(who[0]);
  const x = SL.simPlay(m.id, opts, who, m.seed), top = Math.max(...x.win); m.who.slice(0, n).forEach((i, k) => { const t = C.table[i], v = m.id === 'trust' || m.id === 'market' ? (x.win[k] >= top - 1e-9 ? 1 / x.win.filter(z => z >= top - 1e-9).length : 0) : x.win[k]; t.p += 3 * v; t.n++; if (v > .5) t.w++; const b = t.by[m.id] || (t.by[m.id] = { p: 0, n: 0 }); b.p += 3 * v; b.n++; });
};
/* points per game, so nobody is ahead just for having played more */
A.order = C => C.table.map((t, i) => [i, t.n ? t.p / t.n : 0, t.w]).sort((a, b) => b[1] - a[1] || b[2] - a[2]).map(x => x[0]);

/* ---- the campaign: a map of provinces, one war a turn, and everything counts next time ---- */
const FIRST = ['Ash', 'Raven', 'Stone', 'Win', 'Thorn', 'Grey', 'Iron', 'Elder', 'Salt', 'Wolf', 'Amber', 'Frost', 'High', 'Low', 'Oak', 'Black', 'Gold', 'Red'], LAST = ['ford', 'moor', 'watch', 'dale', 'mere', 'hold', 'wick', 'fell', 'gate', 'haven', 'field', 'crag'];
const KIND = A.KIND = { plains: ['Plains', 'nothing special'], gold: ['Mine', '+40 gold before every war'], forest: ['Woods', '+1 soldier before every war'], town: ['Town', '+2 workers before every war'], fort: ['Fort', 'one castle wall in every war'], crown: ['Old capital', 'counts double'] };
const CW = A.CW = 4, CH = A.CH = 4;
A.newWar = function (kings, seed, o) { // kings: [{ name, col, ai | you | rival }]
  const r = SL.mulberry(seed), used = new Set(), nm = () => { for (let k = 0; k < 99; k++) { const n = FIRST[Math.floor(r() * FIRST.length)] + LAST[Math.floor(r() * LAST.length)]; if (!used.has(n)) { used.add(n); return n; } } return 'Nowhere'; };
  const P = Array.from({ length: CW * CH }, (_, i) => ({ i, name: nm(), kind: 'plains', own: -1 })), corners = [0, CW - 1, CW * CH - 1, CW * (CH - 1)]; const deck = ['gold', 'gold', 'forest', 'forest', 'town', 'town', 'fort', 'fort'];
  kings.forEach((k, i) => { P[corners[i]].own = i; P[corners[i]].home = i; }); P[CW * 1 + 1 + Math.floor(r() * 2) + CW * Math.floor(r() * 2)].kind = 'crown';
  const free = P.filter(p => p.own < 0 && p.kind === 'plains'); for (const k of deck) if (free.length) free.splice(Math.floor(r() * free.length), 1)[0].kind = k;
  // two provinces each to begin with
  kings.forEach((k, i) => { const N = A.near(corners[i]).filter(j => P[j].own < 0 && P[j].kind !== 'crown'); if (N.length) P[N[Math.floor(r() * N.length)]].own = i; });
  return { seed, turn: 0, P, K: kings.map(k => Object.assign({}, k, { gold: 20, heroes: 0, broke: 0, wars: 0, won: 0, out: false })), log: [], order: kings.map((_, i) => i), done: false, champ: -1, max: (o && o.max) || 24 };
};
A.near = i => { const x = i % CW, y = Math.floor(i / CW), L = []; if (x) L.push(i - 1); if (x < CW - 1) L.push(i + 1); if (y) L.push(i - CW); if (y < CH - 1) L.push(i + CW); return L; };
A.size = (C, k) => C.P.reduce((a, p) => a + (p.own === k ? (p.kind === 'crown' ? 2 : 1) : 0), 0);
A.attacker = C => { const alive = C.order.filter(k => !C.K[k].out); return alive[C.turn % alive.length]; };
/* provinces a king could march on: next to one of his */
A.targets = (C, k) => C.P.filter(p => p.own !== k && A.near(p.i).some(j => C.P[j].own === k)).map(p => p.i);
/* a king who isn't told picks for himself: free land first, then whoever is weakest, a little for what the province is worth */
A.choose = function (C, k) { const r = SL.mulberry(C.seed + C.turn * 7717 + 1), worth = { plains: 0, gold: 1, forest: .7, town: .9, fort: .6, crown: 2 }; let b = null, bv = -1e9; for (const i of A.targets(C, k)) { const p = C.P[i], v = worth[p.kind] + (p.own < 0 ? 1.6 : (A.size(C, k) - A.size(C, p.own)) * .35 - .2 * C.K[p.own].heroes) + r() * 1.5; if (v > bv) { bv = v; b = i; } } return b; };
/* the same sentences when the king is you */
const say = x => x.replace(/^You (hold|take|win|settle|rule)s\b/, 'You $1').replace(/^You has/, 'You have').replace(/^(You rule.*) and wins/, '$1 and win').replace(/\b(from|of|against) You\b/g, '$1 you');
const has = (C, k, kind) => C.P.filter(p => p.own === k && p.kind === kind).length;
/* the war for a province: who takes part, on what land, and with what */
A.war = function (C, target) {
  const a = A.attacker(C), p = C.P[target], r = SL.mulberry(C.seed + C.turn * 9973 + 5), L = [a]; if (p.own >= 0) L.push(p.own);
  const third = C.K.map((_, i) => i).filter(i => !C.K[i].out && !L.includes(i) && A.near(target).some(j => C.P[j].own === i)); if (third.length && (L.length < 2 || r() < .35)) L.push(third[Math.floor(r() * third.length)]);
  if (L.length < 2) return { target, who: L, free: true }; // nobody contests it
  const start = L.map(i => { const k = C.K[i]; return { gold: Math.min(160, k.gold) + 40 * has(C, i, 'gold'), work: 2 * has(C, i, 'town'), soldiers: has(C, i, 'forest') + (i === p.own ? 2 : 0), heroes: Math.min(4, k.heroes), wall: Math.min(3, has(C, i, 'fort') + (i === p.own ? 1 : 0)), broke: k.broke }; });
  return { target, who: L, seed: (r() * 1e9) | 0, opts: Object.assign(SL.simOpts('kingdom'), { kings: L.length, time: 120, map: p.kind === 'crown' ? 'crown' : p.kind === 'gold' ? 'gold' : p.kind === 'forest' ? 'forest' : 'plains', start, orders: undefined }) };
};
/* what the war changed. g: the finished game (or null when the province was free for the taking) */
A.settle = function (C, W, g) {
  const p = C.P[W.target], was = p.own, a = W.who[0]; let w = a, note = '';
  if (g) {
    const top = Math.max(...g.k.map(k => k.land)), b = g.k.findIndex(k => k.land === top), tie = g.k.filter(k => k.land === top).length > 1; w = tie && was >= 0 ? was : W.who[b];
    W.who.forEach((i, q) => { const k = C.K[i], s = g.k[q]; k.wars++; k.gold = Math.round(Math.min(200, s.gold * .5 + (i === w ? 30 : 0))); k.heroes = s.S.filter(u => u.hero).length; k.broke = s.st.broke; if (i === w) k.won++; });
    const n = i => C.K[i].name; note = `${n(w)} ${was === w ? 'holds' : was >= 0 ? 'takes' : 'wins'} ${p.name}${was >= 0 && was !== w ? ` from ${n(was)}` : ''}${W.who.length > 2 ? ' in a three-way war' : was < 0 ? ` ahead of ${n(W.who.find(i => i !== w))}` : was === w ? ` against ${n(a)}` : ''}.`; const cap = g.k.reduce((x, k, q) => k.st.taken > (x ? g.k[x[0]].st.taken : 0) ? [q] : x, null); if (cap) note += ` ${n(W.who[cap[0]])} captured ${g.k[cap[0]].st.taken === 1 ? 'a king' : g.k[cap[0]].st.taken + ' kings'} for ransom.`;
  } else note = `${C.K[a].name} settles ${p.name}. Nobody was there to stop it.`;
  p.own = w; note = say(note); C.log.push({ t: C.turn + 1, x: note, w, p: p.i });
  C.K.forEach((k, i) => { if (!k.out && !C.P.some(q => q.own === i)) { k.out = true; C.log.push({ t: C.turn + 1, x: say(`${k.name} has nowhere left to rule. That kingdom is over.`), w: -1 }); } });
  C.turn++; const alive = C.K.map((k, i) => i).filter(i => !C.K[i].out), all = CW * CH + 1, big = alive.slice().sort((x, y) => A.size(C, y) - A.size(C, x))[0];
  if (alive.length < 2 || A.size(C, big) >= all * .6 || C.turn >= C.max) { C.done = true; C.champ = big; C.log.push({ t: C.turn, x: say(`${C.K[big].name} rules ${C.P.filter(q => q.own === big).length} of ${CW * CH} provinces and wins the campaign.`), w: big }); }
  return note;
};
/* ---- a crew you can keep, swap or send ---- */
A.packCrew = (crew, sims, name) => ({ app: 'simlab-crew', v: 1, id: 'r' + Date.now().toString(36), t: Date.now(), name, crew: crew.map(c => ({ name: c.name, preset: c.preset, traits: c.traits })), sims: Object.fromEntries(Object.entries(sims).filter(([id, d]) => id !== 'wild' && d && d.brains && d.brains.some(Boolean)).map(([id, d]) => [id, { gens: d.gens, opts: d.opts, brains: d.brains, now: d.now }])) });
A.fit = (id, t) => { const d = SL.SIMS[id], w = t && SL.simF32(t); if (!d || !w) return null; return w.length === SL.simSize(d) ? w : d.upgrade ? d.upgrade(w) : null; };
A.entrant = (name, col, sims, slot) => ({ name, col, w: Object.fromEntries(A.games().map(id => [id, sims[id] && sims[id].brains ? A.fit(id, sims[id].brains[slot]) : null])) });
A.scripted = (k) => { const nm = ['The Old Guard', 'The Hired Hand', 'The Drill Sergeant'][k % 3]; return { name: nm, col: ['#a9b8d6', '#c3b6e6', '#d8c3a5'][k % 3], bot: Object.fromEntries(A.games().map(id => { const B = Object.keys(SL.SIMS[id].bots); return [id, B[k % B.length]]; })) }; };
})(typeof window !== 'undefined' ? window : globalThis);
