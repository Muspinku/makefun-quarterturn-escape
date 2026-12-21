# QUARTERTURN — gravity changes walls, every turn dims your sister Wren's lamp: theme flips lock order, knock and she answers, catch the key mid-fall, dump or leap. 5 locks · 180 plans · 55,296 rooms.

[![make.fun](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/Muspinku/makefun-quarterturn-escape/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/Muspinku/makefun-quarterturn-escape/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600)

An escape room in a single frame: a teal-and-brass vault that **rotates 90°
every time you crank it**. The ceiling becomes your floor, loose objects rain
sideways, the clue climbs overhead, and the door ends up above you. Outside
the porthole, your sister **Wren** holds the lamp that shares this vault's
oil — **every turn you make dims her light by one pip**. At the counterweight
scale you make **two decisions**: dump the sand ballast or keep its cushion,
then **route the oil** — pump it back to her, or keep it and leap.
Escape is always possible, even into her dark. The ending remembers what
you spent.

## The chain: five locks, two decisions, six honest routes

1. **Symbol dial safe** — a star chart hides in plain sight; its symbol
   order turns the safe dial. Prize: the crank handle. Select it, fit it
   into the great ring.
2. **Gravity drawer** — turn the vault until the drawer wall is the floor.
   The chest slides, the drawer springs: an iron token and Wren's note
   ("Every turn spends my light. Knock and I'll answer. — W.").
3. **Counterweight scale — TWO DECISIONS** — turn fully upside-down, where
   the ceiling scale stands on the floor and the brass key falls onto a
   ledge. First the sand: **DUMP IT** into the counterweight — her lamp
   **flickers −1 pip immediately**, paid on the spot — and the pump then
   displaces **+2 pips more gross (net +1)** under whatever seal, tool
   and knock you committed. But the leap cushion is gone (−2 bare
   iron) and grit coats the lens, so a charged lens reading off its wall
   burns 1 pip clear. Or keep the sand heaped. Then weigh the token at
   its tally-mark notch and choose, with no undo: **PUMP TO WREN** or
   **KEEP THE OIL** (the lens gains its own lantern and reads on any
   wall; the door winch can haul the door open sideways).
4. **Lens + keypad** — the lens reads the code written under the chart's
   symbols: on the lens wall by porthole light, or anywhere if you kept
   the oil. Key the code into the door keypad.
5. **Ceiling door** — turn the brass key overhead, upside-down — or, with
   a charged winch, haul the door open sideways on the lens wall and
   climb out through the light shaft.

| Route | Turns | Wren's lamp | Ending |
|---|---|---|---|
| **Dump sand + pump to Wren** | 4 | 6 pips | **blazing** — she laughs in the light |
| Pump to Wren (safe) | 4 | 5 pips | bright — she never faltered |
| Keep oil + winch | 3 | 4 pips | dim — she can see your face |
| Dump sand + keep oil + winch | 3 | 3 pips | thread — flicker paid, grit washes free |
| Keep oil + **leap for the ledge key** | 2 | 4 or 3 pips | dim / thread — she grabs your sleeve |
| Dump sand + keep oil + leap | 2 | 1 pip | thread — flicker, grit and bare iron all paid |

Every turn you save costs her exactly one pip. The leap itself sloshes
oil: **sand ballast** pours with each turn's direction, so arriving
upside-down clockwise heaps sand under the ledge (leap −1 pip) while
counter-clockwise rooms leave bare iron (−2). Half the seeded rooms walk
their chain each way, so the same leap is cheap in one room and dear in
its mirror — and turning back around reprices it. Dumping the sand is
the commitment that changes the maths everywhere: the flicker is paid
before you weigh, only pumping earns it back, it buys the only
blazing ending, kills the cushion, and makes the **winch beat the leap
in every dumped room** (3 pips against 1), because the winch route
turns to the lens wall where the grit washes free. BFS over the chain
proves each route's turn count is its minimum in both lock orders
(the safe path can never beat four turns classic, five long), and no route softlocks, even at zero pips. Eight feats
(SANDBANKER, BLAZING, WINCHWRIGHT, CUSHION LEAP…) light up in the HUD
as the run earns them and are kept forever.

## Twin seals, one of four tools, the answering knock (180 plans)

After the gravity drawer, before you turn to the scale wall, you commit
two choices that cannot be unmade — the depth rail in the left panel
prices every option (four tools in a 2×2 grid, icon and price each)
and forecasts all three route families live, priced from the run as
it stands: burn extra turns and the forecast dims with her lamp;
route the oil and foreclosed routes stop advertising:

- **Seal IRON first** — every leap lands soft, even bare or dumped;
  the price is a weaker pump (−1) and winch strain (−1 pip).
- **Seal GLASS first** — the pump blazes (+2, no dump needed) and the
  lens reads grit-free; the price is a bare leap and a seal
  crack (−1 flicker) on the next turn.
- **Refuse both (BARE)** — old prices, the best winch and dump-pump.
- **Take ONE tool** from the drawer; the other three are lost for
  the run: EMBER FLASK (+2 pips now, melts the cushion, pump −3),
  IRON-SHOD BOOTS (free leap, pump −1, winch strain −1), GLASS
  PRISM (grit-proof lens read, split −1 now, flare +2 on the read —
  net +1, the pump specialist), or KEY NET (rig it under the ledge
  and it catches the brass key on its first fall — catch −1 pip,
  pump −1, no leap and no second fall; it owns the bare-leap rooms
  and pays on pump/winch). Carrying a tool out unused is its own
  feat. A clean lens waives grit only; it never replaces kept oil
  or the lens wall.
- **Knock, and Wren answers** — once, at the drawer, before you turn
  away: she shutters her lamp and pours her reserve back, +2 pips
  now. The prices interlock: the next turn dims double, the pump she
  drew from displaces 2 less, and the knock shakes the ledge sand
  loose (no cushion, whatever seal packed it). Dump commits you to
  the pump; the knock commits you to keeping the oil — winch routes
  gain a pip in classic rooms and break even in long-order rooms
  (her pour hits the cap), pump routes lose one or two. The order
  you knock in is recorded and the rail forecast replays that exact
  order: knock before the prism splits and her pour hits the cap —
  one pip poorer in long rooms, priced on the rail before you turn.
- **Legacy between runs** — how bright Wren's lamp was when you
  climbed out changes the next vault: a blazing escape leaves an
  EMBER GIFT (+1 pip, glass polished, no crack), a thread escape
  leaves CRACKED GLASS (the glass seal is locked next run, visibly),
  bright leaves STEADY HAND (prism splits no light), dark leaves a
  spare flask. Nine depth feats track the combinations.

3 seals × 5 tool choices × 6 routes × knock-or-not = **180 plans**,
and the simulator plays every one over all 55,296 seeds — knock
plans in both orders, 14,929,920 depth runs: all escape, final oil
exactly matches the rail forecast on every seed — and 552,960
wasteful-turn runs (turn away and back at the drawer or the scale)
still land exactly on the from-now forecast — and nothing
dominates — every seal, tool and the knock each win somewhere and
pay somewhere. Pump numbers everywhere are the gross displacement
under your current commitments; dumping nets +1 pip after its
flicker, and no label quotes a static "+4" your seal, tool or knock
has already repriced.

## 55,296 seeded rooms that remember you

Every run is seeded: **12 clue positions × 24 symbol orders × 8 key hiding
places × 4 starting orientations × 2 chain handednesses × 3 token weights
= 55,296 rooms**, each with its own keypad code and one of four room
themes (teal vault, rust foundry, violet observatory, green glasshouse —
derived from the counted clue/key factors, so the scope claim stays
honest). The theme also flips the lock order itself: vault and
observatory walk drawer → scale → lens → door (routes in 4/3/2 turns),
while foundry and glasshouse are long-order rooms — the lens wall
stands before the scale wall, every route turns once more (5/4/3),
and Wren's bigger reservoir starts +1 pip to pay for that turn. Same
oil endings, a genuinely reordered chain, half the rooms each way. A headless simulation plays all six routes through every room
— 6 × 55,296 escapes, exact lamp accounting, ending distribution
blazing/bright/dim/thread by route and sand decision
(`node --experimental-vm-modules tools/simulate.mjs`).

The vault remembers between runs: tally scratches (one per turn you have
ever made), lifetime turns, the orientation you escaped at — next run's
loose objects start piled toward that wall — and how much of Wren's light
you left her. Leave her dark once, and next run she brings a spare flask.

## Play

Open `game/index.html` in desktop Chrome, or serve it:

```
node serve.ts        # http://localhost:8080
```

Click the chart, work the dial, then **select a tool and click what it
works on**: crank → ring, token → scale, lens → chart, key → door. Click
the ledge key to leap for it. `Q`/`E` rotate the vault (each turn dims
Wren's lamp and pours the sand), `H` asks for a hint once the room has
stalled, `R` resets the run, `Esc` closes a panel, `1`–`4` turn the dial,
`1`–`3` arm the scale notch, `D` dumps the sand, `P` pumps the oil to
Wren, `K` keeps it, digits work the keypad. Zero network requests;
everything is drawn and synthesized in code. Room labels stay upright,
clamped and de-overlapped however the vault has turned — and Wren,
outside the porthole, never turns at all.

## Source map

- `game/js/seed.js` — the 55,296-room generator, forced-wall derivation
- `game/js/state.js` — run state, Wren's lamp, sand ballast, route, endings
- `game/js/puzzles.js` — the five locks, oil routing, leap, winch (pure logic)
- `game/js/room.js` — floor plan, hotspots, loose objects, rotation math
- `game/js/locks.js` — symbol dial, scale decision panel, door keypad
- `game/js/inventory.js` — inventory bar, item tools and icons
- `game/js/render.js` — the rotating vault, upright labels, hero key, Wren
- `game/js/input.js` — mouse/keyboard hit-testing
- `game/js/audio.js` — synthesized clicks, clunks and the vault's deep turn
- `game/js/main.js` — boot, loop, actions, item selection, permanent meta
- `tools/simulate.mjs` — plays all 6 routes × 55,296 seeded rooms headlessly

MIT licensed. Built for the make.fun escape room bounty
`best-escape-room-game-20261221-1600`.
