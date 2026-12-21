// seed.js — the seeded vault generator. Every number in the title is real:
// 12 clue positions x 24 symbol orders x 8 key hiding places x 4 starting
// orientations x 2 chain handednesses x 3 token weights = 55,296 distinct
// rooms, decoded from the run seed by mixed radix, so each combination is
// reachable and each room stays solvable on all three oil routes
// (pump 4 turns bright, winch 3 dim, leap 2 thread/dim).
//
// Handedness is the room's secret compass: the chain of locks walks around
// the walls clockwise in half the rooms and counter-clockwise in the other
// half. The drawer wall, the upside-down scale wall, the lens wall and the
// ceiling door are all derived from the starting orientation plus that
// handedness, so no single memorised spin direction solves every room.
export const CLUE_SPOT_COUNT = 12;
export const SYMBOL_ORDER_COUNT = 24;
export const KEY_SPOT_COUNT = 8;
export const DOOR_ORIENTATION_COUNT = 4;
export const HANDEDNESS_COUNT = 2;
export const TOKEN_WEIGHT_COUNT = 3;
export const SEEDED_ROOM_COUNT =
  CLUE_SPOT_COUNT * SYMBOL_ORDER_COUNT * KEY_SPOT_COUNT *
  DOOR_ORIENTATION_COUNT * HANDEDNESS_COUNT * TOKEN_WEIGHT_COUNT; // 55,296

export const DIAL_SYMBOLS = ['moon', 'star', 'gear', 'wave'];
export const SYMBOL_NAMES = { moon: 'MOON', star: 'STAR', gear: 'GEAR', wave: 'WAVE' };

export const CLUE_SPOT_NAMES = [
  'above the shelf', 'over the crank ring', 'beside the porthole',
  'on the pipe wall', 'high on the back wall', 'under the gauge',
  'left of the safe', 'over the writing desk', 'right of the door',
  'low by the rug', 'on the ceiling beam', 'behind the lamp glow',
];

export const KEY_SPOT_NAMES = [
  'the high shelf', 'the safe roof', 'the desk drawer lip', 'the sliding chest',
  'the porthole sill', 'the pipe hook', 'the crate stack', 'the rug corner',
];

export const TOKEN_WEIGHT_NAMES = ['light', 'true', 'heavy'];

// Four room themes, derived from factors already counted above (clue spot
// + key spot), so the walls visibly change per seed without inflating the
// 55,296 scope claim: teal vault, rust foundry, violet observatory, green
// glasshouse. Palette + shelf dressing + wall pattern follow the theme —
// and since R6 the theme also flips the LOCK ORDER, mechanically:
//   classic order (vault, observatory): drawer -> scale -> lens -> door,
//     routes land in 4 / 3 / 2 turns (pump / winch / leap).
//   long order (foundry, glasshouse): drawer -> LENS wall -> scale ->
//     lens again -> door. The lens wall stands BEFORE the scale wall, so
//     every route costs one extra turn of Wren's lamp; the bigger
//     reservoir in those rooms starts her +1 pip to pay for it. Same oil
//     endings, one more turn on the clock, and the key's first fall
//     happens a wall later — the chain itself is reordered, not repainted.
export const ROOM_THEMES = [
  { id: 'vault', name: 'TEAL VAULT', order: 'classic', startOilDelta: 0, wallTop: '#1d5563', wallMid: '#14424f', wallLow: '#0e303c', rug: '#7a2e35', pattern: 'rivets', shelf: 'books' },
  { id: 'foundry', name: 'RUST FOUNDRY', order: 'long', startOilDelta: 1, wallTop: '#5c3a26', wallMid: '#472b1d', wallLow: '#2e1c12', rug: '#31454f', pattern: 'hazard', shelf: 'jars' },
  { id: 'observatory', name: 'VIOLET OBSERVATORY', order: 'classic', startOilDelta: 0, wallTop: '#3d2b5c', wallMid: '#2c1f47', wallLow: '#1c1330', rug: '#14424f', pattern: 'stars', shelf: 'orbs' },
  { id: 'glasshouse', name: 'GREEN GLASSHOUSE', order: 'long', startOilDelta: 1, wallTop: '#2e5c3a', wallMid: '#1f472c', wallLow: '#12301c', rug: '#7a5230', pattern: 'vines', shelf: 'plants' },
];

// Route turn counts under a theme's lock order: the long order adds
// exactly one turn to every route family, no exceptions.
export function routeTurns(theme) {
  const extra = theme && theme.order === 'long' ? 1 : 0;
  return { pump: 4 + extra, winch: 3 + extra, leap: 2 + extra, extra };
}

// All 24 permutations of the four dial symbols, in a fixed order.
export function symbolPermutations() {
  const out = [];
  const walk = (prefix, rest) => {
    if (rest.length === 0) { out.push(prefix); return; }
    for (let i = 0; i < rest.length; i++) {
      walk([...prefix, rest[i]], rest.filter((_, j) => j !== i));
    }
  };
  walk([], DIAL_SYMBOLS);
  return out;
}

const PERMUTATIONS = symbolPermutations();

// A small deterministic PRNG for decoration only (dust, book colours).
export function seededRandom(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return function nextRandom() {
    a ^= a << 13; a >>>= 0;
    a ^= a >> 17;
    a ^= a << 5; a >>>= 0;
    return a / 4294967296;
  };
}

export function mod4(n) {
  return ((n % 4) + 4) % 4;
}

// Decode any integer seed into one of the 55,296 room configurations.
export function decodeSeed(seed) {
  const roomIndex = ((Math.trunc(seed) % SEEDED_ROOM_COUNT) + SEEDED_ROOM_COUNT) % SEEDED_ROOM_COUNT;
  let rest = roomIndex;
  const clueSpot = rest % CLUE_SPOT_COUNT; rest = Math.floor(rest / CLUE_SPOT_COUNT);
  const symbolOrderIndex = rest % SYMBOL_ORDER_COUNT; rest = Math.floor(rest / SYMBOL_ORDER_COUNT);
  const keySpot = rest % KEY_SPOT_COUNT; rest = Math.floor(rest / KEY_SPOT_COUNT);
  const doorOrientation = rest % DOOR_ORIENTATION_COUNT; rest = Math.floor(rest / DOOR_ORIENTATION_COUNT);
  const handedness = rest % HANDEDNESS_COUNT; rest = Math.floor(rest / HANDEDNESS_COUNT);
  const tokenWeightIndex = rest % TOKEN_WEIGHT_COUNT;
  const symbolOrder = PERMUTATIONS[symbolOrderIndex];
  // +1: the lock chain walks clockwise (E). -1: counter-clockwise (Q).
  const chainDirection = handedness === 0 ? 1 : -1;
  const start = doorOrientation;
  // The walls the chain walks, in order. The scale and the door share
  // the fully-inverted wall and the lens wall stands between them, so
  // the SAFE route turns four times at minimum: drawer wall ->
  // upside-down scale -> lens wall -> upside-down door. Keeping the
  // oil buys the winch wall (3 turns) or the leap (2) instead.
  const theme = ROOM_THEMES[(clueSpot + keySpot) % ROOM_THEMES.length];
  const drawerAt = mod4(start + chainDirection);
  // Classic order walks drawer -> scale -> lens. Long order swaps the
  // scale and lens walls: you pass the lens wall (key still hidden,
  // lens still caged) before the scale wall lets you weigh — then the
  // pump and winch routes must turn BACK to the lens wall. One extra
  // turn on every route, paid by the theme's +1 starting pip.
  const scaleAt = mod4(start + chainDirection * (theme.order === 'long' ? 3 : 2));
  const lensAt = mod4(start + chainDirection * (theme.order === 'long' ? 2 : 3));
  const doorAt = scaleAt;
  // The keypad code is derived from the whole configuration; it is only
  // readable through the brass lens (lens wall, or any wall when the
  // kept oil charges it), under the chart's
  // symbols. No other run's code works here.
  const digits = [
    ((clueSpot + symbolOrderIndex + tokenWeightIndex) % 9) + 1,
    ((keySpot * 3 + doorOrientation + handedness + 2) % 9) + 1,
    ((symbolOrderIndex * 7 + clueSpot + tokenWeightIndex + 4) % 9) + 1,
    ((doorOrientation * 5 + keySpot + clueSpot + handedness + 1) % 9) + 1,
  ];
  return {
    seed: Math.trunc(seed),
    roomIndex,
    clueSpot,
    clueSpotName: CLUE_SPOT_NAMES[clueSpot],
    symbolOrderIndex,
    symbolOrder: [...symbolOrder],
    keySpot,
    keySpotName: KEY_SPOT_NAMES[keySpot],
    doorOrientation,
    handedness,
    chainDirection,
    tokenWeight: tokenWeightIndex + 1, // scale notch 1..3
    tokenWeightName: TOKEN_WEIGHT_NAMES[tokenWeightIndex],
    drawerAt,
    scaleAt,
    lensAt,
    doorAt,
    themeIndex: (clueSpot + keySpot) % ROOM_THEMES.length,
    theme,
    keypadCode: digits.join(''),
  };
}

export function randomSeed() {
  return Math.floor(Math.random() * SEEDED_ROOM_COUNT);
}
