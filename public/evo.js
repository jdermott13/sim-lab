/* Sim Lab — evolution, personalities, reflections, tricks. */
(function (G) {
'use strict';
const SL = G.SL = G.SL || {};
const NW = SL.NW;

SL.TRAITS = [
  ['curiosity', 'Curiosity', 'How wildly it changes between tries'],
  ['caution', 'Caution', 'How much it fears hazards and risk'],
  ['patience', 'Patience', 'How long it sticks with a plan before rethinking'],
  ['teamwork', 'Teamwork', 'How much it cares about the team result'],
  ['toolLove', 'Tool love', 'How eager it is to grab, build, throw and jump'],
  ['flair', 'Flair', 'How much it values doing something new']
];
SL.PRESETS = {
  reckless: { label: 'Reckless', curiosity: .8, caution: .1, patience: .2, teamwork: .3, toolLove: .5, flair: .4 },
  methodical: { label: 'Methodical', curiosity: .3, caution: .6, patience: .85, teamwork: .5, toolLove: .3, flair: .15 },
  trickster: { label: 'Trickster', curiosity: .6, caution: .3, patience: .5, teamwork: .3, toolLove: .9, flair: .9 },
  cautious: { label: 'Cautious', curiosity: .25, caution: .95, patience: .7, teamwork: .5, toolLove: .3, flair: .2 },
  team: { label: 'Team player', curiosity: .45, caution: .5, patience: .6, teamwork: .95, toolLove: .5, flair: .3 }
};
SL.COLORS = ['#ff7059', '#b9f45c', '#ffd43d'];

SL.voiceOf = function (traits) {
  let best = 'methodical', bd = 1e9;
  for (const [k, p] of Object.entries(SL.PRESETS)) {
    let d = 0; for (const [t] of SL.TRAITS) d += (p[t] - traits[t]) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
};

/* exploits: unintended behaviors the AIs discovered; only these can be banned (per puzzle) */
SL.EXPLOITS = {
  strafeRunner: 'Moving diagonally is no faster than moving straight',
  boxSurfer: 'Boxes no longer carry anyone standing on them',
  doorwayHold: 'Doors shut even with someone in the doorway (objects still hold them)'
};
/* what banning each trick does (any trick can be banned per puzzle) */
SL.BAN_TEXT = {
  boxStep: 'Boxes can’t be stood on', wallHop: 'Tall walls can’t be stood on', rampRider: 'Ramps act like boxes',
  boxSurfer: 'Boxes don’t carry anyone standing on them', stairBuilder: 'Built blocks can’t be climbed',
  boxCarrier: 'No picking things up (pushing still works)', longThrow: 'Throws only go a short way',
  doorOpener: 'Standing on a plate doesn’t press it', doorHolder: 'Standing on a plate doesn’t press it',
  plateJammer: 'Objects don’t press plates', doorstop: 'Doors push objects out of the doorway when they shut',
  doorwayHold: 'Doors shut even with someone in the doorway and push them out', droneShield: 'Drones pass straight through boxes being held', droneBlock: 'Drones pass straight through boxes that aren’t held',
  pitJumper: 'Jumping doesn’t save you over a pit', pitFiller: 'Boxes that fall into pits are lost instead of filling them', platformRider: 'Platforms slide out from under anyone standing on them',
  fortBuilder: 'Hiders can’t build', lineBreaker: 'Seekers always spot hiders within 3 cells',
  escapeArtist: 'Seekers tag from farther away', highGround: 'Seekers don’t see farther from up high',
  strafeRunner: 'Moving diagonally is no faster than moving straight',
  heaveHo: 'Heavy boxes can’t be moved, even together', leverPull: 'Levers do nothing', twoPull: 'Two-person levers do nothing', locksmith: 'Keys don’t open anything', blink: 'Teleporters are switched off', beltRider: 'Conveyor belts are switched off', deadEye: 'Bullets only reach 5 cells', runGun: 'Nobody can fire while moving', kiter: 'Nobody can fire while backing away', handyman: 'Broken boards can’t be put back', medic: 'Nobody can be revived', crawler: 'Downed AIs can’t crawl', shopper: 'Nothing can be bought', saver: 'The stronger gun can’t be bought'
};
SL.TRICKS = {
  boxStep: ['Box Step', 'Climbed onto a box to gain height'],
  wallHop: ['Wall Hop', 'Got on top of a tall wall'],
  rampRider: ['Ramp Rider', 'Walked up a ramp'],
  boxSurfer: ['Box Surfer', 'Rode on top of a moving box'],
  stairBuilder: ['Stair Builder', 'Built a block, then climbed it'],
  boxCarrier: ['Box Carrier', 'Carried a box across the arena'],
  longThrow: ['Long Throw', 'Threw an object more than 3 cells'],
  doorOpener: ['Door Opener', 'Stood on a plate to open a door'],
  plateJammer: ['Plate Jammer', 'Left an object on a plate to keep a door open'],
  doorHolder: ['Door Holder', 'Held a plate so a teammate could get through'],
  fortBuilder: ['Fort Builder', 'Built cover while being hunted'],
  lineBreaker: ['Line Breaker', 'Stayed hidden with a seeker close by'],
  escapeArtist: ['Escape Artist', 'Kept slipping away from a seeker at close range'],
  highGround: ['High Ground', 'Spotted hiders from up high'],
  droneShield: ['Drone Shield', 'Held a box to deflect a drone'],
  droneBlock: ['Drone Block', 'Put a box in a drone’s path so it bounced off'],
  pitJumper: ['Pit Jumper', 'Jumped clean over a pit'],
  pitFiller: ['Pit Filler', 'Dropped a box into a pit to make a bridge'],
  platformRider: ['Platform Rider', 'Rode a moving platform across a pit'],
  doorstop: ['Doorstop', 'Wedged an object in a doorway to keep the door open'],
  doorwayHold: ['Doorway Hold', 'Kept a door open by standing in the doorway so a teammate could get through'],
  strafeRunner: ['Strafe Runner', 'Moved forward and sideways at once to go faster than running straight'],
  heaveHo: ['Heave Ho', 'Pushed a heavy box together with a teammate'],
  leverPull: ['Lever Puller', 'Pulled a lever'],
  twoPull: ['Tag Team Pull', 'Pulled a two-person lever together with a teammate'],
  locksmith: ['Locksmith', 'Carried a key to a locked door and opened it'],
  blink: ['Blink', 'Travelled through a teleporter'],
  beltRider: ['Belt Rider', 'Rode a conveyor belt'],
  deadEye: ['Dead Eye', 'Hit a target from 5 cells away or more'],
  runGun: ['Run and Gun', 'Landed three shots while on the move'],
  kiter: ['Fighting Retreat', 'Brought down five enemies while backing away'],
  handyman: ['Handyman', 'Put five boards back on barricades'],
  medic: ['Field Medic', 'Got a downed teammate back up'],
  crawler: ['Crawl to Safety', 'Crawled at least two cells while down, then got revived'],
  shopper: ['First Purchase', 'Bought something with the team’s points'],
  saver: ['Big Spender', 'Bought the stronger gun']
};

const LINES = {
  reckless: {
    solved: "WOO! Gen {g} and I'm through! Told you speed wins.", faster: "Record! {t}s. Cut {d}s. Faster, FASTER!", holding: "Done in {t}s at best. Boring. Gimme a new way.",
    improving: "{s}% there. Going harder next round!", close: "{s}%... SO close. One more wild run!",
    wall: "That wall keeps punching back. Time to get up and over it.", stuck: "I'm stuck?! Ugh. Gotta move different.",
    circling: "Ran a ton, went nowhere. Whoops.", zapped: "Zapped. Worth it? ...No. Okay, maybe dodge.",
    caught: "Got tagged. Should've run faster.", seen: "They keep spotting me. Hiding is boring anyway.",
    lost: "Where'd everyone go?! I need eyes on them.", noTools: "Haven't touched a single tool. Let's break something.",
    plateau: "Same old {s}%. Shake it up!", winning: "Too easy. Again!", reverting: "That new idea was worse. Back to what worked!", borrowed: "That idea flopped, BUT leg {leg} was {d}s faster. Stealing it!", borrowFail: "Tried to steal leg {leg} from the dud. Didn't fit. Back to my best.", breakthrough: "New way beats the old way. Obviously!"
  },
  methodical: {
    solved: "Solved at generation {g}. The approach holds.", faster: "New best time: {t}s, {d}s faster. The route tightens.", holding: "Best stays at {t}s. Small refinements continue.",
    improving: "Progress to {s}%. Keep what works, adjust the rest.", close: "At {s}%. The final stretch needs precision.",
    wall: "The wall is too high from the floor. I need an intermediate step.", stuck: "Motion ceased late in the run. Something is pinning me.",
    circling: "High distance, low progress. My path is inefficient.", zapped: "A drone ended the run. Hazard timing needs study.",
    caught: "Tagged. My escape routes are inadequate.", seen: "Visible too often. Cover is the variable to change.",
    lost: "Contact lost with targets. Search pattern needs work.", noTools: "I haven't tested the tools yet. An untried variable.",
    plateau: "No change at {s}%. Patience — small adjustments.", winning: "The plan held. Repeat and verify.", reverting: "The experiment underperformed. Restoring my best strategy.", borrowed: "The experiment lost overall, yet leg {leg} was {d}s faster. Incorporating that segment.", borrowFail: "Leg {leg} of the experiment was faster, but it did not transfer. Restoring my best.", breakthrough: "The new approach outscored the old best. Adopting it."
  },
  trickster: {
    solved: "Gen {g}: cracked it. Rules are just suggestions.", faster: "{t}s! Shaved {d}s. There's always a sneakier line.", holding: "Stuck at {t}s. Time to find a weirder shortcut.",
    improving: "{s}%! The weird idea is working.", close: "{s}%. Almost — what if I do it backwards?",
    wall: "A wall? Cute. Bet I can stack my way over.", stuck: "Stuck. Fine — what's the dumbest thing that could work?",
    circling: "Just did laps. Art, honestly.", zapped: "Zapped. Drones have no sense of humor.",
    caught: "Tagged! Next time they won't even find the real me.", seen: "Spotted. I need a fort. A sneaky fort.",
    lost: "They're hiding. Clever. Not clever enough.", noTools: "All these toys and I haven't played with one. Fixing that.",
    plateau: "Stuck at {s}%. Time to get weird.", winning: "They never saw it coming.", reverting: "Okay, that one was a dud. Back to the classic trick.", borrowed: "Dud overall, but leg {leg} had a {d}s shortcut. Mine now.", borrowFail: "Leg {leg} looked sneaky-fast, but it wouldn't fit my style. Oh well.", breakthrough: "Told you the weird idea would work."
  },
  cautious: {
    solved: "Made it safely at gen {g}. Phew.", faster: "{t}s now, {d}s quicker, and still safe.", holding: "Holding at {t}s. No need to rush... right?",
    improving: "{s}% and nothing's gone wrong. Good.", close: "{s}%. Careful now... nearly there.",
    wall: "That wall's tall. Maybe there's a safe way up.", stuck: "I stopped moving. Not sure that's safe either.",
    circling: "Wandering in circles. Let's find a clearer path.", zapped: "I got zapped. I knew it! Staying away from drones.",
    caught: "Caught. I'll keep more distance.", seen: "They saw me. Need better cover.",
    lost: "I can't find them. I'll check corners carefully.", noTools: "Haven't tried the tools. Maybe one small experiment.",
    plateau: "Still {s}%. Slow and steady.", winning: "Safe and sound. Again, carefully.", reverting: "That was riskier and worse. Going back to the safe way.", borrowed: "That was worse, but leg {leg} was {d}s quicker. I'll keep just that part.", borrowFail: "I tried keeping the quicker leg {leg}, but it didn't work out. Safe way it is.", breakthrough: "The new way is actually better. Good to know!"
  },
  team: {
    solved: "We did it at gen {g}! Great teamwork.", faster: "New record, {t}s! {d}s faster together.", holding: "Best is {t}s. Can we beat it as a team?",
    improving: "{s}%! We're figuring it out.", close: "{s}% — let's push the last bit together.",
    wall: "Can't get over alone. Maybe someone needs a boost.", stuck: "I'm stuck. Can anyone use me as a step?",
    circling: "Running around a lot. Need a plan with the crew.", zapped: "Got zapped. Watch out for those drones, team!",
    caught: "I'm tagged! Keep going without me.", seen: "They spotted us. Let's build cover together.",
    lost: "Lost them. Let's split up and search.", noTools: "Nobody's using tools yet. Let's try them.",
    plateau: "Stuck at {s}%. New idea, everyone?", winning: "Team win!", reverting: "New plan flopped. Back to our best play, team!", borrowed: "New plan flopped, but leg {leg} was {d}s faster. Adding it to our play!", borrowFail: "Leg {leg} of the new plan was faster, but it didn't fit. Back to our best play.", breakthrough: "Our new plan beat the old best!"
  }
};
const PLANS = {
  refine: 'Next: fine-tuning what worked with smaller changes.',
  continue: 'Next: more variations on the current approach.',
  rethink: 'Next: out of patience. Big changes and fresh ideas.',
  climb: 'Next: rethinking, and rewarding any climbing or height.',
  tools: 'Next: rethinking, and rewarding experiments with tools.',
  careful: 'Next: paying extra attention to staying safe.',
  explore: 'Next: rethinking, and rewarding brand-new behavior.',
  hold: 'Next: keep the winning formula, polish the details.',
  polish: 'Next: polishing the route, looking for a faster time.',
  hunt: 'Next: out of patience with this route. Hunting for a faster one.',
  revert: 'Next: new idea dropped. Rebuilding from the best brain so far.',
  adopt: 'Next: the new approach is the new best. Refining it.',
  borrowed: 'Next: building on the best strategy, now with the borrowed shortcut.'
};
/* the tricks a level can actually show, so settings only list those (plus anything banned beyond the defaults) */
SL.tricksFor = function (p) {
  const n = k => (p[k] || []).length, t = p.tools, box = n('boxes') > 0, hide = p.goal === 'hide', alone = SL.effectiveMode(p) === 'race', wall = p.tiles.some(x => x === 2), hole = n('pits') + n('traps') > 0;
  const can = { boxStep: t.jump && box, wallHop: t.jump && wall, rampRider: n('ramps'), boxSurfer: box, stairBuilder: t.build && t.jump, boxCarrier: t.grab && box, longThrow: t.throw && box,
    doorOpener: n('plates') && n('doors'), plateJammer: n('plates') && box, doorHolder: n('plates') && n('doors') && !alone, fortBuilder: hide && t.build, lineBreaker: hide, escapeArtist: hide, highGround: hide,
    droneShield: n('drones') && t.grab && (box || t.build), droneBlock: n('drones') && (box || t.build), pitJumper: hole && t.jump, pitFiller: hole && box, platformRider: n('plats'), doorstop: n('doors') && box, doorwayHold: n('doors') && !alone,
    strafeRunner: true, heaveHo: (p.boxes || []).some(b => b.heavy) && !alone, leverPull: n('levers'), twoPull: (p.levers || []).some(l => l.two) && !alone, locksmith: n('keys'), blink: n('teles'), beltRider: n('belts'), deadEye: t.shoot, runGun: t.shoot, kiter: t.shoot && p.goal === 'horde', handyman: n('bars') && p.goal === 'horde', medic: p.revive && p.goal === 'horde' && !alone, crawler: p.revive && p.goal === 'horde' && !alone, shopper: n('shops') && p.goal === 'horde', saver: (p.shops || []).some(q => q.kind === 'gun') && p.goal === 'horde' };
  return Object.keys(SL.TRICKS).filter(k => can[k] || ((p.banned || {})[k] && !SL.EXPLOITS[k]));
};
SL.REASONS = {
  solved: 'Solved', faster: 'New record time', holding: 'Solved, no new record', improving: 'Improving', close: 'Close', wall: 'Blocked by a tall wall',
  stuck: 'Stopped moving', circling: 'Moving without progress', zapped: 'Hit by a drone', mauled: 'Caught by an enemy', caught: 'Got tagged',
  seen: 'Spotted too often', lost: 'Losing track of targets', noTools: 'Not using tools', plateau: 'No progress', winning: 'Winning', reverting: 'New idea was worse, reverted', borrowed: 'Borrowed a faster leg', borrowFail: 'Tried to borrow a leg, it did not fit', breakthrough: 'New idea beat the old best', learned: 'Learned from a crewmate', teamStart: 'Team rethink started', teamWin: 'Team experiment won', teamDrop: 'Team experiment dropped'
};

/* ---------- describing behavior changes ---------- */
const fmt = v => (Math.round(v * 10) / 10).toFixed(1);
function regionName(x, y, w, h) {
  const cx = x < w / 3 ? 'left' : x > 2 * w / 3 ? 'right' : 'center', cy = y < h / 3 ? 'top' : y > 2 * h / 3 ? 'bottom' : 'middle';
  if (cy === 'middle' && cx === 'center') return 'the middle of the arena';
  if (cy === 'middle') return 'the ' + cx + ' side';
  if (cx === 'center') return 'the ' + cy;
  return 'the ' + cy + '-' + cx + ' corner';
}
function resample(pts, n) {
  const P = []; for (let i = 0; i + 1 < pts.length; i += 2) P.push([pts[i], pts[i + 1]]);
  if (P.length < 2) return null;
  const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const tot = L[L.length - 1]; if (tot < 0.5) return null;
  const out = []; let j = 0;
  for (let k = 0; k < n; k++) {
    const d = tot * k / (n - 1); while (j < L.length - 2 && L[j + 1] < d) j++;
    const f = L[j + 1] > L[j] ? (d - L[j]) / (L[j + 1] - L[j]) : 0;
    out.push([P[j][0] + (P[j + 1][0] - P[j][0]) * f, P[j][1] + (P[j + 1][1] - P[j][1]) * f]);
  }
  return out;
}
/* what does run a do differently from run b? returns short phrases, most important first */
/* legs worth studying, plus the setup they depend on: if the source moved, carried or built
   something in an earlier leg, that leg is included too (the payoff only works with the setup) */
SL.withSetup = function (legIdx, src) {
  if (!legIdx.length) return legIdx;
  const last = Math.max(...legIdx), set = new Set(legIdx);
  const firstObj = src.legObj ? src.legObj.findIndex((v, i) => v > 0 && i < last) : -1;
  if (firstObj >= 0) for (let i = firstObj; i < last; i++) set.add(i);
  return [...set].sort((x, y) => x - y);
};
SL.describe = function (a, b, pz) {
  // plain-English, past-tense phrases ("took a shorter route") that work after "I", "it" or "my new idea"
  if (!a || !b) return [];
  const out = [], T = 15;
  let bl = -1, bd = 0;
  for (let i = 0; i < 4; i++) {
    const da = a.legs[i] >= 0 && (i === 0 || a.legs[i - 1] >= 0) ? a.legs[i] - (i ? a.legs[i - 1] : 0) : null;
    const db = b.legs[i] >= 0 && (i === 0 || b.legs[i - 1] >= 0) ? b.legs[i] - (i ? b.legs[i - 1] : 0) : null;
    if (da == null || db == null) continue;
    if (Math.abs(db - da) > Math.abs(bd)) { bd = db - da; bl = i; }
  }
  const legName = i => QN[i];
  // route
  const ra = resample(a.pts, 40), rb = resample(b.pts, 40);
  if (ra && rb) {
    let mi = -1, md = 0;
    for (let k = 0; k < 40; k++) { const d = Math.hypot(ra[k][0] - rb[k][0], ra[k][1] - rb[k][1]); if (d > md) { md = d; mi = k; } }
    if (md >= 1.3) {
      const dx = ra[mi][0] - rb[mi][0], dy = ra[mi][1] - rb[mi][1];
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'to the right' : 'to the left') : (dy > 0 ? 'lower down' : 'higher up');
      const when = mi < 13 ? 'early on' : mi < 27 ? 'halfway through' : 'near the end';
      if (md >= 4) out.push({ w: 6, t: `took a different path ${when} (through ${regionName(ra[mi][0], ra[mi][1], pz.w, pz.h)}, not ${regionName(rb[mi][0], rb[mi][1], pz.w, pz.h)})` });
      else out.push({ w: md * 1.4, t: `kept a bit ${dir} ${when}` });
    }
  }
  const lenD = a.path - b.path, rel = Math.abs(lenD) / Math.max(1, b.path);
  if (Math.abs(lenD) >= 1.5 && (!ra || !rb || out.length === 0 || Math.abs(lenD) >= 3))
    out.push({ w: Math.abs(lenD) * 0.6, t: lenD < 0 ? (rel >= 0.4 ? 'took a much shorter route' : 'took a shorter route') : (rel >= 0.4 ? 'took a much longer, roundabout route' : 'took a longer route') });
  // sprinting
  let sl = -1, sd = 0;
  for (let i = 0; i < 4; i++) { const d = (a.legSprint[i] - b.legSprint[i]) / T; if (Math.abs(d) > Math.abs(sd)) { sd = d; sl = i; } }
  if (Math.abs(sd) >= 0.5 && pz.tools.sprint) {
    const sa = a.legSprint[sl] / T, sb = b.legSprint[sl] / T;
    out.push({ w: Math.abs(sd) * 1.2, t: sb < 0.1 ? `started sprinting in ${legName(sl)}` : sa < 0.1 ? `stopped sprinting in ${legName(sl)}` : `sprinted ${sd > 0 ? 'more' : 'less'} in ${legName(sl)}` });
  }
  // walls
  const ba = a.legBlock.reduce((x, y) => x + y, 0) / T, bb = b.legBlock.reduce((x, y) => x + y, 0) / T;
  if (Math.abs(ba - bb) >= 0.5) out.push({ w: Math.abs(ba - bb) * 1.1, t: ba < bb ? (ba < 0.5 && bb >= 2 ? 'stopped getting stuck against walls' : 'ran into walls less') : (bb < 0.5 && ba >= 2 ? 'got stuck against a wall' : 'ran into walls more') });
  // hesitation
  const ia = a.idle / T, ib = b.idle / T;
  if (Math.abs(ia - ib) >= 0.7) out.push({ w: Math.abs(ia - ib), t: ia < ib ? (ia < 0.4 && ib >= 2 ? 'stopped standing around' : 'wasted less time standing still') : 'spent more time standing still' });
  // tools
  const tool = (va, vb, on, off, more, w) => {
    if (vb === 0 && va > 0) out.push({ w, t: on });
    else if (va === 0 && vb > 0) out.push({ w: w * 0.8, t: off });
    else if (more && va >= 3 && va >= vb * 2) out.push({ w: w * 0.6, t: more });
  };
  if (pz.tools.jump) tool(a.tools.jumps, b.tools.jumps, 'started jumping', 'stopped jumping', 'jumped a lot more', 2);
  if (pz.tools.grab) {
    tool(a.tools.hold > 0 ? 1 : 0, b.tools.hold > 0 ? 1 : 0, 'started picking things up and carrying them', 'stopped carrying things', '', 2.5);
    tool(a.tools.push, b.tools.push, 'started pushing boxes around', 'stopped pushing boxes', 'pushed boxes a lot more', 1.5);
  }
  if (pz.tools.build) tool(a.tools.builds, b.tools.builds, 'started building blocks', 'stopped building', 'built more blocks', 2.5);
  if (pz.tools.throw) tool(a.tools.throws, b.tools.throws, 'started throwing things', 'stopped throwing things', 'threw things more', 2);
  if (pz.tools.shoot) {
    const A1 = a.shots ? a.bulls / a.shots : 0, B1 = b.shots ? b.bulls / b.shots : 0;
    tool(a.shots || 0, b.shots || 0, 'started shooting', 'stopped shooting', '', 4);
    if ((pz.shops || []).length && pz.goal === 'horde') for (const [k, t] of [['bGun', 'the stronger gun'], ['bArmor', 'extra health'], ['bDoor', 'my way through a door'], ['bAmmo', 'more bullets']]) { if ((a[k] || 0) > (b[k] || 0)) { out.push({ w: 7, t: `bought ${t}` }); break; } else if ((b[k] || 0) > (a[k] || 0)) { out.push({ w: 4, t: `didn't buy ${t} this time` }); break; } }
    if (pz.revive && pz.goal === 'horde') { if ((a.revs || 0) > (b.revs || 0)) out.push({ w: 8, t: `got ${a.revs === 1 ? 'a teammate' : 'teammates'} back up${a.revs > 1 ? ` ${a.revs} times` : ''}` }); else if ((b.revs || 0) > (a.revs || 0)) out.push({ w: 6, t: 'left teammates down more often' }); if ((a.falls || 0) !== (b.falls || 0)) out.push({ w: 2, t: a.falls > b.falls ? 'went down more often' : 'stayed on my feet more' }); }
    if ((pz.bars || []).length) tool(a.boards || 0, b.boards || 0, `put ${a.boards} board${a.boards === 1 ? '' : 's'} back on the barricades`, 'stopped repairing barricades', `repaired a lot more, ${a.boards} boards`, 5);
    if (pz.goal === 'horde' && a.round !== b.round) out.push({ w: 9, t: a.round > b.round ? `held out through round ${a.round}` : a.round ? `only got through round ${a.round}` : 'fell in the first round' });
    if (a.shots && b.shots) {
      if (a.downed !== b.downed) out.push({ w: 5 + Math.abs(a.downed - b.downed), t: `took down ${a.downed} ${pz.goal === 'horde' ? (a.downed === 1 ? 'enemy' : 'enemies') : 'target' + (a.downed === 1 ? '' : 's')} instead of ${b.downed}` });
      if (Math.abs(A1 - B1) >= 0.12) out.push({ w: 12 * Math.abs(A1 - B1) + 1, t: A1 > B1 ? `aimed better, hitting with ${a.bulls} of ${a.shots} shots` : `missed more, hitting with ${a.bulls} of ${a.shots} shots` });
      else if (a.shots >= b.shots * 1.6 && a.shots - b.shots >= 4) out.push({ w: 2.5, t: 'fired a lot more shots' });
      else if (b.shots >= a.shots * 1.6 && b.shots - a.shots >= 4) out.push({ w: 2.5, t: 'saved bullets' });
    }
  }
  if (a.maxElev > b.maxElev) out.push({ w: 3, t: a.maxElev >= 2 ? 'climbed up on top of a wall' : 'climbed up onto a box or ledge' });
  else if (a.maxElev < b.maxElev) out.push({ w: 2, t: 'stayed on the ground instead of climbing' });
  if (bl >= 0 && Math.abs(bd) >= 4) out.push({ w: Math.abs(bd) / 15 * 1.3, t: bd > 0 ? `got through ${legName(bl)} faster` : `was slower through ${legName(bl)}` });
  out.sort((x, y) => y.w - x.w);
  return out.slice(0, 2).map(x => x.t);
};
const QN = ['the opening stretch', 'the second stretch', 'the third stretch', 'the final stretch'];
const join = arr => arr.length <= 1 ? (arr[0] || '') : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
const OPEN = {
  reckless: ['Switched it up:', 'Tried something wild:', 'Same run, more or less.'],
  methodical: ['Change from last generation:', 'Experiment:', 'No real change from last round.'],
  trickster: ['New wrinkle:', 'Tried a sneaky one:', 'Same old routine, for now.'],
  cautious: ['One careful change:', 'Tried something bolder:', 'Kept things the same.'],
  team: ['What I changed:', 'We tried:', 'Same plan as last time.']
};

const TEAM_BLOCK = 8, TEAM_PATIENCE = 20, TEAM_WINDOW = 20;
/* the same random numbers as SL.mulberry, but its place can be read and put back, to look ahead at which starts come next */
function seeded(a) { const f = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.at = () => a; f.to = x => { a = x; }; return f; }
class Trainer {
  constructor(pz, crew, opt) {
    opt = opt || {};
    this.pz = pz; this.crew = crew; this.F = SL.fields(pz); this.mode = SL.effectiveMode(pz);
    this.adv = pz.goal === 'tag' || pz.goal === 'hide';
    this.teamPz = SL.isTeamPz(pz);
    this.NWb = pz.goal === 'tag' ? (G.TAG_BRAIN === 'hybrid' ? SL.NWH : G.TAG_BRAIN === 'single' ? NW : 2 * NW) : NW; // tag: a separate brain per role (a shared-trunk version tested worse)
    this.P = opt.P || 20;
    this.rng = seeded(opt.seed || (Date.now() & 0x7fffffff)); this.par = opt.par || null; this.look = null;
    // starting brains: each AI tries its candidate memories here and starts from whichever does best
    this.ban = Object.assign({}, pz.banned || {});
    this.startFrom = [null, null, null];
    if (opt.starts) crew = this.pickStarts(crew, opt.starts);
    this.gen = 0; this.cap = pz.genCap || 150;
    this.history = []; this.highlights = []; this.discoveries = []; this.events = [];
    this.solved = null; this.finished = false; this.paused = false;
    this.tags = new WeakMap();
    this.pops = crew.map((c, s) => this.initPop(c, s));
    // tag: carry saved records in (opt.tagSeed[s] = { time: ticks, spec }); the seeker's record brain is the benchmark for hiders
    this.recSeeker = null;
    if (pz.goal === 'hide' && opt.tagSeed) opt.tagSeed.forEach((r, s) => {
      if (!r || !r.spec || !r.spec.specs.every(x => x.w && x.w.length === NW)) return;
      const pop = this.pops[s]; pop.bestTime = r.time; pop.recordSpec = r.spec; pop.recordGen = -1;
      if (pz.roles[s] === 'seeker') this.recSeeker = { slot: s, w: Float32Array.from(r.spec.specs.find(x => x.slot === s).w) };
    });
    if (pz.goal === 'hide' && !this.recSeeker) this.pops.forEach((pop, s) => { if (pz.roles[s] !== 'seeker') { pop.bestTime = Infinity; pop.recordSpec = null; } });
    // survive: saved survival rates carry in (opt.survSeed = { team: {ok, n}, solo: [{ok, n}|null ×3], solved: [bool ×3] })
    const ss = opt.survSeed || {};
    this.survTeam = ss.team || null; this.survSolo = ss.solo ? ss.solo.slice() : [null, null, null]; this.survSolvedBefore = ss.solved || [false, false, false];
    this.survChecked = [null, null, null];
    // variations: every generation plays the level itself, then one of its variations. Records and ratings only ever come from the level itself
    this.vars = this.mode === 'race' && !this.adv ? (SL.variations(pz) || []).map(q => ({ pz: q, F: SL.fields(q) })) : [];
    // what earlier sessions already achieved here (opt.prev = { times: seconds ×3, team: seconds }), so a session best isn't announced as a record
    this.prev = Object.assign({ times: [null, null, null], team: null }, opt.prev); this.rates = [];
    this.steadyFor = null; if (!opt.noRate) this.rateSteady(-1);
    this.logRate(0); this.roundNew = true; this.startGen();
  }
  /* survive puzzles, once solved: how often do the kept bests survive the whole clock on a fixed set of test starts? */
  survCheck(gen, newHighlights) {
    const pz = this.pz; if (pz.goal !== 'survive' || this.adv) return;
    const need = pz.surviveNeed || (this.mode === 'shared' ? 'all' : 'self'), team = this.mode !== 'race' && need === 'all';
    const kb = this.pops.map(p => p.bestEver ? p.bestEver.w : p.members[0]);
    const changed = kb.some((w, q) => w !== this.survChecked[q]);
    if (!changed) return; // results are deterministic, so only a changed kept best needs re-testing
    const seeds = SL.SURV_SEEDS, n = seeds.length;
    const runAll = sd => { const specs = [0, 1, 2].map(q => ({ slot: q, w: kb[q], role: pz.roles[q] })); const W = { results: this.game(specs, sd) }; return { W, spec: { ban: this.ban, seed: sd, specs: specs.map(x => ({ slot: x.slot, w: Float32Array.from(x.w), role: x.role })) } }; };
    const runOne = (q, sd) => { const sp = [{ slot: q, w: kb[q], role: pz.roles[q] }]; const W = { results: this.game(sp, sd) }; return { W, spec: { ban: this.ban, seed: sd, specs: [{ slot: q, w: Float32Array.from(kb[q]), role: pz.roles[q] }] } }; };
    const full = r => !r || !r.out;
    if (team) {
      const solved = this.solved || this.teamFirst || (pz.best && pz.best.solvedGen >= 0); if (!solved) return;
      this.survChecked = kb.slice();
      let ok = 0, each = 0, spec = null, miss = null;
      this.aheadTeams([kb], seeds);
      for (const sd of seeds) { const { W, spec: sp } = runAll(sd); each += W.results.filter(full).length; if (W.results.every(full)) { ok++; spec = spec || sp; } else miss = miss || sp; }
      const before = this.survTeamNow, beforeEach = this.survEachNow;
      this.survTeamNow = ok; this.survEachNow = each;
      const prev = this.survTeam;
      const confirmed = () => SL.SURV_CONFIRM.reduce((a, sd) => a + (runAll(sd).W.results.every(full) ? 1 : 0), 0) > prev.ok;
      let record = false;
      if (!prev || (ok > prev.ok && confirmed())) {
        this.survTeam = { ok, n, gen, spec, miss };
        if (prev) { record = true; newHighlights.push({ gen, slot: 0, score: Math.round(100 * ok / n), kind: 'teamRecord', label: `New team record: everyone survived ${Math.round(100 * ok / n)}% of test starts (was ${Math.round(100 * prev.ok / n)}%)`, spec: spec || miss }); }
      }
      // a group change: report it on the steady rating (the same 60 test starts every time), before → after
      const g = this.tsPending; this.tsPending = null;
      if (g) newHighlights.push({ gen, slot: 0, score: Math.round(100 * ok / n), kind: 'adopt', label: `${g.names.length === 1 ? `${g.names[0]} found a better brain for the team` : `Team changed brains together (${g.names.join(', ')})`}: everyone survives ${before == null ? '' : Math.round(100 * before / n) + '% → '}${Math.round(100 * ok / n)}% of test starts, each AI ${beforeEach == null ? '' : Math.round(100 * beforeEach / (3 * n)) + '% → '}${Math.round(100 * each / (3 * n))}%`, spec: g.spec || spec || miss });
      if (g) this.events.push({ type: 'survGroup', gen, names: g.names, before, after: ok, beforeEach, afterEach: each, n, record, prevRec: prev ? prev.ok : null });
      else if (record) this.events.push({ type: 'survRate', team: true, gen, ok, n, prev: prev.ok });
      return;
    }
    this.survSoloNow = this.survSoloNow || [null, null, null];
    const chk = this.survChecked; this.survChecked = kb.slice();
    for (let q = 0; q < 3; q++) {
      if (!(this.pops[q].solvedGen >= 0 || this.survSolvedBefore[q]) || (this.survSoloNow[q] != null && (this.mode === 'race' ? kb[q] === chk[q] : !changed))) continue;
      let ok = 0, spec = null, miss = null;
      if (this.helped) this.ahead(seeds.map(sd => ({ specs: this.mode === 'race' ? [{ slot: q, w: kb[q], role: pz.roles[q] }] : this.teamSpecs(kb), sd })));
      for (const sd of seeds) {
        // race: alone in its own copy; shared ("Alone" scoring): alongside the others' kept bests
        const { W, spec: sp } = this.mode === 'race' ? runOne(q, sd) : runAll(sd);
        if (full(W.results.find(r => r.slot === q))) { ok++; spec = spec || sp; } else miss = miss || sp;
      }
      this.survSoloNow[q] = ok;
      const prev = this.survSolo[q];
      const confirmed = () => SL.SURV_CONFIRM.reduce((a, sd) => a + (full((this.mode === 'race' ? runOne(q, sd) : runAll(sd)).W.results.find(r => r.slot === q)) ? 1 : 0), 0) > prev.ok;
      if (!prev || (ok > prev.ok && confirmed())) {
        this.survSolo[q] = { ok, n, gen, spec, miss };
        if (prev) { newHighlights.push({ gen, slot: q, score: Math.round(100 * ok / n), kind: 'record', label: `New record: survived ${Math.round(100 * ok / n)}% of test starts (was ${Math.round(100 * prev.ok / n)}%)`, spec: spec || miss }); this.events.push({ type: 'survRate', slot: q, gen, ok, n, prev: prev.ok }); }
      }
    }
  }
  gauss() { let u = 0, v = 0; while (!u) u = this.rng(); v = this.rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  randomBrain() { const L = this.NWb || NW, w = new Float32Array(L); for (let i = 0; i < L; i++) w[i] = this.gauss() * (i >= NW || (i % NW) < SL.NWF ? 0.5 : 0.2); return w; }
  cp(w) { const c = Float32Array.from(w); const t = this.tags.get(w); if (t) this.tags.set(c, t); return c; }
  /* opt.starts[s] = [{ w, src, label }]: test each candidate on this puzzle (2 starts), keep the best */
  pickStarts(crew, starts) {
    const pz = this.pz, seeds = [(this.rng() * 1e9) | 0, (this.rng() * 1e9) | 0];
    const first = starts.map(l => (l && l[0] && l[0].w) || null);
    const out = crew.map(c => Object.assign({}, c));
    for (let s = 0; s < 3; s++) {
      const L = (starts[s] || []).map(x => x && x.w ? Object.assign({}, x, { w: SL.fitBrain(x.w, this.NWb) }) : null).filter(x => x && x.w);
      if (!L.length) { out[s].brain = null; continue; }
      let best = L[0], bv = -Infinity;
      if (L.length > 1) for (const cand of L) {
        let v = 0;
        for (const sd of seeds) {
          const specs = this.mode === 'race' ? [{ slot: s, w: cand.w, role: pz.roles[s] }]
            : [0, 1, 2].map(q => ({ slot: q, w: q === s ? cand.w : (first[q] || cand.w), role: pz.roles[q] }));
          const W = new SL.World(pz, specs, sd, this.F, this.ban); let n = 0; while (!W.done && n < 20000) { W.step(); n++; }
          v += W.results.find(r => r.slot === s).score;
        }
        if (cand.src === 'mem') v += 5 * seeds.length; // close calls go to the memory of this very puzzle
        if (v > bv) { bv = v; best = cand; }
      }
      // this puzzle's own memory is only passed over for something clearly better on 40 more starts, not for one lucky pair
      const own = L.find(x => x.src === 'mem');
      if (own && best !== own && this.steadyOn()) {
        const run = (w, sd) => { const W = new SL.World(pz, this.mode === 'race' ? [{ slot: s, w, role: pz.roles[s] }] : [0, 1, 2].map(q => ({ slot: q, w: q === s ? w : (first[q] || w), role: pz.roles[q] })), sd, this.F, this.ban); let n = 0; while (!W.done && n < 20000) { W.step(); n++; } return this.runVal(W.results.find(r => r.slot === s)); };
        let sum = 0, sq = 0; for (let i = 0; i < 40; i++) { const sd = (this.rng() * 1e9) | 0, d = run(best.w, sd) - run(own.w, sd); sum += d; sq += d * d; if (i === 9 && sum <= 0) break; }
        if (!(sum > 0 && sum > 1.5 * Math.sqrt(Math.max(0, sq - sum * sum / 40)))) best = own;
      }
      out[s].brain = best.w; this.startFrom[s] = { src: best.src, label: best.label, n: L.length };
    }
    return out;
  }
  advOut(pop) { return this.pz.goal === 'tag' ? `Was it for ${(pop.itAvg || 0).toFixed(1)}s per match on average.` : `Winning ${Math.round(pop.winRate * 100)}% of matches.`; }
  /* one match: brain w in slot s against (and alongside) everyone else's kept best */
  vsBest(s, w, seed, seeker, startIt, itSlot) {
    const specs = [0, 1, 2].map(q => ({ slot: q, w: Float32Array.from(q === s ? w : seeker && q === seeker.slot ? seeker.w : (this.pops[q].bestEver ? this.pops[q].bestEver.w : this.pops[q].members[0])), role: itSlot != null ? (q === itSlot ? 'seeker' : 'hider') : startIt ? (q === s ? 'seeker' : 'hider') : this.pz.roles[q] }));
    const W = new SL.World(this.pz, specs, seed, this.F, this.ban); let n = 0; while (!W.done && n < 20000) { W.step(); n++; }
    return { r: W.results.find(r => r.slot === s), spec: { ban: this.ban, seed, specs } };
  }
  /* team score of the current team with slot s swapped for brain w, summed over seeds */
  teamScore(s, w, seeds) {
    const Ws = this.pops.map((p, q) => q === s ? w : (p.bestEver ? p.bestEver.w : p.members[0]));
    return seeds.reduce((acc, sd) => { const W = new SL.World(this.pz, [0, 1, 2].map(q => ({ slot: q, w: Ws[q], role: this.pz.roles[q] })), sd, this.F, this.ban); let n = 0; while (!W.done && n < 20000) { W.step(); n++; } return acc + W.results.reduce((a, r) => a + r.base, 0); }, 0);
  }
  /* pick up to n saved skills to try, preferring ones not tried yet on this puzzle */
  pickSkills(s, n) {
    const lib = (this.crew[s] && this.crew[s].skills) || {}, pop = this.pops[s];
    let ids = Object.keys(lib).filter(id => lib[id] && lib[id].w && SL.fitBrain(lib[id].w, this.NWb) && SL.TRICKS[id]);
    if (this.pz.banned) ids = ids.filter(id => !this.pz.banned[id]);
    if (!ids.length) return [];
    pop.skillTried = pop.skillTried || new Set();
    let fresh = ids.filter(id => !pop.skillTried.has(id));
    if (!fresh.length) { pop.skillTried.clear(); fresh = ids; }
    for (let i = fresh.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [fresh[i], fresh[j]] = [fresh[j], fresh[i]]; }
    const pick = fresh.slice(0, n); pick.forEach(id => pop.skillTried.add(id));
    return pick;
  }
  skillBrains(s, ids, sigma) {
    const lib = this.crew[s].skills, out = [];
    for (const id of ids) {
      const a = Float32Array.from(SL.fitBrain(lib[id].w, this.NWb)); this.tags.set(a, 'skill:' + id); out.push(a);
      const b = this.mutate(a, sigma, 0.12); out.push(b);
    }
    return out;
  }
  mutate(w, sigma, rate) {
    const c = Float32Array.from(w); rate = rate || 0.12;
    const tg = this.tags.get(w); if (tg) this.tags.set(c, tg);
    for (let i = 0; i < c.length; i++) {
      const r = this.rng();
      if (r < rate) c[i] += this.gauss() * sigma;
      else if (r < rate + 0.003) c[i] = this.gauss() * 0.5;
    }
    return c;
  }
  initPop(c, s) {
    const t = c.traits, sigma0 = 0.06 + 0.3 * t.curiosity, P = this.P, members = [];
    const brain = c.brain ? SL.fitBrain(c.brain, this.NWb) : null;
    const fracRandom = brain ? 0.15 + 0.35 * t.curiosity : 1;
    for (let i = 0; i < P; i++) {
      if (brain && i === 0) members.push(Float32Array.from(brain));
      else if (brain && i < P * (1 - fracRandom)) members.push(this.mutate(brain, sigma0 * 1.5));
      else members.push(this.randomBrain());
    }
    return {
      members, res: new Array(P), sigma0, sigma: sigma0, stall: 0, best: -Infinity, bestScore: 0,
      // a solved survive puzzle: the starting brain is the kept best, so a lucky first run can't replace it untested
      // timed puzzles: the saved brain is the kept best from the start, so it has to be beaten in a fair test like any other
      bestEver: brain && (this.steadyOn() || (this.pz.goal === 'survive' && this.pz.best && this.pz.best.solvedGen >= 0)) ? { w: Float32Array.from(brain), score: 0, gen: -1 } : null,
      boosts: { tool: 0, climb: 0, caution: 0, novelty: 0 }, hot: 0, archive: [], lastSig: null, lastScore: 0,
      solvedGen: -1, bestTime: Infinity, tricks: new Set(), refl: null, voice: SL.voiceOf(t)
    };
  }
  /* practice what goes wrong: a start that AI s's kept best currently fails (never one of the fixed rating starts), or null if it rarely fails */
  /* team hordes where they have to shop: the rules below helped a lot there; elsewhere results were mixed, so nowhere else */
  shopTeam() { return this.pz.goal === 'horde' && this.mode === 'shared' && (this.pz.shops || []).length > 0; }
  /* while wins are rare (under 1 in 5 of the test starts) counting them is mostly luck, so brains are judged by how far they get */
  rareWins(cur) { return this.shopTeam() && (cur.topOk || 0) < 0.2 * cur.n; }
  hardSeed(s) {
    const r = this.steadyOn() && this.steady && this.steady[s]; if (!r || !r.ok || r.ok > 0.97 * r.n || !this.pops[s].bestEver) return null;
    for (let i = 0; i < 12; i++) { if (i % 4 === 0 && this.helped) this.ahead(this.peekSeeds(4).map(sd => ({ specs: this.onSpecs(s, this.pops[s].bestEver.w), sd }))); const sd = (this.rng() * 1e9) | 0; if (!this.playOn(s, this.pops[s].bestEver.w, sd).success) return sd; }
    return null;
  }
  startGen() {
    this.seed = (this.rng() * 1e9) | 0;
    // team puzzles share one arena, so every other generation is simply played on a start the team fails
    if (this.mode === 'shared' && this.gen % 2) this.seed = this.hardSeed(0) ?? this.seed;
    const sv = this.survWeak();
    this.ban = Object.assign({}, this.pz.banned || {});
    this.eps = [];
    for (let k = 0; k < this.P; k++) {
      if (this.mode === 'race') this.eps.push({ k, slots: [0, 1, 2], race: true });
      else this.eps.push({ k, slots: [0, 1, 2] });
    }
    if (this.vars.length) {
      const v = this.vars[this.gen % this.vars.length]; this.vres = [[], [], []];
      for (let k = 0; k < this.P; k++) this.eps.push({ k, slots: [0, 1, 2], race: true, v });
    }
    // races: each AI that still fails often also plays one of its failed starts, and that counts as much as the normal run
    this.hard = this.mode === 'race' ? [0, 1, 2].map(s => this.hardSeed(s)) : [null, null, null]; this.hres = [[], [], []];
    const H = [0, 1, 2].filter(s => this.hard[s] != null);
    if (H.length) for (let k = 0; k < this.P; k++) this.eps.push({ k, slots: H, race: true, h: true, v: null });
    // team survival: the AIs take turns practising a start the team fails, next to the others' best brains, so a good or bad result is their own doing
    if (sv) { const q = this.gen % 3, sd = this.survHard(); if (sd != null) { this.hard[q] = sd; for (let k = 0; k < this.P; k++) this.eps.push({ k, slots: [0, 1, 2], h: true, mate: q }); } }
    this.ei = 0;
    // for the recap: the very first attempt of this round of training
    if (this.roundNew) { this.roundNew = false; this.roundTop = null; const sp = this.specOf({ k: 0, slots: [0, 1, 2] }); this.roundFirst = { gen: this.gen, steady: this.steady ? this.steady.map(r => r ? { ok: r.ok, vok: r.vok, n: r.n, t: r.t } : null) : null, spec: this.mode === 'race' ? { multi: sp.specs.map(x => ({ ban: sp.ban, seed: sp.seed, specs: [x] })) } : sp }; }
    this.got = null; this.world = null;
    if (this.helped) { const L = this.epGames(), R = this.par.games(this, L); if (R) this.takeGames(R); }
    if (!this.got) this.world = this.makeWorld(this.eps[0]);
  }
  /* every game of this generation, and their results handed back in the same order */
  epGames() {
    return this.eps.flatMap(ep => ep.mate != null ? [{ specs: this.teamSpecs(this.keptTeam(ep.mate, this.pops[ep.mate].members[ep.k])), sd: this.hard[ep.mate] }]
      : ep.race ? ep.slots.map(s => ({ specs: [{ slot: s, w: this.pops[s].members[ep.k], role: this.pz.roles[s] }], sd: ep.h ? this.hard[s] : this.seed, v: ep.v || null }))
      : [{ specs: ep.slots.map(s => ({ slot: s, w: this.pops[s].members[ep.k], role: this.roleOf(s, ep.k) })), sd: this.seed }]);
  }
  takeGames(R) { let i = 0; this.got = this.eps.map(ep => ep.race ? ep.slots.flatMap(() => R[i++]) : R[i++]); }
  /* tag: a random first 'it' each generation (everyone in that generation faces the same start); otherwise the puzzle's roles */
  /* tag: who starts as 'it' rotates across this generation's matches (so every AI practises both roles every generation) */
  firstIt(k) { return ((this.seed >>> 0) + k) % 3; }
  roleOf(s, k) { return this.pz.goal === 'tag' ? (s === this.firstIt(k) ? 'seeker' : 'hider') : this.pz.roles[s]; }
  specOf(ep) { return { ban: this.ban, seed: this.seed, specs: ep.slots.map(s => ({ slot: s, w: Float32Array.from(this.pops[s].members[ep.k]), role: this.roleOf(s, ep.k) })) }; }
  makeWorld(ep) {
    if (ep.mate != null) return this.teamWorld(this.keptTeam(ep.mate, this.pops[ep.mate].members[ep.k]), this.hard[ep.mate]);
    if (ep.race) return new SL.Group(ep.slots.map(s => new SL.World(ep.v ? ep.v.pz : this.pz, [{ slot: s, w: this.pops[s].members[ep.k], role: this.pz.roles[s] }], ep.h ? this.hard[s] : this.seed, ep.v ? ep.v.F : this.F, this.ban)));
    return new SL.World(this.pz, ep.slots.map(s => ({ slot: s, w: this.pops[s].members[ep.k], role: this.roleOf(s, ep.k) })), this.seed, this.F, this.ban);
  }
  replayWorld(spec) {
    if (spec.multi) return new SL.Group(spec.multi.map(sp => this.replayWorld(sp)));
    return new SL.World(this.pz, spec.specs, spec.seed, this.F, spec.ban || {});
  }
  get episode() { return this.eps[this.ei]; }
  tick() {
    if (this.finished) return;
    if (!this.got) this.world.step();
    if (this.got || this.world.done) {
      const results = this.got ? this.got[this.ei] : this.world.results;
      const ep = this.eps[this.ei];
      const nAlive = this.pz.goal === 'survive' ? results.filter(r => !r.out).length : 0;
      for (const r of results) { r.up = nAlive; if (ep.mate != null && r.slot !== ep.mate) continue; if (ep.h) this.hres[r.slot][ep.k] = r; else if (ep.v) this.vres[r.slot][ep.k] = r; else this.pops[r.slot].res[ep.k] = r; }
      this.ei++;
      if (this.ei < this.eps.length) { if (!this.got) this.world = this.makeWorld(this.eps[this.ei]); }
      else { this.endGen(); if (!this.finished) this.startGen(); }
    }
  }
  run(ms) {
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const t0 = now();
    while (!this.finished) { for (let i = 0; i < 40; i++) this.tick(); if (now() - t0 > ms) break; }
  }

  fitnessOf(r, s) {
    const tr = this.crew[s].traits, b = this.pops[s].boosts, t = r.tools;
    let f = r.base;
    const toolScore = 40 * Math.min(t.hold / 40, 1) + 15 * Math.min(t.jumps, 4) + 25 * Math.min(t.builds, 3) + 25 * Math.min(t.throws, 2) + 30 * Math.min(t.push / 20, 1);
    f += (0.5 * tr.toolLove + b.tool) * toolScore;
    f += b.climb * 150 * r.maxElev;
    if (r.zapped) f -= 100 + 500 * tr.caution + 300 * b.caution;
    else if (r.hits) f -= r.hits * (20 + 80 * tr.caution + 60 * b.caution); // hurt but still standing
    f += (1 - tr.caution) * 1.5 * Math.min(r.path, 80);
    return f;
  }
  endGen() {
    const P = this.P, pops = this.pops, pz = this.pz, gen = this.gen;
    for (let s = 0; s < 3; s++) pops[s].fit = pops[s].res.map(r => this.fitnessOf(r, s));
    if (pz.goal === 'tag') for (let s = 0; s < 3; s++) {
      const grp = k => this.firstIt(k) === s ? 1 : 0, sum = [0, 0], n = [0, 0];
      pops[s].fit.forEach((f, k) => { sum[grp(k)] += f; n[grp(k)]++; });
      pops[s].fit = pops[s].fit.map((f, k) => f - sum[grp(k)] / Math.max(1, n[grp(k)]));
      pops[s].itAvg = pops[s].res.reduce((a, r) => a + r.itTime, 0) / P / 15;
    }
    // teamwork blending
    if (this.mode !== 'race') {
      for (let k = 0; k < P; k++) {
        const raw = [0, 1, 2].map(s => pops[s].fit[k]);
        for (let s = 0; s < 3; s++) {
          // each AI's own Teamwork trait sets how much the team result counts (fully shared scores tested worse:
          // with identical scores, evolution can't tell whose behavior helped)
          const tw = this.crew[s].traits.teamwork;
          let mates = [0, 1, 2];
          if (pz.goal === 'tag') mates = [s];
          else if (this.adv) mates = mates.filter(q => (pz.roles[q] === 'seeker') === (pz.roles[s] === 'seeker'));
          else if (this.mode === 'teams') mates = [s];
          const mean = mates.reduce((a, q) => a + raw[q], 0) / mates.length;
          pops[s].fit[k] = (1 - tw) * raw[s] + tw * mean;
        }
      }
    }
    // novelty
    for (let s = 0; s < 3; s++) {
      const pop = pops[s], tr = this.crew[s].traits;
      const sigs = pop.res.map(r => r.sig), pool = pop.archive.concat(sigs), wN = (0.2 * tr.curiosity + 0.6 * tr.flair + pop.boosts.novelty) * 120;
      const nov = sigs.map(a => {
        const ds = pool.map(b => { let d = 0; for (let i = 0; i < a.length; i++) d += (a[i] - b[i]) ** 2; return Math.sqrt(d); }).sort((x, y) => x - y);
        const n = Math.min(6, ds.length); let m = 0; for (let i = 1; i < n; i++) m += ds[i]; return n > 1 ? m / (n - 1) : 0;
      });
      for (let k = 0; k < P; k++) pop.fit[k] += wN * nov[k];
      const order = nov.map((v, i) => i).sort((a, b) => nov[b] - nov[a]);
      pop.archive.push(sigs[order[0]], sigs[order[1]]);
      if (pop.archive.length > 120) pop.archive.splice(0, pop.archive.length - 120);
    }
    // extra plays (a variation, a failed start): rank everyone on each, and let them all count the same as the normal run
    for (let s = 0; s < 3; s++) {
      const pop = pops[s], extra = [this.vars.length ? this.vres[s] : null, this.hard[s] != null ? this.hres[s] : null].filter(Boolean); if (!extra.length) continue;
      const rank = f => { const o = f.map((v, i) => i).sort((a, b) => f[a] - f[b]), out = new Array(P); for (let i = 0; i < P;) { let j = i; while (j < P && f[o[j]] === f[o[i]]) j++; for (let q = i; q < j; q++) out[o[q]] = (i + j - 1) / 2 / (P - 1); i = j; } return out; };
      if (this.hard[s] != null) { // still unreliable: solving it comes first, speed only breaks ties
        const all = [pop.res, ...extra]; const val = pz.goal === 'survive' ? r => (r.out ? 0.004 * r.score : 1) + (r.up === 3 ? 0.5 : 0) : r => this.runVal(r);
        pop.fit = pop.fit.map((f, k) => 1000 * all.reduce((t, R) => t + val(R[k]), 0) + 0.02 * f); continue;
      }
      const a = rank(pop.fit), E = extra.map(R => ({ R, k: rank(R.map(r => this.fitnessOf(r, s))) }));
      pop.fit = pop.fit.map((_, k) => 1000 * (a[k] + (pop.res[k].success ? 0.5 : 0) + E.reduce((t, e) => t + e.k[k] + (e.R[k].success ? 0.5 : 0), 0)));
    }
    // champions, reflection, discoveries
    const genInfo = { gen, slots: [] };
    const newHighlights = [];
    for (let s = 0; s < 3; s++) {
      const pop = pops[s];
      let ck = 0;
      if (pz.goal === 'tag') { for (let k = 1; k < P; k++) if (pop.fit[k] > pop.fit[ck]) ck = k; }
      else for (let k = 1; k < P; k++) if (pop.res[k].base > pop.res[ck].base) ck = k;
      const c = pop.res[ck];
      const ep = this.mode === 'race' ? { k: ck, slots: [s] } : { k: ck, slots: [0, 1, 2] };
      const spec = this.specOf(ep);
      pop.lastSpec = spec;
      let disp = c.score, win = c.success;
      if (this.adv) {
        let m = 0, w = 0; for (const r of pop.res) { m += r.score; if (r.success) w++; }
        disp = Math.round(m / P); win = w / P >= 0.5; pop.winRate = w / P;
      }
      const timed = !this.adv && pz.goal !== 'survive';
      const prevTime = pop.bestTime;
      const kind = SL.recKind(pz, s);
      let recVal = kind === 'long' ? c.alive : (kind === 'fast' && c.success ? c.time : null), recSpec = spec;
      if (pz.goal === 'tag') {
        // tag: least time as 'it', in a match against everyone else's kept best that starts with this AI as 'it'
        const vs = this.vsBest(s, pop.members[ck], spec.seed, null, true); recVal = vs.r.itTime; recSpec = vs.spec;
      } else if (pz.goal === 'hide') {
        // the seeker's record: fastest catch against the hiders' kept best.
        // a hider's record: longest survival against the seeker's record brain (none until the seeker has caught everyone once)
        if (kind === 'fast') { const vs = this.vsBest(s, pop.members[ck], spec.seed); recVal = vs.r.success ? vs.r.time : null; recSpec = vs.spec; }
        else if (this.recSeeker) { const vs = this.vsBest(s, pop.members[ck], spec.seed, this.recSeeker); recVal = vs.r.alive; recSpec = vs.spec; }
        else recVal = null;
      }
      const record = recVal != null && (pop.bestTime === Infinity || (kind === 'long' ? recVal > pop.bestTime : recVal < pop.bestTime));
      const thr = Math.max(1, Math.abs(pop.best) * 0.01);
      const improved = (c.success && timed) ? record : c.base > pop.best + thr;
      const prevBestScore = pop.bestScore, before = this.prev.times[s], realRec = record && (this.adv || !timed || before == null || c.time / 15 < before - 0.04);
      // survive, once solved: a full survival can't score higher than the last one, so every few generations the top survivor
      // challenges the kept best on how often each survives (see survWin)
      const survTry = pz.goal === 'survive' && G.SURV_GATE !== false && !this.survTeamMode() && !c.out && pop.bestEver && !(pop.hofIn && ck === 0) && gen - (pop.survTry ?? -9) >= 3 && this.survSolved(s);
      if (c.base > pop.best || survTry) {
        if (survTry) pop.survTry = gen;
        pop.best = Math.max(pop.best, c.base);
        // a single lucky run doesn't replace the kept best: it has to win on the same three starts
        const cw = pop.members[ck];
        if (!pop.bestEver || (pop.hofIn && ck === 0) || this.fairWin(s, cw, pop.bestEver.w, spec)) pop.bestEver = { w: Float32Array.from(cw), score: c.score, gen };
      }
      if (disp > pop.bestScore) pop.bestScore = disp;
      // reason
      let reason;
      const toolsOn = pz.tools.grab || pz.tools.jump || pz.tools.build || pz.tools.throw || pz.tools.shoot;
      const toolsUsed = c.tools.hold + c.tools.jumps + c.tools.builds + c.tools.throws + c.tools.push + (c.shots || 0);
      if (this.adv) reason = win ? 'winning' : (c.role === 'seeker' ? 'lost' : pz.goal === 'hide' ? 'seen' : 'caught');
      else if (c.success && pop.solvedGen >= 0) reason = record ? 'faster' : 'holding';
      else if (c.success) reason = 'solved';
      else if (c.zapped) reason = 'zapped';
      else if ((c.why === 'mauled' || c.why === 'bled') && !improved) reason = 'mauled';
      else if (c.tagged) reason = 'caught';
      else if (pz.goal === 'hide' && c.role !== 'seeker') reason = 'seen';
      else if (this.adv && c.role === 'seeker') reason = 'lost';
      else if (improved && disp > pop.lastScore + 1) reason = 'improving';
      else if (c.blocked > 0.3 * c.time && c.blockH >= 2 && c.score < 90) reason = 'wall';
      else if (c.late < 0.6 && c.score < 90) reason = 'stuck';
      else if (c.path > 25 && c.score < 50) reason = 'circling';
      else if (c.score >= 70) reason = 'close';
      else if (toolsOn && toolsUsed === 0 && pop.stall >= 2) reason = 'noTools';
      else reason = 'plateau';
      if (realRec && timed) this.prev.times[s] = c.time / 15;
      if (c.success && !this.adv && pop.solvedGen < 0) {
        pop.solvedGen = gen; pop.firstTime = c.time / 15;
        if (!this.solved) { this.solved = { gen, slot: s }; this.events.push({ type: 'solved', gen, slot: s }); }
        newHighlights.push({ gen, slot: s, score: c.score, kind: before != null ? 'sess' : 'solved', label: before != null ? 'First solve this session' : 'Solved it', spec });
      }
      if (record && this.adv) {
        // tag: hiders' longest survival, the seeker's fastest catch of everyone
        const had = pop.bestTime < Infinity, v = (recVal / 15).toFixed(1);
        pop.bestTime = recVal; pop.recordGen = gen; pop.recordSpec = recSpec;
        if (had) newHighlights.push({ gen, slot: s, score: c.score, kind: 'record', label: pz.goal === 'tag' ? `New record: only ${v}s as it` : kind === 'long' ? `New record: survived ${v}s${recVal >= c.T ? ' (the whole match)' : ''} against the record seeker` : `New record: caught everyone in ${v}s`, spec: recSpec });
        if (pz.goal === 'hide' && kind === 'fast') {
          // a new benchmark seeker: re-test every hider's record brain against it (their records can drop)
          this.recSeeker = { slot: s, w: Float32Array.from(pop.members[ck]) };
          for (let q = 0; q < 3; q++) {
            if (pz.roles[q] === 'seeker') continue;
            const hp = pops[q];
            if (!hp.recordSpec) continue;
            const hw = hp.recordSpec.specs.find(x => x.slot === q).w, vs = this.vsBest(q, hw, hp.recordSpec.seed, this.recSeeker);
            const was = hp.bestTime; hp.bestTime = vs.r.alive; hp.recordSpec = vs.spec;
            if (vs.r.alive < was) this.events.push({ type: 'tagRetest', gen, slot: q, from: was / 15, to: vs.r.alive / 15 });
          }
        }
      } else if (record) {
        pop.bestTime = c.time; pop.recordGen = gen; pop.recordSpec = spec;
        if (pop.solvedGen >= 0 && pop.solvedGen < gen && !newHighlights.some(h => h.slot === s && h.gen === gen)) {
          const d = ((prevTime - c.time) / 15).toFixed(1);
          newHighlights.push({ gen, slot: s, score: c.score, kind: realRec && this.mode !== 'shared' ? 'record' : 'sess', label: `${realRec && this.mode !== 'shared' ? 'New record' : 'Best this session'}: ${(c.time / 15).toFixed(1)}s (−${d}s)`, spec });
          this.events.push({ type: 'record', gen, slot: s, time: c.time / 15, delta: +d });
        }
      }
      // adapt (the "lesson")
      const tr = this.crew[s].traits;
      const patienceGens = Math.round(3 + tr.patience * 17);
      let plan;
      for (const k in pop.boosts) pop.boosts[k] *= 0.88;
      if (pop.hot > 0) pop.hot--;
      if (win && !this.adv && (record || !timed)) { pop.stall = 0; pop.sigma = Math.max(pop.sigma0 * 0.4, pop.sigma * 0.85); plan = timed ? 'refine' : 'hold'; }
      else if (win && !this.adv) {
        // solved but no new record: patience keeps ticking, then hunt for a faster route
        pop.stall++; plan = 'polish';
        if (pop.stall >= patienceGens) { pop.stall = 0; pop.hot = 3; pop.sigma = pop.sigma0 * 2.2; pop.rethink = true; pop.boosts.novelty += 0.4; plan = 'hunt'; }
      }
      else if (improved) { pop.stall = 0; pop.sigma = Math.max(pop.sigma0 * 0.5, pop.sigma * 0.85); plan = 'refine'; }
      else {
        pop.stall++;
        plan = 'continue';
        if (reason === 'zapped' || reason === 'mauled') { pop.boosts.caution = Math.min(1.5, pop.boosts.caution + 0.3); plan = 'careful'; }
        if (pop.stall >= patienceGens) {
          pop.stall = 0; pop.hot = 3; pop.sigma = pop.sigma0 * 2.5; pop.rethink = true;
          pop.skillSeed = this.pickSkills(s, 2); pop.seededNow = pop.skillSeed.slice();
          if (reason === 'wall' || reason === 'stuck') { pop.boosts.climb += 0.6; pop.boosts.tool += 0.4; plan = 'climb'; }
          else if (reason === 'noTools') { pop.boosts.tool += 0.8; plan = 'tools'; }
          else if (reason === 'zapped' || reason === 'mauled') { pop.boosts.caution += 0.6; plan = 'careful'; }
          else { pop.boosts.novelty += 0.5; plan = 'explore'; }
          if (plan === 'careful') plan = 'rethink';
        }
      }
      // strategy memory: a rethink opens a trial window; the best brain is kept safe meanwhile
      let borrow = null, exDone = null;
      if (pop.rethink && !pop.explore) pop.explore = { gen, best: pop.best, window: Math.max(4, Math.round(patienceGens * 0.6)), oldW: pop.bestEver ? Float32Array.from(pop.bestEver.w) : null, cand: null };
      else if (pop.explore && !pop.rethink) {
        const ex = pop.explore; exDone = ex;
        for (let k = pop.bestEver ? 1 : 0; k < P; k++) if (!ex.cand || pop.res[k].base > ex.cand.base) {
          const ep2 = this.mode === 'race' ? { k, slots: [s] } : { k, slots: [0, 1, 2] };
          ex.cand = { base: pop.res[k].base, spec: this.specOf(ep2), w: Float32Array.from(pop.members[k]), tag: this.tags.get(pop.members[k]) || null };
        }
        // a higher score alone isn't enough: the idea only won if it also got through the test and became the kept best
        if (pop.best > ex.best && (!this.steadyOn() || !ex.oldW || (pop.bestEver && pop.bestEver.gen > ex.gen))) {
          pop.explore = null; reason = 'breakthrough'; plan = 'adopt';
          if (ex.cand && ex.cand.tag) pop.skillWin = ex.cand.tag.slice(6);
          this.events.push({ type: 'breakthrough', gen, slot: s });
          newHighlights.push({ gen, slot: s, score: disp, kind: 'adopt', label: 'New approach beat the old best', spec });
          // the old best may still have had a faster leg: try to fold it into the new best
          if (ex.oldW && pop.bestEver) {
            borrow = this.borrow(s, pop.bestEver.w, ex.oldW, spec);
            if (borrow && borrow.ok) { pop.bestEver = { w: borrow.H, score: pop.bestEver.score, gen }; pop.inject = borrow.H; }
          }
        } else if (gen - ex.gen >= ex.window && ex.cand && pop.bestEver && this.fairWin(s, ex.cand.w, pop.bestEver.w, ex.cand.spec)) {
          // judged on the same starts, the new idea is better, even if it never beat the luckiest old run
          pop.explore = null; reason = 'breakthrough'; plan = 'adopt'; pop.stall = 0;
          if (ex.cand.tag) pop.skillWin = ex.cand.tag.slice(6);
          const prevBest = pop.bestEver.w; ex.oldW = prevBest;
          pop.bestEver = { w: Float32Array.from(ex.cand.w), score: pop.bestEver.score, gen }; pop.inject = pop.bestEver.w;
          this.events.push({ type: 'breakthrough', gen, slot: s });
          newHighlights.push({ gen, slot: s, score: disp, kind: 'adopt', label: 'New approach beat the old best', spec: ex.cand.spec });
          borrow = this.borrow(s, pop.bestEver.w, prevBest, ex.cand.spec);
          if (borrow && borrow.ok) { pop.bestEver = { w: borrow.H, score: pop.bestEver.score, gen }; pop.inject = borrow.H; }
        } else if (gen - ex.gen >= ex.window) {
          pop.explore = null; pop.revert = true; reason = 'reverting'; plan = 'revert';
          if (ex.cand && pop.bestEver) {
            borrow = this.borrow(s, pop.bestEver.w, ex.cand.w, ex.cand.spec);
            if (borrow && borrow.ok) { pop.bestEver = { w: borrow.H, score: pop.bestEver.score, gen }; reason = 'borrowed'; plan = 'borrowed'; }
            else if (borrow) reason = 'borrowFail';
          }
          pop.stall = 0; pop.hot = 0; pop.sigma = pop.sigma0 * 0.6; pop.boosts.novelty = 0;
          if (pop.bestEver && !(borrow && borrow.ok)) {
            const rspec = { ban: spec.ban, seed: spec.seed, specs: spec.specs.map(x => x.slot === s ? Object.assign({}, x, { w: Float32Array.from(pop.bestEver.w) }) : x) };
            newHighlights.push({ gen, slot: s, score: disp, kind: 'revert', label: 'Dropped new idea, back to best', spec: rspec });
          }
        }
      }
      if (borrow && borrow.ok) {
        const lbl = `Borrowed a shortcut: leg ${borrow.leg + 1} of 4 (−${borrow.saved}s)`;
        newHighlights.push({ gen, slot: s, score: disp, kind: 'borrow', label: lbl, spec: borrow.spec });
        if (borrow.srcSpec) newHighlights.push({ gen, slot: s, score: disp, kind: 'borrowSrc', label: `Where the leg ${borrow.leg + 1} shortcut came from`, spec: borrow.srcSpec });
        this.events.push({ type: 'borrowed', gen, slot: s, leg: borrow.leg, saved: borrow.saved, spec: borrow.spec });
      }
      pop.lastBorrow = borrow ? { gen, leg: borrow.leg + 1, saved: borrow.saved, ok: borrow.ok } : pop.lastBorrow;
      pop.exploring = pop.explore ? { since: pop.explore.gen, left: pop.explore.window - (gen - pop.explore.gen) } : null;
      if (pop.hot === 0 && plan !== 'refine' && plan !== 'hold' && plan !== 'polish' && pop.sigma > pop.sigma0) pop.sigma = Math.max(pop.sigma0, pop.sigma * 0.8);
      pop.voice = this.crew[s].preset && SL.PRESETS[this.crew[s].preset] && !this.crew[s].custom ? this.crew[s].preset : SL.voiceOf(this.crew[s].traits);
      const tmpl = LINES[pop.voice][reason] || LINES.methodical[reason] || LINES.methodical.plateau;
      // concrete thought: what changed, then the outcome
      const op = OPEN[pop.voice] || OPEN.methodical, cap = x => x ? x[0].toUpperCase() + x.slice(1) : x;
      const tSec = (c.time / 15).toFixed(1);
      let thought = null;
      const pairRun = (wNew, wRef, sp) => ({ a: this.runOne(sp, s, wNew).r, b: this.runOne(sp, s, wRef).r });
      if (reason === 'reverting' || reason === 'borrowFail' || reason === 'borrowed') {
        const cmp = borrow && borrow.A ? { a: borrow.B, b: borrow.A } : (exDone && exDone.cand ? pairRun(exDone.cand.w, pop.bestEver.w, exDone.cand.spec) : null);
        const tried = cmp ? SL.describe(cmp.a, cmp.b, pz) : [];
        const what = tried.length ? `My new idea ${join(tried)}.` : 'My new idea played out almost the same as my usual way.';
        if (reason === 'borrowed') {
          const hb = pairRun(borrow.H, borrow.prevW, borrow.spec), got = SL.describe(hb.a, hb.b, pz);
          thought = `${what} It lost overall, but it was ${borrow.saved}s quicker through ${QN[borrow.leg]}, so I copied just that part into my usual way.${got.length ? ' Now I ' + join(got) + '.' : ''}`;
        } else if (reason === 'borrowFail') thought = `${what} It lost overall. It was quicker through ${QN[borrow.leg]}, but copying just that part made things worse, so I'm back to my usual way.`;
        else {
          const lost = !cmp ? '' : cmp.b.success && cmp.a.success ? (cmp.a.time > cmp.b.time ? ` It was ${fmt((cmp.a.time - cmp.b.time) / 15)}s slower.` : ` It was faster once, but not reliably.`) : cmp.a.score > cmp.b.score ? ` It did better once, but not reliably.` : cmp.a.score === cmp.b.score ? ` It did no better.` : ` It only got ${cmp.a.score}% of the way (my usual way gets ${cmp.b.score}%).`;
          thought = `${what}${lost} So I'm going back to my usual way.`;
        }
      } else if (reason === 'breakthrough' && exDone && exDone.oldW) {
        const cmp = pairRun(pop.bestEver.w, exDone.oldW, exDone.cand ? exDone.cand.spec : spec), ch = SL.describe(cmp.a, cmp.b, pz);
        thought = `My new idea beat my old best${ch.length ? ': I ' + join(ch) : ', mostly through small details'}.${borrow && borrow.ok ? ` I also kept the old way's faster ${QN[borrow.leg].replace('the ', '')}.` : ''}`;
      } else if (pop.hofIn && !this.adv) {
        // every variation this generation started from the same spot, so compare against the kept best directly
        const ref = pop.res[0];
        let hk = 1; for (let k = 2; k < P; k++) if (pop.res[k].base > pop.res[hk].base) hk = k;
        const rec = timed && pop.bestTime < Infinity ? ` (${Math.min(pop.bestTime / 15, this.prev.times[s] ?? Infinity).toFixed(1)}s)` : '';
        if (ck === 0) {
          const v = pop.res[hk], tried = SL.describe(v, ref, pz);
          const why = v.success && ref.success ? (v.time > ref.time ? `it was ${fmt((v.time - ref.time) / 15)}s slower` : `it didn't hold up on other starts`) : v.score >= ref.score ? `it did no better` : `it only got ${v.score}% of the way (my usual way gets ${ref.score}%)`;
          thought = tried.length ? `I tried a version that ${join(tried)}, but ${why}, so I'm sticking with my usual way${rec}.` : `My variations this round barely differed from my usual way, so I'm sticking with it${rec}.`;
        } else {
          const ch = SL.describe(c, ref, pz);
          const res2 = reason === 'faster' ? (realRec ? `That set a new record: ${tSec}s, ${((prevTime - c.time) / 15).toFixed(1)}s faster than before.` : `That's my best this session: ${tSec}s. My record is still ${before.toFixed(1)}s.`)
            : reason === 'solved' ? `That got me to the goal for the first time${before != null ? ' this session' : ''}, in ${tSec}s.`
            : c.success && ref.success ? `That was ${fmt(Math.abs(c.time - ref.time) / 15)}s ${c.time <= ref.time ? 'faster' : 'slower'} than my usual way.`
            : c.success ? `That got me to the goal from a start where my usual way gets stuck.` : `I got ${disp}% of the way.`;
          thought = ch.length ? `This time I ${join(ch)}. ${res2}` : `${op[2]} ${res2}`;
        }
      } else if (pop.prevC) {
        const ch = SL.describe(c, pop.prevC, pz);
        const outcome = {
          faster: realRec ? `New record: ${tSec}s, ${((prevTime - c.time) / 15).toFixed(1)}s faster than before.` : `My best this session: ${tSec}s.`, solved: `Made it to the goal for the first time${before != null ? ' this session' : ''}, in ${tSec}s.`,
          holding: `Finished in ${tSec}s; my record is still ${(this.prev.times[s] ?? pop.bestTime / 15).toFixed(1)}s.`, improving: `Now ${disp}% of the way there.`,
          winning: this.adv ? this.advOut(pop) : `${disp}%.`
        }[reason] || (this.adv ? `${this.advOut(pop)} ${SL.REASONS[reason]}.` : `${disp}%: ${SL.REASONS[reason].toLowerCase()}.`);
        thought = ch.length ? `Compared with last round, I ${join(ch)}. ${outcome}` : `${op[2]} ${outcome}`;
      } else {
        // first generation of a session: nothing to compare against yet
        const outcome = this.adv ? this.advOut(pop) : c.success ? `Made it in ${tSec}s.` : `Got ${disp}% of the way.`;
        const from = this.startFrom[s] ? this.startFrom[s].label.replace(/^its /, 'my ') : (this.crew[s].brain ? 'my saved brain' : 'scratch');
        thought = `First round this session, starting from ${from}. ${outcome}`;
      }
      pop.prevC = c;
      let planText = PLANS[plan];
      if (pop.seededNow && pop.seededNow.length) {
        planText = planText.replace(/\.$/, '') + `. Trying my ${join(pop.seededNow.map(id => SL.TRICKS[id][0]))} skill${pop.seededNow.length > 1 ? 's' : ''} too.`;
        pop.trying = { ids: pop.seededNow.slice(), gen }; pop.seededNow = null;
      }
      if (pop.skillWin) {
        const id = pop.skillWin, lib = this.crew[s].skills && this.crew[s].skills[id];
        thought = (thought || '') + ` That idea came from my ${SL.TRICKS[id][0]} skill${lib && lib.pz ? ', which I first learned on ' + lib.pz : ''}.`;
        this.events.push({ type: 'skillWorked', gen, slot: s, skill: id, spec });
        newHighlights.push({ gen, slot: s, score: disp, kind: 'skill', label: `Skill paid off: ${SL.TRICKS[id][0]}`, spec });
        pop.skillWin = null;
      }
      pop.refl = {
        gen, reason, plan, line: thought ? cap(thought.trim().replace(/: it /, ': ').replace(/ it now /g, ' now ')) : tmpl.replace('{s}', disp).replace('{g}', gen + 1).replace('{t}', (pop.bestTime / 15).toFixed(1)).replace('{d}', borrow ? String(borrow.saved) : ((prevTime - c.time) / 15).toFixed(1)).replace('{leg}', borrow ? borrow.leg + 1 : ''), planText,
        bestTime: pop.bestTime < Infinity ? +(pop.bestTime / 15).toFixed(1) : null, record: realRec,
        score: disp, fitness: Math.round(c.base), success: win, winRate: this.adv ? Math.round(pop.winRate * 100) : null, role: c.role, time: +(c.time / 15).toFixed(1),
        tools: c.tools, pings: c.pings, maxElev: c.maxElev, borrow: pop.lastBorrow || null, sigma: +pop.sigma.toFixed(3), stall: pop.stall, patience: patienceGens,
        boosts: Object.fromEntries(Object.entries(pop.boosts).map(([k, v]) => [k, +v.toFixed(2)]))
      };
      const gotBetter = improved || record || reason === 'breakthrough' || reason === 'borrowed' || (reason === 'solved' && pop.solvedGen === gen);
      pop.refl.better = gotBetter;
      if (gotBetter) { (pop.reflLog = pop.reflLog || []).unshift(pop.refl); if (pop.reflLog.length > 8) pop.reflLog.length = 8; }
      // discoveries: any member showing a trick new to this AI on this puzzle
      for (let k = 0; k < P; k++) for (const ev of pop.res[k].ev) {
        if (pop.tricks.has(ev)) continue;
        pop.tricks.add(ev);
        const ep2 = this.mode === 'race' ? { k, slots: [s] } : { k, slots: [0, 1, 2] };
        const d = { gen, slot: s, trick: ev, spec: k === ck ? spec : this.specOf(ep2) };
        this.discoveries.push(d);
        this.events.push({ type: 'trick', gen, slot: s, trick: ev, d });
        d.known = (this.crew[s].tricks || []).some(x => x.id === ev);
        newHighlights.push({ gen, slot: s, score: pop.res[k].score, kind: 'trick', label: (d.known ? 'Known trick, used here: ' : 'New trick: ') + SL.TRICKS[ev][0], spec: d.spec });
      }
      // strategy change
      if (pop.lastSig && disp >= pop.lastScore + 8 && (this.adv || pop.solvedGen < 0 || pop.solvedGen === gen) && gen - (pop.lastStrat ?? -9) >= 5) {
        pop.lastStrat = gen;
        let d = 0; for (let i = 0; i < c.sig.length; i++) d += (c.sig[i] - pop.lastSig[i]) ** 2;
        if (Math.sqrt(d) > 0.45) { this.events.push({ type: 'strategy', gen, slot: s }); newHighlights.push({ gen, slot: s, score: c.score, kind: 'strategy', label: 'New strategy', spec }); }
      }
      if (improved && !newHighlights.some(h => h.slot === s && h.gen === gen)) newHighlights.push({ gen, slot: s, score: disp, kind: 'best', label: this.adv ? 'Best match so far' : 'New best: ' + disp + '%', spec });
      pop.lastSig = c.sig; pop.lastScore = disp;
      genInfo.slots.push({ score: disp, best: pop.bestScore, success: win, refl: pop.refl });
    }
    if (gen % 10 === 0 && !newHighlights.length) {
      let s = 0; for (let q = 1; q < 3; q++) if (genInfo.slots[q].score > genInfo.slots[s].score) s = q;
      newHighlights.push({ gen, slot: s, score: genInfo.slots[s].score, kind: 'check', label: 'Checkpoint', spec: pops[s].lastSpec });
    }
    this.highlights.push(...newHighlights); const listed = newHighlights.length;
    if (this.highlights.length > 80) {
      const minor = h => h.kind === 'check' || h.kind === 'sess' || h.kind === 'best' || h.kind === 'record';
      const keep = this.highlights.filter(h => !minor(h));
      const rest = this.highlights.filter(minor).slice(-40);
      this.highlights = keep.concat(rest).sort((a, b) => a.gen - b.gen);
    }
    this.history.push(genInfo.slots.map(x => x.score));
    if (!this.times) this.times = [];
    this.times.push(genInfo.slots.map((x, s) => pops[s].res && x.success && !this.adv ? +(x.refl.time) : null));
    this.events.push({ type: 'gen', gen, info: genInfo });
    // breed
    if (this.mode === 'shared' && !this.adv) { this.teamTrack(gen, newHighlights); this.teamStep(gen, newHighlights); }
    this.survCheck(gen, newHighlights); // rate the current brains first, so a group change below has a 'before'
    this.teamSurvStep(gen, newHighlights);
    this.survCheck(gen, newHighlights);
    this.highlights.push(...newHighlights.slice(listed)); // team and survival records come after the list above was filled
    this.rateSteady(gen); this.steadyStep(gen); this.rateSteady(gen); this.logRate(gen + 1);
    this.keepRoundTop(gen);
    for (let s = 0; s < 3; s++) this.breed(s);
    if (this.team && this.team.exp && this.team.exp.fresh) this.team.exp.fresh = false;
    this.gen++;
    // stop?
    let stop = this.gen >= this.cap;
    if (pz.stopOnSolve && !this.adv && !this.keepGoing) {
      // with variations, solving the one layout isn't enough: each AI also has to manage most of the variation tests
      if (this.mode === 'race') stop = stop || pops.every((p, s) => p.solvedGen >= 0 && (!this.vars.length || (this.steady[s] && this.steady[s].vok >= 0.6 * this.steady[s].n)));
      else stop = stop || !!this.solved;
    }
    if (stop) { this.finished = true; this.events.push({ type: 'done', gen: this.gen }); }
  }
  /* for the recap: the best run of this round (fastest success, else the furthest anyone got). One per AI in a race, one for everybody in a shared arena */
  keepRoundTop(gen) {
    if (this.adv) return;
    const surv = this.pz.goal === 'survive', good = r => surv ? !r.out : r.success, race = this.mode === 'race', cur = this.roundTop || (race ? [null, null, null] : [null]); let next = null;
    for (let q = 0; q < cur.length; q++) {
      const S = race ? [q] : [0, 1, 2]; let bk = -1, bv = cur[q] ? cur[q].v : -Infinity;
      for (let k = 0; k < this.P; k++) { const R = S.map(s => this.pops[s].res[k]), base = R.reduce((t, r) => t + r.base, 0), v = R.every(good) ? 1e7 + (surv ? gen : -Math.max(...R.map(r => r.time))) : base; if (v > bv) { bv = v; bk = k; } }
      if (bk >= 0) { next = next || cur.slice(); next[q] = { v: bv, gen, spec: this.specOf({ k: bk, slots: S }) }; }
    }
    if (next) this.roundTop = next;
  }
  breed(s) {
    const pop = this.pops[s], P = this.P;
    // team experiment: the last B members of every AI form an aligned block that always plays together
    const tex = this.team && this.team.exp, B = TEAM_BLOCK;
    const M = tex && !tex.fresh ? P - B : P;
    const order = pop.fit.map((v, i) => i).filter(i => i < M).sort((a, b) => pop.fit[b] - pop.fit[a]);
    let ck = 0; for (let k = 1; k < M; k++) if (pop.res[k].base > pop.res[ck].base) ck = k;
    const next = [this.cp(pop.members[order[0]]), this.cp(pop.members[order[1]])];
    if (ck !== order[0] && ck !== order[1]) next.push(this.cp(pop.members[ck]));
    let imm = 0;
    if (pop.rethink) { imm = Math.round(P * 0.3); pop.rethink = false; }
    // hall of fame: the best brain ever found is always in the population and retested
    pop.hofIn = !!pop.bestEver;
    if (pop.bestEver) next.unshift(Float32Array.from(pop.bestEver.w));
    if (pop.scout && (this.survWeak() || (this.steady && this.steady[s] && this.steady[s].ok <= 0.97 * this.steady[s].n))) next.splice(1, 0, this.cp(pop.scout)); else pop.scout = null;
    if (pop.inject) { next.splice(1, 0, Float32Array.from(pop.inject), this.mutate(pop.inject, pop.sigma0 * 0.3), this.mutate(pop.inject, pop.sigma0 * 0.3)); pop.inject = null; }
    if (pop.revert && pop.bestEver) {
      pop.revert = false; imm = 0;
      while (next.length < Math.ceil(P * 0.6)) next.push(this.mutate(pop.scout && next.length % 2 ? pop.scout : pop.bestEver.w, pop.sigma0 * 0.5));
    }
    const sk = imm && pop.skillSeed && pop.skillSeed.length ? this.skillBrains(s, pop.skillSeed, pop.sigma0 * 0.6) : [];
    pop.skillSeed = null;
    for (let i = 0; i < imm; i++) next.push(i < sk.length ? sk[i] : i % 2 ? this.randomBrain() : this.mutate(pop.members[ck], pop.sigma * 1.5, 0.3));
    const tour = () => { let b = Math.floor(this.rng() * M); for (let i = 0; i < 2; i++) { const c = Math.floor(this.rng() * M); if (pop.fit[c] > pop.fit[b]) b = c; } return b; };
    const target = tex ? P - B : P;
    next.length = Math.min(next.length, target);
    while (next.length < target) {
      const a = pop.members[tour()];
      let child;
      if (this.rng() < 0.3) {
        const b = pop.members[tour()]; child = new Float32Array(a.length);
        for (let i = 0; i < a.length; i++) child[i] = this.rng() < 0.5 ? a[i] : b[i];
        child = this.mutate(child, pop.sigma);
      } else child = this.mutate(a, pop.sigma);
      next.push(child);
    }
    if (tex) {
      if (tex.fresh) {
        const sk = pop.teamSkillSeed && pop.teamSkillSeed.length ? this.skillBrains(s, pop.teamSkillSeed, pop.sigma0 * 0.6).slice(0, 4) : [];
        pop.teamSkillSeed = null;
        for (let i = 0; i < B; i++) next.push(i < sk.length ? sk[i] : i % 2 || !pop.bestEver ? this.randomBrain() : this.mutate(pop.bestEver.w, pop.sigma0 * 3, 0.35));
      }
      else {
        const E = []; for (let k = P - B; k < P; k++) E.push(k);
        E.sort((a, b) => pop.fit[b] - pop.fit[a]);
        next.push(this.cp(pop.members[E[0]]), this.cp(pop.members[E[1]]));
        const et = () => { let b = E[Math.floor(this.rng() * B)]; for (let i = 0; i < 2; i++) { const c = E[Math.floor(this.rng() * B)]; if (pop.fit[c] > pop.fit[b]) b = c; } return b; };
        while (next.length < P) next.push(this.mutate(pop.members[et()], pop.sigma0 * 1.2));
      }
    }
    pop.members = next.slice(0, P);
    pop.res = new Array(P);
  }
  /* does team A (one brain per slot) beat team B on the same three starts? */
  teamFairWin(WA, WB, seed0) {
    const seeds = [seed0, (this.rng() * 1e9) | 0, (this.rng() * 1e9) | 0];
    const score = Ws => seeds.reduce((acc, sd) => { const W = new SL.World(this.pz, [0, 1, 2].map(q => ({ slot: q, w: Ws[q], role: this.pz.roles[q] })), sd, this.F, this.ban); while (!W.done) W.step(); return acc + W.results.reduce((a, r) => a + r.base, 0); }, 0);
    return score(WA) > score(WB);
  }
  /* team puzzles: the generation's best team run, the team's first solve and the team record */
  teamTrack(gen, newHighlights) {
    const pops = this.pops, P = this.P, timed = this.pz.goal !== 'survive';
    const teamOf = k => pops.reduce((a, p) => a + p.res[k].base, 0);
    let bk = 0; for (let k = 1; k < P; k++) if (teamOf(k) > teamOf(bk)) bk = k;
    let sk = -1; for (let k = 0; k < P; k++) if (pops[0].res[k].success && (sk < 0 || pops[0].res[k].time < pops[0].res[sk].time)) sk = k;
    const k = sk >= 0 ? sk : bk, r0 = pops[0].res[k];
    const score = Math.round(pops.reduce((a, p) => a + p.res[k].score, 0) / 3);
    const spec = this.specOf({ k, slots: [0, 1, 2] });
    this.teamLast = { gen, spec, success: r0.success, time: +(r0.time / 15).toFixed(1), score };
    if (!timed) {
      // survive: the team record is the longest time all three were alive at once (higher is better)
      const allT = q => Math.min(...pops.map(p => p.res[q].score * p.res[q].T / 100));
      let ak = 0; for (let q = 1; q < P; q++) { const d = allT(q) - allT(ak); if (d > 0 || (d === 0 && teamOf(q) > teamOf(ak))) ak = q; }
      const at = allT(ak), aspec = this.specOf({ k: ak, slots: [0, 1, 2] }), tsec = +(at / 15).toFixed(1);
      if (at >= pops[0].res[ak].T - 0.5 && !this.teamFirst) this.teamFirst = { time: tsec, gen: gen + 1 };
      const prev = this.teamRecord;
      if (!prev || at > prev.t) {
        this.teamRecord = { t: at, time: tsec, gen, spec: aspec, surv: true };
        const real = this.prev.team == null || tsec > this.prev.team; if (real) this.prev.team = tsec;
        if (prev && real) {
          newHighlights.push({ gen, slot: 0, score, kind: 'teamRecord', label: `New team record: all three alive for ${tsec}s (+${((at - prev.t) / 15).toFixed(1)}s)`, spec: aspec });
          this.events.push({ type: 'teamRecord', gen, time: tsec, surv: true });
        }
      }
    }
    if (r0.success && timed) {
      if (!this.teamFirst) this.teamFirst = { time: +(r0.time / 15).toFixed(1), gen: gen + 1 };
      const prev = this.teamRecord;
      if (!prev || r0.time < prev.t) {
        this.teamRecord = { t: r0.time, time: +(r0.time / 15).toFixed(1), gen, spec };
        const real = this.prev.team == null || this.teamRecord.time < this.prev.team; if (real) this.prev.team = this.teamRecord.time;
        if (prev) {
          newHighlights.push({ gen, slot: 0, score, kind: real ? 'teamRecord' : 'sess', label: `${real ? 'New team record' : 'Best team run this session'}: ${this.teamRecord.time}s (−${((prev.t - r0.time) / 15).toFixed(1)}s)`, spec });
          if (real) this.events.push({ type: 'teamRecord', gen, time: this.teamRecord.time });
        }
      }
    }
  }
  /* team rethink: when the team as a whole stalls, all three experiment together */
  teamStep(gen, newHighlights) {
    const P = this.P, B = TEAM_BLOCK, pops = this.pops;
    const T = this.team || (this.team = { best: -Infinity, stall: 0, exp: null, count: 0 });
    // once the team has solved the puzzle (now or in an earlier session), all variations refine the winning plan
    if (this.solved || (this.pz.best && this.pz.best.solvedGen >= 0)) {
      if (!T.off) { T.off = true; this.events.push({ type: 'teamOff', gen, cancelled: !!T.exp }); }
      T.exp = null; T.stall = 0;
      return;
    }
    const teamOf = k => pops.reduce((a, p) => a + p.res[k].base, 0);
    const ex = T.exp, M = ex && !ex.fresh ? P - B : P;
    let mk = 0; for (let k = 1; k < M; k++) if (teamOf(k) > teamOf(mk)) mk = k;
    const top = teamOf(mk);
    if (top > T.best + Math.max(1, Math.abs(T.best) * 0.01)) { T.best = top; T.stall = 0; } else T.stall++;
    const say = (line, plan, reason, better) => pops.forEach(p => {
      p.refl = Object.assign({}, p.refl, { line, planText: plan, reason });
      if (better) { (p.reflLog = p.reflLog || []).unshift(Object.assign({}, p.refl, { better: true })); if (p.reflLog.length > 8) p.reflLog.length = 8; }
    });
    if (ex && !ex.fresh) {
      let ek = P - B; for (let k = P - B + 1; k < P; k++) if (teamOf(k) > teamOf(ek)) ek = k;
      if (!ex.bestW || teamOf(ek) > ex.bestScore) { ex.bestScore = teamOf(ek); ex.bestTags = pops.map(p => this.tags.get(p.members[ek]) || null); ex.bestW = pops.map(p => Float32Array.from(p.members[ek])); ex.bestSpec = this.specOf({ k: ek, slots: [0, 1, 2] }); }
      ex.left = ex.window - (gen - ex.gen);
      if (gen - ex.gen >= ex.window) {
        T.exp = null;
        const cur = pops.map(p => p.bestEver ? p.bestEver.w : p.members[0]);
        if (this.teamFairWin(ex.bestW, cur, ex.bestSpec.seed) && this.confirmTeam(ex.bestW)) {
          pops.forEach((p, s) => { p.bestEver = { w: ex.bestW[s], score: p.bestEver ? p.bestEver.score : 0, gen }; p.inject = ex.bestW[s]; p.stall = 0; });
          T.best = Math.max(T.best, ex.bestScore); T.stall = 0;
          this.events.push({ type: 'teamBreakthrough', gen, spec: ex.bestSpec });
          newHighlights.push({ gen, slot: 0, score: pops[0].refl ? pops[0].refl.score : 0, kind: 'team', label: 'Team experiment beat the old team plan', spec: ex.bestSpec });
          const skillsUsed = (ex.bestTags || []).map((t, s) => t ? `${this.crew[s].name}'s ${SL.TRICKS[t.slice(6)][0]} skill` : null).filter(Boolean);
          if (skillsUsed.length) this.events.push({ type: 'skillWorked', gen, slot: (ex.bestTags || []).findIndex(Boolean), skill: ex.bestTags.find(Boolean).slice(6), spec: ex.bestSpec, team: true });
          say(`Our team experiment worked: the new joint plan beat our old one on the same three starts, so all three of us are switching to it.${skillsUsed.length ? ' It grew out of ' + join(skillsUsed) + '.' : ''}`, 'Next: refining the new team plan together.', 'teamWin', true);
        } else {
          this.events.push({ type: 'teamRevert', gen });
          say(`Our ${ex.window}-generation team experiment didn't beat our usual plan, so we're dropping it and sticking with what works.`, 'Next: back to the team plan; we\'ll try again if we stall.', 'teamDrop', false);
        }
      }
    }
    if (!T.exp && T.stall >= TEAM_PATIENCE) {
      T.exp = { gen, window: TEAM_WINDOW, fresh: true, left: TEAM_WINDOW }; T.stall = 0; T.count++;
      pops.forEach((p, s) => { p.boosts.novelty += 0.4; p.teamSkillSeed = this.pickSkills(s, 2); });
      this.events.push({ type: 'teamRethink', gen });
      say(`The whole team has been stuck for ${TEAM_PATIENCE} generations. All three of us are trying something new together for the next ${TEAM_WINDOW}, while our usual plan keeps running.`, 'Next: team experiment, with partners changing at the same time.', 'teamStart', false);
    }
  }
  /* run one episode with slot s using brain w (other agents as in spec) */
  runOne(spec, s, w, seed, record) {
    const sd = seed == null ? spec.seed : seed;
    const specs = spec.specs.map(x => x.slot === s ? Object.assign({}, x, { w }) : x);
    const W = new SL.World(this.pz, specs, sd, this.F, this.ban);
    if (record) W.rec = { slot: s, X: [], O: [], T: [] };
    let n = 0; while (!W.done && n < 20000) { W.step(); n++; }
    return { r: W.results.find(q => q.slot === s), rec: W.rec, spec: { ban: this.ban, seed: sd, specs: specs.map(x => Object.assign({}, x, { w: Float32Array.from(x.w) })) } };
  }
  /* ----- keeping the best brain honest (timed puzzles) -----
     A few lucky starts must not replace a good brain, so once the kept best can solve the puzzle, whatever wants its place
     first wins a quick test and then has to be clearly better on 40 fresh starts. Survive and tag have their own rules. */
  steadyOn() { return !this.adv && this.pz.goal !== 'survive' && G.STEADY_GATE !== false; }
  /* brain w in slot s plays one start (v: on that variation); on team puzzles alongside the others' kept bests */
  /* ---- games, one at a time or ahead of time on other cores (par.js) ----
     game(): the result of one game. ahead(): "these are the next games I'll ask for, in this order". Nothing about the outcome depends on it */
  playGame(g) { const W = new SL.World(g.v ? g.v.pz : this.pz, g.specs, g.sd, g.v ? g.v.F : this.F, this.ban); let n = 0; while (!W.done && n < 20000) { W.step(); n++; } return W.results; }
  game(specs, sd, v) {
    const k = this.look; v = v || null;
    if (k) { const g = k.L[k.i]; if (g && g.sd === sd && (g.v || null) === v && g.specs.length === specs.length && g.specs.every((q, i) => q.w === specs[i].w && q.slot === specs[i].slot)) { const r = k.R[k.i++]; if (k.i === k.L.length) this.look = null; return r; } this.look = null; }
    return this.playGame({ specs, sd, v });
  }
  ahead(L) { if (!this.par || !this.par.games) return; const R = this.par.games(this, L); this.look = R ? { L, R, i: 0 } : null; }
  get helped() { return !!(this.par && this.par.games && this.par.ready); }
  /* what the next calls would draw, without drawing it */
  peek(f) { const a = this.rng.at(), r = f(); this.rng.to(a); return r; }
  peekSeeds(n) { return this.peek(() => Array.from({ length: n }, () => (this.rng() * 1e9) | 0)); }
  teamSpecs(Ws) { return [0, 1, 2].map(q => ({ slot: q, w: Ws[q], role: this.pz.roles[q] })); }
  onSpecs(s, w) { const kb = q => this.pops && this.pops[q].bestEver ? this.pops[q].bestEver.w : this.pops[q].members[0]; return (this.mode === 'race' ? [s] : [0, 1, 2]).map(q => ({ slot: q, w: q === s ? w : kb(q), role: this.pz.roles[q] })); }
  playOn(s, w, sd, v) {
    return this.game(this.onSpecs(s, w), sd, v).find(r => r.slot === s);
  }
  /* what a run is worth when judging reliability: solving it counts most, speed a little, getting close hardly at all */
  runVal(r) { if (this.shopTeam() && !r.success) return 0.008 * r.score; return r.success ? 1 + 0.3 * (1 - r.time / r.T) : 0.004 * r.score; }
  /* with variations on, half of every test is the level itself and half its variations */
  testAt(i) { const sd = (this.rng() * 1e9) | 0, V = this.vars; return { sd, v: V.length && i % 2 ? V[(i >> 1) % V.length] : null }; }
  mixSeeds(n) { return Array.from({ length: (n || 1) * 2 * Math.max(1, this.vars.length) }, (_, i) => this.testAt(i)); }
  /* tests i..n-1 as they'll be drawn, each played by brain a, then by brain b */
  aheadPairs(s, wa, wb, i, n) { if (!this.helped) return; const T = this.peek(() => { const o = []; for (let k = i; k < n; k++) o.push(this.testAt(k)); return o; }); this.ahead(T.flatMap(t => [{ specs: this.onSpecs(s, wa), sd: t.sd, v: t.v }, { specs: this.onSpecs(s, wb), sd: t.sd, v: t.v }])); }
  mixScore(s, w, tests) { if (this.helped) this.ahead(tests.map(t => ({ specs: this.onSpecs(s, w), sd: t.sd, v: t.v }))); return { v: tests.reduce((a, t) => a + this.runVal(this.playOn(s, w, t.sd, t.v)), 0) }; }
  confirm(s, wa, wb, N = 40) {
    if (!this.steadyOn() || !this.steady || !this.steady[s] || !(this.steady[s].ok + this.steady[s].vok)) return true; // nothing solid to protect yet
    let sum = 0, sq = 0;
    for (let i = 0; i < N; i++) {
      if (i === 0) this.aheadPairs(s, wa, wb, 0, 10); else if (i === 10) this.aheadPairs(s, wa, wb, 10, N);
      const t = this.testAt(i), d = this.runVal(this.playOn(s, wa, t.sd, t.v)) - this.runVal(this.playOn(s, wb, t.sd, t.v)); sum += d; sq += d * d;
      if (i === 9 && sum <= 0) return false;
    }
    if (!(sum > 0 && sum > 1.5 * Math.sqrt(Math.max(0, sq - sum * sum / N)))) return false;
    // last word: on the fixed starts of the steady rating it can't score below the best that's been measured, so the rating never goes down
    // (with variations on, neither the level alone nor the level and its variations together may go down)
    const r = this.steadyOf(s, wa), all = r.ok + r.vok, cur = this.steady[s];
    if (this.rareWins(cur)) { if (r.val < (cur.val || 0)) return false; }
    else if (all < (cur.top || 0) || r.ok < (cur.topOk || 0)) return false;
    // final exam: over thousands of generations a few challengers get this far on luck, so both play 400 starts nobody has seen.
    // The new one has to be better by more than chance, and with variations on, no worse on the level itself
    let d = 0, dd = 0, lvl = 0; const M = this.shopTeam() ? 200 : 400;
    for (let i = 0; i < M; i++) {
      if (i === 0) this.aheadPairs(s, wa, wb, 0, 100); else if (i === 100) this.aheadPairs(s, wa, wb, 100, M);
      const t = this.testAt(i), A = this.playOn(s, wa, t.sd, t.v), B = this.playOn(s, wb, t.sd, t.v), x = this.runVal(A) - this.runVal(B); d += x; dd += x * x; if (!t.v) lvl += (A.success ? 1 : 0) - (B.success ? 1 : 0);
      if (i === 99 && d <= 0) return false;
    }
    return d > 0 && d > Math.sqrt(Math.max(0, dd - d * d / M)) && (lvl >= -2 || this.rareWins(cur));
  }
  /* a team experiment swaps all three brains at once: if the current team can solve the puzzle, the new one has to solve it more often on the fixed 200 starts */
  confirmTeam(Ws) {
    const cur = this.steady && this.steady[0]; if (!this.steadyOn() || !cur || !cur.ok) return true;
    let ok = 0; if (this.helped) this.ahead(SL.STEADY_SEEDS.map(sd => ({ specs: this.teamSpecs(Ws), sd }))); for (const sd of SL.STEADY_SEEDS) if (this.game(this.teamSpecs(Ws), sd)[0].success) ok++;
    if (ok <= cur.ok && !this.rareWins(cur)) return false; // while wins are rare the exam below, which counts progress, decides
    // the same final exam single brains face: 400 starts nobody has seen, against the current team
    const cw = this.pops.map(p => p.bestEver && p.bestEver.w); if (!cw.every(Boolean)) return true;
    const run = (W3, sd) => this.runVal(this.game(this.teamSpecs(W3), sd)[0]), soon = (i, n) => { if (this.helped) this.ahead(this.peek(() => { const o = []; for (; i < n; i++) o.push(this.testAt(i).sd); return o; }).flatMap(sd => [{ specs: this.teamSpecs(Ws), sd }, { specs: this.teamSpecs(cw), sd }])); };
    let d = 0, dd = 0; const M = 400;
    for (let i = 0; i < M; i++) { if (i === 0) soon(0, 100); else if (i === 100) soon(100, M); const sd = this.testAt(i).sd, x = run(Ws, sd) - run(cw, sd); d += x; dd += x * x; if (i === 99 && d <= 0) return false; }
    return d > 0 && d > Math.sqrt(Math.max(0, dd - d * d / M));
  }
  /* tryouts: one generation's result is mostly luck and speed, so a reliable variation can sit in the group unnoticed.
     Everyone plays the same 8 starts, the best 6 play 16 more, the best 2 play 40 more, and the winner faces the kept best. */
  tryout(s) {
    let L = this.pops[s].members.slice(this.pops[s].hofIn ? 1 : 0).map(w => ({ w, v: 0, n: 0 }));
    for (const [n, keep] of [[8, 6], [16, 2], [40, 1]]) {
      const T = Array.from({ length: n }, (_, i) => this.testAt(i));
      if (this.helped) this.ahead(L.flatMap(m => T.map(t => ({ specs: this.onSpecs(s, m.w), sd: t.sd, v: t.v }))));
      for (const m of L) { for (const t of T) m.v += this.runVal(this.playOn(s, m.w, t.sd, t.v)); m.n += n; }
      L = L.sort((a, b) => b.v - a.v).slice(0, keep);
    }
    return L[0].w;
  }
  /* every 25 generations the best all-round brains of the generation challenge the kept best */
  steadyStep(gen) {
    if (!this.steadyOn() || (gen + 1) % (this.shopTeam() ? 10 : 25)) return;
    const turn = this.shopTeam() ? Math.floor((gen + 1) / 10) % 3 : -1; // team hordes: more often, one AI's group at a time
    for (let s = 0; s < 3; s++) {
      if (turn >= 0 && s !== turn) continue;
      const pop = this.pops[s]; if (!pop.bestEver || !this.steady || !this.steady[s]) continue;
      if (this.steady[s].ok && this.steady[s].ok <= 0.97 * this.steady[s].n) { const w = this.tryout(s); pop.scout = Float32Array.from(w); // the most reliable one stays in the group as a stepping stone, even if it can't beat the kept best yet
        if (this.confirm(s, w, pop.bestEver.w, 100)) pop.bestEver = { w: Float32Array.from(w), score: pop.bestEver.score, gen }; continue; }
      const tests = this.mixSeeds(this.vars.length ? 2 : 10); let top = this.mixScore(s, pop.bestEver.w, tests).v, w = null;
      for (const k of pop.fit.map((_, i) => i).sort((a, b) => pop.fit[b] - pop.fit[a]).slice(0, 3)) { const v = this.mixScore(s, pop.members[k], tests).v; if (v > top) { top = v; w = pop.members[k]; } }
      if (w && this.confirm(s, w, pop.bestEver.w)) pop.bestEver = { w: Float32Array.from(w), score: pop.bestEver.score, gen };
    }
  }
  /* the steady rating: how often each kept best solves the puzzle on the same 200 starts every time (100 on the level and 100 on its variations when those are on) */
  /* how often they solve (or survive) it over time: one entry whenever it changes. v: share per AI (the same for all on team puzzles), x: on variations */
  logRate(gen) {
    let v = null, x = null;
    if (this.steadyOn()) { const T = this.steady; if (T && T.some(Boolean)) { v = T.map(r => r ? +(r.ok / r.n).toFixed(3) : null); if (this.vars.length) x = T.map(r => r ? +(r.vok / r.n).toFixed(3) : null); } }
    else if (this.pz.goal === 'survive') { const n = SL.SURV_SEEDS.length; if (this.survTeamNow != null) v = [0, 1, 2].map(() => +(this.survTeamNow / n).toFixed(3)); else if (this.survSoloNow && this.survSoloNow.some(k => k != null)) v = this.survSoloNow.map(k => k == null ? null : +(k / n).toFixed(3)); }
    const key = v && JSON.stringify([v, x]); if (!v || key === this.rateKey) return;
    this.rateKey = key; this.rates.push(x ? { g: gen, v, x } : { g: gen, v });
  }
  steadyOf(s, w) {
    // the starts never change, so the same brain (with the same partners) always gets the same answer: no need to play them again
    const kb = this.mode === 'race' ? [w] : [0, 1, 2].map(q => q === s ? w : this.pops[q].bestEver ? this.pops[q].bestEver.w : this.pops[q].members[0]), c = this.rated || (this.rated = [null, null, null]);
    const same = (a, b) => { if (a === b) return true; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
    if (c[s] && c[s].kb.every((x, i) => same(x, kb[i]))) return Object.assign({}, c[s].r);
    const r = this.steadyPlay(s, w); c[s] = { kb: kb.map(x => Float32Array.from(x)), r }; return Object.assign({}, r);
  }
  steadyPlay(s, w) {
    const seeds = this.vars.length ? SL.STEADY_SEEDS.slice(0, 100) : SL.STEADY_SEEDS, r = { ok: 0, vok: 0, n: seeds.length, t: null, val: 0 }; let tm = 0;
    if (this.helped) this.ahead(seeds.flatMap((sd, i) => [{ specs: this.onSpecs(s, w), sd, v: null }].concat(this.vars.length ? [{ specs: this.onSpecs(s, w), sd, v: this.vars[i % this.vars.length] }] : [])));
    seeds.forEach((sd, i) => { const q = this.playOn(s, w, sd); r.val += this.runVal(q); if (q.success) { r.ok++; tm += q.time; } if (this.vars.length && this.playOn(s, w, sd, this.vars[i % this.vars.length]).success) r.vok++; });
    if (r.ok) r.t = +(tm / r.ok / 15).toFixed(1); // its average time when it does solve it
    return r;
  }
  rateSteady(gen) {
    if (!this.steadyOn()) return;
    const kb = this.pops.map(p => p.bestEver && p.bestEver.w), was = this.steadyFor || [null, null, null], old = this.steady || [null, null, null];
    if (this.steady && kb.every((w, s) => w === was[s])) return; // starts are fixed, so only a changed brain needs re-testing
    const team = this.mode !== 'race', out = old.slice(), done = was.slice(), any = kb.some((w, s) => w !== was[s]);
    for (let s = 0; s < 3; s++) {
      if (!kb[s] || (team ? !any : was[s] === kb[s])) continue;
      if (gen >= 0 && this.pops[s].solvedGen < 0 && !(old[s] && old[s].ok)) continue; // not solved yet: nothing to rate
      done[s] = kb[s];
      if (this.mode === 'shared' && s && out[0] && out[0].at === gen) { out[s] = out[0]; continue; } // the team succeeds or fails together
      const r = this.steadyOf(s, kb[s]); 
      // a clearly better brain is the moment that matters most, so it gets a highlight with a run it solves
      if (old[s] && gen >= 0 && r.ok - old[s].ok >= 0.03 * r.n) { const i = SL.STEADY_SEEDS.findIndex(sd => this.playOn(s, kb[s], sd).success); if (i >= 0) this.highlights.push({ gen, slot: s, score: 100, kind: 'better', label: `Better ${team && this.mode === 'shared' ? 'team' : 'brain'}: solves it ${Math.round(100 * old[s].ok / r.n)}% → ${Math.round(100 * r.ok / r.n)}% of the time`, spec: { ban: this.ban, seed: SL.STEADY_SEEDS[i], specs: (team ? [0, 1, 2] : [s]).map(q => ({ slot: q, w: Float32Array.from(kb[q]), role: this.pz.roles[q] })) } }); }
      out[s] = Object.assign(r, { at: gen, since: gen, from: old[s] ? old[s].from : r.ok, top: Math.max(r.ok + r.vok, old[s] ? old[s].top : 0), topOk: Math.max(r.ok, old[s] ? old[s].topOk || 0 : 0) });
    }
    this.steady = out; this.steadyFor = done;
  }
  /* does brain wa beat brain wb on the same three starts? */
  fairWin(s, wa, wb, spec) {
    if (this.vars.length) { const seeds = this.mixSeeds(); return this.mixScore(s, wa, seeds).v > this.mixScore(s, wb, seeds).v && this.confirm(s, wa, wb); }
    if (this.pz.goal === 'survive' && G.SURV_GATE !== false && this.survSolved(s)) return this.survTeamMode() ? false : this.survWin(s, wa, wb, spec); // team survive: changes go through teamSurvStep
    const seeds = [spec.seed, (this.rng() * 1e9) | 0, (this.rng() * 1e9) | 0];
    // team puzzles: a change only counts if the whole team (with partners' kept bests) does better
    if (this.teamPz) return this.teamScore(s, wa, seeds) > this.teamScore(s, wb, seeds) && this.confirm(s, wa, wb);
    if (this.pz.goal === 'tag') {
      // tag: the kept best has to be good in both roles, so test with each AI starting as 'it' once (against the others' kept best)
      let a = 0, b = 0;
      seeds.forEach((sd, i) => { const it = (s + i) % 3; a += this.vsBest(s, wa, sd, null, false, it).r.base; b += this.vsBest(s, wb, sd, null, false, it).r.base; });
      return a > b;
    }
    let a = 0, b = 0;
    for (const sd of seeds) { a += this.runOne(spec, s, wa, sd).r.base; b += this.runOne(spec, s, wb, sd).r.base; }
    return a > b && this.confirm(s, wa, wb);
  }
  /* survive, once solved (AIs rated alone): the goal is surviving the whole clock as often as possible. A challenger must
     survive more often than the kept best on 8 fresh starts and beat the kept best's long-run rate, then confirm it clearly on 48 more.
     Team survive puzzles don't use this: the three test changes together (teamSurvStep) */
  survTeamMode() { const need = this.pz.surviveNeed || (this.mode === 'shared' ? 'all' : 'self'); return this.pz.goal === 'survive' && this.mode !== 'race' && need === 'all'; }
  /* team survive, once solved: the three test changes together. Every 3 generations the training match where the most AIs
     survived offers two candidate teams (all three of its brains, and the survivors' brains with the others' kept bests).
     The better one must beat the kept-best team on 8 fresh starts, then confirm it on 96 more: clearly more survival points (by 2 standard errors)
     (3 per start where everyone survived, plus 1 per AI that did), never fewer starts where everyone survived, and above the
     kept-best team's long-run rate. If it passes, all three adopt their brains from it at once. */
  /* team survival below 97%: the same help the timed levels get (failed starts, tryouts, a stepping stone) */
  survWeak() { return G.SURV_GATE !== false && this.survTeamMode() && this.survSolved(0) && this.survTeamNow != null && this.survTeamNow <= 0.97 * SL.SURV_SEEDS.length && this.pops.every(p => p.bestEver); }
  keptTeam(s, w) { return [0, 1, 2].map(q => q === s ? w : this.pops[q].bestEver.w); }
  teamWorld(Ws, sd) { return new SL.World(this.pz, [0, 1, 2].map(q => ({ slot: q, w: Ws[q], role: this.pz.roles[q] })), sd, this.F, this.ban); }
  aheadTeams(Ts, sds) { if (this.helped) this.ahead(sds.flatMap(sd => Ts.map(Ws => ({ specs: this.teamSpecs(Ws), sd })))); }
  teamAlive(Ws, sd) { const n = this.game(this.teamSpecs(Ws), sd).filter(r => !r.out).length; return { u: (n === 3 ? 3 : 0) + n, t: n === 3 ? 1 : 0 }; }
  survHard() { const kb = this.keptTeam(-1); for (let i = 0; i < 12; i++) { if (i % 4 === 0) this.aheadTeams([kb], this.peekSeeds(4)); const sd = (this.rng() * 1e9) | 0; if (!this.teamAlive(kb, sd).t) return sd; } return null; }
  /* is team A really better than team B? 100 fresh starts to get in, 300 more to be sure, and the steady rating may not drop */
  survExam(A, B) {
    let d = 0, dd = 0, t = 0, n = 0;
    for (const [N, z] of [[100, 1], [300, 1.5]]) {
      for (let i = 0; i < N; i++) { if (n === 0) this.aheadTeams([A, B], this.peekSeeds(25)); else if (n === 25 || (i === 0 && n)) this.aheadTeams([A, B], this.peekSeeds(N - i)); const sd = (this.rng() * 1e9) | 0, a = this.teamAlive(A, sd), b = this.teamAlive(B, sd), x = a.u - b.u; d += x; dd += x * x; t += a.t - b.t; n++; if (i === 24 && n === 25 && d <= 0) return false; }
      if (!(d > 0 && t >= 0 && d > z * Math.sqrt(Math.max(0, dd - d * d / n)))) return false;
    }
    this.aheadTeams([A], SL.SURV_SEEDS); return SL.SURV_SEEDS.reduce((k, sd) => k + this.teamAlive(A, sd).t, 0) >= this.survTeamNow;
  }
  /* every 10 generations one AI's whole group gets a tryout next to the others' best brains; the winner stays as a stepping stone and may challenge */
  survTryout(gen) {
    if (!this.survWeak() || (gen + 1) % 10) return;
    const s = ((gen + 1) / 10) % 3, pop = this.pops[s], kb = this.keptTeam(-1);
    let L = pop.members.slice(pop.hofIn ? 1 : 0).map(w => ({ w, v: 0 }));
    for (const [n, keep] of [[8, 6], [16, 2], [40, 1]]) { const T = Array.from({ length: n }, () => (this.rng() * 1e9) | 0); if (this.helped) this.ahead(L.flatMap(m => { const Ws = this.keptTeam(s, m.w); return T.map(sd => ({ specs: this.teamSpecs(Ws), sd })); })); for (const m of L) for (const sd of T) m.v += this.teamAlive(this.keptTeam(s, m.w), sd).u; L = L.sort((a, b) => b.v - a.v).slice(0, keep); }
    const w = Float32Array.from(L[0].w); pop.scout = w;
    if (this.survExam(this.keptTeam(s, w), kb)) { pop.bestEver = { w: Float32Array.from(w), score: pop.bestEver.score, gen }; pop.inject = pop.bestEver.w; this.tsPending = { names: [this.crew[s].name], spec: null }; }
  }
  teamSurvStep(gen, newHighlights) {
    if (this.survWeak()) { this.survTryout(gen); if (this.tsPending) return; }
    if (!this.survTeamMode() || G.SURV_GATE === false || !this.survSolved(0)) return;
    if (gen - (this.tsTry ?? -9) < 3) return;
    const pops = this.pops, P = this.P, pz = this.pz;
    const surv = k => pops.reduce((a, p) => a + (p.res[k] && !p.res[k].out ? 1 : 0), 0), tb = k => pops.reduce((a, p) => a + p.res[k].base, 0);
    let bk = 0; for (let k = 1; k < P; k++) if (surv(k) > surv(bk) || (surv(k) === surv(bk) && tb(k) > tb(bk))) bk = k;
    if (!surv(bk)) return;
    this.tsTry = gen;
    const kb = pops.map(p => p.bestEver ? p.bestEver.w : p.members[0]);
    const full = pops.map(p => p.members[bk]), mix = pops.map((p, q) => p.res[bk].out ? kb[q] : p.members[bk]);
    const same = (A, B) => A.every((w, q) => w === B[q]);
    const cands = [full]; if (!same(mix, full) && !same(mix, kb)) cands.push(mix);
    if (same(full, kb)) return;
    const play = (Ws, seeds) => (this.aheadTeams([Ws], seeds), seeds).reduce((acc, sd) => {
      const n = this.game(this.teamSpecs(Ws), sd).filter(r => !r.out).length, u = (n === 3 ? 3 : 0) + n; acc.u += u; acc.t += n === 3 ? 1 : 0; acc.per.push(u); return acc;
    }, { u: 0, t: 0, per: [] });
    const fresh = n => { const a = []; for (let i = 0; i < n; i++) a.push((this.rng() * 1e9) | 0); return a; };
    // the kept-best team's long-run rate: measured on 64 fresh starts when it takes over, then added to by every confirmation
    // (never by the first 8 starts: a challenger only gets past them when the kept best did badly there, so they'd drag it down)
    if (!this.tsStat || !same(this.tsStat.ws, kb)) { const m = play(kb, fresh(64)); this.tsStat = { ws: kb.slice(), ok: m.u, n: 64 }; }
    const st = this.tsStat;
    const s1 = fresh(8), k1 = play(kb, s1);
    let best = null, bu = -1; for (const C of cands) { const r = play(C, s1); if (r.u > bu) { bu = r.u; best = C; } }
    if (!(bu > k1.u && bu / 8 > st.ok / st.n)) return;
    const NC = G.SURV_NC || 96, s2 = fresh(NC), c2 = play(best, s2), k2 = play(kb, s2); st.ok += k2.u; st.n += NC;
    // with three AIs one start can swing from nobody to everyone surviving, so the gain on the same starts has to be clear:
    // 2 standard errors on 96 starts (looser tests let through changes that were worse on 300 other starts)
    const d = c2.per.map((u, i) => u - k2.per[i]), md = d.reduce((a, b) => a + b, 0) / NC;
    const se = Math.sqrt(d.reduce((a, b) => a + (b - md) ** 2, 0) / (NC - 1) / NC) || 1 / NC;
    if (this.survWeak() ? !(md > se && c2.t >= k2.t && this.survExam(best, kb)) : !(md > (G.SURV_Z ?? 2) * se && c2.t >= k2.t && c2.u / NC > st.ok / st.n)) return;
    pops.forEach((p, q) => { if (best[q] !== kb[q]) { p.bestEver = { w: Float32Array.from(best[q]), score: p.bestEver ? p.bestEver.score : 0, gen }; p.inject = p.bestEver.w; } });
    const changed = best.map((w, q) => w !== kb[q] ? this.crew[q].name : null).filter(Boolean);
    this.tsPending = { names: changed, spec: this.specOf({ k: bk, slots: [0, 1, 2] }) }; // the pop-up comes from the rating check that follows (survCheck)
  }
  survSolved(s) {
    const need = this.pz.surviveNeed || (this.mode === 'shared' ? 'all' : 'self');
    if (this.mode !== 'race' && need === 'all') return !!(this.solved || this.teamFirst || this.survTeam || (this.pz.best && this.pz.best.solvedGen >= 0));
    return this.pops[s].solvedGen >= 0 || this.survSolvedBefore[s];
  }
  survWin(s, wa, wb, spec) {
    // each AI rated alone (race, or "Alone" in a shared arena with the others' kept bests): 1 point per start it survives
    const pz = this.pz, pop = this.pops[s];
    const per = (w, seeds) => (this.helped && this.ahead(seeds.map(sd => ({ specs: this.onSpecs(s, w), sd }))), seeds).map(sd => {
      const specs = this.mode === 'race' ? [{ slot: s, w, role: pz.roles[s] }] : [0, 1, 2].map(q => ({ slot: q, w: q === s ? w : (this.pops[q].bestEver ? this.pops[q].bestEver.w : this.pops[q].members[0]), role: pz.roles[q] }));
      return this.game(specs, sd).find(r => r.slot === s).out ? 0 : 1;
    }), sum = a => a.reduce((x, y) => x + y, 0), play = (w, seeds) => sum(per(w, seeds));
    const fresh = n => { const a = []; for (let i = 0; i < n; i++) a.push((this.rng() * 1e9) | 0); return a; };
    // the kept best's long-run rate: measured on 32 fresh starts when it takes over, then added to by every confirmation
    // (never by the first 8 starts: a challenger only gets past them when the kept best did badly there)
    if (!pop.survStat || pop.survStat.w !== wb) pop.survStat = { w: wb, ok: play(wb, fresh(32)), n: 32 };
    const st = pop.survStat;
    const s1 = [spec.seed, ...fresh(7)], a1 = play(wa, s1), b1 = play(wb, s1);
    if (!(a1 > b1 && a1 / 8 > st.ok / st.n)) return false;
    // promising: judged on 48 more starts only (the first 8 picked the challenger, so they flatter it). It has to win clearly
    // on the same starts (2 standard errors; with a looser test, slightly worse brains slipped through over many tries)
    const NC = 48, s2 = fresh(NC), pa = per(wa, s2), pb = per(wb, s2), a2 = sum(pa), b2 = sum(pb);
    st.ok += b2; st.n += NC;
    const d = pa.map((x, i) => x - pb[i]), md = sum(d) / NC, se = Math.sqrt(sum(d.map(x => (x - md) ** 2)) / (NC - 1) / NC) || 1 / NC;
    return md > 2 * se && a2 / NC > st.ok / st.n;
  }
  /* behavior cloning: nudge brain w0 to reproduce recorded (senses -> actions) pairs */
  imitate(w0, data, epochs, lr) {
    const IN = SL.IN, H = SL.HID, O = SL.OUT, oB1 = IN * H, oW2 = oB1 + H, oB2 = oW2 + H * O;
    const w = Float32Array.from(w0), h = new Float32Array(H), o = new Float32Array(O), dO = new Float32Array(O), dH = new Float32Array(H), oU = SL.NWF, mem = SL.MEMORY;
    const idx = data.map((_, i) => i);
    for (let ep = 0; ep < epochs; ep++) {
      for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      for (const n of idx) {
        const { x, y, wt, hp } = data[n];
        for (let j = 0; j < H; j++) { let a = 0; const b = j * IN; for (let i = 0; i < IN; i++) a += w[b + i] * x[i]; if (hp && mem) { const u = oU + j * H; for (let k = 0; k < H; k++) a += w[u + k] * hp[k]; } h[j] = Math.tanh(a + w[oB1 + j]); }
        for (let k = 0; k < O; k++) { let a = 0; const b = oW2 + k * H; for (let j = 0; j < H; j++) a += w[b + j] * h[j]; o[k] = Math.tanh(a + w[oB2 + k]); }
        for (let k = 0; k < O; k++) dO[k] = (o[k] - y[k]) * (1 - o[k] * o[k]) * wt * lr;
        dH.fill(0);
        for (let k = 0; k < O; k++) { const b = oW2 + k * H; for (let j = 0; j < H; j++) { dH[j] += w[b + j] * dO[k]; w[b + j] -= dO[k] * h[j]; } w[oB2 + k] -= dO[k]; }
        for (let j = 0; j < H; j++) { const g = dH[j] * (1 - h[j] * h[j]), b = j * IN; for (let i = 0; i < IN; i++) w[b + i] -= g * x[i]; w[oB1 + j] -= g; if (hp && mem) { const u = oU + j * H; for (let k = 0; k < H; k++) w[u + k] -= g * hp[k]; } }
      }
    }
    return w;
  }
  /* compare leg times of the winning and losing brain; teach the winner the loser's fastest leg; keep it only if it tests better */
  borrow(s, winW, loseW, spec) {
    if (this.adv || this.pz.goal === 'survive') return null;
    const A = this.runOne(spec, s, winW, null, true), B = this.runOne(spec, s, loseW, null, true);
    const la = A.r.legs, lb = B.r.legs;
    const dur = (L, i) => (L[i] < 0 || (i > 0 && L[i - 1] < 0)) ? null : L[i] - (i ? L[i - 1] : 0);
    let leg = -1, save = 0;
    for (let i = 0; i < 4; i++) { const da = dur(la, i), db = dur(lb, i); if (da == null || db == null) continue; if (da - db > save) { save = da - db; leg = i; } }
    if (leg < 0 || save < 3) return null;
    // study the faster leg plus any earlier leg where the source set things up (moved or built something)
    const span = SL.withSetup([leg], B.r).filter(i => lb[i] >= 0 && la[i] >= 0);
    const lo = Math.min(...span), hi = Math.max(...span);
    const t0b = lo ? lb[lo - 1] : 0, t1b = lb[hi], t0a = lo ? la[lo - 1] : 0, t1a = la[hi];
    const legData = [], keep = [];
    B.rec.T.forEach((t, k) => { if (t >= t0b && t <= t1b) legData.push({ x: B.rec.X[k], y: B.rec.O[k], hp: B.rec.Hp[k], wt: 1 }); });
    A.rec.T.forEach((t, k) => { if (t < t0a || t > t1a) keep.push({ x: A.rec.X[k], y: A.rec.O[k], hp: A.rec.Hp[k], wt: 1 }); });
    if (legData.length < 3) return null;
    const boost = Math.min(4, Math.max(1, keep.length / legData.length));
    for (const d of legData) d.wt = boost;
    const H = this.imitate(winW, legData.concat(keep), 40, 0.03);
    const seeds = [spec.seed, (this.rng() * 1e9) | 0, (this.rng() * 1e9) | 0];
    let hs = 0, ws = 0, hr = null;
    for (const sd of seeds) { const h = this.runOne(spec, s, H, sd), w = this.runOne(spec, s, winW, sd); hs += h.r.base; ws += w.r.base; if (sd === spec.seed) hr = h; }
    if (this.teamPz) { hs = this.teamScore(s, H, seeds); ws = this.teamScore(s, winW, seeds); }
    if (this.vars.length && hs > ws) { const m = this.mixSeeds(); if (this.mixScore(s, H, m).v < this.mixScore(s, winW, m).v) hs = ws; }
    if (hs > ws && !this.confirm(s, H, winW)) hs = ws;
    return { ok: hs > ws, leg, saved: +(save / 15).toFixed(1), H, prevW: winW, spec: hr.spec, srcSpec: B.spec, gain: (hs - ws) / 3, A: A.r, B: B.r };
  }
  /* knowledge sharing: students watch the teacher's best run and study only the legs where the teacher was faster */
  share(t) {
    const pz = this.pz, out = [];
    if (this.adv || pz.goal === 'survive') return out;
    const T = this.pops[t]; if (!T.bestEver) return out;
    // watch the teacher on the start where it set its record (its best performance)
    const tsp = T.recordSpec || T.lastSpec;
    const seed = tsp ? tsp.seed : (this.rng() * 1e9) | 0;
    const mk = (slot, w) => ({ ban: this.ban, seed, specs: this.mode === 'race' ? [{ slot, w, role: pz.roles[slot] }]
      : [0, 1, 2].map(q => ({ slot: q, w: q === slot ? w : (this.pops[q].bestEver ? this.pops[q].bestEver.w : this.pops[q].members[0]), role: pz.roles[q] })) });
    const tname = this.crew[t].name;
    for (let s = 0; s < 3; s++) {
      if (s === t) continue;
      const S = this.pops[s];
      if (!S.bestEver) { out.push({ s, ok: false, why: 'no-brain' }); continue; }
      const specS = mk(s, S.bestEver.w);
      // the teacher demonstrates with the exact brain and start that set its record
      const recW = T.recordSpec ? (T.recordSpec.specs.find(x => x.slot === t) || {}).w : null;
      const A = this.runOne(specS, s, S.bestEver.w, seed, true);
      const B = recW ? this.runOne(T.recordSpec, t, recW, seed, true) : this.runOne(mk(t, T.bestEver.w), t, T.bestEver.w, seed, true);
      const la = A.r.legs, lb = B.r.legs;
      const dur = (L, i) => (L[i] < 0 || (i > 0 && L[i - 1] < 0)) ? null : L[i] - (i ? L[i - 1] : 0);
      const legs = [];
      for (let i = 0; i < 4; i++) {
        const da = dur(la, i), db = dur(lb, i);
        if (db == null) continue;
        if (da == null || da - db >= 3) legs.push({ i, saved: da == null ? null : (da - db) / 15 });
      }
      if (!legs.length) { out.push({ s, ok: false, why: 'nothing' }); continue; }
      const fastSet = new Set(legs.map(l => l.i)), setupAdded = [];
      for (const i of SL.withSetup(legs.map(l => l.i), B.r)) if (!fastSet.has(i) && lb[i] >= 0) { legs.push({ i, saved: null, setup: true }); setupAdded.push(i); }
      legs.sort((x, y) => x.i - y.i);
      const inLeg = (L, t2) => legs.some(({ i }) => { const t0 = i ? L[i - 1] : 0, t1 = L[i]; return t0 >= 0 && t1 >= 0 && t2 >= t0 && t2 <= t1; });
      const teach = [], own = [];
      B.rec.T.forEach((tt, k) => { if (inLeg(lb, tt)) teach.push({ x: B.rec.X[k], y: B.rec.O[k], hp: B.rec.Hp[k], wt: 1 }); });
      A.rec.T.forEach((tt, k) => { if (!inLeg(la, tt)) own.push({ x: A.rec.X[k], y: A.rec.O[k], hp: A.rec.Hp[k], wt: 1 }); });
      if (teach.length < 3) { out.push({ s, ok: false, why: 'nothing' }); continue; }
      const boost = Math.min(4, Math.max(1, own.length / teach.length)); for (const d of teach) d.wt = boost;
      // three study intensities; the best candidate is tested against the student's own best
      const data = teach.concat(own);
      const cands = [30, 80, 160].map(ep => this.imitate(S.bestEver.w, data, ep, 0.03));
      if (G.SHARE_DAGGER !== false) {
        // DAgger-style correction: a plain copy drifts off the teacher's path and can't recover, so the student plays the lesson
        // and the teacher's record brain says what it would have done in the spots the student actually reached (two rounds)
        const tW = recW || T.bestEver.w, hT = new Float32Array(SL.HID), oT = new Float32Array(SL.OUT), hh = new Float32Array(SL.HID);
        let w = cands[1], corr = data.slice();
        for (let round = 0; round < 2; round++) {
          for (const sd of [seed, (this.rng() * 1e9) | 0]) {
            const R = this.runOne(specS, s, w, sd, true); hT.fill(0);
            R.rec.X.forEach((x, k) => { SL.forward(tW, x, oT, hh, hT); hT.set(hh); if (inLeg(R.r.legs, R.rec.T[k])) corr.push({ x, y: Float32Array.from(oT), hp: R.rec.Hp[k], wt: boost }); });
          }
          w = this.imitate(w, corr, 40, 0.03);
        }
        cands.push(w);
      }
      const seeds = [seed, (this.rng() * 1e9) | 0, (this.rng() * 1e9) | 0];
      const mix = this.vars.length ? this.mixSeeds() : null, scoreOf = w => mix ? this.mixScore(s, w, mix).v * 500 : this.teamPz ? this.teamScore(s, w, seeds) : seeds.reduce((a, sd) => a + this.runOne(specS, s, w, sd).r.base, 0);
      const own0 = scoreOf(S.bestEver.w);
      let H = cands[0], hs = -Infinity;
      for (const w of cands) { const v = scoreOf(w); if (v > hs) { hs = v; H = w; } }
      const ok = hs > own0 && this.confirm(s, H, S.bestEver.w);
      if (!ok) S.inject = H; // still worth exploring: evolution keeps testing it over the next generations
      const before = this.runOne(specS, s, S.bestEver.w), after = this.runOne(specS, s, H);
      const ch = SL.describe(after.r, before.r, pz);
      const legTxt = legs.length === 4 ? 'the whole run' : join(legs.map(l => QN[l.i]));
      const setupTxt = setupAdded.length ? ` That included ${join(setupAdded.map(i => QN[i]))}, where ${tname} sets things up by moving or building, because the faster part depends on it.` : '';
      const res = { s, t, ok, legs: legs.map(l => l.i + 1), legTxt, setup: setupAdded.map(i => i + 1), change: ch, spec: after.spec, teacherSpec: B.spec,
        dt: before.r.success && after.r.success ? (before.r.time - after.r.time) / 15 : null, gap: (own0 - hs) / 3 };
      if (!ok) {
        const line = this.teamPz ? `Watched ${tname}'s best run and studied ${legTxt}. Copying it didn't help the team yet, so I'm mixing the lesson into my experiments.` : `Watched ${tname}'s best run and studied ${legTxt}. Copying it didn't beat my own best yet, so I'm mixing the lesson into my experiments.`;
        S.refl = Object.assign({}, S.refl || {}, { line, reason: 'learned', planText: 'Next: testing the lesson alongside my own ideas.' });
      }
      if (ok) {
        S.bestEver = { w: H, score: S.bestEver.score, gen: this.gen }; S.inject = H;
        if (after.r.success && after.r.time < S.bestTime && pz.goal !== 'survive') { S.bestTime = after.r.time; S.recordSpec = after.spec; S.recordGen = this.gen; }
        const line = `Watched ${tname}'s best run and studied ${legTxt === 'the whole run' ? 'the whole run' : legTxt}.${setupTxt} ${ch.length ? 'Now I ' + join(ch) + '.' : 'My run barely changed.'}${res.dt != null && res.dt > 0 ? ` That made me ${fmt(res.dt)}s faster.` : ''}`;
        const entry = { gen: this.gen, reason: 'learned', plan: 'refine', line, planText: 'Next: refining what I picked up from the lesson.', score: S.refl ? S.refl.score : 0, better: true };
        (S.reflLog = S.reflLog || []).unshift(entry); if (S.reflLog.length > 8) S.reflLog.length = 8;
        S.refl = Object.assign({}, S.refl || {}, { line, reason: 'learned', planText: entry.planText });
        this.highlights.push({ gen: this.gen, slot: s, score: entry.score, kind: 'lesson', label: `Learned from ${tname}: ${legTxt}`, spec: after.spec });
        this.highlights.push({ gen: this.gen, slot: t, score: 100, kind: 'lessonSrc', label: `${tname}'s run that ${this.crew[s].name} studied`, spec: B.spec });
      }
      out.push(res);
    }
    return out;
  }
  extend(n) {
    this.cap = this.gen + n; this.solved = this.adv ? null : this.solved;
    if (this.finished) { this.finished = false; this.keepGoing = true; this.roundNew = true; this.startGen(); }
  }
  drain() { const e = this.events; this.events = []; return e; }
}
SL.Trainer = Trainer;
/* what counts as a record for this AI: 'fast' = quickest success (timed puzzles, and the seeker in tag), 'long' = longest survival (hiders in tag) */
/* fixed test starts for survival rates, the same in every session so rates stay comparable */
SL.SURV_SEEDS = Array.from({ length: 60 }, (_, i) => ((i + 1) * 2654435761) % 1000000007);
/* a second fixed set: a new record must also beat the old one here, so one lucky set of starts can't make a record */
SL.STEADY_SEEDS = (() => { const r = SL.mulberry(20261222); return Array.from({ length: 200 }, () => (r() * 1e9) | 0); })(); // timed puzzles: the steady rating
SL.SURV_CONFIRM = Array.from({ length: 60 }, (_, i) => ((i + 101) * 2246822519) % 1000000009);
SL.recKind = (pz, s) => pz.goal === 'tag' ? 'fast' : pz.goal === 'hide' ? (pz.roles[s] === 'seeker' ? 'fast' : 'long') : pz.goal === 'survive' ? null : 'fast';

/* memory consolidation (rehearsal + distillation, after Progress & Compress):
   the career brain only changes if the new one stays at least as good on every puzzle it remembers.
   o = { slot, old, fresh, items: [{ pz, F, name, ws: [w0,w1,w2], isNew }], seed } */
SL.consolidateSteps = function* (o) {
  const s = o.slot, rng = SL.mulberry(o.seed || 12345), helper = { rng };
  const items = o.items.filter(it => it.ws[s]);
  const specsOf = (it, w) => SL.effectiveMode(it.pz) === 'race' ? [{ slot: s, w, role: it.pz.roles[s] }]
    : [0, 1, 2].map(q => ({ slot: q, w: q === s ? w : (it.ws[q] || w), role: it.pz.roles[q] }));
  const play = (it, w, sd, rec) => {
    const W = new SL.World(it.pz, specsOf(it, w), sd, it.F, Object.assign({}, it.pz.banned || {}));
    if (rec) W.rec = { slot: s, X: [], O: [], T: [] };
    let n = 0; while (!W.done && n < 20000) { W.step(); n++; }
    return { r: W.results.find(r => r.slot === s), rec: W.rec };
  };
  // rehearsal data: each remembered brain demonstrates its own puzzle; every puzzle gets equal weight
  const per = [], CAP = Math.max(120, Math.floor(1800 / Math.max(1, items.length)));
  for (const it of items) {
    const d = [];
    for (let k = 0; k < 3; k++) { const p = play(it, it.ws[s], (rng() * 1e9) | 0, true); p.rec.X.forEach((x, i) => d.push({ x, y: p.rec.O[i], hp: p.rec.Hp[i], wt: 1 })); }
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    per.push(d.slice(0, CAP));
  }
  yield;
  const avg = per.reduce((a, d) => a + d.length, 0) / Math.max(1, per.length), data = [];
  per.forEach(d => { const wt = Math.min(4, d.length ? avg / d.length : 1); d.forEach(e => { e.wt = wt; data.push(e); }); });
  const NS = 4, evSeeds = items.map(() => Array.from({ length: NS }, () => (rng() * 1e9) | 0));
  const evalW = w => items.map((it, i) => { let sc = 0, ok = 0; for (const sd of evSeeds[i]) { const r = play(it, w, sd).r; sc += r.score; if (r.success) ok++; } return { sc: sc / NS, ok }; });
  const total = e => e.reduce((a, x) => a + x.sc, 0), solvedN = e => e.filter(x => x.ok > 0).length;
  // blending: copy the remembered brains, then a DAgger-style correction round where the student plays
  // and each puzzle's remembered brain says what it would have done
  const im = Trainer.prototype.imitate, outT = new Float32Array(SL.OUT), hidT = new Float32Array(SL.HID);
  const distill = (w0, epochs) => {
    let w = im.call(helper, w0, data, epochs, 0.03);
    const extra = [];
    items.forEach((it, i) => {
      const wt = Math.min(4, avg / Math.max(1, per[i].length));
      for (let k = 0; k < 2; k++) { const p = play(it, w, (rng() * 1e9) | 0, true), hT = new Float32Array(SL.HID); p.rec.X.forEach((x, j) => { SL.forward(it.ws[s], x, outT, hidT, hT); hT.set(hidT); if (j % 2) return; extra.push({ x, y: Float32Array.from(outT), hp: p.rec.Hp[j], wt }); }); }
    });
    return im.call(helper, w, data.concat(extra), Math.max(8, epochs >> 1), 0.03);
  };
  const ref = o.old ? evalW(o.old) : null;
  yield;
  const cands = [{ w: o.fresh, how: 'new' }];
  if (data.length && items.length > 1) {
    cands.push({ w: distill(o.fresh, 20), how: 'blend' }); yield;
    if (o.old) { cands.push({ w: distill(o.old, 30), how: 'blend' }); yield; }
  }
  let best = null;
  for (const c of cands) {
    c.e = evalW(c.w); c.total = total(c.e);
    // never lose a puzzle the career brain could solve (one slip in four is noise, but it must still solve it), never score lower overall
    const pass = !ref || (c.e.every((x, i) => ref[i].ok === 0 || (x.ok > 0 && x.ok >= ref[i].ok - 1)) && c.total >= total(ref) - 0.5);
    if (pass && (!best || c.total > best.total)) best = c;
  }
  const n = Math.max(1, items.length), newName = (items.find(it => it.isNew) || {}).name;
  const out = { n: items.length, newName, before: ref ? { solved: solvedN(ref), score: Math.round(total(ref) / n) } : null };
  if (!best) {
    // would forget something: keep the old career brain (the new puzzle still lives in its own memory)
    const top = cands.reduce((a, c) => c.total > a.total ? c : a, cands[0]);
    const lost = items.filter((_, i) => ref[i].ok > 0 && !(top.e[i].ok > 0 && top.e[i].ok >= ref[i].ok - 1)).map(it => it.name);
    return Object.assign(out, { kept: 'old', w: o.old, lost, after: out.before });
  }
  const gained = ref ? items.filter((_, i) => ref[i].ok === 0 && best.e[i].ok > 0).map(it => it.name) : items.filter((_, i) => best.e[i].ok > 0).map(it => it.name);
  return Object.assign(out, { kept: 'new', how: best.how, w: best.w, gained, after: { solved: solvedN(best.e), score: Math.round(best.total / n) } });
};
SL.consolidate = function (o) { const g = SL.consolidateSteps(o); let r; while (!(r = g.next()).done); return r.value; };

/* brain encoding for storage */
SL.encodeBrain = function (w) {
  if (!w) return null;
  const b = new Uint8Array(w.buffer, w.byteOffset, w.byteLength); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return (typeof btoa !== 'undefined' ? btoa(s) : Buffer.from(s, 'binary').toString('base64'));
};
/* half-size encoding (16-bit numbers) for saved skills: they only seed experiments, so tiny rounding doesn't matter */
SL.encodeBrain16 = function (w) {
  if (!w) return null;
  const h = new Uint16Array(w.length), f = new Float32Array(1), u = new Uint32Array(f.buffer);
  for (let i = 0; i < w.length; i++) {
    f[0] = w[i]; const x = u[0], sg = x >>> 16 & 0x8000, e = (x >>> 23 & 255) - 112; let m = x & 0x7fffff;
    if (e >= 31) h[i] = sg | 0x7bff; else if (e <= 0) { if (e < -10) h[i] = sg; else { m |= 0x800000; h[i] = sg | (m + (1 << (13 - e))) >> (14 - e); } } else h[i] = sg | Math.min(0x7bff, (e << 10 | m >> 13) + (m >> 12 & 1));
  }
  return 'h:' + SL.encodeBrain(h);
};
SL.decodeBrain = function (str) {
  if (!str) return null;
  try {
    if (str.startsWith('h:')) {
      const s = typeof atob !== 'undefined' ? atob(str.slice(2)) : Buffer.from(str.slice(2), 'base64').toString('binary'), w = new Float32Array(s.length >> 1);
      for (let i = 0; i < w.length; i++) { const x = s.charCodeAt(2 * i) | s.charCodeAt(2 * i + 1) << 8, e = x >> 10 & 31, m = x & 1023; w[i] = (x & 0x8000 ? -1 : 1) * (e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24); }
      return w.length === NW || w.length === 2 * NW || w.length === SL.NWH ? w : SL.migrateBrain(w);
    }
    const s = typeof atob !== 'undefined' ? atob(str) : Buffer.from(str, 'base64').toString('binary');
    const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    const w = new Float32Array(b.buffer);
    return w.length === NW || w.length === 2 * NW || w.length === SL.NWH ? w : SL.migrateBrain(w);
  } catch (e) { return null; }
};
SL.levelOf = xp => Math.floor(Math.sqrt((xp || 0) / 20)) + 1;

})(typeof window !== 'undefined' ? window : globalThis);
