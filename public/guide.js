/* Sim Lab: the guide inside the app. Plain text by topic. */
(function () {
'use strict';
const SL = window.SL, G = [
['Where to start', `Train First Steps, then Over the Wall. Each takes a minute or two. Then try a simulation: Racing learns fastest and is fun to watch. For the long haul, set up a Training plan and leave the app open.`],
['How they learn', `Each AI has a small brain: a few thousand numbers that turn what it senses into what it does. Every generation makes slightly changed copies, tries them all, and keeps the ones that did best. Nobody tells them how to solve anything.
Progress comes in jumps. Long flat stretches are normal, and luck matters: the same level can take one AI ten generations and another a thousand.`],
['When they’re stuck', `Give it more generations first. After about a thousand without progress, try one of these:
• Clone the level and make it easier (more time, more health, a wider gap). Train there, then go back: they start from what they learned.
• Train a level that practises the missing skill.
• Change a personality. More curiosity means bigger changes; more patience means sticking with an idea longer.
• For the zombies, follow the order of the training plan. Shooting comes first.
Wiping a brain rarely helps. Make a backup before you do.`],
['Building levels', `Pick a piece, tap or drag on the grid. Two fingers zoom and move. Tap a placed drone, target, barricade, door or buy spot for its settings. Copy picks a piece up with all its settings. The gear button sets the goal, mode, time and tools.
Walls come in three heights. An AI can jump onto a low wall, needs a box or a ramp for a wall, and can never climb a big wall.
“Practice on 5 variations” makes them better at new layouts, at about twice the training time.`],
['The level generator', `Generate builds a level from parts that can each be beaten and checks it. Difficulty 1 is solved almost at once. At 5, some take hundreds of generations and a few may never fall, Delivery most of all. Generated levels are ordinary levels: edit them, clone them, put them in a plan.`],
['Zombies', `Enemies come out of the gates and walk to the nearest AI. Boards on windows hold them for a while; standing next to one and holding grab puts boards back. Points come from hits and pay for bullets, guns, health and doors.
Runners are small and quick. Brutes take three times the hits and hit for two. A boss takes a lot of bullets and speeds up when it’s hurt. Endless levels count as solved at the goal round and then keep going.
Guns: the shotgun is for close range, the machine gun empties fast, the long rifle goes through a line of enemies. Each AI carries one bought gun.`],
['Simulations', `Every simulation has its own small brains. The percentages come from the same test games every time, against scripted players who never change. So if a number goes up, they really got better.
Crew shows your three against each other. Against scripted shows one of them in a test-style game. Saved crews mixes in crews from the Arena. Play puts you in.
The gear button changes the rules. New rules mean a new game: the chart starts again, but the brains carry over.
When the app gets new rules, simulations you’ve already trained keep the old ones. Switch the new ones on with the gear button.`],
['Kingdoms', `Workers earn gold, soldiers take land, and the king goes where he’s needed. He fights like three soldiers and heals at home. If he’s caught, half his gold goes to the captor.
Spearmen stop riders, riders run down archers, and archers outshoot spearmen. Forest you own gives wood, which archers and walls need. Whoever holds a watchtower has archers shooting from it.
Water can’t be crossed: use a bridge, or wait for low tide. A knocked-out king has X eyes, and the ring around him shows how long until he goes home. If a rival reaches him first, he’s captured.
Two kings who both offer peace trade with each other until one attacks. Everyone sees who broke their word.
Orders change what a king is trained for. “Get rich” makes a farmer who betrays; “Keep the peace” makes a good neighbour. Give an order, train at least a hundred generations, then watch.`],
['Racing, Merchants, Soccer, Herd', `Racing: barriers keep karts on the road. Boost pads push, oil spins you out, and item boxes give a turbo, an oil slick, a rocket or a shield. Whoever is behind gets better items. Take a ramp fast enough and you fly over a gap; too slow and you fall in. Where the road splits, each kart picks its own way. If you turn on tire wear in the rules, worn tires slide more until you make a pit stop. Season runs several tracks in a row for points.

Merchants: buy where it’s made, sell where it isn’t. Buying pushes a price up, selling pushes it down, and nobody knows a town’s prices until they’ve been there. A green bubble means a town is running short and pays extra. Bandits can take half your load and a quarter of your gold; a guard stops them. A bigger cart costs gold but carries more. A workshop pays you a little all the time. Contracts pay a bonus to whoever delivers first. Ships are fast and safe, for a fare.

Soccer: each AI runs its whole team, two or three players. Running flat out tires them, and tired players are slow.

Herd: a crowd confuses the wolf, but there’s less grass for each. Wolves won’t go into water and can’t see into bushes. Each AI also has a wolf of its own that learns to hunt the other two herds. The ring around a wolf shows whose it is.`],
['Building maps for the simulations', `Tap “+ New level” and pick what to build, or “Edit map” on a simulation’s card. It works like the puzzle editor: pick a piece, then tap or drag. Tap a piece with its own tool to take it away.

Racing: drag from tile to tile to lay a road and join it into a loop. Two roads can cross if both go straight over. Drag the barrier tool over tiles to put barriers up or take them down.

Timed walls come and go, and sliding blocks push whoever is in the way. The gear button changes the size of the map.

Random makes a whole map for you. Mirror draws both sides at once, which keeps games fair.

Play puts the simulation on your map, and you can train on it from there. What they learned elsewhere comes along. The chart starts again, because it’s a different game.`],
['Playing yourself', `Every simulation has a Play button. In Racing, Soccer, Sumo and Herd, hold a finger where you want to go. In Herd you can also be the wolf. In Signals, speak or listen. In Merchants and Trust the game waits while you decide. In Wild, tap any creature to become it.

Nothing you do while playing changes what they’ve learned.`],
['Wild, Signals, Sumo, Trust', `Wild has no goal. The family tree shows new kinds appearing and dying out. Less food and more difference between young ones make things change faster. Nights help hunters. Armor protects but makes them slow and hungry; poison makes a hunter sick, and it stays away from poisonous ones after that.
The land matters too. Forest and tall grass hide them, hills let them see farther, swamps slow them down, snow and thorns cost energy, lava burns, and tidal flats flood every other minute. They can sense the ground just ahead. Ready-made worlds are under the gear button.
Signals: watch the table of words. When all three use the same sound for a spot, they have a shared word. The first sound is white, the second yellow. Sometimes it isn’t a treasure but a trap, and then the listeners should stay by the speaker.
Sumo: a shrinking ring; a bad dash sends you out. Heavy wrestlers are hard to push but slow. Pick-ups make you big, fast or steady for a few seconds.
Trust: change the points in the rules and see whether they get kinder or meaner. They hear from the others who can be trusted, and may refuse to deal. Refusing pays 1.5 each.`],
['The Arena', `Campaign: sixteen provinces, one war a turn. Gold, heroes and a reputation carry over. Watch, or take a king’s place yourself.
Cup: everyone plays everyone in the sports you pick, then the best three play a final.
Crews: save your crew’s simulation brains, start fresh or train them differently, and let the two crews meet. Send a crew to a friend as a file.`],
['Speed and battery', `Speed “Max” trains fastest and hides most of the action. More → Power sets how hard your phone works. Training stops when you leave the app or lock the phone.
Slow ones: big team levels, zombie levels with many rounds, and four kingdoms with “Last one standing”.`],
['Keeping your lab safe', `Save & move → Save a lab file puts everything in one file. Do it now and then, and always before trying something drastic. On an iPhone, a lab opened from the home screen icon is separate from one opened in Safari.
Cloud save keeps a copy on the site under a private code. Write the code down: it can’t be recovered.`]
];
SL.openGuide = function (A) {
  const { $, sheet, esc } = A, close = sheet(`<h3>Guide</h3><input id="gdQ" type="search" placeholder="Search" aria-label="Search the guide" style="width:100%;background:var(--bg2);border:1.5px solid rgba(143,208,255,.45);border-radius:10px;min-height:44px;padding:0 12px;margin:4px 0 8px"><div id="gdL"></div><div class="row" style="margin-top:12px"><button id="gdT">Replay the introduction</button><span class="sp"></span><button class="pri" id="gdX">Close</button></div>`, () => { });
  const draw = q => { q = q.trim().toLowerCase(); $('#gdL').innerHTML = G.filter(([t, b]) => !q || (t + b).toLowerCase().includes(q)).map(([t, b]) => `<details class="fld" ${q ? 'open' : ''} style="border-bottom:1px solid rgba(143,208,255,.2)"><summary style="cursor:pointer;min-height:40px;font-weight:600">${esc(t)}</summary>${b.split('\n').map(p => `<p class="small" style="margin:4px 0 8px;line-height:1.5">${esc(p)}</p>`).join('')}</details>`).join('') || '<p class="muted">Nothing found.</p>'; };
  draw(''); $('#gdQ').oninput = e => draw(e.target.value); $('#gdX').onclick = close; $('#gdT').onclick = () => { close(); A.tutorial(); };
};
})();
