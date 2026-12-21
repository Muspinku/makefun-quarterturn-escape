// puzzles.js — the three chained locks. Each lock's prize is the next lock's
// tool: chart order -> dial safe -> crank handle -> rotate the vault ->
// gravity drawer + fallen brass key -> keypad code + key -> round door.
// Pure logic: every function takes state and returns { ok, message }.
import { addItem, hasItem } from './state.js';
import { SYMBOL_NAMES } from './seed.js';

function fail(state, message) {
  state.failedAttempts += 1;
  state.message = message;
  return { ok: false, message };
}

function succeed(state, message) {
  state.message = message;
  return { ok: true, message };
}

// Lock 1 — the safe dial. `entry` is the symbol sequence the player clicked.
export function tryDialSequence(state, entry) {
  if (state.flags.safeOpen) return succeed(state, 'The safe already stands open.');
  const wanted = state.config.symbolOrder;
  const correct = entry.length === wanted.length && entry.every((s, i) => s === wanted[i]);
  if (!correct) {
    return fail(state, 'The dial clicks, shudders, and resets. Wrong order — the chart remembers.');
  }
  state.flags.safeOpen = true;
  addItem(state, 'crank-handle');
  return succeed(state, 'CLUNK. The safe opens: a crank handle, heavy as a promise.');
}

export function installCrank(state) {
  if (state.flags.crankInstalled) return succeed(state, 'The crank already sits in the great ring.');
  if (!hasItem(state, 'crank-handle')) {
    return fail(state, 'The great ring has a square socket. Something must fit it.');
  }
  state.flags.crankInstalled = true;
  return succeed(state, 'The crank seats with a brass sigh. The whole vault can turn now.');
}

// The heart of QUARTERTURN: one crank, ninety degrees, gravity changes walls.
export function rotateVault(state, direction) {
  if (!state.flags.crankInstalled) {
    return fail(state, 'Nothing to crank with — the ring socket is empty.');
  }
  if (state.oil <= 0) {
    return fail(state, 'The lamp oil is gone and the ring will not turn. Reset the run (R); your scratches stay.');
  }
  state.oil -= 1;
  state.rotations += 1;
  state.orientation += direction;
  let message = direction > 0
    ? 'The vault turns. The ceiling becomes your floor.'
    : 'The vault turns back. Loose things rain sideways.';
  // First rotation: the chest slides, the gravity drawer springs, and the
  // brass key shakes loose from its hiding place (lock 2).
  if (!state.flags.drawerOpen) {
    state.flags.drawerOpen = true;
    state.flags.keyRevealed = true;
    message = `Gravity answers: the chest slides, the drawer springs open, and a brass key falls from ${state.config.keySpotName}.`;
  }
  return succeed(state, message);
}

export function takeCodePaper(state) {
  if (!state.flags.drawerOpen) return fail(state, 'The drawer is shut fast. Gravity might persuade it.');
  if (state.flags.paperTaken) return succeed(state, 'The drawer is empty now.');
  state.flags.paperTaken = true;
  addItem(state, 'code-paper');
  return succeed(state, `A code paper: ${state.config.keypadCode}. Someone wanted out, too.`);
}

export function takeBrassKey(state) {
  if (!state.flags.keyRevealed) return fail(state, 'No key in reach. Something heavy must move first.');
  if (state.flags.keyTaken) return succeed(state, 'The brass key is already yours.');
  state.flags.keyTaken = true;
  addItem(state, 'brass-key');
  return succeed(state, 'The brass key is warm from the fall. It fits the round door.');
}

// Lock 3a — the door keypad. The code only exists on the drawer paper.
export function tryKeypadCode(state, entry) {
  if (state.flags.keypadOk) return succeed(state, 'The keypad already glows green.');
  if (!state.flags.paperTaken) {
    return fail(state, 'Four digits, no clue yet. Guessing is how vaults keep people.');
  }
  if (entry !== state.config.keypadCode) {
    return fail(state, 'The keypad buzzes red. The paper\'s digits, in order.');
  }
  state.flags.keypadOk = true;
  return succeed(state, 'Green. Somewhere inside the door, a bolt lets go.');
}

// Lock 3b — the brass key turns only after the keypad has let go.
export function turnBrassKey(state) {
  if (state.flags.doorOpen) return succeed(state, 'The round door stands open, breathing light.');
  if (!state.flags.keyTaken) return fail(state, 'A keyhole, no key. The vault is laughing quietly.');
  if (!state.flags.keypadOk) return fail(state, 'The key turns a quarter, then stops. The keypad still holds its bolt.');
  state.flags.doorOpen = true;
  return succeed(state, 'The round door rolls open on its great ring. Daylight, sideways.');
}

export function escapeVault(state, now = Date.now()) {
  if (!state.flags.doorOpen) return fail(state, 'The door is still shut. Three locks stand between you and air.');
  state.flags.escaped = true;
  state.elapsedMs = now - state.startedAt;
  return succeed(state, 'You step out over what used to be the ceiling. ESCAPED.');
}

// Hints unlock only once the room has stalled (time, failures or rotations),
// then climb one rung at a time toward the current link in the chain.
export function hintUnlocked(state, now = Date.now()) {
  return now - state.startedAt > 25000 || state.failedAttempts >= 2 || state.rotations >= 2;
}

export function hintFor(state) {
  const f = state.flags;
  const order = state.config.symbolOrder.map((s) => SYMBOL_NAMES[s]).join(' → ');
  if (!f.clueSeen) return `Hint: a framed star chart hangs ${state.config.clueSpotName}. Click it.`;
  if (!f.safeOpen) return `Hint: the chart's order is ${order}. Click the safe, then those symbols.`;
  if (!f.crankInstalled) return 'Hint: click the great ring in the middle of the vault to fit the crank.';
  if (!f.drawerOpen) return 'Hint: press E or the ROTATE button. Gravity is a key that fits every drawer.';
  if (!f.paperTaken) return 'Hint: click the sprung drawer under the desk for the code paper.';
  if (!f.keyTaken) return `Hint: the brass key fell from ${state.config.keySpotName} — it glints on the new floor.`;
  if (!f.keypadOk) return `Hint: the paper reads ${state.config.keypadCode}. Click the keypad beside the door.`;
  if (!f.doorOpen) return 'Hint: click the round door to turn the brass key.';
  return 'Hint: click the open door. Freedom is one step sideways.';
}
