# Changing Sim Lab

For whoever picks this up next: you, a friend, or an AI coding tool. Plain JavaScript, no build step, no libraries. Edit a file in `public/`, run `node test/check.js`, push. Cloudflare publishes it.

**Before anything else:** save a lab file from the game (Save & move). It holds everything the crew has learned.

## The rules that keep old brains working

A brain is a flat list of numbers whose meaning depends on the order of senses and actions. Get this wrong and everything they learned turns to noise.

1. **Never reorder or remove senses or actions.** Only add at the end, and convert old brains so the new connections start at zero. `SL.migrateBrain` in `engine.js` does it for puzzle brains; `upgrade(w)` on a simulation does it there (see `kingdom.js` and `wild.js`).
2. **New rules are off by default** for levels that already exist, so ratings and replays stay true.
3. **Random numbers:** the same seed must give the same game. Draw a new random number only when a new option is on, or every old replay changes.
4. **Bump nothing by hand.** A level's signature (`pzSigOf` in `app.js`) decides whether old records still count. Settings inside `horde`, `gun` and `shops` are part of it already.

## Where things are

| File | What it does |
|---|---|
| `engine.js` | The puzzle world: movement, pieces, senses (`sense`), scoring (`finish`), shooting, zombies, level checks (`SL.validate`), variations |
| `evo.js` | Learning: generations, breeding, exams before a new best brain is accepted, thoughts, tricks |
| `puzzles.js` | Built-in levels, drawn as text maps |
| `gen.js`, `genui.js` | Level generator and its sheet |
| `sims.js` | The simulation framework: brains, `SL.SimTrainer`, exams, ratings |
| `lay.js` | Maps for the simulations: what's on each square, walls, feelers for the brains, growing older brains (`SL.simUp`) |
| `kingdom.js`, `race.js`, `trade.js`, `more.js`, `wild.js`, `eco.js` | The simulations: Kingdoms, Racing, Merchants, Soccer and Herd, Sumo with Signals and Trust, Wild |
| `simedit.js` | The level editor for simulations: one entry in `SPEC` per simulation |
| `simart.js` | How every simulation is drawn: the crew, the blueprint floor, coins, boxes, zones, enemies (`SL.ART`), and one drawing per simulation (`SL.SIMART`) |
| `simui.js` | Controls and settings for all simulations |
| `arena.js`, `arenaui.js` | Campaign, cups, saved crews, trophies |
| `plan.js` | Training plans |
| `par.js`, `host.js`, `simhost.js`, `worker.js` | Running training in the background on several cores |
| `app.js`, `render.js`, `tools.js`, `recap.js`, `guide.js` | Screens |
| `store.js`, `sync.js`, `move.js`, `sw.js` | Saving on the device, cloud save, lab files, offline |

New files must be listed in `index.html`, in `sw.js` (offline), and in `worker.js` if training needs them.

## Common changes

**A new built-in level.** Add an entry at the **end** of the list in `puzzles.js` (the order sets the id). The letters are explained above `SL.fromMap` in `engine.js`. Labs that already exist only get it through `migrateRange` in `app.js`.

**A new rule for a simulation that already exists.** Add it to `opts` (on, for anyone who starts fresh), to `plain` (off, for anyone who already trained), and to `SWITCH` (the switch in the settings). With the switch off, every game must play out exactly as before.

**Scripted players added later.** List the original ones in `first`. Simulations trained before keep being tested against those (`foes: 'old'`), so their ratings stay comparable.

**Map sizes.** `sizes` in a simulation's `SPEC` entry; the simulation reads them with `SL.sizeOf`.

**A trophy.** One line in `SL.TROPHIES` in `arenaui.js`: a name, a description and a test.

**A slider.** Add a line to a simulation's `RULES`: `[key, label, min, max, step, normal value, unit]`, then read `o.rules.key` in its constructor, falling back to the normal value. The settings sheet draws it by itself.

**A map piece.** Pick a letter, draw it in `PIECE` in `simart.js`, add a tool in `simedit.js`, and give it a meaning in the simulation's `step()`.

**More senses for a simulation.** Raise `IN`, add them at the end of `sense`, and give it an `upgrade` with `SL.simUp`, so saved brains keep working.

**A scripted player.** Add a function to `bots` and a name to `botNames`. It gets the same senses as a brain and returns the same actions. Ratings are measured against scripted players, so adding one shifts them a little.

**A new simulation.** Copy Sumo in `wild.js`; it's the shortest complete one. It needs:

- a class with `step()`, `done` and `result()`, where `result()` returns `{ win, score, stats }` with one entry per player. `win` is what the rating shows; `score` is what they're bred for, so give partial credit there.
- an entry in `SL.SIMS` with `IN`, `HID`, `OUT` (brain size), `seats`, `opts`, `make`, `bots`.
- in `simui.js`: an entry in `INFO`, `NAMES` and `ORDER`.
- in `simedit.js`: an entry in `SPEC` if it should have a map editor. The game reads the map with `SL.ground(id, opts, size, x, y)`; ready-made maps go in the simulation's `LAYS`.
- in `simart.js`: a drawing in `SL.SIMART`. Use `SL.ART.guy` for every player and `SL.ART.floor` for the ground, so Bolt, Sage and Jinx and the blueprint look stay the same everywhere.

Check it with scripted players first. If one simple plan beats everything, there is nothing to learn. If random brains already score well, there isn't either.

## Decisions worth knowing

- No rewards for hints, repairs, revives or purchases. The point is that they find out for themselves.
- Brains twice the size were tested on puzzles: twice as slow, no better.
- Accepting a new best brain after a few lucky games makes them slowly worse. That's why exams are long.
- Boards used to go back up faster than two zombies could break them. One AI could then hold a window forever, so repairs were slowed down.

## Formats

- **Lab file** (`.simlab`): gzipped JSON, `{ app: 'simlab', v: 1, t, docs }`. `docs` holds one entry per saved document: `crew0…2`, `meta`, `pz_<level>`, `sim_<simulation>`, `rival_<crew>`, and `hist/…`, `recap/…`, `backup/…`.
- **Crew file:** JSON, `{ app: 'simlab-crew', v: 1, name, crew, sims }`.
- Brains in simulations are base64 of little-endian 32-bit floats.
