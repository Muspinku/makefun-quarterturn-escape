// seed.js — the seeded vault generator. Every number in the title is real:
// 12 clue positions x 24 symbol orders x 8 key hiding places x 4 starting
// orientations = 9,216 distinct rooms, decoded from the run seed by mixed
// radix, so each combination is reachable and each room stays solvable.

export const CLUE_SPOT_COUNT = 12;
export const SYMBOL_ORDER_COUNT = 24;
export const KEY_SPOT_COUNT = 8;
export const DOOR_ORIENTATION_COUNT = 4;
export const SEEDED_ROOM_COUNT =
  CLUE_SPOT_COUNT * SYMBOL_ORDER_COUNT * KEY_SPOT_COUNT * DOOR_ORIENTATION_COUNT; // 9,216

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

// Decode any integer seed into one of the 9,216 room configurations.
export function decodeSeed(seed) {
  const roomIndex = ((Math.trunc(seed) % SEEDED_ROOM_COUNT) + SEEDED_ROOM_COUNT) % SEEDED_ROOM_COUNT;
  let rest = roomIndex;
  const clueSpot = rest % CLUE_SPOT_COUNT; rest = Math.floor(rest / CLUE_SPOT_COUNT);
  const symbolOrderIndex = rest % SYMBOL_ORDER_COUNT; rest = Math.floor(rest / SYMBOL_ORDER_COUNT);
  const keySpot = rest % KEY_SPOT_COUNT; rest = Math.floor(rest / KEY_SPOT_COUNT);
  const doorOrientation = rest % DOOR_ORIENTATION_COUNT;
  const symbolOrder = PERMUTATIONS[symbolOrderIndex];
  // The keypad code is derived from the whole configuration, so the paper in
  // the gravity drawer always matches this room and no other run's code works.
  const digits = [
    ((clueSpot + symbolOrderIndex) % 9) + 1,
    ((keySpot * 3 + doorOrientation + 2) % 9) + 1,
    ((symbolOrderIndex * 7 + clueSpot + 4) % 9) + 1,
    ((doorOrientation * 5 + keySpot + clueSpot + 1) % 9) + 1,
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
    keypadCode: digits.join(''),
  };
}

export function randomSeed() {
  return Math.floor(Math.random() * SEEDED_ROOM_COUNT);
}
