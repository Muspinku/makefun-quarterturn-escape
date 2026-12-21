// state.js — one run of the vault: flags, inventory, Wren's lamp and the
// objective line. Pure data and pure helpers, so tools/simulate.mjs can play
// the whole chain headlessly against the exact code the browser runs.
//
// The emotional engine: your sister Wren is outside the porthole in the
// flooded shaft, holding the lamp that shares this vault's oil reservoir.
// Every quarter-turn spills one pip of that oil and her light dims. At the
// counterweight scale you must ROUTE the oil: pump two pips back to Wren
// (the bright, four-turn escape), or keep it in the vault to charge the
// brass lens and the door winch — then you may leap for the key on its
// ledge and be out in two turns, but her lamp pays for every turn you
// saved. Sand ballast sloshes with each turn's direction and decides
// whether the leap lands on a cushion or bare iron. A second, earlier
// decision spends that sand itself: DUMP it into the scale counterweight
// before weighing: her lamp flickers −1 pip on the spot, then the pump
// displaces four pips instead of two (a blazing escape) — but the
// cushion is gone (leap always bare, −2) and
// grit coats the lens, so a charged lens reading off its wall must burn
// one pip to clear. Dumping commits you away from the leap and makes
// the winch the better kept-oil route in every room, cushion or not.
// Escape is always possible — even in her dark — but the ending
// remembers what you spent.
import { decodeSeed, mod4, routeTurns } from './seed.js';
import { depthFlags, depthCushioned, depthLeapCost, sealPumpDelta, lensReadsClean, legacyFor, depthStoryClause, depthObjective } from './depth.js';

export const WREN_OIL_START = 7;
export const WREN_OIL_MAX = 8; // 7, or 8 when she brings a spare flask
export const SCALE_PUMP_PIPS = 2;
// Leaping for the ledge key sloshes oil out of the shared reservoir.
// Sand pooled under the ledge (you arrived turning clockwise, E) cushions
// the landing and halves the spill; bare iron costs the full two pips.
export const LEAP_OIL_COST_CUSHIONED = 1;
export const LEAP_OIL_COST_BARE = 2;
// Dumping the sand ballast into the counterweight before weighing makes
// the pump displace one extra pip; the grit it throws on the lens costs
// one pip to burn clear when the charged lens reads off the lens wall.
export const SAND_DUMP_PUMP_BONUS = 2;
// The direct price, paid the second you dump: the sand chute shakes the
// shared reservoir and Wren's lamp flickers one pip down immediately.
// Only the pump route earns it back (with interest); winch and leap
// routes that dumped simply end one pip darker. No free commitment.
export const SAND_DUMP_FLICKER_PIPS = 1;
export const LENS_GRIT_BURN_PIPS = 1;

export function createGameState(seed, runNumber = 1, memory = null) {
  const config = decodeSeed(seed);
  // Meta-memory handed in from previous runs (see main.js): the vault
  // remembers the orientation you escaped at, and Wren remembers whether
  // you left her in the dark — if you did, she brings a spare flask.
  const spareFlask = Boolean(memory && memory.escapes > 0 && memory.lastEndingOil === 0);
  const legacy = legacyFor(memory);
  return {
    seed: config.seed,
    config,
    run: runNumber,
    orientation: config.doorOrientation, // quarter-turns the vault starts at
    // Long-order themes (foundry/glasshouse) start Wren +1 pip: their
    // lens wall stands before the scale wall, so every route turns once
    // more and her reservoir is built bigger to pay for that turn.
    wrenOil: Math.min(WREN_OIL_MAX, WREN_OIL_START + (spareFlask ? 1 : 0) + legacy.startOilDelta + config.theme.startOilDelta),
    startOil: Math.min(WREN_OIL_MAX, WREN_OIL_START + (spareFlask ? 1 : 0) + legacy.startOilDelta + config.theme.startOilDelta),
    spareFlask,
    memoryOrientation: memory && memory.escapes > 0 ? memory.lastOrientation : null,
    rotations: 0,
    // Sand ballast: +1 pooled clockwise (last turn E), -1 counter (Q),
    // 0 settled at rest before the first turn. It is the room's memory of
    // which way you last threw gravity — and it prices the leap.
    sandSide: 0,
    lastTurnDir: 0,
    startedAt: Date.now(),
    elapsedMs: 0,
    items: [],
    flags: {
      clueSeen: false,
      safeOpen: false,       // lock 1: the symbol dial
      crankInstalled: false,
      drawerOpen: false,     // lock 2: the gravity drawer (drawer wall)
      tokenTaken: false,
      noteTaken: false,
      scaleOpen: false,      // lock 3: counterweight scale (upside-down)
      oilRoute: null,        // 'pump' (to Wren) or 'keep' (lens + winch)
      lensTaken: false,
      lensCharged: false,    // kept oil: lens reads on any wall
      winchCharged: false,   // kept oil: door hauls open sideways too
      lensRead: false,       // lock 4: lens reads the code
      keyStage: 0,           // 0 hidden, 1 fallen to ledge, 2 fallen to floor
      keyTaken: false,
      keyCaught: false,     // key net caught it on the first fall (R8)
      leapt: false,          // took the key off its ledge, at oil cost
      leapCushioned: false,  // the leap landed on heaped sand, not iron
      sandDumped: false,     // second decision: sand spent into the scale
      lensBurned: false,     // grit burned off the lens for one pip
      winchHauled: false,    // door hauled open sideways by the winch
      keypadOk: false,
      doorOpen: false,       // lock 5: ceiling door (upside-down again)
      escaped: false,
    depth: { seal: null, sealCracked: false, tool: null, toolUsed: false, toolArmed: false, cushionMelted: false, knocked: false, knockShutter: false, knockWindowClosed: false, knockBeforeTool: false, legacyId: legacy.id },
    },
    failedAttempts: 0,
    hintsUsed: 0,
    message: spareFlask
      ? 'Wren knocks twice through the porthole. She brought a spare flask this time.'
      : 'Wren\'s lamp burns outside the porthole. Every turn of this vault dims it.',
  };
}

export function hasItem(state, itemId) {
  return state.items.includes(itemId);
}

export function addItem(state, itemId) {
  if (!hasItem(state, itemId)) state.items.push(itemId);
  return state.items;
}

export function orientationOf(state) {
  return mod4(state.orientation);
}

export function atOrientation(state, target) {
  return orientationOf(state) === target;
}

// The sand tank pours toward the trailing side of every turn. Arrive at
// the upside-down ledge turning clockwise (E) and the sand is heaped
// under the ledge; arrive counter-clockwise and the ledge is bare iron.
// Half the seeded rooms walk their chain clockwise, half counter — so
// the same leap is cheap in one room and dear in its mirror.
export function sandCushioned(state) {
  return depthCushioned(state, !state.flags.sandDumped && state.sandSide > 0);
}

export function leapOilCost(state) {
  return depthLeapCost(state, LEAP_OIL_COST_CUSHIONED, LEAP_OIL_COST_BARE, !state.flags.sandDumped && state.sandSide > 0);
}

// What the scale pump will displace if you choose it now, under the
// seal/tool/knock already committed: two pips base, +2 when the
// dumped sand rides the counterweight down. This is the GROSS
// displacement; dumping nets +1 pip against the undumped pump route
// (the −1 flicker is paid at the dump, before weighing) and the lamp
// cap can still bite. Every label that quotes a pump number quotes
// THIS function — never a static "+4" the commitments have repriced.
export function pumpPips(state) {
  return Math.max(0, SCALE_PUMP_PIPS + (state.flags.sandDumped ? SAND_DUMP_PUMP_BONUS : 0) + sealPumpDelta(state));
}

// Grit on the lens: dumped sand coats it, so a charged lens reading off
// the lens wall must burn a pip clear; on the lens wall porthole light
// washes it free. This is what makes the winch — which turns to the
// lens wall anyway — beat the leap in every dumped-sand room.
export function lensGritBurnsHere(state) {
  const f = state.flags;
  if (lensReadsClean(state)) return false;
  return f.lensCharged && f.sandDumped && !f.lensBurned && !f.lensRead
    && !atOrientation(state, state.config.lensAt);
}

// Route name for HUD/README honesty: what the two decisions bought.
export function routeLabel(state) {
  const f = state.flags;
  if (!f.scaleOpen) {
    return f.sandDumped
      ? `SAND DUMPED · flicker paid, pump displaces +${pumpPips(state)} (net +1)`
      : 'undecided — sand first, then the scale';
  }
  const turns = routeTurns(state.config.theme);
  if (f.oilRoute === 'pump') {
    return f.sandDumped
      ? `DUMPED + PUMPED · blazing, ${turns.pump} turns`
      : `PUMPED TO WREN · bright, ${turns.pump} turns`;
  }
  return f.sandDumped
    ? `DUMPED + KEPT · winch beats bare leap`
    : `KEPT THE OIL · leap in ${turns.leap} or winch`;
}

// Feats earned this run, derived from what actually happened — shown as
// HUD chips and kept forever in meta. Eight to collect across routes.
export const FEAT_DEFS = [
  { id: 'sandbanker', label: 'SANDBANKER', chip: 'SANDBANK', hint: 'dump the sand' },
  { id: 'blazing', label: 'BLAZING', chip: 'BLAZING', hint: 'escape at 6+ pips' },
  { id: 'bright-keeper', label: 'BRIGHT KEEPER', chip: 'BRIGHT', hint: 'pump to Wren' },
  { id: 'cushion-leap', label: 'CUSHION LEAP', chip: 'CUSHION', hint: 'leap onto sand' },
  { id: 'bare-leap', label: 'BARE-IRON LEAP', chip: 'BARE IRON', hint: 'leap onto iron' },
  { id: 'winchwright', label: 'WINCHWRIGHT', chip: 'WINCH', hint: 'haul the door sideways' },
  { id: 'lens-burner', label: 'LENS BURNER', chip: 'LENS BURN', hint: 'burn grit clear' },
  { id: 'dark-escape', label: 'DARK ESCAPE', chip: 'DARK', hint: 'escape at 0 pips' },
];

export function featsFor(state) {
  const f = state.flags;
  const earned = [];
  if (f.sandDumped) earned.push('sandbanker');
  if (f.escaped && state.wrenOil >= 6) earned.push('blazing');
  if (f.oilRoute === 'pump') earned.push('bright-keeper');
  if (f.leapt && f.leapCushioned) earned.push('cushion-leap');
  if (f.leapt && !f.leapCushioned) earned.push('bare-leap');
  if (f.winchHauled) earned.push('winchwright');
  if (f.lensBurned) earned.push('lens-burner');
  if (f.escaped && state.wrenOil === 0) earned.push('dark-escape');
  return earned;
}

// Shortest honest instruction to reach a target wall from here:
// "press E" / "press Q twice" / "you are on that wall".
export function turnInstruction(state, target) {
  const diff = mod4(target - orientationOf(state));
  if (diff === 0) return 'this wall, now';
  if (diff === 1) return 'press E once';
  if (diff === 3) return 'press Q once';
  return 'press E twice (either way is two turns)';
}

// Locks opened so far, 0..5 — the HUD counter and the left-hand log.
export function locksOpened(state) {
  const f = state.flags;
  return (f.safeOpen ? 1 : 0)
    + (f.drawerOpen && f.tokenTaken ? 1 : 0)
    + (f.scaleOpen ? 1 : 0)
    + (f.keypadOk ? 1 : 0)
    + (f.doorOpen ? 1 : 0);
}

// Wren's story line: what her lamp is doing right now. This is the price
// tag on every rotation, always on screen.
export function wrenLine(state) {
  const oil = state.wrenOil;
  if (state.flags.escaped) return endingLine(state);
  if (oil >= 6) return 'Wren is humming outside. Her lamp is bright.';
  if (oil >= 4) return 'Wren\'s lamp burns steady. She is watching the porthole.';
  if (oil >= 2) return 'Wren\'s lamp is dimming. She knocks: hurry, but careful.';
  if (oil === 1) return 'One pip of light left. Wren is holding her breath.';
  return 'Her lamp is dark. Wren finds the porthole by knocking.';
}

// Tiers are tuned to the honest routes: dump + pump = 6 pips (blazing),
// pump = 5 (bright), keep + winch = 4 (dim), keep + leap = 4 on a sand
// cushion or 3 on bare iron (dim/thread), dump + leap = 2 (thread).
// Every turn you save costs her exactly one pip.
export function endingTier(state) {
  if (state.wrenOil >= 6) return 'blazing';
  if (state.wrenOil === 5) return 'bright';
  if (state.wrenOil === 4) return 'dim';
  if (state.wrenOil >= 1) return 'thread';
  return 'dark';
}

// The story line the run itself writes: each decision leaves a clause,
// so no two routes end with the same sentence.
export function storyLine(state) {
  const f = state.flags;
  const clauses = [];
  if (f.sandDumped) clauses.push('the sand spent');
  if (f.oilRoute === 'pump') clauses.push('her light pumped back');
  if (f.oilRoute === 'keep') clauses.push('the oil kept');
  if (f.lensBurned) clauses.push('grit burned off the lens');
  if (f.leapt) clauses.push(f.leapCushioned ? 'a leap onto sand' : 'a leap onto bare iron');
  if (f.winchHauled) clauses.push('the door hauled sideways');
  const depthClause = depthStoryClause(state);
  if (depthClause) clauses.push(depthClause);
  if (!clauses.length) return 'No decision yet — the sand and the oil both wait.';
  return `This run: ${clauses.join(' · ')}.`;
}

export function endingLine(state) {
  const turns = state.rotations;
  const f = state.flags;
  const leap = f.leapt ? ' You leapt for the key and the oil sloshed.' : '';
  const winch = f.winchHauled ? ' The winch hauled the door sideways, groaning.' : '';
  switch (endingTier(state)) {
    case 'blazing':
      return f.oilRoute === 'pump'
        ? `You turned her world ${turns} times, spent the sand, and pumped her lamp blazing. Wren is laughing in the light you bought her.`
        : `You turned her world ${turns} times and kept the oil — and her lamp is blazing anyway. She answered, and it was enough.`;
    case 'bright':
      return f.oilRoute === 'pump'
        ? `You turned her world ${turns} times and pumped her light back. Her lamp never faltered. Wren is still humming.`
        : `You turned her world ${turns} times and kept the oil — and her lamp stayed bright anyway. She answered, and it was enough.`;
    case 'dim':
      return `You turned her world ${turns} times.${leap}${winch} Wren's lamp is low, but she can see your face.`;
    case 'thread':
      return `You turned her world ${turns} times on a thread of light.${leap} Wren grabs your sleeve, hard.`;
    default:
      return `You turned her world ${turns} times into the dark.${leap} Wren found you by knocking.`;
  }
}

// The one-line objective: always names the next link in the chain, and the
// exact turn that reaches its wall.
export function objectiveFor(state) {
  const f = state.flags;
  const c = state.config;
  if (f.escaped) return 'Escaped. The vault keeps your scratches.';
  if (!f.clueSeen) return 'Objective: read the star chart hiding in plain sight.';
  if (!f.safeOpen) return 'Objective: turn the safe dial in the chart\'s symbol order.';
  if (!f.crankInstalled) return 'Objective: select the crank, click the great ring to fit it.';
  if (!f.drawerOpen) return `Objective: ROTATE to the drawer wall (${turnInstruction(state, c.drawerAt)}). Gravity opens it.`;
  if (!f.tokenTaken) return 'Objective: take the iron token and Wren\'s note from the drawer.';
  const depthObj = depthObjective(state);
  if (depthObj) return depthObj;
  if (!f.scaleOpen) return `Objective: scale wall (${turnInstruction(state, c.scaleAt)}): SAND? dump −1 now, pump displaces +${pumpPips(state) + 2} (net +1) — then weigh + ROUTE oil.`;
  if (!f.lensRead && f.lensCharged) {
    if (lensGritBurnsHere(state)) {
      return 'Objective: grit on the lens — BURN 1 pip here, or turn to the lens wall, washed free.';
    }
    return f.keyTaken
      ? 'Objective: lens charged, key in hand — select the lens, read the chart on THIS wall.'
      : `Objective: read the chart here, then LEAP for the key (−${leapOilCost(state)}${sandCushioned(state) ? ', sand' : ', iron'}) or turn on.`;
  }
  if (!f.lensRead) return `Objective: lens wall (${turnInstruction(state, c.lensAt)}): select the lens, read the chart. Key falls there.`;
  if (!f.keyTaken && f.keyStage === 1) return `Objective: LEAP for the ledge key (−${leapOilCost(state)}) — or turn and let it fall free.`;
  if (!f.keyTaken) return 'Objective: pick up the brass key — it has fallen twice now.';
  if (!f.keypadOk) return 'Objective: key the lens-read code into the door keypad.';
  if (!f.doorOpen && f.winchCharged) return 'Objective: winch charged — key in door on the lens wall, sideways, or overhead.';
  if (!f.doorOpen) return `Objective: door overhead (${turnInstruction(state, c.doorAt)}): brass key, open it.`;
  return 'Objective: climb through the open door. ESCAPE.';
}

export function elapsedSeconds(state, now = Date.now()) {
  return Math.max(0, Math.floor(((state.flags.escaped ? state.elapsedMs : now - state.startedAt)) / 1000));
}

export function formatClock(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
