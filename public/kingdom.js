/* Sim Lab: Kingdoms. Each AI is a warrior king who lives in his land and rules it by where he goes.
   - Gold comes from workers in the fields. The king hires workers at his farm and soldiers at his barracks.
   - Land is taken by soldiers, never by the king alone. Most land when time runs out wins.
   - The king fights like about three soldiers, and soldiers near him fight better. He heals only at his castle.
   - A beaten king goes down. If a rival reaches him first he is captured: half his gold is paid as ransom and he goes home. */
(function (G) {
'use strict';
const SL = G.SL, DT = .2, W = 20, H = 26, PW = 10, PH = 13; // the map in cells, and in plots of 2 by 2
const GOALS = ['farm', 'barracks', 'home', 'expand', 'land1', 'land2', 'king1', 'king2', 'defend'];
const K = SL.KING = { GOALS, W, H, PW, PH, cost: { worker: 26, soldier: 33 }, maxW: 14, maxS: 18, hp: 30, dmg: 6.5, shp: 14.3, sdmg: 2.1, lead: 1.34, guard: 1.29, heal: 4.8, sp: 2.6, ssp: 2.4, castle: 9.9, arrows: 3.8, reach: 1.25, away: 109, inc: .49 };
const CAST = { 2: [[10, 23], [10, 3]], 3: [[10, 23], [3.5, 5], [16.5, 5]] }, MAPS = { plains: 'Open plains', gold: 'Gold in the middle', forest: 'Deep forest' };
class Realm {
  constructor(o, who, seed) {
    this.o = o; this.n = o.kings; this.rand = SL.mulberry(seed); this.t = 0; this.T = Math.round(o.time / DT); this.done = false; this.ev = [];
    const C = CAST[this.n], j = () => (this.rand() - .5) * .8, D = SL.SIMS.kingdom;
    this.owner = new Int8Array(PW * PH).fill(-1); this.hold = new Float32Array(PW * PH); this.rich = new Uint8Array(PW * PH); this.wood = new Uint8Array(PW * PH);
    if (o.map === 'gold') for (const i of [5 * PW + 4, 5 * PW + 5, 6 * PW + 4, 6 * PW + 5, 7 * PW + 4, 7 * PW + 5]) this.rich[i] = 1;
    if (o.map === 'forest') for (let i = 0; i < PW * PH; i++) { const x = i % PW * 2 + 1, y = Math.floor(i / PW) * 2 + 1; if (C.every(c => Math.hypot(c[0] - x, c[1] - y) > 5) && (Math.sin(i * 2.7) > .35)) this.wood[i] = 1; }
    this.k = C.map((c, i) => { const q = who[i] || { bot: 'farmer' }, up = c[1] > H / 2 ? -1 : 1; return { i, x: c[0] + j(), y: c[1] + up * 1.5 + j(), px: 0, py: 0, hx: c[0], hy: c[1], farm: [c[0] - 2.6, c[1] + up * .6], bar: [c[0] + 2.6, c[1] + up * .6], hp: K.hp, down: 0, safe: 0, away: 0, cap: 0, res: 0, gold: o.gold, work: 3, S: [], goal: 2, follow: true, land: 0, busy: 0, who: q, mem: q.w ? new Float64Array(D.HID) : null, out: new Float64Array(D.OUT), bot: q.bot ? D.bots[q.bot] : null, m: {}, st: { taken: 0, lost: 0, ransom: 0, paid: 0, fallen: 0, hired: 0, trained: 0, g: new Array(9).fill(0) } }; });
    for (const k of this.k) { for (let i = 0; i < PW * PH; i++) { const x = i % PW * 2 + 1, y = Math.floor(i / PW) * 2 + 1; if (Math.hypot(x - k.hx, y - k.hy) < 3.3) { this.owner[i] = k.i; this.hold[i] = 1; } } for (let s = 0; s < 2; s++) this.recruit(k); k.px = k.x; k.py = k.y; }
    this.count();
  }
  recruit(k) { const a = this.rand() * 6.28; k.S.push({ x: k.bar[0] + Math.cos(a) * .6, y: k.bar[1] + Math.sin(a) * .6, px: k.bar[0], py: k.bar[1], hp: K.shp, a: this.rand() * 6.28, r: .7 + this.rand() * 1.5 }); }
  count() { for (const k of this.k) k.land = 0; for (let i = 0; i < PW * PH; i++) { const o = this.owner[i]; if (o >= 0) this.k[o].land++; } }
  /* the rivals, strongest (most land) first: that's how a king thinks of them */
  rivals(k) { return this.k.filter(q => q !== k).sort((a, b) => b.land - a.land || a.i - b.i); }
  up(q) { return q.down <= 0 && q.away <= 0; }
  near(k, x, y, r) { let n = 0; for (const s of k.S) if ((s.x - x) ** 2 + (s.y - y) ** 2 < r * r) n++; return n; }
  sense(k, X) {
    let p = 0; const R = this.rivals(k), home = Math.hypot(k.x - k.hx, k.y - k.hy);
    X[p++] = Math.min(2, k.gold / 60); X[p++] = k.work / K.maxW; X[p++] = k.S.length / 10; X[p++] = k.land / 40; X[p++] = k.hp / K.hp; X[p++] = this.t / this.T; X[p++] = home / 12; X[p++] = this.near(k, k.x, k.y, 3.5) / 8; X[p++] = k.safe > 0 ? 1 : 0;
    let thr = 0, close = 0; for (const q of R) { thr += this.near(q, k.hx, k.hy, 6) + (this.up(q) && Math.hypot(q.x - k.hx, q.y - k.hy) < 6 ? 3 : 0); close += this.near(q, k.x, k.y, 4) + (this.up(q) && Math.hypot(q.x - k.x, q.y - k.y) < 4 ? 3 : 0); }
    X[p++] = thr / 8; X[p++] = close / 8;
    for (let i = 0; i < 2; i++) { const q = R[i]; if (!q) { for (let j = 0; j < 8; j++) X[p++] = 0; continue; }
      X[p++] = 1; X[p++] = q.land / 40; X[p++] = q.S.length / 10; X[p++] = Math.min(2, q.gold / 60); X[p++] = this.up(q) ? q.hp / K.hp : 0; X[p++] = Math.hypot(q.x - k.x, q.y - k.y) / 20; X[p++] = Math.hypot(q.x - q.hx, q.y - q.hy) / 12; X[p++] = this.near(q, q.x, q.y, 3.5) / 8; }
    X[p++] = k.goal === 0 ? 1 : 0; X[p++] = k.goal === 1 ? 1 : 0; X[p++] = k.goal >= 4 && k.goal <= 7 ? 1 : 0; X[p++] = 1;
  }
  think(k) {
    const D = SL.SIMS.kingdom, o = k.out;
    if (k.hand) { k.goal = k.hand.goal; k.follow = k.hand.follow; }
    else if (k.bot) { const r = k.bot(k, this); k.goal = GOALS.indexOf(r[0]); k.follow = r[1]; }
    else { this.sense(k, X0); SL.simNet(D, k.who.w, X0, k.mem, o); let b = 0; for (let i = 1; i < 9; i++) if (o[i] > o[b]) b = i; k.goal = b; k.follow = o[9] > 0; }
    k.st.g[k.goal]++;
  }
  /* where a goal means going, right now */
  aim(k) {
    const g = GOALS[k.goal]; if (g === 'farm') return k.farm; if (g === 'barracks') return k.bar; if (g === 'home') return [k.hx, k.hy];
    const R = this.rivals(k);
    if (g === 'defend') { let b = null, bd = 9; for (const q of R) for (const u of this.up(q) ? q.S.concat(q) : q.S) { const d = Math.hypot(u.x - k.hx, u.y - k.hy); if (d < bd) { bd = d; b = u; } } return b ? [b.x, b.y] : [k.hx, k.hy]; }
    if (g === 'king1' || g === 'king2') { const q = R[g === 'king1' ? 0 : 1] || R[0]; return this.up(q) || q.down > 0 ? [q.x, q.y] : [q.hx, q.hy]; }
    if (k.plot && k.plotG === k.goal && this.t - k.plotT < 5) return k.plot; k.plotG = k.goal; k.plotT = this.t; // looks again once a second
    // the nearest plot worth taking: anyone's or nobody's to expand, a rival's to attack
    const own = g === 'expand' ? -2 : (R[g === 'land1' ? 0 : 1] || R[0]).i; let bx = k.hx, by = k.hy, bd = 1e9;
    for (let i = 0; i < PW * PH; i++) { const w = this.owner[i]; if (w === k.i || (own === -2 ? w !== -1 : w !== own)) continue; const x = i % PW * 2 + 1, y = Math.floor(i / PW) * 2 + 1, q = w >= 0 ? this.k[w] : null; if (q && (x - q.hx) ** 2 + (y - q.hy) ** 2 < 4.84) continue; const ax = x - k.x, ay = y - k.y, cx = x - k.hx, cy = y - k.hy, d = Math.sqrt(ax * ax + ay * ay) + .35 * Math.sqrt(cx * cx + cy * cy) - (this.rich[i] ? 3 : 0); if (d < bd) { bd = d; bx = x; by = y; } }
    if (bd > 1e8 && own === -2) { const q = R[R.length - 1]; for (let i = 0; i < PW * PH; i++) if (this.owner[i] === q.i) { const x = i % PW * 2 + 1, y = Math.floor(i / PW) * 2 + 1, d = Math.hypot(x - k.x, y - k.y); if (d < bd && Math.hypot(x - q.hx, y - q.hy) > 2.2) { bd = d; bx = x; by = y; } } }
    return (k.plot = [bx, by]);
  }
  move(u, tx, ty, v) { const dx = tx - u.x, dy = ty - u.y, L = Math.sqrt(dx * dx + dy * dy); if (L < .05) return; if (this.wood[Math.min(PH - 1, Math.max(0, Math.floor(u.y / 2))) * PW + Math.min(PW - 1, Math.max(0, Math.floor(u.x / 2)))]) v *= .55; const k = Math.min(1, v * DT / L); u.x = Math.min(W - .3, Math.max(.3, u.x + dx * k)); u.y = Math.min(H - .3, Math.max(.3, u.y + dy * k)); }
  step() {
    if (this.done) return; const ks = this.k; this.t++;
    if (this.t % 5 === 1) for (const k of ks) if (this.up(k)) this.think(k);
    for (const k of ks) {
      k.px = k.x; k.py = k.y; if (k.safe > 0) k.safe--;
      // income: workers need land to work; gold plots pay extra
      if (this.t % 5 === 0) { let r = 0; for (let i = 0; i < PW * PH; i++) if (this.rich[i] && this.owner[i] === k.i) r++; k.gold += Math.min(k.work, k.land / 1.5) * K.inc + r * .7; }
      if (k.away > 0) { if (--k.away === 0) { k.x = k.hx; k.y = k.hy; k.hp = K.hp * .6; k.safe = 75; } continue; }
      if (k.down > 0) continue;
      const [tx, ty] = this.aim(k), d = Math.hypot(tx - k.x, ty - k.y); this.move(k, tx, ty, K.sp);
      if (Math.hypot(k.x - k.hx, k.y - k.hy) < 1.6) k.hp = Math.min(K.hp, k.hp + K.heal * DT);
      if (k.busy > 0) k.busy--;
      else if (d < 1.1 && k.goal === 0 && k.gold >= K.cost.worker && k.work < K.maxW) { k.gold -= K.cost.worker; k.work++; k.busy = 4; k.st.hired++; }
      else if (d < 1.1 && k.goal === 1 && k.gold >= K.cost.soldier && k.S.length < K.maxS) { k.gold -= K.cost.soldier; this.recruit(k); k.busy = 4; k.st.trained++; }
    }
    // soldiers: with the king, or guarding home; they go for enemies close by
    const all = []; for (const k of ks) { for (const s of k.S) all.push([k, s]); if (this.up(k)) all.push([k, k]); }
    for (const k of ks) for (const s of k.S) {
      s.px = s.x; s.py = s.y; const lead = k.follow && this.up(k), bx = lead ? k.x : k.down > 0 ? k.x : k.hx, by = lead ? k.y : k.down > 0 ? k.y : k.hy; let tx = bx + Math.cos(s.a) * s.r, ty = by + Math.sin(s.a) * s.r, b = null, bd = lead ? 3.2 : 4;
      if (Math.hypot(s.x - bx, s.y - by) < (lead ? 4.5 : 6.5)) for (const [q, u] of all) if (q !== k) { const dx = Math.abs(u.x - s.x), dy = Math.abs(u.y - s.y); if (dx > bd || dy > bd) continue; const d = Math.sqrt(dx * dx + dy * dy); if (d < bd) { bd = d; b = u; } }
      if (b) { if (bd > K.reach * .8) this.move(s, b.x, b.y, K.ssp); } else this.move(s, tx, ty, K.ssp);
    }
    // fighting: everyone hits the nearest enemy in reach; kings and castles too
    const hurt = new Map(), hit = (k, x, y, r, dmg, arrows) => { let b = null, bd = r; for (const [q, u] of all) if (q !== k) { if (u === q && q.safe > 0) continue; const dx = Math.abs(u.x - x), dy = Math.abs(u.y - y); if (dx > bd || dy > bd) continue; const d = Math.sqrt(dx * dx + dy * dy); if (d < bd) { bd = d; b = u; } } if (b) { hurt.set(b, (hurt.get(b) || 0) + dmg * DT); if (arrows) { this.arrow = [x, y, b.x, b.y, this.t]; } } };
    for (const k of ks) { const lead = this.up(k); if (lead) hit(k, k.x, k.y, K.reach, K.dmg); for (const s of k.S) hit(k, s.x, s.y, K.reach, K.sdmg * (lead && (s.x - k.x) ** 2 + (s.y - k.y) ** 2 < 12 ? K.lead : 1) * ((s.x - k.hx) ** 2 + (s.y - k.hy) ** 2 < 30 ? K.guard : 1)); /* better beside their king, and on home ground */ hit(k, k.hx, k.hy, K.arrows, K.castle, true); }
    for (const [u, d] of hurt) u.hp -= d;
    for (const k of ks) {
      if (k.S.some(s => s.hp <= 0)) k.S = k.S.filter(s => s.hp > 0);
      if (this.up(k) && k.hp <= 0) { k.hp = 0; k.down = 125; k.cap = k.res = 0; k.st.fallen++; this.ev.push([this.t, 'down', k.i]); }
      if (k.down > 0) {
        k.down--; const mine = this.near(k, k.x, k.y, 1.5); let foe = null, fn = 0; for (const q of ks) if (q !== k) { const n = this.near(q, k.x, k.y, 1.5) + (this.up(q) && Math.hypot(q.x - k.x, q.y - k.y) < 1.5 ? 2 : 0); if (n > fn) { fn = n; foe = q; } }
        if (mine > fn) { if (++k.res >= 20) { k.down = 0; k.hp = K.hp * .35; k.safe = 10; } } else if (foe && fn > mine) { if (++k.cap >= 10) { const r = Math.floor(k.gold / 2); k.gold -= r; foe.gold += r; foe.st.ransom += r; foe.st.taken++; k.st.paid += r; k.st.lost++; this.ev.push([this.t, 'ransom', k.i, foe.i, r]); k.down = 0; k.away = K.away; k.x = k.hx; k.y = k.hy; } }
        else if (k.down === 0) { k.away = 25; k.x = k.hx; k.y = k.hy; }
      }
    }
    // land: soldiers take the plot they stand on; two or more kingdoms on it means nobody does
    if (this.t % 5 === 0) {
      const on = new Map(); for (const k of ks) for (const s of k.S) { const i = Math.min(PH - 1, Math.floor(s.y / 2)) * PW + Math.min(PW - 1, Math.floor(s.x / 2)), o = on.get(i); on.set(i, o === undefined || o === k.i ? k.i : -9); }
      for (const [i, o] of on) { if (o < 0) continue; if (this.owner[i] === o) { this.hold[i] = Math.min(1, this.hold[i] + .34); continue; } if (this.owner[i] >= 0) { const q = this.k[this.owner[i]]; if (Math.hypot(i % PW * 2 + 1 - q.hx, Math.floor(i / PW) * 2 + 1 - q.hy) < 2.2) continue; } this.hold[i] -= .5; if (this.hold[i] <= 0) { this.owner[i] = o; this.hold[i] = .4; } }
      this.count();
    }
    if (this.t >= this.T) this.done = true;
  }
  result() {
    const tot = this.k.reduce((a, k) => a + k.land, 0) || 1, top = Math.max(...this.k.map(k => k.land)), n = this.k.filter(k => k.land === top).length;
    return { win: this.k.map(k => k.land === top ? 1 / n : 0), score: this.k.map(k => k.land / tot + (k.land === top ? .4 / n : 0) + .02 * Math.min(5, k.st.taken - k.st.lost)), stats: this.k.map(k => { const g = k.st.g.reduce((a, b) => a + b, 0) || 1; return { land: k.land / (PW * PH), army: k.S.length, work: k.work, captured: k.st.taken, lost: k.st.lost, ransom: k.st.ransom, paid: k.st.paid, farm: k.st.g[0] / g, train: k.st.g[1] / g, home: (k.st.g[2] + k.st.g[8]) / g, expand: k.st.g[3] / g, attack: (k.st.g[4] + k.st.g[5]) / g, hunt: (k.st.g[6] + k.st.g[7]) / g }; }) };
  }
}
const X0 = new Float64Array(31);
const weak = k => k.hp < K.hp * .35, threat = (k, R) => { let n = 0; for (const q of R.k) if (q !== k) n += R.near(q, k.hx, k.hy, 6) + (R.up(q) && Math.hypot(q.x - k.hx, q.y - k.hy) < 6 ? 3 : 0); return n; };
SL.SIMS.kingdom = {
  id: 'kingdom', name: 'Kingdoms', IN: 31, HID: 14, OUT: 10, P: 24, K: 3, R: 48, make: (o, who, seed) => new Realm(o, who, seed), seats: o => o.kings, opts: { kings: 3, time: 120, map: 'plains', gold: 50 }, MAPS,
  bots: {
    /* all soldiers, all attack */
    rusher: (k, R) => weak(k) ? ['home', true] : k.m.go ? (k.S.length < 3 ? (k.m.go = 0, ['barracks', false]) : [R.t % 200 < 120 ? 'land2' : 'king2', true]) : k.S.length >= 6 ? (k.m.go = 1, ['king2', true]) : ['barracks', false],
    /* grows a little, then sits tight behind his walls */
    turtle: (k, R) => weak(k) ? ['home', false] : threat(k, R) > 1 ? ['defend', false] : k.land < 15 ? ['expand', true] : k.work < 8 ? ['farm', false] : k.S.length < 9 ? ['barracks', false] : k.land < 40 ? ['expand', true] : ['home', false],
    /* workers first, land second, soldiers when he must */
    farmer: (k, R) => threat(k, R) > 2 ? ['defend', false] : k.work < 10 ? ['farm', false] : k.S.length < 5 ? ['barracks', true] : R.t % 300 < 200 ? ['expand', true] : k.gold > 60 ? ['barracks', true] : ['expand', true],
    /* a king who fights alone while his soldiers guard home */
    wolf: (k, R) => weak(k) ? ['home', false] : k.gold >= 60 && k.S.length < 8 ? ['barracks', false] : [R.t % 200 < 100 ? 'king1' : 'king2', false],
    /* a bit of everything, attacks when he's stronger */
    general: (k, R) => { const q = R.rivals(k), w = q[q.length - 1]; if (weak(k)) return ['home', true]; if (threat(k, R) > 2) return ['defend', true]; if (k.work < 6) return ['farm', true]; if (k.S.length < 5 || (k.gold > 60 && k.S.length < 14)) return ['barracks', true]; if (k.S.length > w.S.length + 2) return ['land2', true]; return ['expand', true]; }
  },
  botNames: { rusher: 'Rusher', turtle: 'Turtle', farmer: 'Farmer', wolf: 'Lone wolf', general: 'General' }
};
})(typeof window !== 'undefined' ? window : globalThis);
