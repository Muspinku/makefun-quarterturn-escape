// depth.js — QUARTERTURN Putaran 5: the branch under the locks.
//
// Three interlocking systems, all priced in the same currency the rest of
// the vault already spends (pips of Wren's lamp, turns, the sand cushion,
// lens grit), so every choice re-prices every route instead of sitting
// beside the game as decoration:
//
// 1. TWIN SEALS — a non-linear lock order. After the drawer gives up the
//    token, the vault offers two seals and the right to refuse both.
//    Sealing IRON first packs the sand under the key ledge for good
//    (the leap always lands soft, even dumped) but the iron drinks:
//    the pump gives one pip less and the winch hauls at a strain.
//    Sealing GLASS first makes the pump flare (+2) and the lens read
//    clean on any wall, but sand slides off glass (the leap always
//    lands bare) and the seal cracks on the next turn (−1 flicker).
//    Refusing both (BARE) keeps the old prices: the winch route and
//    the dumped pump stay at their best. No seal wins every route;
//    the seal is a commitment to a route family, made before the
//    scale decision, and it cannot be unsealed.
//
// 2. ONE TOOL — active inventory with a real trade-off. The drawer
//    holds four tools and hands over exactly one; the other three are
//    lost for the run. EMBER FLASK pours +2 pips back but melts the
//    sand cushion wherever it was heaped. IRON-SHOD BOOTS make the
//    leap free but weigh on the beam and the winch (−1 pump, −1
//    haul). GLASS PRISM splits the lamp (−1 now) so the lens reads
//    on any wall with no grit burn. KEY NET (R8) rigs under the key
//    ledge and catches the brass key on its FIRST fall — no leap, no
//    second fall, the key is simply yours at the scale wall — but
//    the catch sloshes −1 pip and its frame chokes the pump (−1).
//    It owns the rooms where the leap lands bare (glass, dumped,
//    knock-scattered, counter-heaped) and pays on every pump/winch
//    route. Carrying a tool unspent to a bright escape is its own
//    feat, so "use it" is never automatic.
//
// 3. LEGACY — meta between runs with permanent consequences. How
//    bright Wren's lamp was when you climbed out changes the next
//    vault: a blazing escape leaves her lamp overfilled (+1 start,
//    glass polished so it does not crack); a thread escape cracks
//    the glass seal for the next run (locked, visibly); a dark
//    escape leaves the spare flask the vault already remembered.
//    The rail in the left panel shows the legacy you are playing
//    under, so the consequence is readable in every screenshot.
//
// 4. THE ANSWERING KNOCK (R7) — dump commits you to the pump; the
//    knock commits you the other way. Once, at the drawer, before you
//    turn away, you may knock on the porthole: Wren answers by pouring
//    her reserve back, +2 pips now. The prices interlock with every
//    other system: she shutters the lamp to pour, so the next turn
//    dims double; the reservoir she drew from is the pump's, so the
//    pump displaces 2 less; and the knock shakes the ledge sand
//    loose, so the leap cushion is scattered whatever seal packed it.
//    Net: pump routes lose 1 pip (2 in a long-order room, where the
//    +1 start pip means her pour hits the cap), winch routes gain 1
//    in a classic room and break even long, the leap gains only when
//    its cushion was already gone or the boots make it free. Ember
//    spent first wastes the pour against the cap. No route family
//    wants the knock always; keep-oil routes want it, pump routes
//    refuse it — a second commitment axis, priced in her light.
//    R8: the ORDER you knock in is recorded (knockBeforeTool) and
//    the forecast replays that exact order, so knocking before the
//    prism splits (her pour hits the cap, one pip poorer in long
//    rooms) is priced on the rail exactly as the lamp will pay it —
//    no canonical timing the player can accidentally break.
//
// Everything here is pure logic over the state object: no DOM, no
// network, no randomness. tools/simulate.mjs plays every seal × tool
// × route over all 55,296 seeds and checks the forecast table below
// against the oil the real puzzles actually leave in the lamp.

export const SEAL_DEFS = {
  iron: {
    id: 'iron',
    name: 'IRON SEAL',
    short: 'IRON',
    promise: 'leap always lands soft',
    price: 'pump −1 · winch strain −1',
    pumpDelta: -1,
    cushion: 'always',
    winchStrain: 1,
    lensClean: false,
    crackFlicker: 0,
  },
  glass: {
    id: 'glass',
    name: 'GLASS SEAL',
    short: 'GLASS',
    promise: 'pump flares +2 · lens reads clean',
    price: 'leap always bare · cracks −1',
    pumpDelta: 2,
    cushion: 'never',
    winchStrain: 0,
    lensClean: true,
    crackFlicker: 1,
  },
  bare: {
    id: 'bare',
    name: 'NO SEAL',
    short: 'BARE',
    promise: 'old prices, every route open',
    price: 'nothing given, nothing taken',
    pumpDelta: 0,
    cushion: 'sand',
    winchStrain: 0,
    lensClean: false,
    crackFlicker: 0,
  },
};

export const SEAL_ORDER = ['iron', 'glass', 'bare'];

export const TOOL_DEFS = {
  'ember-flask': {
    id: 'ember-flask',
    name: 'EMBER FLASK',
    short: 'EMBER',
    promise: 'pour +2 pips back',
    price: 'melts cushion · pump −3',
    oilGain: 2,
    meltsCushion: true,
    freeLeap: false,
    pumpDelta: -3,
    winchStrain: 0,
    lensClean: false,
    oilCost: 0,
  },
  'iron-shod': {
    id: 'iron-shod',
    name: 'IRON-SHOD BOOTS',
    short: 'SHOD',
    promise: 'leap for the key free',
    price: 'pump −1 · winch strain −1',
    oilGain: 0,
    meltsCushion: false,
    freeLeap: true,
    pumpDelta: -1,
    winchStrain: 1,
    lensClean: false,
    oilCost: 0,
  },
  'glass-prism': {
    id: 'glass-prism',
    name: 'GLASS PRISM',
    short: 'PRISM',
    promise: 'grit-proof read · flares +2',
    price: 'splits −1 now, flares +2 on read',
    oilGain: 0,
    meltsCushion: false,
    freeLeap: false,
    pumpDelta: 0,
    winchStrain: 0,
    lensClean: true,
    oilCost: 1,
  },
  'key-net': {
    id: 'key-net',
    name: 'KEY NET',
    short: 'NET',
    promise: 'catches the key mid-fall',
    price: 'catch −1 · pump −1 · no leap',
    oilGain: 0,
    meltsCushion: false,
    freeLeap: false,
    pumpDelta: -1,
    winchStrain: 0,
    lensClean: false,
    oilCost: 0,
    catchCost: 1,
  },
};

export const TOOL_ORDER = ['ember-flask', 'iron-shod', 'glass-prism', 'key-net'];

// Legacy tiers, keyed by the oil Wren had left at the last escape.
// `sealLocked` is a permanent, visible consequence: the cracked glass
// seal simply is not offered next run. `startOilDelta` stacks with the
// spare flask the vault already remembered for dark escapes, capped
// by WREN_OIL_MAX at state creation.
export const LEGACY_DEFS = {
  'ember-gift': {
    id: 'ember-gift',
    name: 'EMBER GIFT',
    line: 'Wren overfilled her lamp: +1 pip, glass polished — no crack.',
    startOilDelta: 1,
    crackWaived: true,
    sealLocked: null,
    prismFree: false,
  },
  'steady-hand': {
    id: 'steady-hand',
    name: 'STEADY HAND',
    line: 'She trimmed the prism for you: it splits no light this run.',
    startOilDelta: 0,
    crackWaived: false,
    sealLocked: null,
    prismFree: true,
  },
  'plain-return': {
    id: 'plain-return',
    name: 'PLAIN RETURN',
    line: 'The vault remembers a dim escape. Nothing given, nothing taken.',
    startOilDelta: 0,
    crackWaived: false,
    sealLocked: null,
    prismFree: false,
  },
  'cracked-glass': {
    id: 'cracked-glass',
    name: 'CRACKED GLASS',
    line: 'A thread of light cracked the glass seal. It is locked this run.',
    startOilDelta: 0,
    crackWaived: false,
    sealLocked: 'glass',
    prismFree: false,
  },
  'spare-flask': {
    id: 'spare-flask',
    name: 'SPARE FLASK',
    line: 'You climbed out dark. She left a spare flask by the porthole.',
    startOilDelta: 0,
    crackWaived: false,
    sealLocked: null,
    prismFree: false,
  },
  'first-vault': {
    id: 'first-vault',
    name: 'FIRST VAULT',
    line: 'No escape remembered yet. The seals are both whole.',
    startOilDelta: 0,
    crackWaived: false,
    sealLocked: null,
    prismFree: false,
  },
};

export function legacyFor(memory) {
  if (!memory || !memory.escapes) return LEGACY_DEFS['first-vault'];
  const oil = memory.lastEndingOil;
  if (oil >= 6) return LEGACY_DEFS['ember-gift'];
  if (oil === 5) return LEGACY_DEFS['steady-hand'];
  if (oil === 4) return LEGACY_DEFS['plain-return'];
  if (oil >= 1) return LEGACY_DEFS['cracked-glass'];
  return LEGACY_DEFS['spare-flask'];
}

export function depthFlags(state) {
  const f = state.flags;
  if (!f.depth) {
    f.depth = {
      seal: null,
      sealCracked: false,
      tool: null,
      toolUsed: false,
      toolArmed: false,
      cushionMelted: false,
      knocked: false,
      knockShutter: false,
      knockWindowClosed: false,
      knockBeforeTool: false,
      legacyId: 'first-vault',
    };
  }
  return f.depth;
}

export function sealDef(state) {
  const seal = depthFlags(state).seal;
  return seal ? SEAL_DEFS[seal] : null;
}

export function toolDef(state) {
  const tool = depthFlags(state).tool;
  return tool ? TOOL_DEFS[tool] : null;
}

export function legacyDef(state) {
  return LEGACY_DEFS[depthFlags(state).legacyId] || LEGACY_DEFS['first-vault'];
}

export function sealLocked(state, sealId) {
  return legacyDef(state).sealLocked === sealId;
}

// The branch point. Only after the drawer (token in hand), only before
// the scale is weighed, only once. Refusing both seals is a real
// choice with its own prices, not a missing click.
export function chooseSeal(state, sealId) {
  const f = state.flags;
  const d = depthFlags(state);
  if (!SEAL_DEFS[sealId]) return { ok: false, message: 'That seal is not on the vault wall.' };
  if (!f.tokenTaken) return { ok: false, message: 'The seals wait behind the drawer. Take the token first.' };
  if (d.seal) return { ok: false, message: `Already sealed ${SEAL_DEFS[d.seal].short}. A seal cannot be unsealed.` };
  if (f.scaleOpen || f.keyStage > 0) return { ok: false, message: 'Too late: the seal order commits before you turn to the scale wall.' };
  if (sealLocked(state, sealId)) {
    return { ok: false, message: 'The glass seal is cracked from your last escape. It will not hold this run.' };
  }
  d.seal = sealId;
  const def = SEAL_DEFS[sealId];
  return {
    ok: true,
    message: sealId === 'bare'
      ? 'No seal. Old prices, every route open — the vault respects a bare hand.'
      : `${def.name} first: ${def.promise}. The price: ${def.price}. No unsealing.`,
  };
}

// One tool, chosen at the drawer; the other two are lost for the run.
export function chooseTool(state, toolId) {
  const f = state.flags;
  const d = depthFlags(state);
  if (!TOOL_DEFS[toolId]) return { ok: false, message: 'That tool is not in the drawer.' };
  if (!f.tokenTaken) return { ok: false, message: 'The tools wait in the drawer with the token.' };
  if (d.tool) return { ok: false, message: `You already carry the ${TOOL_DEFS[d.tool].name}. The drawer gave one tool.` };
  if (f.scaleOpen || f.keyStage > 0) return { ok: false, message: 'Too late: one tool, chosen at the drawer before you turn to the scale.' };
  d.tool = toolId;
  const def = TOOL_DEFS[toolId];
  return {
    ok: true,
    message: `${def.name} taken — ${def.promise}, but ${def.price}. The other three of the four tools stay in the dark.`,
  };
}

// Spending the tool. Ember and prism act at once; the boots arm and
// then weigh on every price until the escape. Each tool works once.
export function useTool(state, oilMax) {
  const f = state.flags;
  const d = depthFlags(state);
  if (!d.tool) return { ok: false, message: 'No tool carried. The drawer offered four; you took none yet.' };
  if (d.toolUsed) return { ok: false, message: `The ${TOOL_DEFS[d.tool].name} is spent.` };
  if (f.escaped) return { ok: false, message: 'You are already out. Wren is holding the lamp herself now.' };
  const def = TOOL_DEFS[d.tool];
  // Use windows are part of the price: ember, boots and the net commit
  // before the scale is weighed (the flask pours into the
  // counterweight, the boots stand on the beam, the net must be rigged
  // before the key falls), the prism before the lens is read.
  if ((def.id === 'ember-flask' || def.id === 'iron-shod' || def.id === 'key-net') && (f.scaleOpen || f.keyStage > 0)) {
    return { ok: false, message: `Too late: the ${def.name} had to commit before the scale was weighed.` };
  }
  if (def.id === 'glass-prism' && f.lensRead) {
    return { ok: false, message: 'The lens is already read. The prism would only split her light for nothing.' };
  }
  d.toolUsed = true;
  if (def.id === 'ember-flask') {
    const before = state.wrenOil;
    state.wrenOil = Math.min(oilMax, state.wrenOil + def.oilGain);
    d.cushionMelted = true;
    return {
      ok: true,
      gained: state.wrenOil - before,
      message: `Ember poured: +${state.wrenOil - before} pips flare back — and the heaped sand slumps, cushion melted.`,
    };
  }
  if (def.id === 'glass-prism') {
    const cost = legacyDef(state).prismFree ? 0 : def.oilCost;
    state.wrenOil = Math.max(0, state.wrenOil - cost);
    return {
      ok: true,
      gained: -cost,
      message: cost
        ? 'Prism raised: her light splits −1 pip now — the lens read will flare +2 back, grit or none.'
        : 'Prism raised: Wren trimmed it true — no light split, and the read flares +2.',
    };
  }
  d.toolArmed = true;
  return {
    ok: true,
    gained: 0,
    message: def.id === 'key-net'
      ? 'Key net rigged under the ledge. When the brass key falls, the net catches it mid-fall — catch −1 pip, no leap, no second fall. Its frame chokes the pump −1.'
      : 'Iron-shod boots on. The leap will cost nothing — the beam and the winch will feel the weight.',
  };
}

// The answering knock: once, at the drawer, before turning away.
// She pours +2 back; the shutter, the drawn-down pump and the
// scattered cushion are priced in sealPumpDelta / depthCushioned /
// knockShutterOnTurn below, so forecast and puzzles cannot drift.
export function knockAvailable(state) {
  const f = state.flags;
  const d = depthFlags(state);
  return Boolean(f.tokenTaken && !d.knocked && !d.knockWindowClosed
    && !f.scaleOpen && !f.escaped);
}

export function knockForWren(state, oilMax) {
  const f = state.flags;
  const d = depthFlags(state);
  if (!f.tokenTaken) return { ok: false, message: 'Knock later — first the drawer, the token, her note. Knock informed.' };
  if (d.knocked) return { ok: false, message: 'She already answered once. The reserve is poured; there is no second knock.' };
  if (d.knockWindowClosed || f.scaleOpen) return { ok: false, message: 'Too late to knock: you turned away from the drawer. She only answers while you stand at her wall.' };
  if (f.escaped) return { ok: false, message: 'You are already out. Knock on her shoulder instead.' };
  d.knocked = true;
  d.knockShutter = true;
  // Record the order actually played: knocking before the tool is
  // spent pours into a fuller lamp (the cap can waste a pip the
  // prism-first order saves). The forecast replays THIS order.
  d.knockBeforeTool = !d.toolUsed;
  const before = state.wrenOil;
  state.wrenOil = Math.min(oilMax, state.wrenOil + 2);
  const gained = state.wrenOil - before;
  return {
    ok: true,
    gained,
    message: `KNOCK. KNOCK. Through the porthole, Wren answers: she shutters her lamp and pours her reserve back, +${gained} pip${gained === 1 ? '' : 's'} now. The prices, as written: the next turn dims double, the pump she drew from displaces 2 less, and the knock shook the ledge sand loose — no cushion. Keep-oil routes just got brighter; the pump just died.`,
  };
}

// Called by the rotation: the shuttered lamp dims one extra pip on
// the first turn after the knock, exactly once.
export function knockShutterOnTurn(state) {
  const d = depthFlags(state);
  if (!d.knockShutter) return 0;
  d.knockShutter = false;
  const flicker = Math.min(state.wrenOil, 1);
  state.wrenOil -= flicker;
  return flicker;
}

// Turning away from the drawer closes the knock window for the run.
export function closeKnockWindow(state) {
  if (state.flags.tokenTaken) depthFlags(state).knockWindowClosed = true;
}

// ---- Prices: how seal + tool re-price the old routes -----------------

export function sealPumpDelta(state) {
  const seal = sealDef(state);
  const d = depthFlags(state);
  const armed = d.toolArmed && (d.tool === 'iron-shod' || d.tool === 'key-net')
    ? TOOL_DEFS[d.tool].pumpDelta : 0;
  const ember = d.toolUsed && d.tool === 'ember-flask' ? TOOL_DEFS['ember-flask'].pumpDelta : 0;
  const knock = d.knocked ? -2 : 0; // she already poured that oil back
  return (seal ? seal.pumpDelta : 0) + armed + ember + knock;
}

// The net is rigged and waiting for the key's first fall.
export function netArmed(state) {
  const d = depthFlags(state);
  return Boolean(d.toolArmed && d.tool === 'key-net');
}

// Cushion truth, in order: melted sand never cushions; iron packs the
// sand under the ledge whatever the heap did; glass sheds it; bare
// hands trust the heap the turns left behind.
export function depthCushioned(state, heapCushioned) {
  const d = depthFlags(state);
  if (d.cushionMelted) return false;
  if (d.knocked) return false; // the knock shook the ledge sand loose
  const seal = sealDef(state);
  if (!seal) return heapCushioned;
  if (seal.cushion === 'always') return true;
  if (seal.cushion === 'never') return false;
  return heapCushioned;
}

export function depthLeapCost(state, cushionedCost, bareCost, heapCushioned) {
  const d = depthFlags(state);
  if (d.toolArmed && d.tool === 'iron-shod') return 0;
  return depthCushioned(state, heapCushioned) ? cushionedCost : bareCost;
}

export function winchStrain(state) {
  const seal = sealDef(state);
  const d = depthFlags(state);
  const boots = d.toolArmed && d.tool === 'iron-shod' ? TOOL_DEFS['iron-shod'].winchStrain : 0;
  return (seal ? seal.winchStrain : 0) + boots;
}

export function lensReadsClean(state) {
  const seal = sealDef(state);
  const d = depthFlags(state);
  if (seal && seal.lensClean) return true;
  return Boolean(d.toolUsed && d.tool === 'glass-prism');
}

// Called by the rotation: the glass seal cracks exactly once, on the
// first turn after sealing, unless Wren's ember gift polished it.
export function sealCrackOnTurn(state) {
  const d = depthFlags(state);
  const seal = sealDef(state);
  if (!seal || !seal.crackFlicker || d.sealCracked) return 0;
  d.sealCracked = true;
  if (legacyDef(state).crackWaived) return 0;
  const flicker = Math.min(state.wrenOil, seal.crackFlicker);
  state.wrenOil -= flicker;
  return flicker;
}

// ---- Forecast: final oil per route, seal + tool spent on that route --
// Analytic mirror of the real puzzles. The simulator checks every cell
// of this table against played runs over all seeds; if a price in the
// puzzles ever drifts from the forecast, the sim fails loudly.
// Assumptions, stated on the rail: tool spent at its natural moment
// (ember and boots commit before the scale, prism before the lens),
// lens read on its own wall (no grit burn), heap cushion as given.

export const ROUTE_DEFS = [
  { id: 'pump', name: 'PUMP', turns: 4, dumped: false, kind: 'pump' },
  { id: 'dumpPump', name: 'DUMP+PUMP', turns: 4, dumped: true, kind: 'pump' },
  { id: 'winch', name: 'WINCH', turns: 3, dumped: false, kind: 'winch' },
  { id: 'dumpWinch', name: 'DUMP+WINCH', turns: 3, dumped: true, kind: 'winch' },
  { id: 'leap', name: 'LEAP', turns: 2, dumped: false, kind: 'leap' },
  { id: 'dumpLeap', name: 'DUMP+LEAP', turns: 2, dumped: true, kind: 'leap' },
];

export function forecastRoute(state, route, heapCushioned, startOil, oilMax) {
  const seal = sealDef(state);
  const tool = toolDef(state);
  const d = depthFlags(state);
  const cap = (oil) => Math.max(0, Math.min(oilMax, oil));
  // Exact timing, mirroring the puzzles step for step so the oil cap
  // bites in the forecast exactly where it bites in the lamp: turn 1
  // opens the drawer, seal + tool + knock commit IN THE ORDER THE
  // PLAYER ACTUALLY PLAYED THEM (knockBeforeTool, recorded at the
  // knock; a tool not yet spent is priced as spent after a knock
  // already made, which is the only order still available), turn 2
  // reaches the scale (glass cracks, the net catches here), sand may
  // dump, the token is weighed. Knock-before-prism in a long room
  // forecasts one pip poorer than prism-before-knock — as played.
  let oil = cap(startOil - 1);
  const knocked = d.knocked;
  const toolOil = (o) => {
    if (tool && tool.id === 'ember-flask') return cap(o + tool.oilGain);
    if (tool && tool.id === 'glass-prism') return cap(o - (legacyDef(state).prismFree ? 0 : tool.oilCost));
    return o;
  };
  if (knocked && d.knockBeforeTool) oil = toolOil(cap(oil + 2));
  else {
    oil = toolOil(oil);
    if (knocked) oil = cap(oil + 2);
  }
  // Long lock order: the lens wall stands before the scale wall, so the
  // chain turns one extra time to reach the scale (the theme's +1 start
  // pip is already inside startOil, paying for exactly this turn).
  if (state.config.theme.order === 'long') oil = cap(oil - 1);
  if (knocked) oil = cap(oil - 1); // shutter: first turn after the knock dims double
  oil = cap(oil - 1);
  if (seal && seal.crackFlicker && !legacyDef(state).crackWaived) oil = cap(oil - seal.crackFlicker);
  // The key's first fall lands in the rigged net on this same turn:
  // catch −1, key in hand, no leap and no second fall on any route.
  const netCatches = Boolean(tool && tool.id === 'key-net');
  if (netCatches) oil = cap(oil - tool.catchCost);
  if (route.dumped) oil = cap(oil - 1);
  const bootsArmed = Boolean(tool && tool.id === 'iron-shod');
  if (route.kind === 'pump') {
    const toolPump = tool && tool.id !== 'glass-prism' ? tool.pumpDelta : 0;
    const pumpGain = Math.max(0, 2 + (route.dumped ? 2 : 0) + (seal ? seal.pumpDelta : 0) + toolPump + (knocked ? -2 : 0));
    oil = cap(oil + pumpGain);
    oil = cap(oil - 1); // turn 3 lens wall
    if (tool && tool.id === 'glass-prism') oil = cap(oil + 2); // prism flare on the read: split −1, flare +2, net +1
    oil = cap(oil - 1); // turn 4 door overhead
  } else if (route.kind === 'winch') {
    oil = cap(oil - 1); // turn 3 lens wall: key falls, winch hauls
    if (tool && tool.id === 'glass-prism') oil = cap(oil + 2);
    oil = cap(oil - ((seal ? seal.winchStrain : 0) + (bootsArmed ? tool.winchStrain : 0)));
  } else {
    // Leap off the ledge at the scale wall, lens charged, door overhead.
    // Dumped sand grits the charged lens read here: −1 unless the
    // glass seal or the prism keeps it clean.
    const clean = (seal && seal.lensClean) || (tool && tool.id === 'glass-prism');
    if (route.dumped && !clean) oil = cap(oil - 1);
    if (tool && tool.id === 'glass-prism') oil = cap(oil + 2); // flare before the leap
    if (!bootsArmed && !netCatches) {
      const heap = route.dumped ? false : heapCushioned;
      const melted = Boolean(tool && tool.id === 'ember-flask');
      let cushioned;
      if (melted || knocked) cushioned = false; // knock scattered the ledge sand
      else if (seal && seal.cushion === 'always') cushioned = true;
      else if (seal && seal.cushion === 'never') cushioned = false;
      else cushioned = heap;
      oil = cap(oil - (cushioned ? 1 : 2));
    }
  }
  return oil;
}

export function forecastTable(state, heapCushioned, startOil, oilMax) {
  return ROUTE_DEFS.map((route) => ({
    route: route.id,
    name: route.name,
    turns: route.turns,
    oil: forecastRoute(state, route, heapCushioned, startOil, oilMax),
  }));
}

export function tierName(oil) {
  if (oil >= 6) return 'BLAZING';
  if (oil === 5) return 'BRIGHT';
  if (oil === 4) return 'DIM';
  if (oil >= 1) return 'THREAD';
  return 'DARK';
}

// One readable line for the rail: the three route families priced
// under the current seal + tool, best cell of each family.
export function forecastLine(state, heapCushioned, startOil, oilMax) {
  const table = forecastTable(state, heapCushioned, startOil, oilMax);
  const best = (kind) => Math.max(...table.filter((r) => ROUTE_DEFS.find((d) => d.id === r.route).kind === kind).map((r) => r.oil));
  const fast = toolDef(state) && toolDef(state).id === 'key-net' ? 'CAUGHT' : 'LEAP';
  return `PUMP ${best('pump')} ${tierName(best('pump'))} · WINCH ${best('winch')} · ${fast} ${best('leap')}`;
}

// R9 audit fix: forecastRoute above prices a CLEAN run from the start
// oil. A player who burns extra turns (turn away, turn back, wander)
// was still shown the clean numbers — the rail overpromised pips she
// no longer had. forecastFromNow prices the route from the CURRENT
// state instead: oil as it stands, turns still owed to each wall in
// the chain direction, crack/shutter/catch only if still pending, a
// carried-but-unspent tool priced as spent in its window, and routes
// the run has already foreclosed (sand dumped, oil routed) returning
// null. On a clean run it must equal forecastRoute exactly; the sim
// asserts that on every cell and seed, plus wasteful-turn cells.
export function forecastFromNow(state, route, oilMax) {
  const f = state.flags;
  const d = depthFlags(state);
  const seal = sealDef(state);
  const tool = toolDef(state);
  const cap = (oil) => Math.max(0, Math.min(oilMax, oil));
  if (f.escaped) return state.wrenOil;
  if (f.sandDumped && !route.dumped) return null;
  if (f.scaleOpen) {
    if (f.oilRoute === 'pump' && route.kind !== 'pump') return null;
    if (f.oilRoute === 'keep' && route.kind === 'pump') return null;
    if (Boolean(f.sandDumped) !== route.dumped) return null;
  }
  // A tool carried but unspent is priced as spent in its window;
  // past the window (ember/boots/net after the scale) it is dead
  // weight and prices as nothing, exactly as useTool refuses it.
  const pendingUsable = Boolean(tool && !d.toolUsed
    && (tool.id === 'glass-prism' ? !f.lensRead : !f.scaleOpen && f.keyStage === 0));
  const toolLive = Boolean(tool && (d.toolUsed || pendingUsable));
  const armed = toolLive && (tool.id === 'iron-shod' || tool.id === 'key-net');
  const melted = d.cushionMelted || (toolLive && tool.id === 'ember-flask');
  const cleanLens = Boolean((seal && seal.lensClean) || (toolLive && tool.id === 'glass-prism'));
  const netCatchPending = Boolean(toolLive && tool.id === 'key-net' && !f.keyCaught && f.keyStage === 0);
  const dir = state.config.chainDirection;
  const orient = ((state.orientation % 4) + 4) % 4;
  const distTo = (from, target) => (((target - from) * dir) % 4 + 4) % 4;
  // After the scale the heap no longer prices anything on pump/winch,
  // and a player spins the short way to the adjacent lens wall and
  // back overhead — one turn each, whichever order the theme dealt.
  const shortDist = (from, target) => Math.min(distTo(from, target), 4 - distTo(from, target));
  let oil = cap(state.wrenOil);
  if (pendingUsable && tool.id === 'ember-flask') oil = cap(oil + tool.oilGain);
  if (pendingUsable && tool.id === 'glass-prism') {
    oil = cap(oil - (legacyDef(state).prismFree ? 0 : tool.oilCost));
  }
  let atScale = orient === state.config.scaleAt;
  if (!f.scaleOpen) {
    const turns = distTo(orient, state.config.scaleAt);
    for (let t = 0; t < turns; t += 1) {
      oil = cap(oil - 1);
      if (t === 0 && d.knockShutter) oil = cap(oil - 1);
      if (t === 0 && seal && seal.crackFlicker && !d.sealCracked
        && !legacyDef(state).crackWaived) oil = cap(oil - seal.crackFlicker);
    }
    if (netCatchPending) oil = cap(oil - tool.catchCost);
    if (route.dumped && !f.sandDumped) oil = cap(oil - 1); // flicker
    if (route.kind === 'pump') {
      const armedDelta = armed ? tool.pumpDelta : 0;
      const emberDelta = toolLive && tool.id === 'ember-flask' ? tool.pumpDelta : 0;
      const gain = Math.max(0, 2 + (route.dumped ? 2 : 0)
        + (seal ? seal.pumpDelta : 0) + armedDelta + emberDelta + (d.knocked ? -2 : 0));
      oil = cap(oil + gain);
    }
    atScale = true;
  }
  const flare = () => {
    if (!f.lensRead && toolLive && tool.id === 'glass-prism') oil = cap(oil + 2);
  };
  if (route.kind === 'pump') {
    if (!f.lensRead) {
      oil = cap(oil - shortDist(atScale && !f.scaleOpen ? state.config.scaleAt : orient, state.config.lensAt));
      flare();
      oil = cap(oil - shortDist(state.config.lensAt, state.config.doorAt));
    } else {
      oil = cap(oil - shortDist(orient, state.config.doorAt));
    }
  } else if (route.kind === 'winch') {
    if (!f.lensRead) {
      oil = cap(oil - shortDist(atScale && !f.scaleOpen ? state.config.scaleAt : orient, state.config.lensAt));
      flare();
    }
    if (!f.doorOpen) {
      const boots = armed && tool.id === 'iron-shod' ? tool.winchStrain : 0;
      oil = cap(oil - ((seal ? seal.winchStrain : 0) + boots));
    }
  } else {
    // Leap family: charged lens reads at the scale wall, grit burns
    // if the sand was dumped and nothing keeps the glass clean.
    if (!f.lensRead) {
      if (route.dumped && !cleanLens) oil = cap(oil - 1);
      flare();
    }
    // Key already on the floor (second fall, e.g. a wasteful turn
    // through the lens wall) is picked up free — no leap to price.
    if (!f.keyTaken && f.keyStage !== 2 && !netCatchPending && !(armed && tool.id === 'iron-shod')) {
      const heap = route.dumped ? false
        : f.scaleOpen || distTo(orient, state.config.scaleAt) === 0
          ? state.sandSide > 0 : dir > 0;
      let cushioned;
      if (melted || d.knocked) cushioned = false;
      else if (seal && seal.cushion === 'always') cushioned = true;
      else if (seal && seal.cushion === 'never') cushioned = false;
      else cushioned = heap;
      oil = cap(oil - (cushioned ? 1 : 2));
    }
  }
  return oil;
}

// Rail line from the current state. Before the scale it prices all
// three families as they stand NOW (extra turns already dimmed her);
// after the oil is routed it only shows what is still reachable —
// the old line kept advertising foreclosed routes until the lens.
export function forecastLineFromNow(state, oilMax) {
  const f = state.flags;
  const priced = ROUTE_DEFS
    .map((route) => ({ route, oil: forecastFromNow(state, route, oilMax) }))
    .filter((entry) => entry.oil !== null);
  const best = (kind) => Math.max(...priced.filter((e) => e.route.kind === kind).map((e) => e.oil));
  const fast = toolDef(state) && toolDef(state).id === 'key-net' ? 'CAUGHT' : 'LEAP';
  if (f.scaleOpen && f.oilRoute === 'pump') {
    return `PUMP SET → ${best('pump')} ${tierName(best('pump'))}`;
  }
  if (f.scaleOpen && f.oilRoute === 'keep') {
    return `OIL KEPT · WINCH ${best('winch')} · ${fast} ${best('leap')}`;
  }
  return `PUMP ${best('pump')} ${tierName(best('pump'))} · WINCH ${best('winch')} · ${fast} ${best('leap')}`;
}

// ---- Depth feats: six more ways the vault remembers you --------------

export const DEPTH_FEAT_DEFS = [
  { id: 'iron-first', chip: 'IRON 1ST', hint: 'escape sealed iron' },
  { id: 'glass-first', chip: 'GLASS 1ST', hint: 'escape sealed glass' },
  { id: 'bare-hands', chip: 'BARE', hint: 'no seal, tool unspent' },
  { id: 'ember-keeper', chip: 'EMBER KEPT', hint: 'carry the ember out bright' },
  { id: 'prism-reader', chip: 'PRISM', hint: 'read the lens through prism' },
  { id: 'shod-leaper', chip: 'SHOD LEAP', hint: 'leap free in iron-shod boots' },
  { id: 'long-order', chip: 'LONG ORDER', hint: 'escape a long-order theme' },
  { id: 'answered-knock', chip: 'KNOCKED', hint: 'escape after Wren answered' },
  { id: 'key-caught', chip: 'NETTED', hint: 'catch the key mid-fall' },
];

export function depthFeatsFor(state) {
  const f = state.flags;
  const d = depthFlags(state);
  const earned = [];
  if (f.escaped && d.seal === 'iron') earned.push('iron-first');
  if (f.escaped && d.seal === 'glass') earned.push('glass-first');
  if (f.escaped && d.seal === 'bare' && !d.toolUsed) earned.push('bare-hands');
  if (f.escaped && d.tool === 'ember-flask' && !d.toolUsed && state.wrenOil >= 5) earned.push('ember-keeper');
  if (d.toolUsed && d.tool === 'glass-prism' && f.lensRead) earned.push('prism-reader');
  if (f.leapt && d.toolArmed && d.tool === 'iron-shod') earned.push('shod-leaper');
  if (f.escaped && state.config.theme.order === 'long') earned.push('long-order');
  if (f.escaped && d.knocked) earned.push('answered-knock');
  if (f.keyCaught) earned.push('key-caught');
  return earned;
}

// Emergent story clause: seal + tool + legacy in the run's own words.
export function depthStoryClause(state) {
  const f = state.flags;
  const d = depthFlags(state);
  const parts = [];
  if (d.seal === 'iron') parts.push('iron sealed first, sand packed soft');
  if (d.seal === 'glass') parts.push(d.sealCracked ? 'glass sealed first, cracked on the turn' : 'glass sealed first, still whole');
  if (d.seal === 'bare') parts.push('no seal taken');
  if (d.tool && d.toolUsed && d.tool !== 'key-net') parts.push(`${TOOL_DEFS[d.tool].short.toLowerCase()} spent`);
  if (d.tool && !d.toolUsed) parts.push(`${TOOL_DEFS[d.tool].short.toLowerCase()} carried out unspent`);
  if (d.cushionMelted) parts.push('the cushion melted');
  if (d.knocked) parts.push('she answered the knock');
  if (f.keyCaught) parts.push('the net caught the key mid-fall');
  return parts.join(' · ');
}

export function depthObjective(state) {
  const f = state.flags;
  const d = depthFlags(state);
  if (!f.tokenTaken || f.scaleOpen || f.escaped) return null;
  if (!d.seal && !d.tool) {
    return state.config.theme.order === 'long'
      ? 'Objective: LONG ORDER — lens wall before scale. Seal IRON/GLASS/BARE + take ONE tool. No unmaking.'
      : 'Objective: seal IRON (soft leap), GLASS (blazing pump) or BARE — and take ONE tool. No unmaking.';
  }
  if (!d.seal) return 'Objective: choose the seal — IRON, GLASS, or refuse both — before the scale.';
  if (!d.tool) return 'Objective: take ONE tool (EMBER, SHOD, PRISM, NET); the other three are lost.';
  if (knockAvailable(state)) return 'Objective: KNOCK? She answers +2, pump −2, next turn dims double — or turn to the scale.';
  return null;
}

// ---- Rail geometry: one source for render + input --------------------
// Left panel, where the star chart stood once the dial is spent.

export const DEPTH_RAIL = { x: 24, y: 290, w: 286, h: 192 };

export function depthButtons() {
  const buttons = [];
  SEAL_ORDER.forEach((sealId, i) => {
    buttons.push({
      id: `seal:${sealId}`,
      kind: 'seal',
      key: sealId,
      label: SEAL_DEFS[sealId].short,
      rect: { x: DEPTH_RAIL.x + 6 + i * 94, y: DEPTH_RAIL.y + 24, w: 88, h: 38 },
    });
  });
  // R9: tools in a 2x2 grid, not a 4-across strip. Each cell is wide
  // enough for a drawn icon plus a 16px label and its price, so the
  // rail reads as four priced choices at thumbnail size instead of
  // texture. Same rects drive render and input hit-testing.
  TOOL_ORDER.forEach((toolId, i) => {
    buttons.push({
      id: `tool:${toolId}`,
      kind: 'tool',
      key: toolId,
      label: TOOL_DEFS[toolId].short,
      rect: {
        x: DEPTH_RAIL.x + 6 + (i % 2) * 142,
        y: DEPTH_RAIL.y + 66 + Math.floor(i / 2) * 40,
        w: 136, h: 36,
      },
    });
  });
  return buttons;
}

// Invariants the simulator asserts after every played route.
export function depthInvariants(state, oilMax) {
  const problems = [];
  const d = depthFlags(state);
  if (state.wrenOil < 0 || state.wrenOil > oilMax) problems.push(`oil out of range ${state.wrenOil}`);
  if (d.seal && !SEAL_DEFS[d.seal]) problems.push(`unknown seal ${d.seal}`);
  if (d.tool && !TOOL_DEFS[d.tool]) problems.push(`unknown tool ${d.tool}`);
  if (d.toolArmed && d.tool !== 'iron-shod' && d.tool !== 'key-net') problems.push('tool armed without boots or net');
  if (state.flags.keyCaught && !(d.tool === 'key-net' && d.toolArmed)) problems.push('key caught without a rigged net');
  if (d.knockBeforeTool && !d.knocked) problems.push('knock order recorded without a knock');
  if (d.cushionMelted && !(d.toolUsed && d.tool === 'ember-flask')) problems.push('cushion melted without ember');
  if (sealLocked(state, d.seal)) problems.push('locked seal was chosen');
  if (d.knockShutter && !d.knocked) problems.push('shutter pending without a knock');
  return problems;
}
