/* Sim Lab: the level generator. SL.makeLevel({ type, diff, size, seed }) builds a new level out of parts that can each be beaten, then checks the whole thing.
   A course is a stack of obstacles between the start (bottom) and the goal (top). Whatever an obstacle needs (a box, a key, a lever) is always on the near side of it. */
(function (G) {
'use strict';
const SL = G.SL;
const TYPES = SL.GEN = {
  course: ['Obstacle course', 'Reach the top. Gaps, walls to climb, doors, pits and drones.'], cargo: ['Delivery', 'Push the cargo to the goal.'], coins: ['Treasure hunt', 'Collect everything.'],
  drones: ['Drone storm', 'Stay out of the way until time’s up.'], range: ['Shooting range', 'Hit every target.'], zombies: ['Zombies', 'Hold off the rounds.'], team: ['Team doors', 'All three have to get through. Someone has to hold the plate.']
};
const A = { course: ['Crooked', 'Winding', 'Restless', 'Hidden', 'Steep', 'Broken', 'Narrow', 'Long'], cargo: ['Heavy', 'Early', 'Late', 'Lost', 'Rush'], coins: ['Scattered', 'Golden', 'Buried', 'Lucky'], drones: ['Angry', 'Buzzing', 'Midnight', 'Crossfire'], range: ['Quick', 'Quiet', 'Moving', 'Far'], zombies: ['Dead', 'Last', 'Cold', 'Hungry', 'Endless'], team: ['Trusting', 'Patient', 'Divided', 'Double'] };
const N = { course: ['Path', 'Climb', 'Run', 'Passage', 'Ladder', 'Gauntlet'], cargo: ['Delivery', 'Freight', 'Parcel', 'Shipment'], coins: ['Hoard', 'Sweep', 'Harvest', 'Vault'], drones: ['Alley', 'Swarm', 'Yard', 'Weather'], range: ['Range', 'Gallery', 'Draw'], zombies: ['Hour', 'House', 'Watch', 'Stand', 'Night'], team: ['Doors', 'Handover', 'Relay', 'Lock'] };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function build(o) {
  const r = SL.mulberry(o.seed), R = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = L => L[Math.floor(r() * L.length)], d = clamp(o.diff || 2, 1, 5), sz = o.size || 1, type = o.type;
  const W = [10, 12, 15][sz], bare = h => { const p = SL.blankPuzzle(W, h); p.vary = null; return p; }, name = p => { p.name = pick(A[type]) + ' ' + pick(N[type]); p.blurb = `${TYPES[type][0]}, difficulty ${d} of 5. Made by the level generator.`; p.made = { type, diff: d, size: sz, seed: o.seed }; return p; };
  const at = (x, y) => y * W + x, start = (p, x, y) => { p.spawns = [-1, 0, 1].map(k => ({ x: clamp(x + (p.mode === 'race' ? 0 : k * 2), 0, W - 1), y })); };
  if (type === 'course' || type === 'team') {
    const parts = []; let budget = type === 'team' ? d * 1.2 : 1 + d * 1.6, letter = 1; const cost = { gap: .8, hop: 1, mud: .7, belt: 1, pit: 1.4, drone: 1.5, climb: 2.6, lever: 2, key: 2, plate: 3.4 };
    if (type === 'team') { const n = d < 3 ? 1 : 2; for (let k = 0; k < n; k++) parts.push('team'); while (budget > .7 && parts.length < 3 + sz) { const k = pick(['gap', 'hop', 'mud', 'gap']); parts.splice(R(0, parts.length), 0, k); budget -= cost[k] * 1.6; } }
    else { const pool = d === 1 ? ['gap', 'hop', 'mud', 'gap'] : d === 2 ? ['gap', 'hop', 'mud', 'belt', 'pit', 'lever'] : d === 3 ? ['gap', 'hop', 'belt', 'pit', 'drone', 'climb', 'lever', 'key'] : ['gap', 'hop', 'pit', 'drone', 'climb', 'lever', 'key', 'plate', 'climb']; while (budget > .6 && parts.length < 3 + sz * 1.5 + d * .4) { const L = pool.filter(k => cost[k] <= budget + .5 && k !== parts[parts.length - 1] && !(letter > 3 && /lever|key|plate/.test(k)) && !(k === 'plate' && parts.includes('plate'))); if (!L.length) break; const k = pick(L); if (/lever|key|plate/.test(k)) letter++; parts.push(k); budget -= cost[k]; } }
    const need = k => k === 'plate' || k === 'climb' ? 5 : k === 'team' ? 5 : k === 'lever' || k === 'key' ? 4 : 3, H = clamp(4 + parts.reduce((a, k) => a + need(k) + (k === 'pit' && d > 4 ? 1 : 0), 0), 10, 40), p = bare(H); let y = H - 2, x = R(1, W - 2), ch = 1, open = null; p.goal = 'reach'; p.mode = type === 'team' ? 'shared' : 'race';
    if (type === 'team') { p.teamNeed = 'all'; x = clamp(x, 2, W - 3); } start(p, x, y); const used = new Set(p.spawns.map(q => at(q.x, q.y))); const spot = (a, b) => { for (let k = 0; k < 60; k++) { const sx = R(1, W - 2), sy = R(a, b), i = at(sx, sy); if (!used.has(i) && !used.has(i + 1) && !used.has(i - 1) && !used.has(i + W) && !used.has(i - W)) { used.add(i); return { x: sx, y: sy }; } } return null; };
    const wall = (row, h, ox, ow) => { for (let i = 0; i < W; i++) if (i < ox || i >= ox + ow) p.tiles[at(i, row)] = h; };
    for (const k of parts) {
      const top = y - need(k) + 1, row = top; // the obstacle sits on this row; everything between it and the last one is free floor
      if (k === 'gap') { const ow = d < 3 ? 3 : 2; let ox = R(0, W - ow); for (let q = 0; q < 9 && open != null && Math.abs(ox - open) < W / 3; q++) ox = R(0, W - ow); open = ox; wall(row, 3, ox, ow); }
      else if (k === 'hop') for (let i = 0; i < W; i++) p.tiles[at(i, row)] = 1;
      else if (k === 'mud') { for (const yy of [row, row + 1]) for (let i = 0; i < W; i++) if (r() < .85) p.mud.push(at(i, yy)); }
      else if (k === 'belt') for (let i = 0; i < W; i++) p.belts.push({ x: i, y: row, dir: 1 });
      else if (k === 'pit') { const two = d > 4 ? 2 : 1; for (let q = 0; q < two; q++) for (let i = 0; i < W; i++) p.pits.push(at(i, row + q)); }
      else if (k === 'drone') { const n = d > 3 ? 2 : 1; for (let q = 0; q < n; q++) p.drones.push({ x: q ? W - 2 : 1, y: row + q, axis: 'h', sp: d > 4 ? 1.25 : 1 }); }
      else if (k === 'climb') { wall(row, 2, 0, 0); const b = spot(row + 2, y - 1); if (!b) return null; p.boxes.push(b); }
      else { const ow = 2, ox = R(1, W - 3), c = ch++; wall(row, 3, ox, ow); open = ox; for (let q = 0; q < ow; q++) p.doors.push(Object.assign({ x: ox + q, y: row, ch: c }, k === 'key' ? { lock: true } : {})); const s = spot(row + 2, y - 1); if (!s) return null;
        if (k === 'lever') p.levers.push(Object.assign(s, { ch: c })); else if (k === 'key') p.keys.push(Object.assign(s, { ch: c })); else { p.plates.push(Object.assign(s, { ch: c })); if (k === 'plate') { const b = spot(row + 2, y - 1); if (!b) return null; p.boxes.push(b); } else { const f = { x: clamp(ox + R(-3, 3), 1, W - 2), y: row - 2 }; if (f.y < 2) return null; p.plates.push(Object.assign(f, { ch: c })); used.add(at(f.x, f.y)); } } }
      y = top - 1;
    }
    const zw = type === 'team' ? 5 : 3, zx = R(0, W - zw); for (let yy = 0; yy < 2; yy++) for (let i = 0; i < zw; i++) p.zone.push(at(zx + i, yy)); if (y < 2) return null;
    p.time = clamp(Math.round((H * 1.3 + parts.length * (type === 'team' ? 7 : 4) + 10) / 5) * 5, 20, 120); p.genCap = 100 + d * 80; return name(p);
  }
  if (type === 'cargo') {
    const n = d < 3 ? 1 : d < 5 ? 2 : 3, walls = d - 1, H = clamp(9 + walls * 3 + sz * 2, 10, 24), p = bare(H); p.goal = 'deliver'; start(p, R(2, W - 3), H - 2); let y = H - 5; const zx = R(0, W - 4); for (let yy = 0; yy < 3; yy++) for (let i = 0; i < 4; i++) p.zone.push(at(zx + i, yy));
    for (let k = 0; k < n; k++) p.boxes.push({ x: clamp(Math.round((k + 1) * W / (n + 1)) + R(-1, 1), 2, W - 3), y: H - 4 - (k % 2), cargo: true }); y = H - 8;
    for (let k = 0; k < Math.min(walls, 3) && y > 4; k++) { const ow = d > 3 ? 3 : 4, ox = R(1, W - ow - 1); for (let i = 0; i < W; i++) if (i < ox || i >= ox + ow) p.tiles[at(i, y)] = 3; y -= 4; }
    p.time = clamp(25 + d * 6 + n * 8, 25, 90); p.genCap = 150 + d * 80; return name(p);
  }
  if (type === 'coins') {
    const H = [13, 16, 20][sz], p = bare(H); p.goal = 'collect'; start(p, R(1, W - 2), H - 2); const n = 2 + d + sz, blocks = d * 2 + sz;
    for (let k = 0; k < blocks; k++) { const v = r() < .4, L = R(2, 4), h = d > 2 && r() < .3 ? 1 : r() < .7 ? 3 : 2; let x = R(1, W - 2), y = R(1, H - 5); for (let q = 0; q < L; q++) { if (x < W && y < H - 4) p.tiles[at(x, y)] = h; if (v) y++; else x++; } }
    for (let k = 0; k < 400 && p.coins.length < n; k++) { const x = R(0, W - 1), y = R(0, H - 4), t = p.tiles[at(x, y)]; if (t === 3 || (t === 2 && d < 4) || (t === 1 && d < 2) || p.coins.some(c => Math.hypot(c.x - x, c.y - y) < 3)) continue; p.coins.push({ x, y }); }
    if (p.tiles.includes(2) && d > 3) p.boxes.push({ x: R(2, W - 3), y: H - 4 }); if (d > 3) for (let k = 0; k < d - 3; k++) p.drones.push({ x: 1, y: R(3, H - 6), axis: 'h' });
    p.time = clamp(15 + n * 5, 20, 90); p.genCap = 150 + d * 60; return name(p);
  }
  if (type === 'drones') {
    const H = [12, 15, 18][sz], p = bare(H); p.goal = 'survive'; p.mode = r() < .5 ? 'race' : 'shared'; p.surviveNeed = p.mode === 'race' ? 'self' : 'all'; p.health = [3, 3, 2, 1, 1][d - 1]; start(p, Math.floor(W / 2), H - 2);
    for (let k = 0; k < 2 + Math.round(d * 1.6) + sz; k++) { const h = r() < .5; p.drones.push(h ? { x: R(0, W - 1), y: R(1, H - 4), axis: 'h', sp: +(.6 + d * .12 + r() * .3).toFixed(2) } : { x: R(0, W - 1), y: R(1, H - 5), axis: 'v', sp: +(.6 + d * .12 + r() * .3).toFixed(2) }); }
    for (let k = 0; k < 3; k++) { const x = R(1, W - 2), y = R(2, H - 5); if (!p.drones.some(q => q.x === x && q.y === y)) p.tiles[at(x, y)] = pick([1, 1, 2]); } p.time = 15 + d * 5; p.genCap = 200 + d * 80; return name(p);
  }
  if (type === 'range') {
    const H = [13, 16, 18][sz], p = bare(H); p.goal = 'shoot'; p.tools.shoot = true; start(p, Math.floor(W / 2), H - 2); const n = 3 + d; let hits = 0;
    for (let k = 0; k < 300 && p.targets.length < n; k++) { const x = R(1, W - 2), y = R(1, H - 7); if (p.targets.some(q => Math.hypot(q.x - x, q.y - y) < 2.5)) continue; const t = { x, y }; if (d > 1 && r() < .2 * d) { t.sp = +(.5 + r() * .25 * d).toFixed(2); t.axis = pick(['h', 'h', 'v']); } if (d > 2 && r() < .3) t.hp = 2; hits += t.hp || 1; p.targets.push(t); }
    for (let k = 0; k < d - 1; k++) { const x = R(1, W - 4), y = R(4, H - 6); for (let q = 0; q < 3; q++) if (!p.targets.some(t => t.y === y || (t.x === x + q && Math.abs(t.y - y) < 2))) p.tiles[at(x + q, y)] = pick([1, 3]); }
    const spare = Math.round(hits * (2.6 - d * .3)); p.gun = { mag: 6, spare, reload: 1.5 }; p.time = 20 + n * 4; p.genCap = 200 + d * 60; return name(p);
  }
  if (type === 'zombies') {
    const H = [15, 18, 22][sz], w = Math.max(W, 12), team = d > 2 || r() < .4, p = SL.blankPuzzle(W, H); p.vary = null; p.goal = 'horde'; p.tools.shoot = true; p.mode = team ? 'shared' : 'race'; p.health = 3; p.revive = team; const house = d > 1 && r() < .65;
    if (house) { const x0 = 1, x1 = W - 2, y0 = 4, y1 = H - 5; for (let x = x0; x <= x1; x++) for (const y of [y0, y1]) p.tiles[at(x, y)] = 3; for (let y = y0; y <= y1; y++) for (const x of [x0, x1]) p.tiles[at(x, y)] = 3; const holes = [[R(3, W - 4), y0], [R(3, W - 4), y1], [x0, R(y0 + 2, y1 - 2)], [x1, R(y0 + 2, y1 - 2)]].sort(() => r() - .5); holes.slice(0, 2 + (d > 3 ? 1 : 0)).forEach(([x, y], k) => { p.tiles[at(x, y)] = 0; if (k) p.bars.push({ x, y, n: 5 }); }); p.spawns = [-2, 0, 2].map(k => ({ x: Math.floor(W / 2) + (team ? k : 0), y: Math.floor((y0 + y1) / 2) })); }
    else { for (let k = 0; k < 2 + d; k++) { const x = R(2, W - 4), y = R(4, H - 6); for (let q = 0; q < 2; q++) p.tiles[at(x + q, y)] = pick([1, 1, 3]); } start(p, Math.floor(W / 2), H - 3); }
    [[1, 0], [W - 2, 0], [1, H - 1], [W - 2, H - 1]].sort(() => r() - .5).filter(g => house || g[1] === 0 || d > 3).slice(0, d > 2 ? 3 : 2).forEach(([x, y]) => { p.tiles[at(x, y)] = 0; p.gates.push({ x, y }); });
    const shop = d > 2; p.gun = { mag: 8, spare: shop ? 16 : 24, reload: 1.3 }; p.horde = { rounds: 2 + d, first: 3 + Math.floor(d / 2), more: 1 + (team ? 1 : 0), hp: 1, sp: 1 }; if (d > 3) p.horde.kinds = true; if (d > 2 && r() < .35) p.horde.boss = R(2, 3); if (r() < .2) p.gun.kind = pick(['shot', 'rapid', 'rifle']); if (d > 2 && r() < .4) { p.horde.win = 'endless'; p.horde.rounds = 3 + d; }
    if (shop) { p.horde.refill = false; for (const k of ['ammo', d > 3 ? pick(['gun', 'armor', 'shot', 'rapid', 'rifle']) : null]) if (k) for (let q = 0; q < 80; q++) { const x = R(2, W - 3), y = R(5, H - 6), i = at(x, y); if (p.tiles[i] || p.spawns.some(s => Math.hypot(s.x - x, s.y - y) < 2) || p.shops.some(s => Math.hypot(s.x - x, s.y - y) < 3)) continue; p.shops.push({ x, y, kind: k, cost: k === 'ammo' ? 150 : 400 }); break; } }
    p.time = p.horde.win === 'endless' ? 180 : clamp(40 + p.horde.rounds * 15, 60, 180); p.genCap = 300 + d * 150; return name(p);
  }
  return null;
}
SL.makeLevel = function (o) {
  const T = Object.keys(TYPES), first = o.seed || 1 + Math.floor(Math.random() * 1e9);
  for (let k = 0; k < 200; k++) { const seed = (first + k * 7919) % 2147483647 || 1, type = o.type && o.type !== 'any' ? o.type : T[Math.floor(SL.mulberry(first)() * T.length)], p = build(Object.assign({}, o, { type, seed })); if (p && !SL.validate(p).length) return p; }
  return null;
};
})(typeof window !== 'undefined' ? window : globalThis);
