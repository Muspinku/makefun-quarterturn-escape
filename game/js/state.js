// state.js — one run of the vault: flags, inventory, oil and the objective
// line. Pure data and pure helpers, so tools/simulate.mjs can play the whole
// chain headlessly against the exact code the browser runs.
import { decodeSeed } from './seed.js';

export const OIL_PER_RUN = 20;

export function createGameState(seed, runNumber = 1) {
  const config = decodeSeed(seed);
  return {
    seed: config.seed,
    config,
    run: runNumber,
    orientation: config.doorOrientation, // quarter-turns the vault starts at
    oil: OIL_PER_RUN,
    rotations: 0,
    startedAt: Date.now(),
    elapsedMs: 0,
    items: [],
    flags: {
      clueSeen: false,
      safeOpen: false,       // lock 1: the symbol dial
      crankInstalled: false,
      drawerOpen: false,     // lock 2: the gravity drawer
      paperTaken: false,
      keyRevealed: false,
      keyTaken: false,
      keypadOk: false,       // lock 3: keypad + brass key
      doorOpen: false,
      escaped: false,
    },
    failedAttempts: 0,
    hintsUsed: 0,
    message: 'The vault hums. Find the clue hiding in plain sight.',
  };
}

export function hasItem(state, itemId) {
  return state.items.includes(itemId);
}

export function addItem(state, itemId) {
  if (!hasItem(state, itemId)) state.items.push(itemId);
  return state.items;
}

// Locks opened so far, 0..3 — the HUD counter and the left-hand log.
export function locksOpened(state) {
  const f = state.flags;
  return (f.safeOpen ? 1 : 0) + (f.drawerOpen && f.paperTaken ? 1 : 0) + (f.doorOpen ? 1 : 0);
}

// The one-line objective: always names the next link in the chain.
export function objectiveFor(state) {
  const f = state.flags;
  if (f.escaped) return 'Escaped. The vault keeps your scratches.';
  if (!f.clueSeen) return 'Objective: read the star chart hiding in plain sight.';
  if (!f.safeOpen) return 'Objective: turn the safe dial in the chart\'s symbol order.';
  if (!f.crankInstalled) return 'Objective: fit the crank handle into the great ring.';
  if (!f.drawerOpen) return 'Objective: ROTATE the vault — let gravity open what hands cannot.';
  if (!f.paperTaken) return 'Objective: take the code paper from the gravity drawer.';
  if (!f.keyTaken) return 'Objective: pick up the brass key gravity shook loose.';
  if (!f.keypadOk) return 'Objective: key the paper\'s code into the door keypad.';
  if (!f.doorOpen) return 'Objective: turn the brass key in the round door.';
  return 'Objective: step through the round door. ESCAPE.';
}

export function elapsedSeconds(state, now = Date.now()) {
  return Math.max(0, Math.floor(((state.flags.escaped ? state.elapsedMs : now - state.startedAt)) / 1000));
}

export function formatClock(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
