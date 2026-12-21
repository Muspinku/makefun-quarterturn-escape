// main.js — boot, the game loop, and every action the player can take.
// Wires the pure puzzle logic (puzzles.js) to the drawn vault (render.js),
// the mouse/keyboard (input.js) and the permanent meta that outlives a run:
// escapes, tally scratches on the wall, best turns and best time.
import { createGameState, addItem, hasItem } from './state.js';
import {
  tryDialSequence, installCrank, rotateVault, takeCodePaper, takeBrassKey,
  tryKeypadCode, turnBrassKey, escapeVault, hintFor, hintUnlocked,
} from './puzzles.js';
import { ROOM, LOOSE_OBJECTS, clueSpotPoint, keySpotPoint, roomToScreen } from './room.js';
import { drawScene } from './render.js';
import { attachInput, pickAt } from './input.js';
import { ITEM_DEFS } from './inventory.js';
import { DIAL_SYMBOLS, SYMBOL_NAMES, randomSeed } from './seed.js';
import * as sfx from './audio.js';

const META_KEY = 'quarterturn-meta-v1';
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

function loadMeta() {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (raw) return { escapes: 0, scratches: 0, bestRotations: 0, bestTime: 0, ...JSON.parse(raw) };
  } catch { /* private mode: meta simply does not persist */ }
  return { escapes: 0, scratches: 0, bestRotations: 0, bestTime: 0 };
}

function saveMeta(meta) {
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* see above */ }
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let meta = shotMode
  ? { escapes: 2, scratches: 11, bestRotations: 2, bestTime: 94 }
  : loadMeta();
let state;
let view;

function freshLooseObjects(midAir = false) {
  return LOOSE_OBJECTS.map((def, i) => {
    const floorY = ROOM.y + ROOM.size - 16 - (i % 3) * 15;
    return {
      def,
      x: ROOM.x + 56 + i * 40 + (i % 4) * 9,
      y: midAir ? ROOM.y + 150 + ((i * 67) % 260) : floorY,
      vx: midAir ? ((i % 5) - 2) * 60 : 0,
      vy: midAir ? 120 + (i % 4) * 70 : 0,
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
    clearEntryAt: 0,
    closePanelAt: 0,
    time: 0,
    metaCounted: false,
  };
}

function startRun(seed, runNumber) {
  state = createGameState(seed, runNumber);
  addItem(state, 'brass-token'); // found in your pocket, stamped QUARTERTURN
  view = freshView();
  statusEl.textContent = state.message;
}

// Screenshot staging (?shot=1..4): real states of the real game, reached by
// the same flags the chain sets, so screenshots are honest renders.
function stageShot(shot) {
  startRun(88, 3); // clue high on the back wall, door upright
  const f = state.flags;
  if (shot === '1') {
    f.clueSeen = true;
    f.safeOpen = true;
    addItem(state, 'crank-handle');
    state.message = 'CLUNK. The safe opens: a crank handle, heavy as a promise.';
  } else if (shot === '2') {
    f.clueSeen = true; f.safeOpen = true; f.crankInstalled = true;
    f.drawerOpen = true; f.paperTaken = true; f.keyRevealed = true;
    addItem(state, 'crank-handle'); addItem(state, 'code-paper');
    state.orientation = 1; state.rotations = 1; state.oil = 19;
    view.angle = 1.22; view.angleFrom = view.angle; view.angleTo = Math.PI / 2;
    view.angleStart = performance.now() - 620;
    view.chestSlide = 1;
    view.loose = freshLooseObjects(true);
    view.freezePhysics = true; // hold the wow-moment mid-fall for the render
    view.keyEntity = { x: 566, y: 318, vy: -240 };
    view.lampSwing = 0.55;
    state.message = 'Gravity answers: the chest slides, the drawer springs, a brass key falls.';
  } else if (shot === '3') {
    f.clueSeen = true; f.safeOpen = true; f.crankInstalled = true;
    f.drawerOpen = true; f.paperTaken = true; f.keyRevealed = true; f.keyTaken = true;
    addItem(state, 'crank-handle'); addItem(state, 'code-paper'); addItem(state, 'brass-key');
    state.orientation = 1; state.rotations = 1; state.oil = 19;
    view.angle = Math.PI / 2; view.angleFrom = view.angle; view.angleTo = view.angle;
    view.chestSlide = 1;
    view.panel = 'keypad';
    view.keypadEntry = state.config.keypadCode.slice(0, 2);
    state.message = 'The paper\'s digits, then the brass key.';
  } else if (shot === '4') {
    f.clueSeen = true; f.safeOpen = true; f.crankInstalled = true;
    f.drawerOpen = true; f.paperTaken = true; f.keyRevealed = true; f.keyTaken = true;
    f.keypadOk = true; f.doorOpen = true;
    addItem(state, 'crank-handle'); addItem(state, 'code-paper'); addItem(state, 'brass-key');
    state.rotations = 2; state.oil = 18;
    view.chestSlide = 1;
    state.message = 'The round door rolls open. Daylight, sideways.';
  }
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
  const result = rotateVault(state, direction);
  if (!result.ok) { sfx.playError(); say(result.message); return; }
  sfx.playVaultTurn();
  view.angleFrom = view.angle;
  view.angleTo = state.orientation * Math.PI / 2;
  view.angleStart = performance.now();
  view.lampVelocity += direction * 2.6;
  for (const item of view.loose) {
    item.rest = false;
    item.vx += direction * (90 + Math.random() * 130);
    item.vy -= 140 + Math.random() * 160;
    item.va += direction * (2 + Math.random() * 4);
  }
  if (state.flags.keyRevealed && !state.flags.keyTaken && !view.keyEntity) {
    view.keyEntity = { x: keySpotPoint(state.config.keySpot).screenX, y: ROOM.y + 190, vy: 40 };
  }
  say(result.message);
}

function doEscape() {
  const result = escapeVault(state);
  if (!result.ok) { sfx.playError(); say(result.message); return; }
  sfx.playEscape();
  burst(ROOM.x + 430, ROOM.y + 280, '#ffe9a8', 70);
  if (!view.metaCounted) {
    view.metaCounted = true;
    meta.escapes += 1;
    meta.scratches += 5; // one tally group, kept forever
    const seconds = Math.floor(state.elapsedMs / 1000);
    if (!meta.bestRotations || state.rotations < meta.bestRotations) meta.bestRotations = state.rotations;
    if (!meta.bestTime || seconds < meta.bestTime) meta.bestTime = seconds;
    saveMeta(meta);
  }
  say(result.message);
}

function onAction(id) {
  sfx.ensureAudio();
  const f = state.flags;
  if (id === 'close-panel') { view.panel = null; sfx.playClick(); return; }
  if (id === 'rotate-left') return doRotate(-1);
  if (id === 'rotate-right') return doRotate(1);
  if (id === 'restart') { const { seed, run } = state; startRun(seed, run); say('The vault resets. Your scratches stay on the wall.'); sfx.playClick(); return; }
  if (id === 'next-run') { startRun(randomSeed(), state.run + 1); sfx.playClick(); return; }
  if (id === 'hint') {
    if (hintUnlocked(state)) { state.hintsUsed += 1; say(hintFor(state)); sfx.playChime(); }
    else { say('The room is still talking. Explore a little — hints come once it stalls.'); sfx.playClick(); }
    return;
  }
  if (id.startsWith('item:')) {
    const itemId = id.slice(5);
    say(itemId === 'code-paper' ? `Code paper: ${state.config.keypadCode}.` : ITEM_DEFS[itemId].blurb);
    sfx.playClick();
    return;
  }
  if (id.startsWith('dial:')) {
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
    if (result.ok) { sfx.playPickup(); burst(view.keyEntity.x, view.keyEntity.y, '#e9c46a', 30); }
    return;
  }
  if (id === 'clue') {
    const first = !f.clueSeen;
    f.clueSeen = true;
    const order = state.config.symbolOrder.map((s) => SYMBOL_NAMES[s]).join(' → ');
    say(`The star chart, in plain sight: ${order}.`);
    if (first) {
      sfx.playChime();
      const spot = clueSpotPoint(state.config.clueSpot);
      const screen = roomToScreen(spot.x, spot.y, view.angle);
      burst(screen.x, screen.y, '#ffe9a8', 30);
    } else sfx.playClick();
    return;
  }
  if (id === 'safe') {
    if (f.safeOpen) { say('The safe stands open. The crank was the treasure.'); sfx.playClick(); }
    else { view.panel = 'dial'; view.dialEntry = []; sfx.playClick(); }
    return;
  }
  if (id === 'crank') {
    if (f.crankInstalled) return doRotate(1);
    const result = installCrank(state);
    say(result.message);
    if (result.ok) { sfx.playClunk(); burst(606, 324, '#e9c46a', 34); } else sfx.playError();
    return;
  }
  if (id === 'drawer') {
    const result = takeCodePaper(state);
    say(result.message);
    if (result.ok) { sfx.playPickup(); burst(606, 560, '#f4ead5', 24); } else sfx.playError();
    return;
  }
  if (id === 'keypad') { view.panel = 'keypad'; view.keypadEntry = ''; sfx.playClick(); return; }
  if (id === 'door') {
    if (f.doorOpen) return doEscape();
    const result = turnBrassKey(state);
    say(result.message);
    if (result.ok) { sfx.playClunk(); burst(760, 390, '#ffe9a8', 46); }
    else {
      sfx.playError();
      if (f.keyTaken && !f.keypadOk) { view.panel = 'keypad'; view.keypadEntry = ''; }
    }
    return;
  }
  if (id === 'shelf') { say('Ledgers of other people\'s escapes. None of them mention the ceiling.'); sfx.playClick(); return; }
  if (id === 'porthole') { say('Stars, a moon, and no handle. The way out is the round door.'); sfx.playClick(); return; }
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
    if (key === 'Escape') { view.panel = null; return; }
    if (state.flags.escaped) { if (lower === 'n' || key === 'Enter') onAction('next-run'); return; }
    if (view.panel === 'dial' && ['1', '2', '3', '4'].includes(key)) {
      onAction(`dial:${DIAL_SYMBOLS[Number(key) - 1]}`); return;
    }
    if (view.panel === 'keypad') {
      if (/^[0-9]$/.test(key)) onAction(`key:${key}`);
      else if (key === 'Backspace') view.keypadEntry = view.keypadEntry.slice(0, -1);
      else if (key === 'Enter') onAction('key:⏎');
      return;
    }
    if (lower === 'q' || key === 'ArrowLeft') doRotate(-1);
    else if (lower === 'e' || key === 'ArrowRight') doRotate(1);
    else if (lower === 'h') onAction('hint');
    else if (lower === 'r') onAction('restart');
  },
};

function update(now, dt) {
  view.time = now;
  // vault rotation tween, 900ms ease-in-out: weight you can feel
  const turnT = Math.min(1, (now - view.angleStart) / 900);
  if (view.angle !== view.angleTo) {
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
    if (item.x < ROOM.x + 24) { item.x = ROOM.x + 24; item.vx *= -0.55; }
    if (item.x > ROOM.x + ROOM.size - 24) { item.x = ROOM.x + ROOM.size - 24; item.vx *= -0.55; }
    if (item.y >= item.floorY) {
      item.y = item.floorY;
      if (Math.abs(item.vy) > 190) { item.vy *= -0.38; item.vx *= 0.7; item.va *= 0.5; }
      else {
        item.vy = 0; item.vx *= 0.8; item.va *= 0.6;
        if (Math.abs(item.vx) < 14) item.rest = true;
      }
    }
  }
  if (view.keyEntity && !view.freezePhysics && state.flags.keyRevealed && !state.flags.keyTaken) {
    const floorY = ROOM.y + ROOM.size - 52;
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
else startRun(params.has('seed') ? Number(params.get('seed')) : randomSeed(), 1);
attachInput(canvas, app);
requestAnimationFrame(frame);

