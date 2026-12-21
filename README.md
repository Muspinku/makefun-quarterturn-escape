# QUARTERTURN — crank the vault, gravity changes walls

[![make.fun](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/Muspinku/makefun-quarterturn-escape/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/Muspinku/makefun-quarterturn-escape/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600)

An escape room in a single frame: a teal-and-brass vault that **rotates 90°
every time you crank it**. The ceiling becomes your floor, loose objects rain
sideways, the clue climbs overhead, and the round door ends up above you.
The HUD and inventory stay upright — only the room, and gravity, turn.

## The chain: three locks that answer each other

1. **Symbol dial safe** — a star chart hides in plain sight on the wall;
   its symbol order (moon, star, gear, wave) turns the safe dial.
   Prize: the crank handle.
2. **Gravity drawer** — fit the crank into the great ring and ROTATE the
   whole vault. The chest slides, the desk drawer springs open with a code
   paper, and a brass key shakes loose from its hiding place and falls.
3. **Keypad + brass key** — key the paper's four digits into the door
   keypad, then turn the brass key. The round door rolls open. Escape.

## 9,216 seeded rooms that remember you

Every run is seeded: **12 clue positions × 24 symbol orders × 8 key hiding
places × 4 starting orientations = 9,216 rooms**, each with its own keypad
code, all solvable. Escapes, tally scratches on the wall, best turns and
best time persist between runs — the vault remembers every scratch you leave.

## Play

Open `game/index.html` in desktop Chrome, or serve it:

```
node serve.ts        # http://localhost:8080
```

Click objects to inspect and use them. `Q`/`E` rotate the vault, `H` asks
for a hint (once the room has stalled), `R` resets the run, `Esc` closes a
panel, `1`–`4` turn the dial, digits work the keypad. Zero network requests;
everything is drawn and synthesized in code.

## Source map

- `game/js/seed.js` — the 9,216-room generator
- `game/js/state.js` — run state, objective line, lock counting
- `game/js/puzzles.js` — the three chained locks (pure logic)
- `game/js/room.js` — floor plan, hotspots, loose objects, rotation math
- `game/js/locks.js` — symbol dial and keypad panels
- `game/js/inventory.js` — inventory bar and item icons
- `game/js/render.js` — the rotating vault and upright HUD, all vector art
- `game/js/input.js` — mouse/keyboard hit-testing
- `game/js/audio.js` — synthesized clicks, clunks and the vault's deep turn
- `game/js/main.js` — boot, loop, actions, permanent meta
- `tools/simulate.mjs` — plays all 9,216 seeded rooms headlessly to escape

MIT licensed. Built for the make.fun escape room bounty
`best-escape-room-game-20261221-1600`.
