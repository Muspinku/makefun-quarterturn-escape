// puzzles.js — the five chained locks, and the one real decision. Each
// lock's prize is the next lock's tool:
//   chart order -> dial safe -> crank -> TURN to the drawer wall ->
//   iron token + Wren's note -> TURN upside-down -> weigh the token and
//   ROUTE THE OIL. Pump it to Wren (+2 pips): the safe escape turns on
//   to the lens wall (key's second fall, lens reads the code), keypad,
//   TURN upside-down again, ceiling door — four turns, bright ending.
//   Keep the oil: the lens reads on any wall and the door winch hauls
//   sideways, so you may LEAP for the ledge key and escape upside-down
//   in two turns — but the leap sloshes oil and her lamp ends dim.
//   Sand ballast pours with each turn's direction and prices the leap.
//   Second decision, before weighing: DUMP the sand into the scale
//   counterweight — pump displaces +3 (blazing), but the leap cushion
//   is gone (−2 bare) and grit on the lens burns 1 pip to read off its
//   wall, so the winch (lens wall anyway) beats the leap everywhere.
// Every turn dims Wren's lamp by one pip. Pure logic: each function
// takes state and returns { ok, message }.
import {
  addItem, hasItem, atOrientation, turnInstruction, leapOilCost,
  sandCushioned, pumpPips, lensGritBurnsHere, LENS_GRIT_BURN_PIPS,
  SAND_DUMP_FLICKER_PIPS,
  WREN_OIL_MAX,
} from './state.js';
import { sealCrackOnTurn, winchStrain, lensReadsClean, knockShutterOnTurn, closeKnockWindow, knockAvailable, netArmed } from './depth.js';
import { SYMBOL_NAMES, routeTurns } from './seed.js';

function fail(state, message) {
  state.failedAttempts += 1;
  state.message = message;
  return { ok: false, message };
}

function succeed(state, message) {
  state.message = message;
  return { ok: true, message };
}

// The chart is only readable upright (its starting wall). Turned away, the
// symbols swim — until the brass lens reads the second layer on the lens
// wall. Returns the order string when readable, else null.
export function readChart(state) {
  if (atOrientation(state, state.config.doorOrientation)) {
    state.flags.clueSeen = true;
    return state.config.symbolOrder.map((s) => SYMBOL_NAMES[s]).join(' → ');
  }
  return null;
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
  return succeed(state, 'The crank seats with a brass sigh. The whole vault can turn now — and every turn dims Wren\'s lamp.');
}

// The heart of QUARTERTURN: one crank, ninety degrees, gravity changes
// walls, and Wren's lamp pays one pip of oil for it. Landing on a lock's
// wall is what springs that lock's gravity event — the drawer, and the
// brass key's two falls on two different walls.
export function rotateVault(state, direction) {
  if (!state.flags.crankInstalled) {
    return fail(state, 'Nothing to crank with — the ring socket is empty.');
  }
  state.wrenOil = Math.max(0, state.wrenOil - 1);
  const crackFlicker = sealCrackOnTurn(state);
  const shutterFlicker = knockShutterOnTurn(state);
  closeKnockWindow(state); // turning away from the drawer ends the knock
  state.rotations += 1;
  state.orientation += direction;
  // Sand ballast pours to the trailing chamber: the room remembers which
  // way you last threw gravity, and the ledge leap is priced by it.
  state.sandSide = direction > 0 ? 1 : -1;
  state.lastTurnDir = direction;
  const c = state.config;
  const f = state.flags;
  const events = [];
  if (!f.drawerOpen && atOrientation(state, c.drawerAt)) {
    f.drawerOpen = true;
    events.push('the chest slides and the gravity drawer springs open');
  }
  // The brass key must fall TWICE, on two different walls: first onto a
  // ledge when the vault is upside-down, then to the floor on the lens
  // wall. One fall is never enough, and the falls cannot be reordered.
  if (f.drawerOpen && f.keyStage === 0 && atOrientation(state, c.scaleAt)) {
    f.keyStage = 1;
    if (netArmed(state)) {
      // The rigged net takes the first fall: key in hand at the scale
      // wall, catch sloshes −1, no leap and no second fall ever.
      f.keyCaught = true;
      f.keyTaken = true;
      addItem(state, 'brass-key');
      const slosh = Math.min(state.wrenOil, 1);
      state.wrenOil -= slosh;
      events.push(`a brass key falls from ${c.keySpotName} — straight into your rigged net, caught mid-fall (−${slosh} pip, no leap needed)`);
    } else {
      events.push(`a brass key falls from ${c.keySpotName} — onto a ledge, leap or let it fall again`);
    }
  } else if (f.keyStage === 1 && !f.keyTaken && atOrientation(state, c.lensAt)) {
    f.keyStage = 2;
    events.push('the brass key falls a second time, to the floor at your feet');
  }
  let message = direction > 0
    ? 'The vault turns. The ceiling becomes your floor.'
    : 'The vault turns back. Loose things rain sideways.';
  if (events.length) message = `Gravity answers: ${events.join('; ')}.`;
  if (crackFlicker) message += ' The GLASS SEAL cracks on the turn — her lamp flickers −1, as priced.';
  if (shutterFlicker) message += ' Her shuttered lamp dims double on this turn — the knock, as priced.';
  if (state.wrenOil === 2) message += ' Outside, Wren knocks twice — her lamp is dimming.';
  if (state.wrenOil === 0) message += ' Her lamp goes dark. She knocks, steady, so you can find the sound.';
  return succeed(state, message);
}

export function takeDrawerLoot(state) {
  if (!state.flags.drawerOpen) return fail(state, 'The drawer is shut fast. Its wall must become the floor first.');
  if (state.flags.tokenTaken) return succeed(state, 'The drawer is empty now.');
  state.flags.tokenTaken = true;
  state.flags.noteTaken = true;
  addItem(state, 'iron-token');
  addItem(state, 'wren-note');
  return succeed(state, `An iron token (${state.config.tokenWeightName}, ${state.config.tokenWeight} tally marks) and a note in Wren's hand: "Don't spend all my light. — W."`);
}

// The second decision: spend the sand itself. Dump the ballast into the
// scale counterweight before weighing and it rides the pump down —
// four pips displaced instead of two, a blazing ending. But the price
// starts immediately: the chute shakes the shared reservoir and Wren's
// lamp flickers one pip down on the spot, before you have weighed
// anything. Then the written prices: no cushion under the ledge (leap
// −2 bare), and grit over the lens cage (charged lens burns 1 pip to
// read off its wall; the winch turns there anyway). Only pumping earns
// the flicker back. Irreversible; the valve seals once you weigh.
export function dumpSand(state) {
  const f = state.flags;
  if (f.sandDumped) return succeed(state, 'The sand is already spent into the counterweight. The tank is empty, the ledge bare.');
  if (f.scaleOpen) return fail(state, 'The sand valve sealed when you weighed the token. That decision is behind you.');
  if (!f.tokenTaken) return fail(state, 'The sand valve is chained. Take the token and Wren\'s note from the drawer first — decide informed.');
  f.sandDumped = true;
  const flicker = Math.min(state.wrenOil, SAND_DUMP_FLICKER_PIPS);
  state.wrenOil -= flicker;
  return succeed(state, `HISS. The sand pours into the counterweight and the whole vault shudders — outside, Wren's lamp flickers −${flicker} pip, paid now. Pump now displaces +${pumpPips(state)} pips gross under your commitments — net +1 against the undumped pump, flicker already paid. Keep the oil instead and that flicker is gone for good: the ledge is bare iron (leap −2) and grit coats the lens. No undo.`);
}

// Lock 3 — the counterweight scale, and the decision the whole vault
// turns on. It hangs from the ceiling beam, so it only works fully
// upside-down. The token's tally marks name the notch; the right notch
// drops the counterweight and releases the brass lens — but first you
// ROUTE the oil it displaces:
//   'pump' — two pips back out to Wren. Bright, safe, four turns.
//   'keep' — the oil stays and charges the lens (reads on any wall) and
//            the door winch (hauls open sideways). Leap for the ledge
//            key and you are out in two turns, in her dimming light.
// There is no undo. The route is the run.
export function weighToken(state, notch, route = 'pump') {
  const f = state.flags;
  if (f.scaleOpen) return succeed(state, 'The scale beam rests level. The lens is already yours.');
  if (!f.tokenTaken) return fail(state, 'The scale pan is empty. It wants a weight with tally marks.');
  if (!atOrientation(state, state.config.scaleAt)) {
    return fail(state, `The scale hangs useless on the wall. It only stands when the vault is upside-down (${turnInstruction(state, state.config.scaleAt)}).`);
  }
  if (route !== 'pump' && route !== 'keep') {
    return fail(state, 'The oil valve has two ways only: pump it to Wren, or keep it in the vault.');
  }
  if (notch !== state.config.tokenWeight) {
    return fail(state, `The beam slams ${notch < state.config.tokenWeight ? 'light' : 'heavy'}. The token's tally marks say notch ${state.config.tokenWeight}. No oil moves.`);
  }
  f.scaleOpen = true;
  f.oilRoute = route;
  f.lensTaken = true;
  addItem(state, 'brass-lens');
  if (route === 'keep') {
    f.lensCharged = true;
    f.winchCharged = true;
    const grit = f.keyCaught
      ? ' The net already caught your key — read the lens here and the door overhead is yours, no leap, no second fall.'
      : f.sandDumped
        ? ' Grit coats the lens: read here and burn 1 pip clear, or turn to the lens wall and let the winch earn its keep.'
        : ` Leap for the ledge key (−${leapOilCost(state)} pip${leapOilCost(state) === 1 ? '' : 's'}) and be out in ${routeTurns(state.config.theme).leap} turns — or turn on and let it fall free.`;
    return succeed(state, `The beam levels — and you keep the oil. It floods the lens lantern and the door winch: the lens will read on any wall, the door will haul open sideways. Outside, Wren's lamp does not flare.${grit}`);
  }
  const before = state.wrenOil;
  state.wrenOil = Math.min(WREN_OIL_MAX, state.wrenOil + pumpPips(state));
  const pumped = state.wrenOil - before;
  return succeed(state, f.sandDumped
    ? `The beam levels. Sand and counterweight drop together and pump ${pumped} pips of oil back to Wren — her lamp goes BLAZING outside the porthole. The lens cage springs open: a brass lens. ${routeTurns(state.config.theme).pump} turns, and she will see every one.`
    : `The beam levels. The counterweight drops, pumps ${pumped} pip${pumped === 1 ? '' : 's'} of oil back to Wren — her lamp flares — and the lens cage springs open: a brass lens. The bright way is ${routeTurns(state.config.theme).pump} turns.`);
}

// Lock 4a — the brass lens on the star chart. On the lens wall, porthole
// light falls through the lens onto the chart's second layer. But if you
// kept the oil, the lens carries its own lantern and reads on ANY wall —
// that is what the kept oil buys, and what Wren's lamp paid for.
export function readChartThroughLens(state) {
  const f = state.flags;
  if (f.lensRead) return succeed(state, `Through the lens, under the symbols: ${state.config.keypadCode}.`);
  if (!f.lensTaken) return fail(state, 'Your bare eyes see only symbols. Something must bend the light.');
  // A clean lens (glass seal / prism) waives the grit burn — it does NOT
  // replace kept oil or the lens wall. Without this gate, glass/prism +
  // pump + leap read the code upside-down and escaped blazing in 2 turns,
  // dominating every honest route; the forecast never priced that.
  if (!f.lensCharged && !atOrientation(state, state.config.lensAt)) {
    return fail(state, `The porthole light misses the lens. On the lens wall (${turnInstruction(state, state.config.lensAt)}) it will fall straight through. (Kept oil would have charged it; a clean lens only waives grit.)`);
  }
  const burns = lensGritBurnsHere(state);
  if (burns) {
    // dumped-sand grit: the lantern must burn a pip of Wren's oil to
    // clear its own glass before the digits show
    state.wrenOil = Math.max(0, state.wrenOil - LENS_GRIT_BURN_PIPS);
    f.lensBurned = true;
  }
  const prismFlare = state.flags.depth && state.flags.depth.toolUsed && state.flags.depth.tool === 'glass-prism';
  if (prismFlare) state.wrenOil = Math.min(WREN_OIL_MAX, state.wrenOil + 2); // split −1, flare +2: prism nets +1
  f.lensRead = true;
  f.clueSeen = true;
  if (burns) {
    return succeed(state, `The lens lantern flares and burns the sand-grit off its glass — one pip of Wren's oil, spent as light. Digits under the symbols: ${state.config.keypadCode}.`);
  }
  return succeed(state, f.lensCharged
    ? `The lens lantern burns with kept oil: digits under the symbols — ${state.config.keypadCode}. No turn spent. Outside, no flare answers.`
    : `Light through the lens: digits burn under the symbols — ${state.config.keypadCode}. Wren wrote them from outside, backwards.`);
}

export function takeBrassKey(state) {
  if (state.flags.keyTaken) return succeed(state, 'The brass key is already yours.');
  if (state.flags.keyStage === 0) return fail(state, 'No key in reach. It is still hiding high, waiting for gravity.');
  if (state.flags.keyStage === 1) {
    return fail(state, `The brass key glints on its ledge. Turn to the lens wall and it falls free — or LEAP for it now and slosh −${leapOilCost(state)} pip${leapOilCost(state) === 1 ? '' : 's'} of Wren's oil${sandCushioned(state) ? ' (sand cushions the landing)' : ' (bare iron below)'}.`);
  }
  state.flags.keyTaken = true;
  addItem(state, 'brass-key');
  return succeed(state, 'The brass key is warm from two falls. It fits the ceiling door.');
}

// The leap: grab the ledge key instead of turning for its second fall.
// Saves whole turns; costs oil sloshed out of Wren's reservoir — one pip
// onto heaped sand, two onto bare iron. Always possible, even at zero
// pips: the dark never softlocks, it only remembers.
export function leapForKey(state) {
  const f = state.flags;
  if (f.keyTaken) return succeed(state, 'The brass key is already yours. No leap needed.');
  if (f.keyStage === 0) return fail(state, 'Nothing to leap for — the key has not fallen yet.');
  if (f.keyStage === 2) return fail(state, 'The key is on the floor. Just pick it up; save the heroics.');
  const cost = leapOilCost(state);
  const before = state.wrenOil;
  state.wrenOil = Math.max(0, state.wrenOil - cost);
  const spilled = before - state.wrenOil;
  f.keyTaken = true;
  f.leapt = true;
  f.leapCushioned = sandCushioned(state);
  addItem(state, 'brass-key');
  return succeed(state, sandCushioned(state)
    ? `You leap. Sand heaped under the ledge breaks the landing — the key is yours, and only ${spilled} pip of Wren's oil sloshes away. Her lamp dips, and steadies.`
    : `You leap onto bare iron. The key is yours — and ${spilled} pip${spilled === 1 ? '' : 's'} of Wren's oil slosh${spilled === 1 ? 'es' : ''} out of the reservoir. Outside, her lamp drops. She knocks once: understood.`);
}

// Lock 4b — the door keypad. The code only exists through the lens.
export function tryKeypadCode(state, entry) {
  if (state.flags.keypadOk) return succeed(state, 'The keypad already glows green.');
  if (!state.flags.lensRead) {
    return fail(state, 'Four digits, no code yet. Guessing is how vaults keep people.');
  }
  if (entry !== state.config.keypadCode) {
    return fail(state, 'The keypad buzzes red. The lens-read digits, in order.');
  }
  state.flags.keypadOk = true;
  return succeed(state, 'Green. Somewhere inside the door, a bolt lets go.');
}

// Lock 5 — the ceiling door. Its bolt aligns fully upside-down, door
// overhead; keypad first, then the brass key. Kept oil changes the
// geometry: the charged winch can haul the door open on the lens wall,
// sideways, against gravity — one whole turn saved, at her expense.
export function doorCanOpenHere(state) {
  if (atOrientation(state, state.config.doorAt)) return true;
  return state.flags.winchCharged && atOrientation(state, state.config.lensAt);
}

export function turnBrassKey(state) {
  const f = state.flags;
  if (f.doorOpen) return succeed(state, 'The door stands open, breathing light.');
  if (!f.keyTaken) return fail(state, 'A keyhole, no key. The vault is laughing quietly.');
  if (!f.keypadOk) return fail(state, 'The key turns a quarter, then stops. The keypad still holds its bolt.');
  if (!doorCanOpenHere(state)) {
    return fail(state, f.winchCharged
      ? `The winch strains on this wall. It hauls sideways only on the lens wall (${turnInstruction(state, state.config.lensAt)}), or upside-down overhead.`
      : `The bolt will not align on this wall. The door only opens upside-down, overhead (${turnInstruction(state, state.config.doorAt)}). Kept oil would have charged the winch.`);
  }
  f.doorOpen = true;
  f.winchHauled = !atOrientation(state, state.config.doorAt);
  const strain = f.winchHauled ? Math.min(state.wrenOil, winchStrain(state)) : 0;
  if (strain) state.wrenOil -= strain;
  return succeed(state, atOrientation(state, state.config.doorAt)
    ? 'The ceiling door rolls open overhead. Daylight falls in like water.'
    : `The charged winch groans and hauls the door open sideways, against gravity.${strain ? ` The strain drinks −${strain} pip from her lamp, as priced.` : ''} Light spills across the wall.`);
}

export function escapeVault(state, now = Date.now()) {
  if (!state.flags.doorOpen) return fail(state, 'The door is still shut. Five locks stand between you and Wren.');
  if (!doorCanOpenHere(state)) {
    return fail(state, 'The open door is on the wrong wall now, out of reach. Turn it overhead — or to the lens wall, if your winch is charged.');
  }
  state.flags.escaped = true;
  state.elapsedMs = now - state.startedAt;
  return succeed(state, state.flags.keyCaught
    ? 'You climb out through the ceiling, key still tangled in the net, toward what is left of Wren\'s lamp. ESCAPED.'
    : state.flags.leapt
    ? 'You climb out fast, key still warm from the leap, toward what is left of Wren\'s lamp. ESCAPED.'
    : state.flags.winchHauled
      ? 'You climb out sideways through the winched door, toward Wren\'s lamp. ESCAPED.'
      : 'You climb out through the ceiling, toward Wren\'s lamp. ESCAPED.');
}

// Hints unlock only once the room has stalled (time, failures or rotations),
// then climb one rung at a time toward the current link in the chain.
export function hintUnlocked(state, now = Date.now()) {
  return now - state.startedAt > 25000 || state.failedAttempts >= 2 || state.rotations >= 2;
}

export function hintFor(state) {
  const f = state.flags;
  const c = state.config;
  const order = c.symbolOrder.map((s) => SYMBOL_NAMES[s]).join(' → ');
  if (!f.clueSeen) return `Hint: a framed star chart hangs ${c.clueSpotName}. Click it while this wall is down.`;
  if (!f.safeOpen) return `Hint: the chart's order is ${order}. Click the safe, then those symbols.`;
  if (!f.crankInstalled) return 'Hint: select the crank handle, then click the great ring to fit it.';
  if (!f.drawerOpen) return `Hint: ${turnInstruction(state, c.drawerAt)} — the drawer wall must become the floor. Each turn dims Wren's lamp by one pip.`;
  if (!f.tokenTaken) return 'Hint: click the sprung drawer for the iron token and Wren\'s note.';
  if (!f.scaleOpen) return `Hint: ${turnInstruction(state, c.scaleAt)} until upside-down, click the scale, set notch ${c.tokenWeight}. Decisions: DUMP the sand (flicker −1 now, pump displaces +${pumpPips(state) + 2} gross = net +1, leap bare, grit) commits to the pump; ${knockAvailable(state) ? 'KNOCK at the porthole (she answers +2, pump −2, next turn dims double, cushion scattered; knock order vs tool is priced exact on the rail) commits to keeping the oil; ' : ''}then pump to Wren (${routeTurns(c.theme).pump} turns) or keep it (lens+winch, leap in ${routeTurns(c.theme).leap}).`;
  if (!f.lensRead && lensGritBurnsHere(state)) return 'Hint: grit coats your charged lens. Read here and burn 1 pip, or turn to the lens wall — porthole light washes it free and the key falls there. That is the winch route.';
  if (!f.lensRead && f.lensCharged) return f.keyCaught
    ? 'Hint: your lens is charged and the net caught your key — select the lens, click the chart right here, key the code, door overhead.'
    : `Hint: your lens is charged — select it and click the chart right here. Then leap for the ledge key (−${leapOilCost(state)} pips${sandCushioned(state) ? ', sand cushion' : ', bare iron'}) or turn to the lens wall.`;
  if (!f.lensRead) return `Hint: ${turnInstruction(state, c.lensAt)} to the lens wall, select the brass lens, click the star chart. The key falls its second fall there.`;
  if (!f.keyTaken && f.keyStage === 1) return `Hint: click the ledge key to LEAP (−${leapOilCost(state)} pips), or turn to the lens wall and let it fall free.`;
  if (!f.keyTaken) return 'Hint: the brass key is on the floor now. Click it.';
  if (!f.keypadOk) return `Hint: the lens read ${c.keypadCode}. Click the keypad beside the door.`;
  if (!f.doorOpen && f.winchCharged) return 'Hint: your winch is charged — the door hauls open sideways on the lens wall, or overhead upside-down. Select the key, click the door.';
  if (!f.doorOpen) return `Hint: ${turnInstruction(state, c.doorAt)} until upside-down, select the brass key, click the ceiling door.`;
  return 'Hint: click the open ceiling door. Wren is one climb away.';
}
