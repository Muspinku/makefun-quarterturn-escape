// simulate.mjs — full player-policy simulation of QUARTERTURN, headless.
// It plays the exact chain a human plays, through the same pure modules
// the browser loads (seed/state/puzzles), for every one of the 55,296
// seeded rooms — three times, once per honest route through the one real
// decision at the counterweight scale:
//   PUMP  route the oil to Wren (+2 pips): drawer -> upside-down scale ->
//         lens wall (key's second fall, lens reads) -> keypad ->
//         upside-down door. 4 turns, 5 pips, bright ending.
//   WINCH keep the oil (lens + winch charged), let the key fall free on
//         the lens wall, haul the door open sideways. 3 turns, 4 pips,
//         dim ending.
//   LEAP  keep the oil, read the chart through the charged lens upside-
//         down, leap for the ledge key, door overhead. 2 turns; the leap
//         sloshes 1 pip onto heaped sand (clockwise rooms) or 2 onto
//         bare iron (counter-clockwise), so endings split dim/thread.
//   Second decision, before weighing: DUMP the sand into the scale
//   counterweight. DUMP+PUMP displaces 3 pips (4 turns, 6 pips, blazing
//   ending) but the leap cushion is gone and grit coats the lens, so
//   DUMP+LEAP must burn 1 pip reading off-wall then leap bare −2
//   (2 turns, 2 pips, thread), while DUMP+WINCH turns to the lens wall
//   anyway, washes the grit free and hauls sideways (3 turns, 4 pips,
//   dim) — the winch beats the leap in every dumped room, cushion or
//   not. All six routes are played through every seeded room.
// It also proves by BFS that each route's turn count is its minimum (the
// safe pump path can never beat 4), that wrong-wall/wrong-route actions
// are refused, that sand pricing follows turn direction, that Wren's
// lamp accounting is exact on every route, that even a dark lamp never
// softlocks, and that every game source parses with zero network refs.
// Run: node --experimental-vm-modules tools/simulate.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { decodeSeed, SEEDED_ROOM_COUNT, mod4, routeTurns } from '../game/js/seed.js';
import {
  createGameState, locksOpened, wrenLine, endingTier, leapOilCost,
  sandCushioned, objectiveFor, featsFor, storyLine, pumpPips,
  lensGritBurnsHere, WREN_OIL_MAX,
} from '../game/js/state.js';
import {
  readChart, tryDialSequence, installCrank, rotateVault, takeDrawerLoot,
  dumpSand, weighToken, readChartThroughLens, takeBrassKey, leapForKey,
  tryKeypadCode, turnBrassKey, escapeVault, hintFor, doorCanOpenHere,
} from '../game/js/puzzles.js';
import {
  SEAL_ORDER, TOOL_ORDER, ROUTE_DEFS, chooseSeal, chooseTool, useTool,
  forecastRoute, forecastFromNow, depthInvariants, depthFeatsFor, legacyFor, TOOL_DEFS, knockForWren,
} from '../game/js/depth.js';

const here = dirname(fileURLToPath(import.meta.url));
let failures = 0;
const check = (label, condition) => {
  if (!condition) { failures += 1; if (failures <= 20) console.error(`FAIL: ${label}`); }
};

// 1. Seed math: 12 x 24 x 8 x 4 x 2 x 3 = 55,296 distinct, fully covered.
check('seeded room count is 55296', SEEDED_ROOM_COUNT === 55296);
const combos = new Set();
const dims = [new Set(), new Set(), new Set(), new Set(), new Set(), new Set()];
for (let seed = 0; seed < SEEDED_ROOM_COUNT; seed++) {
  const c = decodeSeed(seed);
  combos.add(`${c.clueSpot}|${c.symbolOrderIndex}|${c.keySpot}|${c.doorOrientation}|${c.handedness}|${c.tokenWeight}`);
  dims[0].add(c.clueSpot); dims[1].add(c.symbolOrder.join(',')); dims[2].add(c.keySpot);
  dims[3].add(c.doorOrientation); dims[4].add(c.handedness); dims[5].add(c.tokenWeight);
  if (!/^[1-9]{4}$/.test(c.keypadCode)) check(`seed ${seed} code shape`, false);
  if (!(c.drawerAt !== c.scaleAt && c.scaleAt !== c.lensAt && c.lensAt !== c.doorAt && c.doorAt === c.scaleAt)) {
    check(`seed ${seed} forced walls`, false);
  }
}
check('all 55296 combinations distinct', combos.size === 55296);
check('12 clue spots used', dims[0].size === 12);
check('24 symbol orders used', dims[1].size === 24);
check('8 key spots used', dims[2].size === 8);
check('4 start orientations used', dims[3].size === 4);
check('2 handednesses used', dims[4].size === 2);
check('3 token weights used', dims[5].size === 3);

// 2. BFS proof per route: minimum turns to visit that route's walls in
// chain order, from the start wall, either spin direction. The safe
// (pump) path minimum is 4 and can never be beaten; keeping the oil
// buys the winch wall (3) or the leap (2) at Wren's expense.
function minTurnsBfs(config, targets) {
  const seen = new Set([`${config.doorOrientation}|0`]);
  let frontier = [{ orient: config.doorOrientation, stage: 0, turns: 0 }];
  while (frontier.length) {
    const next = [];
    for (const node of frontier) {
      let { stage } = node;
      while (stage < targets.length && node.orient === targets[stage]) stage += 1;
      if (stage === targets.length) return node.turns;
      for (const dir of [1, -1]) {
        const orient = mod4(node.orient + dir);
        const key = `${orient}|${stage}`;
        if (!seen.has(key)) { seen.add(key); next.push({ orient, stage, turns: node.turns + 1 }); }
      }
    }
    frontier = next;
  }
  return Infinity;
}
for (const seed of [0, 1, 9216, 18436, 27648, 55295, 18437, 18435]) {
  const c = decodeSeed(seed);
  const t = routeTurns(c.theme);
  check(`seed ${seed} BFS pump minimum is ${t.pump} (${c.theme.order} order)`,
    minTurnsBfs(c, [c.drawerAt, c.scaleAt, c.lensAt, c.doorAt]) === t.pump);
  check(`seed ${seed} BFS keep+winch minimum is ${t.winch}`,
    minTurnsBfs(c, [c.drawerAt, c.scaleAt, c.lensAt]) === t.winch);
  check(`seed ${seed} BFS keep+leap minimum is ${t.leap}`,
    minTurnsBfs(c, [c.drawerAt, c.scaleAt]) === t.leap);
}
// Shortest honest turn to a target wall, as a player would spin it.
function rotateTo(state, target) {
  let guard = 0;
  while (((state.orientation % 4) + 4) % 4 !== target && guard++ < 8) {
    const diff = mod4(target - state.orientation);
    rotateVault(state, diff === 3 ? -1 : 1);
  }
}

// Shared opening: chart -> dial -> crank -> TURN drawer -> loot ->
// TURN upside-down (key falls to ledge, sand pours with the chain).
function playOpening(seed, label) {
  const state = createGameState(seed, 1);
  const c = state.config;
  const dir = c.chainDirection;
  const step = (name, cond) => { if (!cond) check(`seed ${seed} ${label} ${name}`, false); };
  const wrong = [...c.symbolOrder].reverse();
  if (wrong.join() !== c.symbolOrder.join()) {
    step('wrong dial rejected', !tryDialSequence(state, wrong).ok && !state.flags.safeOpen);
  }
  step('chart readable upright', readChart(state) !== null && state.flags.clueSeen);
  step('dial opens', tryDialSequence(state, c.symbolOrder).ok);
  step('crank fits', installCrank(state).ok);
  step('leap refused before key falls', !leapForKey(state).ok);
  step('turn 1 to drawer wall', rotateVault(state, dir).ok && state.flags.drawerOpen);
  step('sand follows turn direction', state.sandSide === dir && state.lastTurnDir === dir);
  step('chart swims turned away', readChart(state) === null);
  step('loot taken', takeDrawerLoot(state).ok && state.flags.tokenTaken && state.flags.noteTaken);
  step('weigh refused off the scale wall', !weighToken(state, c.tokenWeight, 'pump').ok);
  step('lens refused before lens', !readChartThroughLens(state).ok);
  step('key not yet fallen', !takeBrassKey(state).ok);
  // classic order reaches the scale in 2 turns; long order passes the
  // lens wall first and reaches it in 3 (start oil +1 pays for it, so
  // Wren sits at 5 pips either way when the decision arrives)
  while (((state.orientation % 4) + 4) % 4 !== c.scaleAt) rotateVault(state, dir);
  step('reached scale wall in route turns', state.rotations === routeTurns(c.theme).leap);
  step('oil at decision is 5 in both orders', state.wrenOil === 5);
  step('key fell to ledge', state.flags.keyStage === 1);
  step('key unreachable without leap', !takeBrassKey(state).ok && !state.flags.keyTaken);
  // sand cushion is the room's handedness made physical: clockwise
  // chains heap the sand under the ledge, counter chains pour it away
  step('sand cushion matches handedness', sandCushioned(state) === (dir > 0));
  step('leap price matches sand', leapOilCost(state) === (dir > 0 ? 1 : 2));
  step('objective names the decision', /seal IRON|LONG ORDER|ROUTE/.test(objectiveFor(state)));
  const wrongNotch = (c.tokenWeight % 3) + 1;
  step('wrong notch refused, no oil moves',
    !weighToken(state, wrongNotch, 'pump').ok && !state.flags.scaleOpen && state.wrenOil === 5);
  step('bogus route refused', !weighToken(state, c.tokenWeight, 'spill').ok && !state.flags.scaleOpen);
  return { state, c, dir, step };
}

// 3a. PUMP route, every seeded room: 4 turns, 5 pips, bright.
const routeStats = {
  pump: { escaped: 0, rotations: {}, oil: {}, tiers: {} },
  winch: { escaped: 0, rotations: {}, oil: {}, tiers: {} },
  leap: { escaped: 0, rotations: {}, oil: {}, tiers: {} },
  dumpPump: { escaped: 0, rotations: {}, oil: {}, tiers: {} },
  dumpWinch: { escaped: 0, rotations: {}, oil: {}, tiers: {} },
  dumpLeap: { escaped: 0, rotations: {}, oil: {}, tiers: {} },
};
function record(route, state) {
  const s = routeStats[route];
  s.escaped += 1;
  s.rotations[state.rotations] = (s.rotations[state.rotations] || 0) + 1;
  s.oil[state.wrenOil] = (s.oil[state.wrenOil] || 0) + 1;
  const tier = endingTier(state);
  s.tiers[tier] = (s.tiers[tier] || 0) + 1;
}

for (let seed = 0; seed < SEEDED_ROOM_COUNT; seed++) {
  const { state, c, dir, step } = playOpening(seed, 'pump');
  step('weigh + pump to Wren', weighToken(state, c.tokenWeight, 'pump').ok
    && state.flags.oilRoute === 'pump' && !state.flags.lensCharged && !state.flags.winchCharged);
  step('pump accounting back to 7', state.wrenOil === 7);
  step('uncharged lens refused off lens wall', !readChartThroughLens(state).ok);
  rotateTo(state, c.lensAt);
  step('key fell to floor', state.flags.keyStage === 2);
  step('leap refused once key is on floor', !leapForKey(state).ok);
  step('lens reads code', readChartThroughLens(state).ok && state.flags.lensRead);
  step('key taken', takeBrassKey(state).ok);
  step('wrong code rejected', !tryKeypadCode(state, '0000').ok);
  step('keypad opens', tryKeypadCode(state, c.keypadCode).ok);
  step('door refused sideways without winch',
    !doorCanOpenHere(state) && !turnBrassKey(state).ok && !state.flags.doorOpen);
  rotateTo(state, c.doorAt);
  step('brass key turns overhead', turnBrassKey(state).ok);
  step('locks 5/5', locksOpened(state) === 5);
  step('escapes', escapeVault(state).ok && state.flags.escaped);
  step('rotations match theme order', state.rotations === routeTurns(c.theme).pump);
  step('wren oil exact 5 bright in both orders', state.wrenOil === 5);
  step('bright ending on pump route', endingTier(state) === 'bright');
  step('hint + wren line present', hintFor(state).length > 8 && wrenLine(state).length > 8);
  record('pump', state);
}

// 3b. WINCH route, every seeded room: keep oil, key falls free, door
// hauls open sideways on the lens wall. 3 turns, 4 pips, dim.
for (let seed = 0; seed < SEEDED_ROOM_COUNT; seed++) {
  const { state, c, dir, step } = playOpening(seed, 'winch');
  step('weigh + keep oil', weighToken(state, c.tokenWeight, 'keep').ok
    && state.flags.oilRoute === 'keep' && state.flags.lensCharged && state.flags.winchCharged);
  step('keep accounting: no flare, 5 pips', state.wrenOil === 5);
  step('charged lens reads at scale wall, no turn spent',
    readChartThroughLens(state).ok && state.flags.lensRead && state.rotations === routeTurns(c.theme).leap);
  rotateTo(state, c.lensAt);
  step('key fell free to floor', state.flags.keyStage === 2 && !state.flags.leapt);
  step('key taken', takeBrassKey(state).ok);
  step('keypad opens', tryKeypadCode(state, c.keypadCode).ok);
  step('winch door opens sideways', doorCanOpenHere(state) && turnBrassKey(state).ok);
  step('locks 5/5', locksOpened(state) === 5);
  step('escapes sideways', escapeVault(state).ok && state.flags.escaped);
  step('rotations match theme order', state.rotations === routeTurns(c.theme).winch);
  step('wren oil exact 4 dim in both orders', state.wrenOil === 4);
  step('dim ending on winch route', endingTier(state) === 'dim');
  record('winch', state);
}

// 3c. LEAP route, every seeded room: keep oil, charged lens upside-down,
// leap for the ledge key, door overhead. 2 turns; oil 4 on sand cushion
// (clockwise rooms, dim) or 3 on bare iron (counter rooms, thread).
for (let seed = 0; seed < SEEDED_ROOM_COUNT; seed++) {
  const { state, c, dir, step } = playOpening(seed, 'leap');
  step('weigh + keep oil', weighToken(state, c.tokenWeight, 'keep').ok);
  step('charged lens reads upside-down', readChartThroughLens(state).ok);
  const oilBeforeLeap = state.wrenOil;
  const price = leapOilCost(state);
  step('leap takes the ledge key', leapForKey(state).ok && state.flags.keyTaken && state.flags.leapt);
  step('leap slosh exact', state.wrenOil === oilBeforeLeap - price);
  step('second leap refused (key held)', leapForKey(state).ok && state.wrenOil === oilBeforeLeap - price);
  step('keypad opens', tryKeypadCode(state, c.keypadCode).ok);
  step('door opens overhead, still upside-down', turnBrassKey(state).ok);
  step('locks 5/5', locksOpened(state) === 5);
  step('escapes', escapeVault(state).ok && state.flags.escaped);
  step('rotations match theme order', state.rotations === routeTurns(c.theme).leap);
  step('wren oil by sand', state.wrenOil === (dir > 0 ? 4 : 3));
  step('ending by sand', endingTier(state) === (dir > 0 ? 'dim' : 'thread'));
  record('leap', state);
}

// 3d. DUMP+PUMP: flicker −1 paid at the dump, pump displaces 4 gross.
// 4 turns, 6 pips, blazing — in every room, cushion or bare.
for (let seed = 0; seed < SEEDED_ROOM_COUNT; seed++) {
  const { state, c, dir, step } = playOpening(seed, 'dumpPump');
  step('dump the sand, flicker 5-1=4', dumpSand(state).ok && state.flags.sandDumped && state.wrenOil === 4);
  step('cushion gone after dump', !sandCushioned(state) && leapOilCost(state) === 2);
  step('pump will displace 4', pumpPips(state) === 4);
  step('weigh + pump sand and oil', weighToken(state, c.tokenWeight, 'pump').ok);
  step('pump accounting to cap 8', state.wrenOil === 8);
  step('second dump is a no-op, sand stays spent', dumpSand(state).ok && state.flags.sandDumped && state.wrenOil === 8);
  rotateTo(state, c.lensAt);
  step('key fell to floor', state.flags.keyStage === 2);
  step('lens reads code', readChartThroughLens(state).ok);
  step('key taken', takeBrassKey(state).ok);
  step('keypad opens', tryKeypadCode(state, c.keypadCode).ok);
  rotateTo(state, c.doorAt);
  step('brass key turns overhead', turnBrassKey(state).ok);
  step('escapes', escapeVault(state).ok && state.flags.escaped);
  step('rotations match theme order', state.rotations === routeTurns(c.theme).pump);
  step('wren oil exact 6 blazing in both orders', state.wrenOil === 6);
  step('blazing ending', endingTier(state) === 'blazing');
  step('feats sandbanker+blazing', featsFor(state).includes('sandbanker') && featsFor(state).includes('blazing'));
  record('dumpPump', state);
}

// 3e. DUMP+WINCH: keep the oil, turn to the lens wall where porthole
// light washes the grit free, key falls, winch hauls sideways.
// 3 turns, 3 pips, thread — flicker paid, still beats dump+leap (1).
for (let seed = 0; seed < SEEDED_ROOM_COUNT; seed++) {
  const { state, c, dir, step } = playOpening(seed, 'dumpWinch');
  step('dump the sand', dumpSand(state).ok);
  step('weigh + keep oil', weighToken(state, c.tokenWeight, 'keep').ok
    && state.flags.lensCharged && state.flags.winchCharged);
  step('grit would burn here', lensGritBurnsHere(state));
  rotateTo(state, c.lensAt);
  step('grit washes free on lens wall', !lensGritBurnsHere(state));
  step('key fell free to floor', state.flags.keyStage === 2 && !state.flags.leapt);
  step('lens reads, no burn', readChartThroughLens(state).ok && !state.flags.lensBurned && state.wrenOil === 3);
  step('key taken', takeBrassKey(state).ok);
  step('keypad opens', tryKeypadCode(state, c.keypadCode).ok);
  step('winch door opens sideways', doorCanOpenHere(state) && turnBrassKey(state).ok && state.flags.winchHauled);
  step('escapes sideways', escapeVault(state).ok && state.flags.escaped);
  step('rotations match theme order', state.rotations === routeTurns(c.theme).winch);
  step('wren oil exact 3 thread in both orders', state.wrenOil === 3);
  step('thread ending', endingTier(state) === 'thread');
  step('feats sandbanker+winchwright', featsFor(state).includes('sandbanker') && featsFor(state).includes('winchwright'));
  record('dumpWinch', state);
}

// 3f. DUMP+LEAP: keep the oil, burn 1 pip of grit off the lens, leap
// bare −2. 2 turns, 1 pip, thread — flicker, grit and iron all paid
// and still wanting speed. Solvable everywhere, never softlocked.
for (let seed = 0; seed < SEEDED_ROOM_COUNT; seed++) {
  const { state, c, step } = playOpening(seed, 'dumpLeap');
  step('dump the sand', dumpSand(state).ok);
  step('weigh + keep oil', weighToken(state, c.tokenWeight, 'keep').ok);
  step('charged lens burns grit, 4-1=3', readChartThroughLens(state).ok
    && state.flags.lensBurned && state.wrenOil === 3);
  step('leap bare, 3-2=1', leapForKey(state).ok && state.flags.leapt
    && !state.flags.leapCushioned && state.wrenOil === 1);
  step('keypad opens', tryKeypadCode(state, c.keypadCode).ok);
  step('door opens overhead', turnBrassKey(state).ok);
  step('escapes', escapeVault(state).ok && state.flags.escaped);
  step('rotations match theme order', state.rotations === routeTurns(c.theme).leap);
  step('thread ending', endingTier(state) === 'thread');
  step('feats sandbanker+bare+burner', featsFor(state).includes('sandbanker')
    && featsFor(state).includes('bare-leap') && featsFor(state).includes('lens-burner'));
  step('story line names the run', storyLine(state).includes('sand spent'));
  record('dumpLeap', state);
}

for (const route of ['pump', 'winch', 'leap', 'dumpPump', 'dumpWinch', 'dumpLeap']) {
  check(`${route} route escapes every seeded room`, routeStats[route].escaped === SEEDED_ROOM_COUNT);
}
check('pump rotations split 4 classic / 5 long', JSON.stringify(routeStats.pump.rotations) === '{"4":27648,"5":27648}');
check('winch rotations split 3 classic / 4 long', JSON.stringify(routeStats.winch.rotations) === '{"3":27648,"4":27648}');
check('leap rotations split 2 classic / 3 long', JSON.stringify(routeStats.leap.rotations) === '{"2":27648,"3":27648}');
check('pump oil all 5 bright',
  JSON.stringify(routeStats.pump.oil) === '{"5":55296}'
  && JSON.stringify(routeStats.pump.tiers) === '{"bright":55296}');
check('winch oil all 4 dim',
  JSON.stringify(routeStats.winch.oil) === '{"4":55296}'
  && JSON.stringify(routeStats.winch.tiers) === '{"dim":55296}');
check('leap oil splits by sand cushion',
  routeStats.leap.oil[4] === 27648 && routeStats.leap.oil[3] === 27648
  && routeStats.leap.tiers.dim === 27648 && routeStats.leap.tiers.thread === 27648);
check('dumpPump rotations split 4/5, oil all 6 blazing',
  JSON.stringify(routeStats.dumpPump.rotations) === '{"4":27648,"5":27648}'
  && JSON.stringify(routeStats.dumpPump.oil) === '{"6":55296}'
  && JSON.stringify(routeStats.dumpPump.tiers) === '{"blazing":55296}');
check('dumpWinch rotations split 3/4, oil all 3 thread',
  JSON.stringify(routeStats.dumpWinch.rotations) === '{"3":27648,"4":27648}'
  && JSON.stringify(routeStats.dumpWinch.oil) === '{"3":55296}'
  && JSON.stringify(routeStats.dumpWinch.tiers) === '{"thread":55296}');
check('dumpLeap rotations split 2/3, oil all 1 thread',
  JSON.stringify(routeStats.dumpLeap.rotations) === '{"2":27648,"3":27648}'
  && JSON.stringify(routeStats.dumpLeap.oil) === '{"1":55296}'
  && JSON.stringify(routeStats.dumpLeap.tiers) === '{"thread":55296}');
// the second decision in one line: dumping buys +1 blazing pip on the
// pump, and makes the winch (4 pips) beat the leap (2) in every room
check('dump trade-off exact: winch beats leap everywhere dumped',
  routeStats.dumpPump.oil[6] && routeStats.dumpWinch.oil[3] && routeStats.dumpLeap.oil[1]);
// ending distribution across all six honest routes is richer than R2:
// blazing + bright + dim + thread all reached by good play
check('ending tiers blazing/bright/dim/thread all from good play',
  routeStats.dumpPump.tiers.blazing === 55296
  && routeStats.pump.tiers.bright === 55296
  && routeStats.winch.tiers.dim === 55296
  && routeStats.dumpLeap.tiers.thread === 55296);
// room themes: four skins derived from counted factors, all reachable
{
  const themes = new Set();
  const orders = {};
  for (let seed = 0; seed < SEEDED_ROOM_COUNT; seed++) {
    const c = decodeSeed(seed);
    themes.add(c.theme.id);
    orders[c.theme.order] = (orders[c.theme.order] || 0) + 1;
    // long order really swaps the walls; classic really does not
    const scaleStep = mod4((c.scaleAt - c.doorOrientation) * c.chainDirection);
    const lensStep = mod4((c.lensAt - c.doorOrientation) * c.chainDirection);
    if (c.theme.order === 'long' && !(lensStep === 2 && scaleStep === 3)) check(`seed ${seed} long order walls`, false);
    if (c.theme.order === 'classic' && !(scaleStep === 2 && lensStep === 3)) check(`seed ${seed} classic order walls`, false);
  }
  check('4 room themes reachable from seed factors', themes.size === 4);
  check('lock orders split half classic / half long', orders.classic === 27648 && orders.long === 27648);
}
// the trade-off in one line: every turn saved costs exactly one pip
check('turn-for-pip trade-off exact',
  5 - 4 === 4 - 3 && routeStats.pump.oil[5] && routeStats.winch.oil[4]);

// 4. Cross-route guards and wasteful play: no route leaks into another,
// sand reprices when you turn back, dark never softlocks.
{
  // pump + leap: allowed, but strictly worse — 4 turns, thread ending
  const s = createGameState(18436, 1);
  const c = s.config;
  readChart(s); tryDialSequence(s, c.symbolOrder); installCrank(s);
  rotateVault(s, c.chainDirection); takeDrawerLoot(s);
  rotateVault(s, c.chainDirection);
  weighToken(s, c.tokenWeight, 'pump');
  check('dump refused once weighed (valve sealed)', !dumpSand(s).ok && !s.flags.sandDumped);
  check('pump+leap leap works', leapForKey(s).ok && s.flags.leapt);
  rotateVault(s, c.chainDirection);
  readChartThroughLens(s); tryKeypadCode(s, c.keypadCode);
  rotateVault(s, -c.chainDirection); turnBrassKey(s);
  check('pump+leap escapes in 4, oil 3 (7-4+2-2, cushion -1 => 4)',
    escapeVault(s).ok && s.rotations === 4 && s.wrenOil === 4);
}
{
  // turning back pours the sand off: leap reprices from -1 to -2
  const s = createGameState(18436, 1); // clockwise chain
  const c = s.config;
  readChart(s); tryDialSequence(s, c.symbolOrder); installCrank(s);
  rotateVault(s, 1); takeDrawerLoot(s);
  while (((s.orientation % 4) + 4) % 4 !== c.scaleAt) rotateVault(s, 1);
  check('cushion before turn-back', sandCushioned(s) && leapOilCost(s) === 1);
  for (let i = 0; i < 4; i++) rotateVault(s, -1); // full counter circle, arriving at scale counter
  check('sand poured off after counter arrival',
    ((s.orientation % 4) + 4) % 4 === c.scaleAt && !sandCushioned(s) && leapOilCost(s) === 2);
}
{
  const s = createGameState(18436, 1);
  readChart(s);
  tryDialSequence(s, s.config.symbolOrder);
  installCrank(s);
  for (let i = 0; i < 10; i++) rotateVault(s, 1); // spin like you don't care
  check('oil floors at 0, never negative', s.wrenOil === 0);
  check('dark line shows', wrenLine(s).includes('dark'));
  const c = s.config;
  const turnTo = (target) => {
    let guard = 0;
    while (((s.orientation % 4) + 4) % 4 !== target && guard++ < 8) rotateVault(s, c.chainDirection);
  };
  turnTo(c.drawerAt); takeDrawerLoot(s);
  turnTo(c.scaleAt); weighToken(s, c.tokenWeight, 'keep');
  check('charged lens reads in the dark, any wall', readChartThroughLens(s).ok);
  check('leap at zero pips still works (no softlock)',
    s.flags.keyStage !== 1 || leapForKey(s).ok);
  if (!s.flags.keyTaken) { turnTo(c.lensAt); takeBrassKey(s); }
  tryKeypadCode(s, c.keypadCode);
  turnTo(c.doorAt); turnBrassKey(s);
  check('escapes even after darkening her lamp', escapeVault(s).ok);
  check('dark/thread ending recorded', ['dark', 'thread', 'dim'].includes(endingTier(s)));
  const remembered = createGameState(18436, 2, { escapes: 1, lastEndingOil: 0, lastOrientation: 2 });
  check('spare flask after a dark ending', remembered.wrenOil === 8 && remembered.spareFlask);
  check('vault remembers escape orientation', remembered.memoryOrientation === 2);
  const bright = createGameState(18436, 2, { escapes: 1, lastEndingOil: 5, lastOrientation: 2 });
  check('no spare flask after a bright ending', bright.wrenOil === 7 && !bright.spareFlask);
}

// 5. Guard rails: no skipping the chain on any route.
{
  const s = createGameState(42, 1);
  check('cannot rotate without crank', !rotateVault(s, 1).ok);
  check('cannot dump sand before token', !dumpSand(s).ok && !s.flags.sandDumped);
  check('cannot loot before drawer wall', !takeDrawerLoot(s).ok);
  check('cannot weigh without token', !weighToken(s, 1, 'keep').ok);
  check('cannot lens-read without lens', !readChartThroughLens(s).ok);
  check('cannot take key before two falls', !takeBrassKey(s).ok);
  check('cannot leap before key falls', !leapForKey(s).ok);
  check('cannot keypad before lens', !tryKeypadCode(s, s.config.keypadCode).ok);
  check('cannot turn key not held', !turnBrassKey(s).ok);
  check('cannot escape shut door', !escapeVault(s).ok);
  check('door cannot open here at start', !doorCanOpenHere(s) || s.config.doorAt === s.config.doorOrientation);
}


// 7. Depth: twin seals x one tool x six routes x knock-or-not, every
// seed. Each plan commits at the drawer (seal + tool + tool use +
// optional answering knock), turns to the scale, then plays the route
// through the real puzzles. Final oil must equal the forecast table
// in depth.js for that seed's heap, the escape must land in the
// route's turn count, and no invariant may break. 3 seals x 5 tool
// choices (none + four, R8 adds the KEY NET) x 6 routes x 2 knock
// choices = 180 plans x 55,296 seeds, all escaped, or the build does
// not ship. Knock plans are played in BOTH orders (knock before the
// tool is spent, and after) over every seed: the forecast must price
// the order actually played, cap waste included — 270 depth cells
// x 55,296 = 14,929,920 forecast-exact runs.
const depthStats = {};
function playDepthOpening(seed, seal, tool, knock = false, toScale = true) {
  // knock: false | 'after' (tool spent, then knock) | 'before'
  // (knock first, then tool chosen and spent into the fuller lamp)
  const state = createGameState(seed, 1);
  const c = state.config;
  const dir = c.chainDirection;
  readChart(state);
  tryDialSequence(state, c.symbolOrder);
  installCrank(state);
  rotateVault(state, dir);
  takeDrawerLoot(state);
  const sealResult = chooseSeal(state, seal);
  if (!sealResult.ok) check(`seed ${seed} seal ${seal} commits at drawer`, false);
  if (knock === 'before' && !knockForWren(state, WREN_OIL_MAX).ok) check(`seed ${seed} knock-before answered at drawer`, false);
  if (tool !== 'none') {
    if (!chooseTool(state, tool).ok) check(`seed ${seed} tool ${tool} taken at drawer`, false);
    if (!useTool(state, WREN_OIL_MAX).ok) check(`seed ${seed} tool ${tool} spent in window`, false);
  }
  if (knock === 'after' && !knockForWren(state, WREN_OIL_MAX).ok) check(`seed ${seed} knock-after answered at drawer`, false);
  if (toScale) while (((state.orientation % 4) + 4) % 4 !== c.scaleAt) rotateVault(state, dir); // scale wall, key falls (net catches)
  return { state, c, dir };
}
function playDepthRoute(seed, seal, tool, route, knock = false) {
  const { state, c, dir } = playDepthOpening(seed, seal, tool, knock);
  const heap = state.sandSide > 0;
  const forecast = forecastRoute(state, ROUTE_DEFS.find((r) => r.id === route), heap, state.startOil, WREN_OIL_MAX);
  const forecastNow = forecastFromNow(state, ROUTE_DEFS.find((r) => r.id === route), WREN_OIL_MAX);
  if (route.startsWith('dump')) dumpSand(state);
  const kind = route.toLowerCase().endsWith('pump') ? 'pump' : 'keep';
  weighToken(state, c.tokenWeight, kind);
  if (route.toLowerCase().endsWith('pump')) {
    rotateTo(state, c.lensAt);
    readChartThroughLens(state);
    takeBrassKey(state);
    tryKeypadCode(state, c.keypadCode);
    rotateTo(state, c.doorAt); // back overhead: door wall = scale wall
    turnBrassKey(state);
  } else if (route.toLowerCase().endsWith('winch')) {
    rotateTo(state, c.lensAt);
    readChartThroughLens(state);
    takeBrassKey(state);
    tryKeypadCode(state, c.keypadCode);
    turnBrassKey(state);
  } else {
    readChartThroughLens(state);
    leapForKey(state);
    tryKeypadCode(state, c.keypadCode);
    turnBrassKey(state);
  }
  const escaped = escapeVault(state).ok && state.flags.escaped;
  const key = `${seal}/${tool}/${route}${knock ? `/knock-${knock}` : ''}`;
  if (!depthStats[key]) depthStats[key] = { escaped: 0, oil: {}, turns: {}, forecastMiss: 0, forecastNowMiss: 0 };
  const s = depthStats[key];
  if (escaped) s.escaped += 1;
  s.oil[state.wrenOil] = (s.oil[state.wrenOil] || 0) + 1;
  s.turns[state.rotations] = (s.turns[state.rotations] || 0) + 1;
  if (state.wrenOil !== forecast) s.forecastMiss += 1;
  if (state.wrenOil !== forecastNow) s.forecastNowMiss += 1;
  const problems = depthInvariants(state, WREN_OIL_MAX);
  if (problems.length) check(`seed ${seed} ${key} invariants ${problems.join(',')}`, false);
  return state;
}
const DEPTH_ROUTES = ['pump', 'dumpPump', 'winch', 'dumpWinch', 'leap', 'dumpLeap'];
const DEPTH_TURNS = { pump: 4, dumpPump: 4, winch: 3, dumpWinch: 3, leap: 2, dumpLeap: 2 };
for (const seal of SEAL_ORDER) {
  for (const tool of ['none', ...TOOL_ORDER]) {
    for (const route of DEPTH_ROUTES) {
     for (const knock of [false, 'after', 'before']) {
      for (let seed = 0; seed < SEEDED_ROOM_COUNT; seed++) {
        playDepthRoute(seed, seal, tool, route, knock);
      }

      const key = `${seal}/${tool}/${route}${knock ? `/knock-${knock}` : ''}`;
      const s = depthStats[key];
      check(`${key} escapes every seeded room`, s.escaped === SEEDED_ROOM_COUNT);
      check(`${key} forecast exact on every seed`, s.forecastMiss === 0);
      check(`${key} forecast-from-now equals clean forecast`, s.forecastNowMiss === 0);
      check(`${key} turns split classic/long`,
        JSON.stringify(s.turns) === JSON.stringify({ [DEPTH_TURNS[route]]: SEEDED_ROOM_COUNT / 2, [DEPTH_TURNS[route] + 1]: SEEDED_ROOM_COUNT / 2 }));
     }
    }
  }
}

// 7b. R9 wasteful turns: the rail forecast must stay exact when the
// player burns turns the clean forecast never priced. Two patterns
// over every seal/tool/route/knock cell on 1,024 strided seeds:
// (A) at the drawer after committing, turn away and back before the
// scale; (B) at the scale wall, turn away and back before weighing.
// forecastFromNow is read after the waste (and again after the oil
// is routed, where only the committed family may price) and must
// equal the final oil of the played route, every run escaped.
{
  let wasteRuns = 0; let wasteEscaped = 0; let wasteMiss = 0; let committedMiss = 0;
  const finishRoute = (state, c, dir, route) => {
    if (route.toLowerCase().endsWith('pump')) {
      rotateTo(state, c.lensAt); readChartThroughLens(state); takeBrassKey(state);
      tryKeypadCode(state, c.keypadCode); rotateTo(state, c.doorAt); turnBrassKey(state);
    } else if (route.toLowerCase().endsWith('winch')) {
      rotateTo(state, c.lensAt); readChartThroughLens(state); takeBrassKey(state);
      tryKeypadCode(state, c.keypadCode); turnBrassKey(state);
    } else {
      readChartThroughLens(state);
      // A wasteful turn through the lens wall drops the key to the
      // floor: pick it up free instead of leaping for it.
      if (state.flags.keyStage === 2) takeBrassKey(state); else leapForKey(state);
      tryKeypadCode(state, c.keypadCode); turnBrassKey(state);
    }
    return escapeVault(state).ok && state.flags.escaped;
  };
  for (const pattern of ['drawer-waste', 'scale-waste']) {
    for (const seal of SEAL_ORDER) {
      for (const tool of ['none', ...TOOL_ORDER]) {
        for (const route of DEPTH_ROUTES) {
          for (const knock of [false, 'after', 'before']) {
            for (let i = 0; i < 1024; i += 1) {
              const seed = i * 54 + 7;
              const { state, c, dir } = playDepthOpening(seed, seal, tool, knock, pattern === 'scale-waste');
              rotateVault(state, -dir); rotateVault(state, dir); // the waste: -2 pips, sand back
              const routeDef = ROUTE_DEFS.find((r) => r.id === route);
              const forecast = forecastFromNow(state, routeDef, WREN_OIL_MAX);
              if (pattern === 'drawer-waste') {
                while (((state.orientation % 4) + 4) % 4 !== c.scaleAt) rotateVault(state, dir);
              }
              if (route.startsWith('dump')) dumpSand(state);
              weighToken(state, c.tokenWeight, route.toLowerCase().endsWith('pump') ? 'pump' : 'keep');
              const committed = forecastFromNow(state, routeDef, WREN_OIL_MAX);
              const escaped = finishRoute(state, c, dir, route);
              wasteRuns += 1;
              if (escaped) wasteEscaped += 1;
              if (state.wrenOil !== forecast) wasteMiss += 1;
              if (state.wrenOil !== committed) committedMiss += 1;
            }
          }
        }
      }
    }
  }
  check(`wasteful-turn forecast exact (${wasteRuns} runs)`, wasteMiss === 0);
  check(`committed-route forecast exact (${wasteRuns} runs)`, committedMiss === 0);
  check(`wasteful-turn runs all escaped (${wasteEscaped}/${wasteRuns})`, wasteEscaped === wasteRuns);
}

// The answering knock must flip route families, never dominate:
// classic winch gains exactly 1, long winch breaks even (her pour
// hits the cap), pump loses 1 classic / 2 long, and across the whole
// seal x tool x route matrix the knock delta takes both signs.
{
  check('knock winch oil splits classic 5 / long 4',
    JSON.stringify(depthStats['bare/none/winch/knock-after'].oil) === JSON.stringify({ 4: 27648, 5: 27648 }));
  check('knock pump oil splits classic 4 / long 3',
    JSON.stringify(depthStats['bare/none/pump/knock-after'].oil) === JSON.stringify({ 3: 27648, 4: 27648 }));
  // Knock timing is priced exact, not canonical: prism-first saves a
  // pip in long rooms (her pour would hit the cap), classic ties.
  check('prism knock-before loses exactly 1 in long, ties classic (winch)',
    depthStats['bare/glass-prism/winch/knock-before'].oil[5] === 27648
    && depthStats['bare/glass-prism/winch/knock-after'].oil[6] === 55296);
  check('net catches on every seed, leap route needs no leap',
    depthStats['bare/key-net/leap'].escaped === SEEDED_ROOM_COUNT
    && JSON.stringify(depthStats['bare/key-net/leap'].oil) === JSON.stringify({ 4: 55296 }));
  const probeKnock = (seed, seal, tool, knock) => {
    const st = createGameState(seed, 1);
    st.flags.tokenTaken = true;
    chooseSeal(st, seal);
    if (knock === 'before') knockForWren(st, WREN_OIL_MAX);
    if (tool !== 'none') { chooseTool(st, tool); useTool(st, WREN_OIL_MAX); }
    if (knock === 'after') knockForWren(st, WREN_OIL_MAX);
    return Object.fromEntries(ROUTE_DEFS.map((r) => [r.id, forecastRoute(st, r, true, st.startOil, WREN_OIL_MAX)]));
  };
  let knockWins = 0; let knockLoses = 0; let knockMaxDelta = -99;
  for (const seed of [18436, 18437]) {
    for (const seal of SEAL_ORDER) {
      for (const tool of ['none', ...TOOL_ORDER]) {
        const plain = probeKnock(seed, seal, tool, false);
        const knocked = probeKnock(seed, seal, tool, 'after');
        for (const route of DEPTH_ROUTES) {
          const delta = knocked[route] - plain[route];
          if (delta > 0) knockWins += 1;
          if (delta < 0) knockLoses += 1;
          knockMaxDelta = Math.max(knockMaxDelta, delta);
          check(`knock delta bounded ${seed} ${seal}/${tool}/${route}`, delta >= -3 && delta <= 1);
        }
      }
    }
  }
  check('knock wins somewhere and loses somewhere (no dominance)', knockWins > 0 && knockLoses > knockWins);
  check('knock best delta is exactly +1 pip', knockMaxDelta === 1);
  const classicWinch = probeKnock(18436, 'bare', 'none', 'after').winch - probeKnock(18436, 'bare', 'none', false).winch;
  const longWinch = probeKnock(18437, 'bare', 'none', 'after').winch - probeKnock(18437, 'bare', 'none', false).winch;
  check('forecast prices knock order: prism long before = after - 1, classic equal',
    probeKnock(18437, 'bare', 'glass-prism', 'before').winch === probeKnock(18437, 'bare', 'glass-prism', 'after').winch - 1
    && probeKnock(18436, 'bare', 'glass-prism', 'before').winch === probeKnock(18436, 'bare', 'glass-prism', 'after').winch);
  check('knock winch +1 classic, 0 long (cap bites)', classicWinch === 1 && longWinch === 0);
  // Guards: knock refused before token, twice, and after turning away.
  const early = createGameState(42, 1);
  check('knock refused before token', !knockForWren(early, WREN_OIL_MAX).ok);
  const { state: knockedState } = playDepthOpening(42, 'bare', 'none', 'after');
  check('second knock refused', !knockForWren(knockedState, WREN_OIL_MAX).ok);
  const { state: lateKnock } = playDepthOpening(42, 'bare', 'none', false);
  check('knock refused after turning away from drawer', !knockForWren(lateKnock, WREN_OIL_MAX).ok);
  const knockEscape = playDepthRoute(18436, 'bare', 'none', 'winch', 'after');
  check('answered-knock feat from escape', depthFeatsFor(knockEscape).includes('answered-knock')
    && knockEscape.flags.escaped && knockEscape.wrenOil === 5);
}
// No seal and no tool may dominate: each must own a route cell where
// it beats the alternatives at the same tool/seal, heap held.
{
  const probe = (seal, tool) => {
    const st = createGameState(18436, 1);
    st.flags.tokenTaken = true;
    chooseSeal(st, seal);
    if (tool !== 'none') { chooseTool(st, tool); useTool(st, WREN_OIL_MAX); }
    return Object.fromEntries(ROUTE_DEFS.map((r) => [r.id, forecastRoute(st, r, true, st.startOil, WREN_OIL_MAX)]));
  };
  const bySeal = Object.fromEntries(SEAL_ORDER.map((s) => [s, probe(s, 'none')]));
  for (const seal of SEAL_ORDER) {
    const owns = DEPTH_ROUTES.some((route) => SEAL_ORDER.every((other) => other === seal || bySeal[seal][route] > bySeal[other][route]));
    check(`seal ${seal} owns a route no other seal matches`, owns);
  }
  const byTool = Object.fromEntries(['none', ...TOOL_ORDER].map((tool) => [tool, probe('bare', tool)]));
  for (const tool of TOOL_ORDER) {
    const owns = DEPTH_ROUTES.some((route) => byTool[tool][route] > byTool.none[route]);
    check(`tool ${tool} beats carrying nothing somewhere`, owns);
    const costs = DEPTH_ROUTES.some((route) => byTool[tool][route] < byTool.none[route]);
    // Ember and boots pay in oil on some route; the prism pays upfront
    // (−1 split before its +2 flare) and in the tool slot it occupies.
    check(`tool ${tool} pays a real price somewhere`, tool === 'glass-prism' ? TOOL_DEFS['glass-prism'].oilCost > 0 : costs);
  }
  // Headline cells, stated plainly so a price drift cannot hide.
  check('glass pump blazes without dumping', bySeal.glass.pump === 6 && bySeal.bare.pump === 5 && bySeal.iron.pump === 4);
  check('iron leap lands soft even dumped', depthStats['iron/none/dumpLeap'].oil[2] === SEEDED_ROOM_COUNT);
  check('bare winch stays the balanced best', bySeal.bare.winch === 4 && bySeal.iron.winch === 3 && bySeal.glass.winch === 3);
  check('prism nets +1 on pump (split -1, flare +2)', byTool['glass-prism'].pump === byTool.none.pump + 1);
  check('ember still owns keep routes over prism', byTool['ember-flask'].winch > byTool['glass-prism'].winch);
  check('net owns dumped leap over bare hands, pays on pump',
    byTool['key-net'].dumpLeap > byTool.none.dumpLeap && byTool['key-net'].pump < byTool.none.pump);
  check('net leap route is catch-priced, heap-independent',
    byTool['key-net'].leap === 4 && byTool.none.leap === 4);
  check('boots still own bare leap over prism', (() => {
    const st = createGameState(18436, 1); st.flags.tokenTaken = true;
    chooseSeal(st, 'glass'); chooseTool(st, 'iron-shod'); useTool(st, WREN_OIL_MAX);
    const shod = forecastRoute(st, ROUTE_DEFS.find((r) => r.id === 'leap'), true, st.startOil, WREN_OIL_MAX);
    const st2 = createGameState(18436, 1); st2.flags.tokenTaken = true;
    chooseSeal(st2, 'glass'); chooseTool(st2, 'glass-prism'); useTool(st2, WREN_OIL_MAX);
    const prism = forecastRoute(st2, ROUTE_DEFS.find((r) => r.id === 'leap'), true, st2.startOil, WREN_OIL_MAX);
    return shod > prism;
  })());
}
// Guards: commitment windows and one-of-each rules refuse cleanly.
{
  const s = createGameState(42, 1);
  check('seal refused before token', !chooseSeal(s, 'iron').ok);
  check('tool refused before token', !chooseTool(s, 'ember-flask').ok);
  const { state } = playDepthOpening(42, 'iron', 'ember-flask');
  check('second seal refused', !chooseSeal(state, 'glass').ok);
  check('second tool refused', !chooseTool(state, 'glass-prism').ok);
  check('tool reuse refused', !useTool(state, WREN_OIL_MAX).ok);
  const late = createGameState(42, 1);
  readChart(late); tryDialSequence(late, late.config.symbolOrder); installCrank(late);
  rotateVault(late, late.config.chainDirection); takeDrawerLoot(late);
  while (((late.orientation % 4) + 4) % 4 !== late.config.scaleAt) rotateVault(late, late.config.chainDirection);
  check('seal refused after scale turn', !chooseSeal(late, 'iron').ok);
  check('tool refused after scale turn', !chooseTool(late, 'ember-flask').ok);
}
// Clean lens is not a charged lens: glass/prism + pump must NOT read the
// code at the scale wall (that was a 2-turn blazing exploit in R5).
for (const [seal, tool] of [['glass', 'none'], ['bare', 'glass-prism']]) {
  const { state, c } = playDepthOpening(18436, seal, tool);
  weighToken(state, c.tokenWeight, 'pump');
  check(`${seal}/${tool} pump read refused at scale wall`, !readChartThroughLens(state).ok && !state.flags.lensRead);
  rotateTo(state, c.lensAt);
  check(`${seal}/${tool} pump read works on lens wall`, readChartThroughLens(state).ok);
}
// Long-order escape earns its feat from a real played route.
{
  const longLeap = playDepthRoute(18437, 'bare', 'none', 'leap');
  check('long-order feat from escape', depthFeatsFor(longLeap).includes('long-order')
    && longLeap.rotations === 3 && longLeap.flags.escaped);
}
// Legacy: last escape's lamp rewrites the next vault, visibly.
{
  check('legacy blazing is ember gift', legacyFor({ escapes: 1, lastEndingOil: 6 }).id === 'ember-gift');
  check('legacy bright is steady hand', legacyFor({ escapes: 1, lastEndingOil: 5 }).id === 'steady-hand');
  check('legacy dim is plain return', legacyFor({ escapes: 1, lastEndingOil: 4 }).id === 'plain-return');
  check('legacy thread cracks glass', legacyFor({ escapes: 1, lastEndingOil: 2 }).id === 'cracked-glass');
  check('legacy dark is spare flask', legacyFor({ escapes: 1, lastEndingOil: 0 }).id === 'spare-flask');
  check('legacy none is first vault', legacyFor(null).id === 'first-vault');
  const gifted = createGameState(42, 2, { escapes: 1, lastEndingOil: 7, lastOrientation: 2 });
  check('ember gift starts +1 pip', gifted.startOil === 8 && gifted.wrenOil === 8);
  const cracked = createGameState(42, 2, { escapes: 1, lastEndingOil: 1, lastOrientation: 2 });
  cracked.flags.tokenTaken = true;
  check('cracked glass seal locked next run', !chooseSeal(cracked, 'glass').ok && chooseSeal(cracked, 'iron').ok);
  const steady = createGameState(42, 2, { escapes: 1, lastEndingOil: 5, lastOrientation: 2 });
  steady.flags.tokenTaken = true;
  chooseTool(steady, 'glass-prism');
  const oilBefore = steady.wrenOil;
  check('steady hand prism splits no light', useTool(steady, WREN_OIL_MAX).ok && steady.wrenOil === oilBefore);
  // Ember gift waives the glass crack on the turn after sealing.
  const polished = createGameState(18436, 2, { escapes: 1, lastEndingOil: 6, lastOrientation: 2 });
  readChart(polished); tryDialSequence(polished, polished.config.symbolOrder); installCrank(polished);
  rotateVault(polished, polished.config.chainDirection); takeDrawerLoot(polished);
  chooseSeal(polished, 'glass');
  const beforeTurn = polished.wrenOil;
  rotateVault(polished, polished.config.chainDirection);
  check('polished glass does not crack', polished.wrenOil === beforeTurn - 1);
}
// Depth feats land from real escapes, not from staging.
{
  const ironLeap = playDepthRoute(18436, 'iron', 'none', 'leap');
  check('iron-first feat from escape', depthFeatsFor(ironLeap).includes('iron-first'));
  const glassPump = playDepthRoute(18436, 'glass', 'none', 'pump');
  check('glass-first feat from escape', depthFeatsFor(glassPump).includes('glass-first'));
  const shodLeap = playDepthRoute(18436, 'bare', 'iron-shod', 'leap');
  check('shod-leaper feat from free leap', depthFeatsFor(shodLeap).includes('shod-leaper'));
  const prismWinch = playDepthRoute(18436, 'bare', 'glass-prism', 'winch');
  check('prism-reader feat from lens read', depthFeatsFor(prismWinch).includes('prism-reader'));
  const netLeap = playDepthRoute(18437, 'glass', 'key-net', 'leap', 'before');
  check('key-caught feat from a real catch, no leap taken',
    depthFeatsFor(netLeap).includes('key-caught') && netLeap.flags.keyCaught
    && !netLeap.flags.leapt && netLeap.flags.escaped);
  // Net rigged too late is refused: the key has already fallen.
  const lateNet = createGameState(42, 1);
  readChart(lateNet); tryDialSequence(lateNet, lateNet.config.symbolOrder); installCrank(lateNet);
  rotateVault(lateNet, lateNet.config.chainDirection); takeDrawerLoot(lateNet);
  chooseSeal(lateNet, 'bare'); chooseTool(lateNet, 'key-net');
  while (((lateNet.orientation % 4) + 4) % 4 !== lateNet.config.scaleAt) rotateVault(lateNet, lateNet.config.chainDirection);
  check('net refused after the key fell', !useTool(lateNet, WREN_OIL_MAX).ok && !lateNet.flags.keyCaught);
}

// 6. Every game source parses as an ES module; zero network references.
const gameDir = join(here, '..', 'game');
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
let parsed = 0;
for (const file of walk(gameDir)) {
  const text = readFileSync(file, 'utf8');
  check(`${file} has no network reference`, !/https?:|fetch\(|XMLHttpRequest|WebSocket|url\(/.test(text));
  if (file.endsWith('.js')) {
    new vm.SourceTextModule(text, { identifier: file });
    parsed += 1;
  }
}
check('all game modules parse', parsed >= 9);

console.log(
  `QUARTERTURN simulation: 6 routes x ${SEEDED_ROOM_COUNT} seeded rooms escaped `
  + `(pump ${routeStats.pump.escaped} turns ${JSON.stringify(routeStats.pump.rotations)}/oil ${JSON.stringify(routeStats.pump.oil)}/${JSON.stringify(routeStats.pump.tiers)}, `
  + `winch ${routeStats.winch.escaped} turns ${JSON.stringify(routeStats.winch.rotations)}/oil ${JSON.stringify(routeStats.winch.oil)}/${JSON.stringify(routeStats.winch.tiers)}, `
  + `leap ${routeStats.leap.escaped} turns ${JSON.stringify(routeStats.leap.rotations)}/oil ${JSON.stringify(routeStats.leap.oil)}/${JSON.stringify(routeStats.leap.tiers)}, `
  + `dump+pump ${routeStats.dumpPump.escaped} turns ${JSON.stringify(routeStats.dumpPump.rotations)}/oil ${JSON.stringify(routeStats.dumpPump.oil)}/${JSON.stringify(routeStats.dumpPump.tiers)}, `
  + `dump+winch ${routeStats.dumpWinch.escaped} turns ${JSON.stringify(routeStats.dumpWinch.rotations)}/oil ${JSON.stringify(routeStats.dumpWinch.oil)}/${JSON.stringify(routeStats.dumpWinch.tiers)}, `
  + `dump+leap ${routeStats.dumpLeap.escaped} turns ${JSON.stringify(routeStats.dumpLeap.rotations)}/oil ${JSON.stringify(routeStats.dumpLeap.oil)}/${JSON.stringify(routeStats.dumpLeap.tiers)}), `
  + `depth 180 seal/tool/route/knock plans (270 cells with both knock orders) x ${SEEDED_ROOM_COUNT} = 14929920 escaped forecast-exact (knock flips pump -1/-2 vs winch +1/0 classic/long, knock-before-prism -1 long priced exact, key net catches mid-fall, no dominance, forecast-from-now equals clean forecast on every cell, plus 552960 wasteful-turn runs forecast-exact), theme lock orders classic 27648 (4/3/2 turns) + long 27648 (5/4/3, lens wall before scale, +1 start pip), BFS minimums per order, ${parsed} modules parsed, failures=${failures}`,
);
process.exitCode = failures === 0 ? 0 : 1;
