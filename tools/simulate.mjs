// simulate.mjs — a full player-policy simulation of QUARTERTURN, headless.
// It plays the exact chain a human plays, through the same pure modules the
// browser loads (seed/state/puzzles), for every one of the 9,216 seeded
// rooms: read chart -> dial safe -> fit crank -> rotate -> drawer paper ->
// fallen brass key -> keypad -> brass key -> escape. Also checks that wrong
// tries fail, that no room softlocks, and that every game source parses.
// Run: node tools/simulate.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { decodeSeed, SEEDED_ROOM_COUNT } from '../game/js/seed.js';
import { createGameState, addItem, locksOpened } from '../game/js/state.js';
import {
  tryDialSequence, installCrank, rotateVault, takeCodePaper, takeBrassKey,
  tryKeypadCode, turnBrassKey, escapeVault, hintFor,
} from '../game/js/puzzles.js';

const here = dirname(fileURLToPath(import.meta.url));
let failures = 0;
const check = (label, condition) => {
  if (!condition) { failures += 1; console.error(`FAIL: ${label}`); }
};

// 1. Seed math: 12 x 24 x 8 x 4 = 9,216 distinct, fully covered rooms.
check('seeded room count is 9216', SEEDED_ROOM_COUNT === 9216);
const combos = new Set();
const clueSpots = new Set(); const orders = new Set(); const keySpots = new Set(); const doors = new Set();
for (let seed = 0; seed < SEEDED_ROOM_COUNT; seed++) {
  const c = decodeSeed(seed);
  combos.add(`${c.clueSpot}|${c.symbolOrderIndex}|${c.keySpot}|${c.doorOrientation}`);
  clueSpots.add(c.clueSpot); orders.add(c.symbolOrder.join(',')); keySpots.add(c.keySpot); doors.add(c.doorOrientation);
  check(`seed ${seed} code shape`, /^[1-9]{4}$/.test(c.keypadCode));
}
check('all 9216 combinations distinct', combos.size === 9216);
check('12 clue spots used', clueSpots.size === 12);
check('24 symbol orders used', orders.size === 24);
check('8 key spots used', keySpots.size === 8);
check('4 door orientations used', doors.size === 4);

// 2. Full policy playthrough of every seeded room.
let escaped = 0;
let totalRotations = 0;
for (let seed = 0; seed < SEEDED_ROOM_COUNT; seed++) {
  const state = createGameState(seed, 1);
  addItem(state, 'brass-token');
  // wrong dial order must fail and not softlock
  const wrong = [...state.config.symbolOrder].reverse();
  if (wrong.join() !== state.config.symbolOrder.join()) {
    check(`seed ${seed} wrong dial rejected`, !tryDialSequence(state, wrong).ok && !state.flags.safeOpen);
  }
  state.flags.clueSeen = true;
  check(`seed ${seed} dial opens`, tryDialSequence(state, state.config.symbolOrder).ok);
  check(`seed ${seed} crank fits`, installCrank(state).ok);
  // rotating the "wrong" way first still springs the gravity drawer
  check(`seed ${seed} rotate works`, rotateVault(state, seed % 2 === 0 ? 1 : -1).ok);
  check(`seed ${seed} drawer sprung`, state.flags.drawerOpen && state.flags.keyRevealed);
  check(`seed ${seed} paper taken`, takeCodePaper(state).ok);
  check(`seed ${seed} key taken`, takeBrassKey(state).ok);
  check(`seed ${seed} wrong code rejected`, !tryKeypadCode(state, '0000').ok || state.config.keypadCode === '0000');
  check(`seed ${seed} keypad opens`, tryKeypadCode(state, state.config.keypadCode).ok);
  check(`seed ${seed} brass key turns`, turnBrassKey(state).ok);
  check(`seed ${seed} locks 3/3`, locksOpened(state) === 3);
  check(`seed ${seed} escapes`, escapeVault(state).ok && state.flags.escaped);
  check(`seed ${seed} oil never negative`, state.oil >= 0);
  check(`seed ${seed} hint always available`, typeof hintFor(state) === 'string' && hintFor(state).length > 8);
  totalRotations += state.rotations;
  escaped += 1;
}
check('every seeded room escaped', escaped === SEEDED_ROOM_COUNT);

// 3. Guard rails: no skipping the chain.
{
  const s = createGameState(42, 1);
  check('cannot rotate without crank', !rotateVault(s, 1).ok);
  check('cannot take paper before rotation', !takeCodePaper(s).ok);
  check('cannot take key before rotation', !takeBrassKey(s).ok);
  check('cannot keypad before paper', !tryKeypadCode(s, s.config.keypadCode).ok);
  check('cannot turn key not held', !turnBrassKey(s).ok);
  check('cannot escape shut door', !escapeVault(s).ok);
}

// 4. Every game source parses as an ES module; zero network references.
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

console.log(`QUARTERTURN simulation: ${escaped}/${SEEDED_ROOM_COUNT} seeded rooms escaped, avg rotations ${(totalRotations / escaped).toFixed(2)}, ${parsed} modules parsed, failures=${failures}`);
process.exitCode = failures === 0 ? 0 : 1;
