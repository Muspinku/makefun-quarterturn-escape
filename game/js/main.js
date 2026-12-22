// main.js — boot, the game loop, and every action the player can take.
// Wires the pure puzzle logic (puzzles.js) to the drawn vault (render.js),
// the mouse/keyboard (input.js), item selection (select a tool, then click
// what it works on) and the permanent meta that outlives a run: escapes,
// tally scratches (one per turn you ever made), lifetime turns, the
// orientation you last escaped at, and how much of Wren's light you left
// her — which changes the next run (spare flask, remembered wall).
import {
  createGameState, addItem, endingLine, atOrientation, turnInstruction,
  leapOilCost, sandCushioned, featsFor, pumpPips, WREN_OIL_MAX,
} from './state.js';
import {
  readChart, tryDialSequence, installCrank, rotateVault, takeDrawerLoot,
  dumpSand, weighToken, readChartThroughLens, takeBrassKey, leapForKey,
  tryKeypadCode, turnBrassKey, escapeVault, hintFor, hintUnlocked,
} from './puzzles.js';
import { ROOM, LOOSE_OBJECTS, clueSpotPoint, keySpotPoint, roomToScreen } from './room.js';
import { drawScene } from './render.js';
import { attachInput, pickAt } from './input.js';
import { ITEM_DEFS } from './inventory.js';
import { DIAL_SYMBOLS, randomSeed } from './seed.js';
import { chooseSeal, chooseTool, useTool, depthFeatsFor, depthFlags, knockForWren, knockAvailable } from './depth.js';
import * as sfx from './audio.js';

const META_KEY = 'quarterturn-meta-v2';
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const META_DEFAULTS = {
  escapes: 0, scratches: 0, bestRotations: 0, bestTime: 0,
  lifetimeRotations: 0, lastOrientation: null, lastEndingOil: null,
  brightestOil: null, darkestOil: null, feats: [], depthFeats: [], sealHistory: {}, toolHistory: {}, lastSeal: null, lastTool: null, legacyRuns: 0,
};

function loadMeta() {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // R9 audit: a hand-edited or half-written meta with wrong types
      // (feats as a string, sealHistory null) used to crash the first
      // render. Keep only fields whose type matches the defaults.
      const clean = { ...META_DEFAULTS };
      for (const key of Object.keys(META_DEFAULTS)) {
        const want = META_DEFAULTS[key];
        const got = parsed && typeof parsed === 'object' ? parsed[key] : undefined;
        if (Array.isArray(want)) { if (Array.isArray(got)) clean[key] = got.filter((v) => typeof v === 'string'); }
        else if (want && typeof want === 'object') { if (got && typeof got === 'object' && !Array.isArray(got)) clean[key] = got; }
        else if (want === null) { if (got === null || typeof got === 'number' || typeof got === 'string') clean[key] = got; }
        else if (typeof got === typeof want && Number.isFinite(got)) clean[key] = got;
      }
      return clean;
    }
  } catch { /* private mode: meta simply does not persist */ }
  return { ...META_DEFAULTS };
}

function saveMeta(meta) {
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* see above */ }
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let meta = shotMode
  ? { ...META_DEFAULTS, escapes: 2, scratches: 0, bestRotations: 4, bestTime: 131, lifetimeRotations: 0, lastOrientation: 2, lastEndingOil: 5, depthFeats: ['iron-first', 'prism-reader'], sealHistory: { iron: 1, glass: 1 }, toolHistory: { 'ember-flask': 1, 'glass-prism': 1 }, lastSeal: 'glass', lastTool: 'glass-prism', brightestOil: 5, darkestOil: 3, feats: ['bright-keeper', 'cushion-leap', 'winchwright'] }
  : loadMeta();
let state;
let view;

// Loose objects rest piled toward the wall the vault remembers: if you
// escaped upside-down last run, this run's small change starts heaped on
// that side. The room does not reset its memory between runs.
function freshLooseObjects(midAir = false) {
  const remembered = state && state.memoryOrientation !== null ? state.memoryOrientation : 0;
  const pileShift = [0, -120, 0, 120][remembered];
  return LOOSE_OBJECTS.map((def, i) => {
    const floorY = ROOM.y + ROOM.size - 22 - (i % 3) * 20;
    return {
      def,
      x: Math.min(ROOM.x + ROOM.size - 44, Math.max(ROOM.x + 44, ROOM.x + 52 + i * 38 + (i % 4) * 9 + pileShift)),
      y: midAir ? ROOM.y + 110 + ((i * 71) % 300) : floorY,
      vx: midAir ? ((i % 5) - 2) * 80 : 0,
      vy: midAir ? 160 + (i % 4) * 90 : 0,
      angle: midAir ? i * 0.7 : (i % 4) * 0.12 - 0.18,
      va: midAir ? ((i % 3) - 1) * 3.2 : 0,
      floorY,
      rest: !midAir,
    };
  });
}

function freshView() {
  return {
    angle: state.orientation * Math.PI / 2,
    angleFrom: state.orientation * Math.PI / 2,
    angleTo: state.orientation * Math.PI / 2,
    angleStart: 0,
    crankSpin: 0,
    lampSwing: 0.12,
    lampVelocity: 0,
    chestSlide: state.flags.drawerOpen ? 1 : 0,
    panel: null,
    dialEntry: [],
    dialAngle: 0,
    dialAngleTo: 0,
    keypadEntry: '',
    scaleNotch: null, // armed notch, awaiting the oil-route choice
    selectedItem: null,
    hoverId: null,
    tooltip: null,
    mouse: { x: 0, y: 0 },
    particles: [],
    loose: freshLooseObjects(false),
    keyEntity: null,
    shakeX: 0,
    shakeUntil: 0,
    flash: null,
    flashUntil: 0,
    juiceWord: null, // visual sound: CLANK / HISS / GROAN ring on the turn
    juiceAt: 0,
    juiceFrozen: null, // screenshot staging holds the ring mid-burst
    freezeAngle: false, // screenshot staging holds the vault mid-turn
    clearEntryAt: 0,
    closePanelAt: 0,
    time: 0,
    metaCounted: false,
  };
}

function startRun(seed, runNumber) {
  state = createGameState(seed, runNumber, meta);
  view = freshView();
  statusEl.textContent = state.message;
}

// Screenshot staging (?shot=1..4): real states of the real game, reached by
// the same flags the chain sets, so screenshots are honest renders.
// Seed 19012: violet observatory theme, chart high on the back wall,
// chain walks clockwise (sand heaps under the ledge), token notch 2,
// code 6918. Same geometry as the old teal staging, new skin on show.
function stageShot(shot) {
  // Legacy on show per frame: ember gift (cover + seal commit), steady
  // hand (glass scale), cracked glass (bare ending — glass was locked).
  meta.lastEndingOil = shot === '3' ? 5 : shot === '4' ? 2 : 6;
  meta.brightestOil = 6;
  // Shot 3 stages a LONG-ORDER foundry room (seed 18437: lens wall
  // before scale wall, token notch 2) so the theme-flipped lock order
  // is visible in the scale decision frame, not just in code.
  startRun(shot === '3' ? 18437 : 19012, 3);
  const f = state.flags;
  if (shot === '2') {
    // Vonis-3 mikro 2 — THE RETURN VISIT: dial closeup revisited after
    // the drawer turn, so inventory is filled, ROTATE is live (crank
    // installed), locks 1-2 ticked, room standing on its side wall
    // behind the shrunk modal. Honest reachable state: clicking the
    // open safe reopens this panel with the spent order in its slots.
    Object.assign(depthFlags(state), { seal: 'iron', tool: 'key-net', toolUsed: true, toolArmed: true });
    f.clueSeen = true; f.safeOpen = true; f.crankInstalled = true;
    f.drawerOpen = true; f.tokenTaken = true; f.noteTaken = true;
    addItem(state, 'crank-handle'); addItem(state, 'iron-token'); addItem(state, 'wren-note');
    view.chestSlide = 1;
    view.panel = 'dial';
    view.dialEntry = [...state.config.symbolOrder];
    view.dialAngle = 1.8; view.dialAngleTo = 1.8;
    view.freezePhysics = true;
    state.orientation = 1; state.rotations = 1; state.wrenOil = 7;
    state.sandSide = 1; state.lastTurnDir = 1;
    view.angle = Math.PI / 2; view.angleFrom = view.angle; view.angleTo = view.angle;
    state.message = 'Back at the open safe — dial spent, crank won. The scale is next.';
  } else if (shot === '1') {
    Object.assign(depthFlags(state), { seal: 'iron', tool: 'key-net', toolUsed: true, toolArmed: true });
    f.clueSeen = true; f.safeOpen = true; f.crankInstalled = true;
    f.drawerOpen = true; f.tokenTaken = true; f.noteTaken = true;
    addItem(state, 'crank-handle'); addItem(state, 'iron-token'); addItem(state, 'wren-note');
    view.chestSlide = 1;
    view.juiceWord = 'CLANK!';
    view.juiceFrozen = 0.45;
    view.freezePhysics = true; // hold the wow-moment mid-fall for the render
    view.loose = freshLooseObjects(true);
    view.loose.forEach((item, i) => {
      const spots = [
        [400, 140], [470, 110], [850, 150], [890, 300], [400, 340], [890, 480],
        [840, 580], [720, 610], [560, 620], [440, 600], [790, 120], [520, 130],
      ];
      [item.x, item.y] = spots[i % spots.length];
    });
    if (shot === '1') {
      // COVER: the catch. Vault settled upside-down, brass key huge in
      // the rigged net centre frame — caught mid-fall on its first
      // fall, price under it, no leap needed — Wren at the porthole,
      // ceiling door overhead, rail burning IRON + NET under EMBER
      // GIFT. Oil honest: start 8 (gift), two turns, catch −1 = 5.
      f.keyStage = 1; f.keyCaught = true; f.keyTaken = true;
      addItem(state, 'brass-key');
      depthFlags(state).knockWindowClosed = true; // turned away from the drawer
      state.orientation = 2; state.rotations = 2; state.wrenOil = 5;
      state.sandSide = 1; state.lastTurnDir = 1;
      // Vonis-2 perintah 1: freeze the vault MID-TURN, tilted 23° short
      // of upside-down — furniture diagonal, loose things raining
      // screen-down, GRAVITY TURNED banner up. A real rotation frame.
      view.angle = Math.PI - 0.40; view.angleFrom = Math.PI / 2; view.angleTo = Math.PI;
      view.freezeAngle = true;
      view.angleStart = performance.now() - 620;
      view.keyEntity = { x: 690, y: 345, vy: 0, ledge: true };
      view.keyScale = 0.74; // Vonis-3: key smaller, tilted room speaks
      view.juiceWord = 'CAUGHT!';
      view.juiceX = 438; view.juiceY = 176; // clear of banner + labels
      view.lampSwing = 0.8;
      state.message = 'The net caught the key mid-fall (−1). Weigh, keep the oil, out in 2 — no leap.';
    }
  } else if (shot === '3') {
    Object.assign(depthFlags(state), { seal: 'glass', sealCracked: true, tool: 'glass-prism', knockWindowClosed: true });
    // THE DECISION: counterweight scale panel, notch armed, both oil
    // routes priced on the brass, sand gauge and Wren's pips in frame.
    f.clueSeen = true; f.safeOpen = true; f.crankInstalled = true;
    f.drawerOpen = true; f.tokenTaken = true; f.noteTaken = true;
    f.keyStage = 1;
    addItem(state, 'crank-handle'); addItem(state, 'iron-token'); addItem(state, 'wren-note');
    // long order: drawer (1) -> lens wall (2) -> scale wall (3), glass
    // cracked on the way, prism still unspent in hand
    state.orientation = state.config.scaleAt; state.rotations = 3; state.wrenOil = 4;
    state.sandSide = 1; state.lastTurnDir = 1;
    view.angle = state.config.scaleAt * Math.PI / 2; view.angleFrom = view.angle; view.angleTo = view.angle;
    view.chestSlide = 1;
    view.keyEntity = { x: 452, y: 262, vy: 0, ledge: true };
    view.panel = 'scale';
    view.scaleNotch = state.config.tokenWeight;
    view.selectedItem = 'iron-token';
    state.message = 'Long order: lens wall first. Weigh, then route the oil.';
  } else if (shot === '4') {
    Object.assign(depthFlags(state), { seal: 'glass', tool: 'glass-prism', toolUsed: true, knockWindowClosed: true });
    // THE KEPT-OIL ENDING: winch hauls the door open sideways on the
    // lens wall, daylight shaft pouring down the centre of the room,
    // three turns spent, flicker paid, Wren's lamp at three pips.
    f.clueSeen = true; f.safeOpen = true; f.crankInstalled = true;
    f.drawerOpen = true; f.tokenTaken = true; f.noteTaken = true;
    f.scaleOpen = true; f.oilRoute = 'pump'; f.sandDumped = true;
    f.lensTaken = true; f.lensRead = true;
    f.keyStage = 1; f.keyTaken = true; f.keypadOk = true; f.doorOpen = true; f.escaped = true;
    addItem(state, 'crank-handle'); addItem(state, 'iron-token'); addItem(state, 'wren-note');
    addItem(state, 'brass-lens'); addItem(state, 'brass-key');
    state.orientation = 2; state.rotations = 4; state.wrenOil = 6; // dump+pump blazing, door overhead
    state.sandSide = 1; state.lastTurnDir = 1;
    view.angle = Math.PI; view.angleFrom = view.angle; view.angleTo = view.angle;
    view.chestSlide = 1;
    state.elapsedMs = 167000; // 2:47, a real run's clock
    state.message = 'Escaped — toward Wren and her lamp.';
  }
  // Realistic, different clocks per shot; no staged 0:01 (juri fix 5).
  const shotSeconds = { 1: 94, 2: 41, 3: 128, 4: 167 }[shot] || 60;
  state.startedAt = Date.now() - shotSeconds * 1000;
  statusEl.textContent = state.message;
}

function burst(x, y, color = '#e9c46a', count = 26) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 170;
    view.particles.push({
      x, y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 60,
      r: 2 + Math.random() * 3.4,
      color: i % 4 === 0 ? '#f4ead5' : color,
      life: 1,
    });
  }
}

// Visual sound: a word and an expanding ring where gravity just spoke,
// plus a fall of dust. The vault is loud even in a still frame.
function juice(word, x = ROOM.x + ROOM.size / 2, y = ROOM.y + 150) {
  view.juiceWord = word;
  view.juiceAt = performance.now();
  view.juiceFrozen = null;
  burst(x, y, '#e0b96a', 30);
}

function say(message) {
  state.message = message;
  statusEl.textContent = message;
}

function shakeAndFlash(kind) {
  view.flash = kind;
  view.flashUntil = performance.now() + 520;
  if (kind === 'bad') view.shakeUntil = performance.now() + 380;
}

function doRotate(direction) {
  const keyStageBefore = state.flags.keyStage;
  const result = rotateVault(state, direction);
  if (!result.ok) { sfx.playError(); say(result.message); return; }
  sfx.playVaultTurn();
  const justCaught = state.flags.keyCaught && keyStageBefore === 0;
  juice(justCaught ? 'CAUGHT!' : direction > 0 ? 'CLANK!' : 'WHUMP!',
    justCaught ? 690 : ROOM.x + ROOM.size / 2, justCaught ? 210 : ROOM.y + ROOM.size - 70);
  view.angleFrom = view.angle;
  view.angleTo = state.orientation * Math.PI / 2;
  view.angleStart = performance.now();
  view.lampVelocity += direction * 2.6;
  for (const item of view.loose) {
    item.rest = false;
    item.vx += direction * (110 + Math.random() * 150);
    item.vy -= 170 + Math.random() * 190;
    item.va += direction * (2 + Math.random() * 4);
  }
  if (state.flags.keyStage === 2 && keyStageBefore < 2 && !state.flags.keyTaken) {
    view.keyEntity = { x: keySpotPoint(state.config.keySpot).screenX, y: ROOM.y + 150, vy: 40 };
  }
  if (state.flags.keyStage === 1 && keyStageBefore === 0) {
    // first fall: the key rains down centre-frame onto its ledge, huge
    // and bright, its leap price written under it once it lands — or
    // straight into the rigged net, caught mid-fall where it hangs
    view.keyEntity = state.flags.keyCaught
      ? { x: 690, y: 345, vy: 0, ledge: true }
      : { x: keySpotPoint(state.config.keySpot).screenX, y: ROOM.y + 84, vy: 60, ledge: true };
    if (state.flags.keyCaught) view.keyScale = 0.74; // Vonis-3 mikro 1
  }
  say(result.message);
}

function doEscape() {
  const result = escapeVault(state);
  if (!result.ok) { sfx.playError(); say(result.message); return; }
  sfx.playEscape();
  burst(ROOM.x + 276, ROOM.y + 120, '#ffe9a8', 70);
  if (!view.metaCounted) {
    view.metaCounted = true;
    meta.escapes += 1;
    meta.scratches += state.rotations; // one scratch per turn, kept forever
    meta.lifetimeRotations += state.rotations;
    meta.lastOrientation = ((state.orientation % 4) + 4) % 4;
    meta.lastEndingOil = state.wrenOil;
    meta.brightestOil = meta.brightestOil === null ? state.wrenOil : Math.max(meta.brightestOil, state.wrenOil);
    meta.darkestOil = meta.darkestOil === null ? state.wrenOil : Math.min(meta.darkestOil, state.wrenOil);
    meta.feats = [...new Set([...(meta.feats || []), ...featsFor(state)])];
    meta.depthFeats = [...new Set([...(meta.depthFeats || []), ...depthFeatsFor(state)])];
    const depth = depthFlags(state);
    meta.lastSeal = depth.seal;
    meta.lastTool = depth.tool;
    if (depth.seal) meta.sealHistory = { ...(meta.sealHistory || {}), [depth.seal]: ((meta.sealHistory || {})[depth.seal] || 0) + 1 };
    if (depth.tool) meta.toolHistory = { ...(meta.toolHistory || {}), [depth.tool]: ((meta.toolHistory || {})[depth.tool] || 0) + 1 };
    meta.legacyRuns = (meta.legacyRuns || 0) + 1;
    const seconds = Math.floor(state.elapsedMs / 1000);
    if (!meta.bestRotations || state.rotations < meta.bestRotations) meta.bestRotations = state.rotations;
    if (!meta.bestTime || seconds < meta.bestTime) meta.bestTime = seconds;
    saveMeta(meta);
  }
  say(`${result.message} ${endingLine(state)}`);
}

function onAction(id) {
  sfx.ensureAudio();
  const f = state.flags;
  if (id === 'close-panel') { view.panel = null; sfx.playClick(); return; }
  if (id === 'knock') {
    const result = knockForWren(state, WREN_OIL_MAX);
    say(result.message);
    if (result.ok) { sfx.playClunk(); juice('KNOCK!', 470, 520); burst(1080, 300, '#ffe9a8', 36); shakeAndFlash('good'); } else sfx.playError();
    return;
  }
  if (id === 'rotate-left') return doRotate(-1);
  if (id === 'rotate-right') return doRotate(1);
  if (id === 'restart') { const { seed, run } = state; startRun(seed, run); say('The vault resets. Wren relights her lamp.'); sfx.playClick(); return; }
  if (id === 'next-run') { startRun(randomSeed(), state.run + 1); sfx.playClick(); return; }
  if (id === 'hint') {
    if (hintUnlocked(state)) { state.hintsUsed += 1; say(hintFor(state)); sfx.playChime(); }
    else { say('The room is still talking. Explore a little — hints come once it stalls.'); sfx.playClick(); }
    return;
  }
  if (id.startsWith('seal:')) {
    const result = chooseSeal(state, id.slice(5));
    say(result.message);
    if (result.ok) { sfx.playClunk(); burst(165, 400, '#e9c46a', 30); shakeAndFlash('good'); } else sfx.playError();
    return;
  }
  if (id === 'tool:use') {
    const result = useTool(state, WREN_OIL_MAX);
    say(result.message);
    if (result.ok) { sfx.playChime(); burst(165, 436, '#ffe9a8', 30); } else sfx.playError();
    return;
  }
  if (id.startsWith('tool:')) {
    const result = chooseTool(state, id.slice(5));
    say(result.message);
    if (result.ok) { sfx.playPickup(); burst(165, 436, '#9fe8b8', 24); } else sfx.playError();
    return;
  }
  if (id.startsWith('item:')) {
    const itemId = id.slice(5);
    if (itemId === 'wren-note') {
      say('Wren\'s note: "Every turn spends my light. Dump the sand and pump me back, keep the oil and leap — or net the falling key. Knock and I\'ll answer. — W."');
      sfx.playClick();
      return;
    }
    view.selectedItem = view.selectedItem === itemId ? null : itemId;
    say(view.selectedItem
      ? `${ITEM_DEFS[itemId].name} selected. ${ITEM_DEFS[itemId].use}.`
      : `${ITEM_DEFS[itemId].name} put away.`);
    sfx.playClick();
    return;
  }
  if (id.startsWith('dial:')) {
    if (state.flags.safeOpen) { say('Already open — the dial keeps its spent order.'); sfx.playClick(); return; }
    const symbol = id.slice(5);
    if (view.dialEntry.length >= 4) return;
    view.dialEntry.push(symbol);
    view.dialAngleTo += (DIAL_SYMBOLS.indexOf(symbol) + 1) * 0.9;
    sfx.playClick();
    if (view.dialEntry.length === 4) {
      const result = tryDialSequence(state, view.dialEntry);
      say(result.message);
      if (result.ok) {
        shakeAndFlash('good'); sfx.playClunk();
        burst(640, 360, '#e9c46a', 40);
        view.closePanelAt = performance.now() + 650;
      } else {
        shakeAndFlash('bad'); sfx.playError();
        view.clearEntryAt = performance.now() + 520;
      }
    }
    return;
  }
  if (id === 'sand-dump') {
    const result = dumpSand(state);
    say(result.message);
    if (result.ok) {
      sfx.playClunk();
      juice('HISS — SAND SPENT', 640, 330);
      burst(640, 330, '#e0b96a', 46);
    } else sfx.playError();
    return;
  }
  if (id.startsWith('notch:')) {
    // arming a notch moves no oil yet — the route choice is the act
    view.scaleNotch = Number(id.slice(6));
    say(`Notch ${view.scaleNotch} armed. Now route the oil: pump it to Wren, or keep it and leap.`);
    sfx.playClick();
    return;
  }
  if (id.startsWith('route:')) {
    if (view.scaleNotch === null) {
      say('Arm a notch first — the token\'s tally marks name it. Then choose where the oil goes.');
      sfx.playError();
      return;
    }
    const result = weighToken(state, view.scaleNotch, id.slice(6));
    say(result.message);
    if (result.ok) {
      shakeAndFlash('good'); sfx.playClunk();
      burst(640, 300, state.flags.oilRoute === 'pump' ? '#9fe8b8' : '#ffb27a', 52);
      view.selectedItem = null;
      view.scaleNotch = null;
      view.closePanelAt = performance.now() + 1100;
    } else { shakeAndFlash('bad'); sfx.playError(); }
    return;
  }
  if (id === 'leap-key') {
    const result = leapForKey(state);
    say(result.message);
    if (result.ok) {
      sfx.playPickup();
      juice(state.flags.leapCushioned ? 'WHUMP — SAND!' : 'CLANG — IRON!', view.keyEntity?.x, view.keyEntity?.y);
      if (view.keyEntity) burst(view.keyEntity.x, view.keyEntity.y, '#ffb27a', 42);
      view.keyEntity = null;
      view.selectedItem = 'brass-key';
    } else sfx.playError();
    return;
  }
  if (id.startsWith('key:')) {
    const key = id.slice(4);
    if (key === 'C') { view.keypadEntry = ''; sfx.playClick(); return; }
    if (key === '⏎') {
      const result = tryKeypadCode(state, view.keypadEntry);
      say(result.message);
      if (result.ok) {
        shakeAndFlash('good'); sfx.playChime();
        burst(640, 300, '#9fe8b8', 40);
        view.closePanelAt = performance.now() + 650;
      } else {
        shakeAndFlash('bad'); sfx.playError();
        view.clearEntryAt = performance.now() + 520;
      }
      return;
    }
    if (view.keypadEntry.length < 4) { view.keypadEntry += key; sfx.playClick(); }
    return;
  }
  if (id === 'fallen-key') {
    const result = takeBrassKey(state);
    say(result.message);
    if (result.ok) { sfx.playPickup(); burst(view.keyEntity.x, view.keyEntity.y, '#e9c46a', 30); view.keyEntity = null; }
    return;
  }
  if (id === 'clue') {
    if (view.selectedItem === 'brass-lens' || (f.lensTaken && !f.lensRead)) {
      const result = readChartThroughLens(state);
      say(result.message);
      if (result.ok) {
        sfx.playChime();
        const spot = clueSpotPoint(state.config.clueSpot);
        const screen = roomToScreen(spot.x, spot.y, view.angle);
        burst(screen.x, screen.y, '#ffe9a8', 36);
        view.selectedItem = null;
      } else sfx.playError();
      return;
    }
    const first = !f.clueSeen;
    const order = readChart(state);
    if (order) {
      say(`The star chart, in plain sight: ${order}. Something is written under the symbols, too faint for bare eyes.`);
      if (first) {
        sfx.playChime();
        const spot = clueSpotPoint(state.config.clueSpot);
        const screen = roomToScreen(spot.x, spot.y, view.angle);
        burst(screen.x, screen.y, '#ffe9a8', 30);
      } else sfx.playClick();
    } else {
      say(f.lensCharged
        ? 'The chart is turned away — but your charged lens reads it on any wall. Select the lens, click the chart.'
        : 'The chart is turned away — its symbols swim. Read it on its own wall, or through the brass lens on the lens wall.');
      sfx.playClick();
    }
    return;
  }
  if (id === 'safe') {
    if (f.safeOpen) {
      // Vonis-3: the open safe reopens its dial as a kept record —
      // spent order in the slots, crank already won, nothing to redo.
      view.panel = 'dial';
      view.dialEntry = [...state.config.symbolOrder];
      say('The safe stands open. The crank was the treasure.');
      sfx.playClick();
    } else { view.panel = 'dial'; view.dialEntry = []; sfx.playClick(); }
    return;
  }
  if (id === 'crank') {
    if (f.crankInstalled) return doRotate(1);
    const result = installCrank(state);
    say(result.message);
    if (result.ok) { sfx.playClunk(); burst(640, 330, '#e9c46a', 34); view.selectedItem = null; } else sfx.playError();
    return;
  }
  if (id === 'drawer') {
    const result = takeDrawerLoot(state);
    say(result.message);
    if (result.ok) { sfx.playPickup(); burst(640, 580, '#f4ead5', 24); } else sfx.playError();
    return;
  }
  if (id === 'sand') {
    if (f.sandDumped) {
      say(`The tank is empty — its sand rides the counterweight. Pump now displaces +${pumpPips(state)} pips gross under your commitments (net +1, flicker paid); the ledge is bare and grit coats the lens.`);
    } else if (f.tokenTaken && !f.scaleOpen && atOrientation(state, state.config.scaleAt)) {
      // at the scale wall the tank is a decision, not an inspection
      view.panel = 'scale';
      view.scaleNotch = null;
      say(`The sand valve. Dump it into the counterweight (flicker −1 now, pump displaces +${pumpPips(state) + 2} gross = net +1, leap bare, lens grit) — or keep its cushion and route the oil.`);
    } else {
      say(state.sandSide === 0
        ? `Sand ballast, settled. Every turn pours it to the trailing side — heaped under the ledge it cushions a leap (−1). Or dump it at the scale: flicker −1 now, pump displaces +${pumpPips(state) + 2} gross = net +1, cushion gone.`
        : sandCushioned(state)
          ? `Sand heaped under the key ledge: a leap now costs only −${leapOilCost(state)} pip. Or dump it at the scale (net +1 pump) — cushion gone, grit on the lens.`
          : `Sand poured away from the ledge: bare iron below, a leap costs −${leapOilCost(state)} pips. Dumping it at the scale would still buy net +1 pump.`);
    }
    sfx.playClick();
    return;
  }
  if (id === 'scale') {
    if (f.scaleOpen) {
      say(f.oilRoute === 'pump'
        ? 'The beam rests level. Somewhere outside, Wren\'s lamp burns brighter for it.'
        : 'The beam rests level, oil kept: lens lantern and door winch charged. Outside, no flare answered.');
      sfx.playClick(); return;
    }
    if (!f.tokenTaken) { say('A counterweight scale hangs from the ceiling beam. Its pan wants an iron token — and it only stands upside-down.'); sfx.playClick(); return; }
    // weighing is an act, not an inspection: token selected (or auto-select
    // with a nudge), vault upside-down, then the notch panel.
    if (!atOrientation(state, state.config.scaleAt)) {
      say(`The scale hangs useless on the wall. It only stands when the vault is upside-down (${turnInstruction(state, state.config.scaleAt)}).`);
      sfx.playError();
      return;
    }
    if (view.selectedItem !== 'iron-token') view.selectedItem = 'iron-token';
    view.panel = 'scale';
    view.scaleNotch = null;
    sfx.playClick();
    return;
  }
  if (id === 'keypad') { view.panel = 'keypad'; view.keypadEntry = ''; sfx.playClick(); return; }
  if (id === 'door') {
    if (f.doorOpen) return doEscape();
    const result = turnBrassKey(state);
    say(result.message);
    if (result.ok) {
      sfx.playClunk();
      juice(state.flags.winchHauled ? 'GROAN — WINCH' : 'DAYLIGHT!', 640, 190);
      burst(640, 170, '#ffe9a8', 46); view.selectedItem = null;
    }
    else {
      sfx.playError();
      if (f.keyTaken && !f.keypadOk) { view.panel = 'keypad'; view.keypadEntry = ''; }
    }
    return;
  }
  if (id === 'shelf') { say('Ledgers of other people\'s escapes. Every page ends mid-sentence, at a turn.'); sfx.playClick(); return; }
  if (id === 'porthole') {
    if (knockAvailable(state)) { onAction('knock'); return; }
    say(state.wrenOil > 0
      ? `Wren's face at the glass, her lamp at ${state.wrenOil} pip${state.wrenOil === 1 ? '' : 's'}. She mouths: "Careful with my light."`
      : 'Dark glass. Then: knock, knock. Wren is still there.');
    sfx.playClick();
    return;
  }
  if (id === 'chest') {
    say(f.drawerOpen ? 'The chest slid and sprang the drawer. Gravity did the lifting.' : 'A heavy chest, loose on its runners. It wants a new floor.');
    sfx.playClick();
  }
}

const app = {
  onHover(px, py) {
    view.mouse = { x: px, y: py };
    const pick = pickAt(state, view, px, py);
    view.hoverId = pick?.id ?? null;
    view.tooltip = pick ? { x: px, y: py, text: pick.label } : null;
    canvas.style.cursor = pick ? 'pointer' : 'default';
  },
  onClick(px, py) {
    const pick = pickAt(state, view, px, py);
    if (pick) onAction(pick.id);
  },
  onKey(key) {
    const lower = key.toLowerCase();
    if (key === 'Escape') { view.panel = null; view.selectedItem = null; return; }
    if (state.flags.escaped) { if (lower === 'n' || key === 'Enter') onAction('next-run'); return; }
    if (view.panel === 'dial' && ['1', '2', '3', '4'].includes(key)) {
      onAction(`dial:${DIAL_SYMBOLS[Number(key) - 1]}`); return;
    }
    if (view.panel === 'scale' && ['1', '2', '3'].includes(key)) {
      onAction(`notch:${key}`); return;
    }
    if (view.panel === 'scale' && lower === 'd') { onAction('sand-dump'); return; }
    if (view.panel === 'scale' && lower === 'p') { onAction('route:pump'); return; }
    if (view.panel === 'scale' && lower === 'k') { onAction('route:keep'); return; }
    if (view.panel === 'keypad') {
      if (/^[0-9]$/.test(key)) onAction(`key:${key}`);
      else if (key === 'Backspace') view.keypadEntry = view.keypadEntry.slice(0, -1);
      else if (key === 'Enter') onAction('key:⏎');
      return;
    }
    if (lower === 'q' || key === 'ArrowLeft') doRotate(-1);
    else if (lower === 'e' || key === 'ArrowRight') doRotate(1);
    else if (lower === 'h') onAction('hint');
    else if (lower === 'k') onAction('knock');
    else if (lower === 'r') onAction('restart');
  },
};

function update(now, dt) {
  view.time = now;
  // vault rotation tween, 900ms ease-in-out: weight you can feel
  const turnT = Math.min(1, (now - view.angleStart) / 900);
  if (view.angle !== view.angleTo && !view.freezeAngle) {
    const eased = turnT < 0.5 ? 2 * turnT * turnT : 1 - Math.pow(-2 * turnT + 2, 2) / 2;
    view.angle = view.angleFrom + (view.angleTo - view.angleFrom) * eased;
    view.crankSpin += dt * 7 * Math.sign(view.angleTo - view.angleFrom || 1);
    if (turnT >= 1) view.angle = view.angleTo;
  }
  view.dialAngle += (view.dialAngleTo - view.dialAngle) * Math.min(1, dt * 9);
  // lamp pendulum
  view.lampVelocity += (-view.lampSwing * 5.2 - view.lampVelocity * 0.55) * dt;
  view.lampSwing += view.lampVelocity * dt;
  if (state.flags.drawerOpen && view.chestSlide < 1) view.chestSlide = Math.min(1, view.chestSlide + dt * 1.6);
  // loose objects: gravity is always screen-down
  for (const item of view.freezePhysics ? [] : view.loose) {
    if (item.rest) continue;
    item.vy += 1500 * dt;
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.angle += item.va * dt;
    if (item.x < ROOM.x + 30) { item.x = ROOM.x + 30; item.vx *= -0.55; }
    if (item.x > ROOM.x + ROOM.size - 30) { item.x = ROOM.x + ROOM.size - 30; item.vx *= -0.55; }
    if (item.y >= item.floorY) {
      item.y = item.floorY;
      if (Math.abs(item.vy) > 190) { item.vy *= -0.38; item.vx *= 0.7; item.va *= 0.5; }
      else {
        item.vy = 0; item.vx *= 0.8; item.va *= 0.6;
        if (Math.abs(item.vx) < 14) item.rest = true;
      }
    }
  }
  if (view.keyEntity && !view.freezePhysics && !state.flags.keyTaken) {
    const floorY = state.flags.keyStage === 1 ? ROOM.y + 196 : ROOM.y + ROOM.size - 52;
    if (view.keyEntity.y < floorY) {
      view.keyEntity.vy = (view.keyEntity.vy || 0) + 1500 * dt;
      view.keyEntity.y = Math.min(floorY, view.keyEntity.y + view.keyEntity.vy * dt);
    }
  }
  view.particles = view.particles.filter((p) => p.life > 0);
  for (const p of view.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 320 * dt;
    p.life -= dt * 1.15;
  }
  view.shakeX = now < view.shakeUntil ? Math.sin(now * 0.09) * 9 : 0;
  if (now > view.flashUntil) view.flash = null;
  if (view.clearEntryAt && now > view.clearEntryAt) {
    view.dialEntry = []; view.keypadEntry = ''; view.clearEntryAt = 0;
  }
  if (view.closePanelAt && now > view.closePanelAt) {
    view.panel = null; view.dialEntry = []; view.keypadEntry = ''; view.closePanelAt = 0;
  }
}

let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  update(now, dt);
  drawScene(ctx, state, view, meta);
  requestAnimationFrame(frame);
}

if (shotMode) stageShot(shotMode);
else {
  // R9 audit: ?seed=abc used to decode NaN into undefined theme and
  // crash on first render. A non-finite seed is just a random room.
  const seedParam = Number(params.get('seed'));
  startRun(params.has('seed') && Number.isFinite(seedParam) ? Math.trunc(seedParam) : randomSeed(), 1);
}
attachInput(canvas, app);
requestAnimationFrame(frame);
