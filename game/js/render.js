// render.js — every pixel of QUARTERTURN, drawn as vector art on one canvas:
// the rotating teal-and-brass vault, the upright HUD that never turns with
// it, the inventory bar, lock panels, loose objects raining sideways, dust,
// lamp swing and particles. Screenshot-first: dense, readable, no empty air.
import { ROOM, ROOM_CENTER, FURNITURE, clueSpotPoint, roomHotspots, roomToScreen } from './room.js';
import { INVENTORY_BAR, INVENTORY_SLOTS, inventorySlotRect, drawItemIcon, itemName, ITEM_DEFS } from './inventory.js';
import { drawDialPanel, drawKeypadPanel, drawScalePanel, drawDialSymbol, roundRect, DIAL_PANEL, KEYPAD_PANEL, SCALE_PANEL } from './locks.js';
import {
  locksOpened, objectiveFor, elapsedSeconds, formatClock, wrenLine,
  endingLine, storyLine, leapOilCost, sandCushioned, routeLabel,
  featsFor, FEAT_DEFS, pumpPips,
} from './state.js';
import { SYMBOL_NAMES, SEEDED_ROOM_COUNT } from './seed.js';
import { DEPTH_RAIL, depthButtons, depthFlags, legacyDef, sealLocked, forecastLineFromNow, depthFeatsFor, DEPTH_FEAT_DEFS, knockAvailable } from './depth.js';

export const UI_BUTTONS = {
  rotateLeft: { id: 'rotate-left', rect: { x: 918, y: 150, w: 158, h: 64 }, label: '◀ ROTATE' },
  rotateRight: { id: 'rotate-right', rect: { x: 1088, y: 150, w: 158, h: 64 }, label: 'ROTATE ▶' },
  knock: { id: 'knock', rect: { x: 918, y: 462, w: 326, h: 48 }, label: 'KNOCK — WREN ANSWERS' },
  hint: { id: 'hint', rect: { x: 918, y: 518, w: 158, h: 42 }, label: 'HINT' },
  restart: { id: 'restart', rect: { x: 1088, y: 518, w: 158, h: 42 }, label: 'RESET RUN' },
  nextRun: { id: 'next-run', rect: { x: 520, y: 470, w: 240, h: 58 }, label: 'NEXT RUN ▶' },
};

const INK = '#f4ead5';
const BRASS = '#c9973f';
const GOLD = '#e9c46a';
const TEAL_DARK = '#0b222a';
const TEAL = '#14424f';
const MIST = '#b8d4d8';

function panelBox(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10, 34, 42, 0.92)';
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2.4;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = GOLD;
  for (const [rx, ry] of [[x + 12, y + 12], [x + w - 12, y + 12], [x + 12, y + h - 12], [x + w - 12, y + h - 12]]) {
    ctx.beginPath(); ctx.arc(rx, ry, 3.4, 0, Math.PI * 2); ctx.fill();
  }
}

// Room-space text that stays upright and readable however the vault has
// turned: the furniture rotates, the words do not. Labels are queued in
// room space during the vault draw, then flushed in screen space clamped
// inside the room frame — so a label can never clip off an edge, hide
// behind loose objects, or render upside-down. Ever.
let labelQueue = null;
function uprightLabel(ctx, view, x, y, text, { size = 14, color = INK, pill = true, screen = false, minor = false } = {}) {
  if (labelQueue) {
    labelQueue.push({ x, y, text, size, color, pill, screen, minor });
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-view.angle);
  ctx.font = `bold ${size}px Georgia, serif`;
  ctx.textAlign = 'center';
  if (pill) {
    const w = ctx.measureText(text).width + 22;
    ctx.fillStyle = 'rgba(7,24,30,0.82)';
    ctx.strokeStyle = 'rgba(233,196,106,0.75)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, -w / 2, -size - 5, w, size + 13, 8);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 2);
  ctx.restore();
  ctx.textAlign = 'left';
}

function flushLabels(ctx, view, state) {
  const panelRect = view.panel === 'scale' ? SCALE_PANEL : view.panel === 'dial' ? DIAL_PANEL : view.panel === 'keypad' ? KEYPAD_PANEL : null;
  const queue = (labelQueue ?? []).filter((label) => {
    // Ending frame stays clean: secondary labels retire once the door is
    // open, so EXIT + Wren + ladder own the shot (R5 shot4 label stack).
    if (state && state.flags.doorOpen && label.minor) return false;
    return true;
  });
  labelQueue = null;
  // place every label first, clamped inside the room, then push apart
  // any that collide — no label may clip an edge or sit on another
  const placed = queue.map((label) => {
    const pos = label.screen ? { x: label.x, y: label.y } : roomToScreen(label.x, label.y, view.angle);
    ctx.font = `bold ${label.size}px Georgia, serif`;
    const w = ctx.measureText(label.text).width + 22;
    const h = label.size + 13;
    return {
      ...label, w, h,
      x: Math.min(ROOM.x + ROOM.size - w / 2 - 5, Math.max(ROOM.x + w / 2 + 5, pos.x)),
      y: Math.min(ROOM.y + ROOM.size - 8, Math.max(ROOM.y + label.size + 10, pos.y)),
    };
  });
  // A label that would sit under an open panel is dropped, never clipped
  // by the panel edge (R5 shot3 WREN/SCALE labels cut by the scale panel).
  const visible = panelRect
    ? placed.filter((l) => l.x + l.w / 2 < panelRect.x - 4 || l.x - l.w / 2 > panelRect.x + panelRect.w + 4
        || l.y + 6 < panelRect.y - 4 || l.y - l.size - 5 > panelRect.y + panelRect.h + 4)
    : [...placed];
  placed.length = 0; placed.push(...visible);
  for (let pass = 0; pass < 24; pass++) {
    let moved = false;
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const overlapX = (a.w + b.w) / 2 + 4 - Math.abs(a.x - b.x);
        const overlapY = (a.h + b.h) / 2 + 3 - Math.abs(a.y - b.y);
        if (overlapX > 0 && overlapY > 0) {
          const push = overlapY / 2 + 1;
          const dir = b.y >= a.y ? 1 : -1;
          a.y -= push * dir;
          b.y += push * dir;
          moved = true;
        }
      }
    }
    for (const label of placed) {
      label.y = Math.min(ROOM.y + ROOM.size - 8, Math.max(ROOM.y + label.size + 10, label.y));
    }
    if (!moved) break;
  }
  for (const label of placed) {
    ctx.font = `bold ${label.size}px Georgia, serif`;
    ctx.textAlign = 'center';
    if (label.pill) {
      ctx.fillStyle = 'rgba(7,24,30,0.88)';
      ctx.strokeStyle = 'rgba(233,196,106,0.85)';
      ctx.lineWidth = 1.6;
      roundRect(ctx, label.x - label.w / 2, label.y - label.size - 5, label.w, label.h, 8);
      ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = label.color;
    ctx.fillText(label.text, label.x, label.y + 2);
  }
  ctx.textAlign = 'left';
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      line = word;
      if (lines >= maxLines) return y + lines * lineHeight;
    } else line = trial;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
  return y + (lines + 1) * lineHeight;
}

function drawBackdrop(ctx, view) {
  const grad = ctx.createRadialGradient(640, 340, 120, 640, 360, 820);
  grad.addColorStop(0, '#1a4a56');
  grad.addColorStop(0.55, '#0e2e39');
  grad.addColorStop(1, '#06161c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = 'rgba(233, 196, 106, 0.10)';
  for (let x = 24; x < 1280; x += 48) {
    for (let y = 24; y < 720; y += 48) {
      ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // drifting dust motes, deterministic from time
  ctx.fillStyle = 'rgba(244, 234, 213, 0.35)';
  for (let i = 0; i < 42; i++) {
    const px = ((i * 173 + view.time * 0.008 * (1 + (i % 5))) % 1280);
    const py = 40 + ((i * 97 + Math.sin(view.time * 0.0004 + i) * 26 + 640) % 640);
    ctx.beginPath(); ctx.arc(px, py, 1.4 + (i % 3) * 0.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawTopHud(ctx, state) {
  panelBox(ctx, 16, 10, 1248, 54);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('QUARTERTURN', 34, 48);
  ctx.fillStyle = MIST;
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText('every turn dims Wren\'s lamp', 302, 47);
  ctx.textAlign = 'right';
  ctx.fillStyle = INK;
  ctx.font = 'bold 19px Georgia, serif';
  const locks = locksOpened(state);
  ctx.fillText(`RUN ${state.run} · SEED ${state.seed}   LOCKS ${locks}/5 ${'★'.repeat(locks)}${'·'.repeat(5 - locks)}   WREN'S LAMP ${'●'.repeat(state.wrenOil)}${'○'.repeat(Math.max(0, 8 - state.wrenOil))}   TURNS ${state.rotations}   ${formatClock(elapsedSeconds(state))}`, 1246, 46);
}


// Putaran 5 depth rail: twin seals + one tool, where the star chart
// stood once the dial is spent. Every button shows its price; chosen
// commitments burn gold, refused options stay visible as lost, and
// the forecast line re-prices the three route families live.
// R9: tools sit in a 2x2 grid with a drawn icon each (flame, boot,
// prism, net) and 16px labels — at thumbnail size the four priced
// choices read as distinct shapes and words, not texture. The
// forecast is priced from the current state, extra turns included.

// One bold glyph per tool, drawn at rail scale: shape + colour carry
// the choice when the label is too small to read.
function drawToolIcon(ctx, toolId, cx, cy, lost) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = lost ? 0.45 : 1;
  ctx.lineWidth = 2.2;
  if (toolId === 'ember-flask') {
    // flame over a flask neck
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.quadraticCurveTo(8, -4, 6, 3);
    ctx.quadraticCurveTo(4, 9, 0, 9);
    ctx.quadraticCurveTo(-4, 9, -6, 3);
    ctx.quadraticCurveTo(-8, -4, 0, -13);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.ellipse(0, 3, 2.6, 4.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffb27a';
    ctx.beginPath(); ctx.moveTo(-6, 12); ctx.lineTo(6, 12); ctx.stroke();
  } else if (toolId === 'iron-shod') {
    // boot: shin, foot, studded sole
    ctx.fillStyle = '#9fc6d8';
    ctx.beginPath();
    ctx.moveTo(-7, -12); ctx.lineTo(2, -12); ctx.lineTo(2, 2);
    ctx.lineTo(11, 6); ctx.lineTo(11, 10); ctx.lineTo(-7, 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e9c46a';
    for (const sx of [-5, 0, 5, 9]) { ctx.beginPath(); ctx.arc(sx, 12.5, 1.7, 0, Math.PI * 2); ctx.fill(); }
  } else if (toolId === 'glass-prism') {
    // prism triangle splitting one beam into two
    ctx.fillStyle = 'rgba(178,132,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, -12); ctx.lineTo(10, 9); ctx.lineTo(-10, 9);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f4ead5';
    ctx.beginPath(); ctx.moveTo(-13, -3); ctx.lineTo(-4, 1); ctx.stroke();
    ctx.strokeStyle = '#7ee0d2';
    ctx.beginPath(); ctx.moveTo(5, 3); ctx.lineTo(13, 0); ctx.stroke();
    ctx.strokeStyle = '#ffb27a';
    ctx.beginPath(); ctx.moveTo(6, 6); ctx.lineTo(13, 9); ctx.stroke();
  } else {
    // key net: diamond mesh in a hoop
    ctx.strokeStyle = '#8fe3a8';
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.4;
    for (const off of [-6, 0, 6]) {
      ctx.beginPath(); ctx.moveTo(off - 5, -8); ctx.lineTo(off + 5, 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(off + 5, -8); ctx.lineTo(off - 5, 8); ctx.stroke();
    }
    ctx.fillStyle = '#e9c46a';
    ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawDepthRail(ctx, state, meta) {
  const d = depthFlags(state);
  const legacy = legacyDef(state);
  ctx.fillStyle = 'rgba(7,24,30,0.88)';
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
  roundRect(ctx, DEPTH_RAIL.x, DEPTH_RAIL.y, DEPTH_RAIL.w, DEPTH_RAIL.h, 12); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText('SEALS · ONE OF 4', DEPTH_RAIL.x + 8, DEPTH_RAIL.y + 18);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffb27a';
  ctx.font = 'bold 12.5px Georgia, serif';
  ctx.fillText(legacy.name, DEPTH_RAIL.x + DEPTH_RAIL.w - 8, DEPTH_RAIL.y + 18);
  const sealSub = { iron: 'soft leap', glass: 'pump +2', bare: 'old prices' };
  const toolSub = { 'ember-flask': '+2 pips', 'iron-shod': 'free leap', 'glass-prism': 'flare +2', 'key-net': 'catch −1' };
  for (const btn of depthButtons()) {
    const isSeal = btn.kind === 'seal';
    const chosen = isSeal ? d.seal === btn.key : d.tool === btn.key;
    const locked = isSeal && sealLocked(state, btn.key) && !chosen;
    const lost = isSeal ? Boolean(d.seal && !chosen) : Boolean(d.tool && !chosen);
    const spent = !isSeal && chosen && d.toolUsed;
    ctx.fillStyle = chosen ? '#7a5210' : locked ? '#4a1f1f' : lost ? 'rgba(20,40,48,0.65)' : TEAL_DARK;
    ctx.strokeStyle = chosen ? '#ffe9a8' : locked ? '#e07a5f' : lost ? '#54707a' : BRASS;
    ctx.lineWidth = chosen ? 2.5 : 1.5;
    roundRect(ctx, btn.rect.x, btn.rect.y, btn.rect.w, btn.rect.h, 8); ctx.fill(); ctx.stroke();
    const sub = locked ? 'LOCKED'
      : spent ? (d.toolArmed ? 'ARMED' : 'SPENT')
      : chosen && !isSeal ? 'use it ▸'
      : isSeal ? sealSub[btn.key] : toolSub[btn.key];
    if (isSeal) {
      ctx.textAlign = 'center';
      ctx.fillStyle = chosen ? '#ffe9a8' : locked ? '#ffb4a2' : lost ? '#a8c2c9' : INK;
      ctx.font = 'bold 16px Georgia, serif';
      ctx.fillText(`${chosen ? '✓ ' : lost ? '✕ ' : ''}${btn.label}`, btn.rect.x + btn.rect.w / 2, btn.rect.y + 16);
      ctx.font = 'italic 12.5px Georgia, serif';
      ctx.fillStyle = chosen ? '#f4ead5' : MIST;
      ctx.fillText(sub, btn.rect.x + btn.rect.w / 2, btn.rect.y + 30);
    } else {
      drawToolIcon(ctx, btn.key, btn.rect.x + 19, btn.rect.y + btn.rect.h / 2, lost);
      ctx.textAlign = 'left';
      ctx.fillStyle = chosen ? '#ffe9a8' : lost ? '#a8c2c9' : INK;
      ctx.font = 'bold 16px Georgia, serif';
      ctx.fillText(`${chosen ? '✓ ' : lost ? '✕ ' : ''}${btn.label}`, btn.rect.x + 38, btn.rect.y + 16);
      ctx.font = 'italic 13px Georgia, serif';
      ctx.fillStyle = chosen ? '#f4ead5' : MIST;
      ctx.fillText(sub, btn.rect.x + 38, btn.rect.y + 30);
    }
  }
  ctx.textAlign = 'left';
  // Forecast gets its own big line (R5 micro-text lesson): numbers
  // first, readable at thumbnail size; lock order of this theme
  // under it. R9: priced from the state as it stands — extra turns
  // already dimmed her, and foreclosed routes stop advertising.
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 15px Georgia, serif';
  const line = state.flags.lensRead
    ? `CODE ${state.config.keypadCode} — keypad, then the door`
    : (d.seal || d.tool)
      ? forecastLineFromNow(state, 8)
      : 'seal + tool re-price every route';
  let fSize = 15;
  while (ctx.measureText(line).width > DEPTH_RAIL.w - 14 && fSize > 12) {
    fSize -= 0.5;
    ctx.font = `bold ${fSize}px Georgia, serif`;
  }
  ctx.fillText(line, DEPTH_RAIL.x + 8, DEPTH_RAIL.y + DEPTH_RAIL.h - 24);
  ctx.fillStyle = '#ffb27a';
  ctx.font = 'bold italic 13px Georgia, serif';
  ctx.fillText(state.config.theme.order === 'long'
    ? 'LONG ORDER: lens before scale · +1 turn/oil'
    : 'CLASSIC ORDER: scale wall before lens', DEPTH_RAIL.x + 8, DEPTH_RAIL.y + DEPTH_RAIL.h - 7);
}

function drawLeftPanel(ctx, state, meta) {
  panelBox(ctx, 16, 74, 298, 552);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('VAULT LOG', 36, 108);
  const f = state.flags;
  const rows = [
    ['1 · SYMBOL DIAL SAFE', f.safeOpen, f.safeOpen ? 'crank handle won' : 'chart order turns it'],
    ['2 · GRAVITY DRAWER', f.drawerOpen && f.tokenTaken, f.tokenTaken ? 'iron token + Wren\'s note' : 'turn to the drawer wall'],
    ['3 · COUNTERWEIGHT SCALE', f.scaleOpen, f.scaleOpen ? (f.oilRoute === 'pump' ? (f.sandDumped ? 'sand spent, lamp BLAZING' : 'oil pumped back to Wren') : 'oil KEPT — lens+winch charged') : f.sandDumped ? `sand dumped — pump +${pumpPips(state)} gross, net +1` : 'sand decision, then route the oil'],
    ['4 · LENS + KEYPAD', f.keypadOk, f.keypadOk ? 'bolt released' : f.lensCharged ? 'charged lens reads any wall' : 'lens reads the code'],
    ['5 · CEILING DOOR', f.doorOpen, f.doorOpen ? 'open — climb out' : f.winchCharged ? 'winch hauls it sideways' : 'brass key, upside-down'],
  ];
  rows.forEach(([title, done, note], i) => {
    const y = 116 + i * 36;
    ctx.fillStyle = done ? '#1d5c43' : TEAL_DARK;
    ctx.strokeStyle = done ? '#9fe8b8' : BRASS;
    ctx.lineWidth = 2;
    roundRect(ctx, 32, y, 266, 32, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = done ? '#9fe8b8' : GOLD;
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText(done ? '✓' : '○', 44, y + 24);
    ctx.fillStyle = INK;
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText(title, 74, y + 14);
    ctx.fillStyle = MIST;
    ctx.font = 'italic 13.5px Georgia, serif';
    ctx.fillText(note, 74, y + 28);
  });
  if (f.tokenTaken) drawDepthRail(ctx, state, meta);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 17px Georgia, serif';
  if (!f.tokenTaken) ctx.fillText('STAR CHART', 36, 330);
  if (f.clueSeen && !f.tokenTaken) {
    state.config.symbolOrder.forEach((symbol, i) => {
      const x = 52 + i * 62;
      ctx.fillStyle = TEAL_DARK;
      ctx.strokeStyle = BRASS; ctx.lineWidth = 2;
      roundRect(ctx, x - 24, 340, 50, 50, 9); ctx.fill(); ctx.stroke();
      drawDialSymbol(ctx, symbol, x + 1, 360, 32, GOLD);
      ctx.fillStyle = INK; ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText(SYMBOL_NAMES[symbol], x + 1, 386);
      ctx.textAlign = 'left';
      if (i < 3) { ctx.fillStyle = GOLD; ctx.font = 'bold 18px Georgia, serif'; ctx.fillText('›', x + 30, 368); }
    });
  } else if (!f.tokenTaken) {
    ctx.fillStyle = MIST;
    ctx.font = 'italic 15.5px Georgia, serif';
    wrapText(ctx, 'A framed chart hides in plain sight somewhere on these walls. Click it.', 36, 356, 258, 21, 3);
  }
  if (f.lensRead && !f.tokenTaken) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText(`lens-read code: ${state.config.keypadCode}`, 36, 420);
  }
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('OBJECTIVE', 36, 496);
  ctx.fillStyle = INK;
  ctx.font = 'bold 16.5px Georgia, serif';
  wrapText(ctx, objectiveFor(state).replace('Objective: ', ''), 36, 516, 260, 20, 3);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'italic 15px Georgia, serif';
  wrapText(ctx, state.message, 36, 580, 260, 18, 2);
  ctx.fillStyle = MIST;
  ctx.font = '14px Georgia, serif';
  ctx.fillText(meta.bestRotations
    ? `Best ${meta.bestRotations} turns · ${formatClock(meta.bestTime || 0)} · escapes ${meta.escapes} · scratches ${meta.scratches}`
    : `Escapes ${meta.escapes} · scratches ${meta.scratches} · no escape yet`, 36, 618);
}

function drawButton(ctx, btn, view, enabled, sub) {
  const hot = view.hoverId === btn.id && enabled;
  ctx.fillStyle = !enabled ? '#12262e' : hot ? '#8a5a1e' : '#5c421c';
  ctx.strokeStyle = enabled ? (hot ? '#ffe9a8' : GOLD) : '#3d5a63';
  ctx.lineWidth = hot ? 3.4 : 2.4;
  roundRect(ctx, btn.rect.x, btn.rect.y, btn.rect.w, btn.rect.h, 13);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = enabled ? INK : '#6d8a91';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(btn.label, btn.rect.x + btn.rect.w / 2, btn.rect.y + (sub ? 30 : btn.rect.h / 2 + 7));
  if (sub) {
    ctx.font = 'italic 13.5px Georgia, serif';
    ctx.fillStyle = enabled ? '#ffe9a8' : '#6d8a91';
    ctx.fillText(sub, btn.rect.x + btn.rect.w / 2, btn.rect.y + 50);
  }
  ctx.textAlign = 'left';
}

function drawRightPanel(ctx, state, view, meta) {
  panelBox(ctx, 898, 74, 366, 552);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('THE GREAT RING', 918, 108);
  ctx.fillStyle = MIST;
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText(state.flags.crankInstalled ? 'One turn = 90° of gravity = one pip of Wren\'s light.' : 'The ring socket is empty. Win the crank.', 918, 132);
  drawButton(ctx, UI_BUTTONS.rotateLeft, view, state.flags.crankInstalled, 'Q · dims Wren\'s lamp');
  drawButton(ctx, UI_BUTTONS.rotateRight, view, state.flags.crankInstalled, 'E · dims Wren\'s lamp');
  // compass: which wall is the floor now
  const cx = 982;
  const cy = 300;
  ctx.fillStyle = TEAL_DARK;
  ctx.strokeStyle = BRASS; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 62, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const names = ['FLOOR ↓', 'FLOOR ←', 'FLOOR ↑', 'FLOOR →'];
  const orient = ((state.orientation % 4) + 4) % 4;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(view.angle);
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(54, 0); ctx.lineTo(30, 10); ctx.lineTo(30, -10); ctx.closePath(); ctx.fill();
  ctx.restore();
  // DOOR marker rides the compass rim but its word stays upright
  const doorMarkX = cx - Math.cos(view.angle) * 34;
  const doorMarkY = cy - Math.sin(view.angle) * 34;
  ctx.fillStyle = INK; ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('DOOR', doorMarkX, doorMarkY + 5);
  ctx.fillStyle = INK; ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(names[orient], cx, cy + 88);
  ctx.textAlign = 'left';
  // Wren's lamp: the price of every turn, in pips
  ctx.fillStyle = GOLD; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText("WREN'S LAMP", 1088, 252);
  for (let i = 0; i < 8; i++) {
    const px = 1098 + i * 19;
    const lit = i < state.wrenOil;
    if (lit) {
      const glow = ctx.createRadialGradient(px, 276, 1, px, 276, 15);
      glow.addColorStop(0, 'rgba(255,233,168,0.85)');
      glow.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(px, 276, 15, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = lit ? (state.wrenOil <= 2 ? '#e88a8a' : '#ffe9a8') : '#33555f';
    ctx.beginPath(); ctx.arc(px, 276, 6.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = INK; ctx.font = '15px Georgia, serif';
  ctx.fillText(state.wrenOil > 0 ? `${state.wrenOil} pip${state.wrenOil === 1 ? '' : 's'} of her light left` : 'her lamp is dark', 1088, 306);
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'italic 14.5px Georgia, serif';
  wrapText(ctx, wrenLine(state), 1088, 330, 158, 19, 4);
  // the route: undecided until the scale, then the run's whole character
  ctx.fillStyle = GOLD; ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('THE ROUTE', 918, 412);
  ctx.fillStyle = state.flags.oilRoute === 'keep' ? '#ffb27a' : INK;
  ctx.font = 'bold 15.5px Georgia, serif';
  wrapText(ctx, routeLabel(state), 918, 432, 326, 18, 1);
  ctx.fillStyle = MIST; ctx.font = '14.5px Georgia, serif';
  const sandLine = state.flags.keyCaught
    ? 'Net caught the key mid-fall (−1). No leap, no second fall.'
    : state.flags.keyTaken
    ? (state.flags.leapt ? 'You leapt for the key. The oil remembers.' : 'Key in hand — no leap needed.')
    : state.flags.sandDumped
      ? `Sand spent: flicker paid, pump displaces +${pumpPips(state)} (net +1), leap bare −2.`
      : state.flags.keyStage === 1
        ? `Key on ledge: LEAP −${leapOilCost(state)} pip${leapOilCost(state) === 1 ? '' : 's'}${sandCushioned(state) ? ' (sand cushion)' : ' (bare iron)'} · or dump sand`
        : 'Sand: cushion the leap, or dump it (net +1 pump).';
  wrapText(ctx, sandLine, 918, 452, 326, 17, 1);
  // The answering knock: one wide button under Wren's lamp, its whole
  // price on its face. Gold while the window stands open at the
  // drawer, green once she has answered, grey once you turned away.
  {
    const d = depthFlags(state);
    const open = knockAvailable(state);
    const btn = UI_BUTTONS.knock;
    const hot = view.hoverId === 'knock' && open;
    ctx.fillStyle = d.knocked ? '#1d5c43' : open ? (hot ? '#8a5a1e' : '#6b4a14') : '#12262e';
    ctx.strokeStyle = d.knocked ? '#9fe8b8' : open ? '#ffe9a8' : '#3d5a63';
    ctx.lineWidth = open ? 3 : 2;
    roundRect(ctx, btn.rect.x, btn.rect.y, btn.rect.w, btn.rect.h, 12);
    ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = d.knocked ? '#c9f5d8' : open ? '#ffe9a8' : '#6d8a91';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(d.knocked ? '✓ SHE ANSWERED THE KNOCK' : open ? 'KNOCK — WREN ANSWERS +2' : 'KNOCK — AT THE DRAWER ONLY', btn.rect.x + btn.rect.w / 2, btn.rect.y + 21);
    ctx.font = 'italic 13px Georgia, serif';
    ctx.fillStyle = d.knocked ? '#eafff1' : open ? INK : '#6d8a91';
    ctx.fillText(d.knocked ? 'pump −2 · cushion scattered · shutter paid on the turn' : '+2 now · pump −2 · next turn dims double · cushion gone', btn.rect.x + btn.rect.w / 2, btn.rect.y + 39);
    ctx.textAlign = 'left';
  }
  drawButton(ctx, UI_BUTTONS.hint, view, true, null);
  drawButton(ctx, UI_BUTTONS.restart, view, true, null);
  // feats: earned names at reading size, not eight micro chips (R7).
  // The count carries the scope; the line carries what you actually did.
  const earnedNow = featsFor(state);
  const earnedEver = new Set([...(meta.feats || []), ...earnedNow]);
  const depthEver = new Set([...(meta.depthFeats || []), ...depthFeatsFor(state)]);
  ctx.fillStyle = GOLD; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText(`FEATS ${earnedEver.size}/${FEAT_DEFS.length} · DEPTH ${depthEver.size}/${DEPTH_FEAT_DEFS.length}`, 918, 586);
  ctx.fillStyle = MIST; ctx.font = 'italic 13px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${state.config.theme.order.toUpperCase()} ORDER`, 1246, 586);
  ctx.textAlign = 'left';
  const earnedChips = [
    ...FEAT_DEFS.filter((feat) => earnedEver.has(feat.id)).map((feat) => feat.chip),
    ...DEPTH_FEAT_DEFS.filter((feat) => depthEver.has(feat.id)).map((feat) => feat.chip),
  ];
  ctx.fillStyle = '#ffe9a8';
  const chipsLine = earnedChips.length ? earnedChips.join(' · ') : 'no feats yet — the vault is watching';
  let chipSize = 14.5;
  ctx.font = `bold ${chipSize}px Georgia, serif`;
  while (ctx.measureText(chipsLine).width > 326 && chipSize > 11) {
    chipSize -= 0.5;
    ctx.font = `bold ${chipSize}px Georgia, serif`;
  }
  ctx.fillText(chipsLine, 918, 606);
  ctx.fillStyle = GOLD; ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText(`${SEEDED_ROOM_COUNT.toLocaleString('en-US')} rooms · 12 × 24 × 8 × 4 × 2 × 3, every factor real`, 918, 624);
}

function drawInventoryBar(ctx, state, view) {
  panelBox(ctx, INVENTORY_BAR.x, INVENTORY_BAR.y, INVENTORY_BAR.w, INVENTORY_BAR.h);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('INVENTORY', 34, INVENTORY_BAR.y + 40);
  for (let i = 0; i < INVENTORY_SLOTS; i++) {
    const rect = inventorySlotRect(i);
    const itemId = state.items[i];
    const hot = view.hoverId === `item:${itemId}` && itemId;
    const selected = itemId && view.selectedItem === itemId;
    ctx.fillStyle = selected ? '#8a5a1e' : itemId ? (hot ? '#1d4a56' : TEAL) : 'rgba(11,34,42,0.65)';
    ctx.strokeStyle = selected ? '#ffe9a8' : itemId ? (hot ? '#ffe9a8' : GOLD) : '#33555f';
    ctx.lineWidth = hot || selected ? 3.4 : 2;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 11);
    ctx.fill(); ctx.stroke();
    if (itemId) {
      drawItemIcon(ctx, itemId, rect.x + 34, rect.y + 25, 42);
      ctx.fillStyle = INK;
      ctx.font = 'bold 17px Georgia, serif';
      ctx.fillText(itemName(itemId), rect.x + 64, rect.y + 23);
      ctx.fillStyle = MIST;
      ctx.font = 'italic 12.5px Georgia, serif';
      const label = selected ? 'SELECTED — click target' : ITEM_DEFS[itemId].use;
      ctx.fillStyle = selected ? '#ffe9a8' : MIST;
      ctx.fillText(label.slice(0, 27), rect.x + 64, rect.y + 41);
    } else {
      ctx.fillStyle = '#4d6d75';
      ctx.font = 'italic 15px Georgia, serif';
      ctx.fillText('— empty —', rect.x + 58, rect.y + 31);
    }
  }
  ctx.fillStyle = MIST;
  ctx.font = 'italic 14px Georgia, serif';
  ctx.textAlign = 'right';
  
  ctx.textAlign = 'left';
}

// ---- the vault itself, in room space (rotated as one body) ----

function drawRoomWalls(ctx, state, meta, view) {
  // the room's theme follows its seed factors: same vault, four skins —
  // teal panels, foundry hazard stripes, observatory stars, glasshouse
  // vines — so two seeds never look like the same room twice
  const theme = state.config.theme;
  const grad = ctx.createLinearGradient(0, 0, 0, 552);
  grad.addColorStop(0, theme.wallTop);
  grad.addColorStop(0.7, theme.wallMid);
  grad.addColorStop(1, theme.wallLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 552, 552);
  ctx.strokeStyle = 'rgba(6,18,22,0.55)';
  ctx.lineWidth = 2;
  for (let x = 69; x < 552; x += 69) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 552); ctx.stroke(); }
  for (let y = 69; y < 552; y += 69) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(552, y); ctx.stroke(); }
  if (theme.pattern === 'hazard') {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 486, 552, 28); ctx.clip();
    for (let x = -40; x < 600; x += 44) {
      ctx.fillStyle = (x / 44) % 2 === 0 ? 'rgba(233,196,106,0.55)' : 'rgba(20,16,12,0.65)';
      ctx.beginPath();
      ctx.moveTo(x, 514); ctx.lineTo(x + 22, 486); ctx.lineTo(x + 44, 486); ctx.lineTo(x + 22, 514);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  } else if (theme.pattern === 'stars') {
    for (let i = 0; i < 70; i++) {
      const sx = (i * 83) % 552;
      const sy = (i * 137) % 552;
      ctx.fillStyle = i % 6 === 0 ? 'rgba(255,233,168,0.9)' : 'rgba(217,236,242,0.55)';
      ctx.beginPath(); ctx.arc(sx, sy, i % 6 === 0 ? 2.6 : 1.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (theme.pattern === 'vines') {
    ctx.strokeStyle = 'rgba(127,176,105,0.75)';
    ctx.lineWidth = 3;
    for (let v = 0; v < 6; v++) {
      const vx = 46 + v * 92;
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.bezierCurveTo(vx + 26, 120, vx - 26, 240, vx + 8, 380);
      ctx.stroke();
      for (let leaf = 0; leaf < 5; leaf++) {
        ctx.fillStyle = leaf % 2 ? '#7fb069' : '#4d8a52';
        ctx.beginPath();
        ctx.ellipse(vx + ((leaf * 37) % 31) - 15, 50 + leaf * 72, 11, 6, leaf * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.fillStyle = 'rgba(233,196,106,0.5)';
  for (let x = 34; x < 552; x += 69) {
    for (let y = 34; y < 552; y += 69) { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill(); }
  }
  // ceiling beams + floor boards: orientation you can feel
  ctx.fillStyle = '#5c3d24';
  ctx.fillRect(0, 0, 552, 30);
  ctx.fillStyle = '#7a5230';
  for (let x = 8; x < 552; x += 64) ctx.fillRect(x, 0, 34, 30);
  ctx.fillStyle = '#6d4a2c';
  ctx.fillRect(0, 514, 552, 38);
  ctx.strokeStyle = '#4a3018'; ctx.lineWidth = 2;
  for (let x = 0; x < 552; x += 46) { ctx.beginPath(); ctx.moveTo(x, 514); ctx.lineTo(x + 18, 552); ctx.stroke(); }
  uprightLabel(ctx, view, 276, 540, '— THIS SIDE WAS DOWN, ONCE —', { size: 13, color: GOLD, minor: true });
  // pipes along the left wall
  ctx.strokeStyle = '#8a6a35'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(18, 40); ctx.lineTo(18, 512); ctx.stroke();
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(15, 40); ctx.lineTo(15, 512); ctx.stroke();
  for (const y of [110, 250, 390]) {
    ctx.fillStyle = '#7a5a24';
    ctx.fillRect(6, y, 26, 14);
  }
  // pressure gauge, clear of the porthole and the scale
  ctx.fillStyle = '#f4ead5'; ctx.strokeStyle = BRASS; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(62, 54, 25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#a63d40'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(62, 54); ctx.lineTo(62 + Math.cos(state.orientation * 1.7) * 17, 54 + Math.sin(state.orientation * 1.7) * 17); ctx.stroke();
  uprightLabel(ctx, view, 62, 96, 'GRAVITY', { size: 10, color: INK, minor: true });
  // tally scratches: every escape, kept forever
  ctx.strokeStyle = 'rgba(244,234,213,0.85)';
  ctx.lineWidth = 2.4;
  const scratches = Math.min(60, meta.scratches);
  for (let i = 0; i < scratches; i++) {
    const gx = 112 + Math.floor(i / 5) * 30;
    const gy = 208;
    const sx = gx + (i % 5) * 6;
    if (i % 5 === 4) { ctx.beginPath(); ctx.moveTo(gx - 2, gy + 16); ctx.lineTo(gx + 26, gy - 2); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(sx, gy); ctx.lineTo(sx, gy + 16); ctx.stroke(); }
  }
  if (scratches > 0) {
    uprightLabel(ctx, view, 150, 198, 'your scratches', { size: 11, color: 'rgba(244,234,213,0.9)', pill: false, minor: true });
  }
}

function drawShelfAndCrates(ctx, state, view) {
  const s = FURNITURE.shelf;
  const theme = state.config.theme;
  // shelf dressing slides toward the new floor after every turn: loose
  // things remember gravity even when they stay on the shelf
  const slideX = Math.sin(view.angle) * 9;
  const slideY = Math.cos(view.angle) * 4;
  ctx.fillStyle = '#5c3d24';
  ctx.fillRect(s.x, s.y + 40, s.w, 10);
  ctx.fillRect(s.x, s.y + 84, s.w, 10);
  const bookColors = ['#a63d40', '#2e7d7b', '#e9c46a', '#5ec8d8', '#c1666b', '#7fb069', '#8a5a3b', '#264653'];
  if (theme.shelf === 'jars') {
    for (let i = 0; i < 6; i++) { // foundry: oil jars and a spare gear
      const jx = s.x + 14 + i * 23 + slideX;
      ctx.fillStyle = ['#8a5a3b', '#c9973f', '#7a3b2e'][i % 3];
      roundRect(ctx, jx, s.y + 12 + slideY, 17, 28, 5); ctx.fill();
      ctx.fillStyle = '#3a2c14'; ctx.fillRect(jx + 3, s.y + 6 + slideY, 11, 7);
    }
    drawDialSymbol(ctx, 'gear', s.x + 128 + slideX, s.y + 66 + slideY, 44, '#c9973f');
    drawDialSymbol(ctx, 'gear', s.x + 84 + slideX, s.y + 70 + slideY, 30, '#8a6a35');
  } else if (theme.shelf === 'orbs') {
    for (let i = 0; i < 5; i++) { // observatory: glass orbs on stands
      const ox = s.x + 22 + i * 29 + slideX;
      const glow = ctx.createRadialGradient(ox, s.y + 22 + slideY, 2, ox, s.y + 22 + slideY, 17);
      glow.addColorStop(0, 'rgba(255,233,168,0.95)');
      glow.addColorStop(1, 'rgba(94,200,216,0.25)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(ox, s.y + 22 + slideY, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a2c14'; ctx.fillRect(ox - 8, s.y + 36 + slideY, 16, 5);
    }
    for (let i = 0; i < 4; i++) { // scrolls below
      ctx.fillStyle = '#efe3c2';
      roundRect(ctx, s.x + 12 + i * 34 + slideX, s.y + 58 + slideY, 28, 11, 5); ctx.fill();
      ctx.fillStyle = '#a63d40'; ctx.fillRect(s.x + 24 + i * 34 + slideX, s.y + 58 + slideY, 4, 11);
    }
  } else if (theme.shelf === 'plants') {
    for (let i = 0; i < 5; i++) { // glasshouse: potted plants, leaves up
      const px = s.x + 18 + i * 29 + slideX;
      ctx.fillStyle = '#a65a3b';
      ctx.beginPath();
      ctx.moveTo(px - 10, s.y + 40 + slideY); ctx.lineTo(px + 10, s.y + 40 + slideY);
      ctx.lineTo(px + 7, s.y + 24 + slideY); ctx.lineTo(px - 7, s.y + 24 + slideY);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#4d8a52'; ctx.lineWidth = 2.6;
      for (let leaf = -1; leaf <= 1; leaf++) {
        ctx.beginPath();
        ctx.moveTo(px, s.y + 24 + slideY);
        ctx.quadraticCurveTo(px + leaf * 13, s.y + 8 + slideY, px + leaf * 16, s.y - 2 + slideY);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = ['#7fb069', '#5ec8d8', '#e9c46a', '#c1666b'][i];
      roundRect(ctx, s.x + 16 + i * 32 + slideX, s.y + 56 + slideY, 15, 28, 5); ctx.fill();
    }
  } else {
    bookColors.forEach((color, i) => {
      ctx.fillStyle = color;
      const bh = 30 + ((i * 7) % 12);
      ctx.fillRect(s.x + 8 + i * 16 + slideX, s.y + 40 - bh + slideY, 12, bh);
    });
    for (let i = 0; i < 5; i++) { // ledgers, lower shelf
      ctx.fillStyle = bookColors[(i + 3) % bookColors.length];
      ctx.fillRect(s.x + 10 + i * 19 + slideX, s.y + 56 + slideY, 15, 28);
    }
    for (let i = 0; i < 3; i++) { // bottles beside the ledgers
      const bx = s.x + 112 + i * 14 + slideX;
      ctx.fillStyle = ['#7fb069', '#5ec8d8', '#e9c46a'][i];
      ctx.fillRect(bx, s.y + 60 + slideY, 10, 24);
      ctx.fillRect(bx + 3, s.y + 52 + slideY, 4, 9);
    }
  }
  const c = FURNITURE.crates;
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(c.x, c.y + 34, 58, 58);
  ctx.fillRect(c.x + 26, c.y, 52, 52);
  ctx.strokeStyle = '#4a3018'; ctx.lineWidth = 3;
  ctx.strokeRect(c.x, c.y + 34, 58, 58);
  ctx.strokeRect(c.x + 26, c.y, 52, 52);
  ctx.beginPath();
  ctx.moveTo(c.x, c.y + 34); ctx.lineTo(c.x + 58, c.y + 92);
  ctx.moveTo(c.x + 26, c.y); ctx.lineTo(c.x + 78, c.y + 52);
  ctx.stroke();
}

// Sand ballast tank: two chambers, one heap. Every turn pours the sand
// to the trailing side; heaped under the key ledge it cushions the leap
// (−1 pip), poured away the ledge is bare iron (−2). The tank is drawn
// where the player can watch it change, labelled with the current price.
function drawSandTank(ctx, state, view) {
  const t = FURNITURE.sandTank;
  ctx.fillStyle = 'rgba(11,34,42,0.85)';
  ctx.strokeStyle = BRASS; ctx.lineWidth = 2.8;
  roundRect(ctx, t.x, t.y, t.w, t.h, 9); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(201,151,63,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(t.x + t.w / 2, t.y + 6); ctx.lineTo(t.x + t.w / 2, t.y + t.h - 22); ctx.stroke();
  if (state.flags.sandDumped) {
    // empty tank, a few grains and an open valve: the sand is spent
    ctx.fillStyle = 'rgba(224,185,106,0.8)';
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.arc(t.x + 8 + ((i * 13) % (t.w - 16)), t.y + t.h - 26 - ((i * 7) % 8), 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#ffb27a'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(t.x + t.w / 2 - 9, t.y + 14); ctx.lineTo(t.x + t.w / 2 + 9, t.y + 30);
    ctx.moveTo(t.x + t.w / 2 + 9, t.y + 14); ctx.lineTo(t.x + t.w / 2 - 9, t.y + 30);
    ctx.stroke();
    uprightLabel(ctx, view, t.x + t.w / 2, t.y + t.h - 8,
      `FLICKER PAID · PUMP +${pumpPips(state)} NET +1`, { size: 10.5, color: '#ffb27a', minor: true });
    return;
  }
  // the heap: side follows the last turn's direction, over a sand level
  const heapCx = state.sandSide > 0 ? t.x + t.w * 0.74 : state.sandSide < 0 ? t.x + t.w * 0.26 : t.x + t.w / 2;
  ctx.fillStyle = 'rgba(224,185,106,0.55)';
  ctx.fillRect(t.x + 4, t.y + t.h - 34, t.w - 8, 12);
  ctx.fillStyle = '#e0b96a';
  ctx.beginPath();
  ctx.moveTo(heapCx - 17, t.y + t.h - 22);
  ctx.quadraticCurveTo(heapCx, t.y + 12, heapCx + 17, t.y + t.h - 22);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(138,90,27,0.8)';
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.arc(heapCx - 11 + ((i * 7) % 23), t.y + t.h - 28 - ((i * 5) % 14), 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  uprightLabel(ctx, view, t.x + t.w / 2, t.y + t.h - 8,
    state.flags.keyCaught ? 'SAND · KEY CAUGHT' : state.sandSide === 0 ? 'SAND · DUMP?' : sandCushioned(state) ? 'SAND · LEAP −1' : 'SAND · LEAP −2',
    { size: 10.5, color: sandCushioned(state) ? '#9fe8b8' : '#ffb27a' });
}

function drawPorthole(ctx, state, view) {
  const p = FURNITURE.porthole;
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  const R = 66;
  ctx.fillStyle = '#0a1e33';
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 34; i++) {
    const sx = cx - 58 + ((i * 37) % 116);
    const sy = cy - 58 + ((i * 53) % 116);
    if (Math.hypot(sx - cx, sy - cy) < R - 5) {
      ctx.fillStyle = i % 5 === 0 ? GOLD : '#d9ecf2';
      ctx.beginPath(); ctx.arc(sx, sy, i % 5 === 0 ? 2.6 : 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Wren, outside in the flooded shaft, BIG: face, hair, scarf and the
  // lamp your turns are spending. Her glow is the oil gauge that matters,
  // and her expression is the price tag — worried as the pips fall.
  const oil = state.wrenOil;
  const lampX = cx + 38;
  const lampY = cy + 22;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
  // Wren is OUTSIDE the vault: her gravity never turns. Counter-rotate
  // her whole figure so her face, scarf and lamp flame stay upright and
  // readable on every wall — the price tag never hangs upside-down.
  ctx.translate(cx, cy);
  ctx.rotate(-view.angle);
  ctx.translate(-cx, -cy);
  if (oil > 0) {
    const glow = ctx.createRadialGradient(lampX, lampY, 2, lampX, lampY, 34 + oil * 11);
    glow.addColorStop(0, `rgba(255,233,168,${0.4 + oil * 0.07})`);
    glow.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  }
  // shoulders and coat
  ctx.fillStyle = '#0d2b3a';
  ctx.beginPath();
  ctx.moveTo(cx - 56, cy + R); ctx.quadraticCurveTo(cx - 50, cy + 22, cx - 20, cy + 14);
  ctx.quadraticCurveTo(cx + 14, cy + 20, cx + 20, cy + R); ctx.closePath(); ctx.fill();
  // scarf, the one warm colour on her
  ctx.fillStyle = '#a63d40';
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy + 12); ctx.quadraticCurveTo(cx - 12, cy + 26, cx + 8, cy + 14);
  ctx.lineTo(cx + 4, cy + 30); ctx.quadraticCurveTo(cx - 14, cy + 38, cx - 34, cy + 26);
  ctx.closePath(); ctx.fill();
  // face, lit from her own lamp side
  const faceGrad = ctx.createRadialGradient(cx - 4, cy - 16, 4, cx - 14, cy - 12, 34);
  faceGrad.addColorStop(0, oil > 0 ? '#f2d5b8' : '#8fa3ab');
  faceGrad.addColorStop(1, oil > 0 ? '#c99b78' : '#5d7078');
  ctx.fillStyle = faceGrad;
  ctx.beginPath(); ctx.arc(cx - 14, cy - 12, 24, 0, Math.PI * 2); ctx.fill();
  // hair: a dark bob with a fringe, unmistakably a person, not a blob
  ctx.fillStyle = '#2b1c14';
  ctx.beginPath();
  ctx.arc(cx - 14, cy - 16, 25, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(cx + 8, cy - 34, cx - 14, cy - 30);
  ctx.quadraticCurveTo(cx - 34, cy - 32, cx - 39, cy - 14);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(cx - 39, cy - 18, 7, 30);
  ctx.fillRect(cx + 4, cy - 18, 7, 26);
  // eyes and brows: calm while her lamp is bright, worried as it dims
  ctx.fillStyle = '#1c1410';
  ctx.beginPath(); ctx.arc(cx - 22, cy - 10, 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx - 6, cy - 10, 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1c1410'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  const worry = oil <= 3 ? 4 : oil <= 5 ? 2 : 0;
  ctx.beginPath(); ctx.moveTo(cx - 27, cy - 19 + worry); ctx.lineTo(cx - 17, cy - 17 - worry * 0.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 1, cy - 19 + worry); ctx.lineTo(cx - 11, cy - 17 - worry * 0.4); ctx.stroke();
  // mouth: small, set, braver than she feels
  ctx.beginPath();
  if (oil >= 6) ctx.arc(cx - 14, cy + 1, 6, Math.PI * 0.15, Math.PI * 0.85);
  else if (oil >= 4) { ctx.moveTo(cx - 19, cy + 5); ctx.lineTo(cx - 9, cy + 5); }
  else ctx.arc(cx - 14, cy + 6, 3.4, 0, Math.PI * 2); // a held-breath O
  ctx.stroke();
  // one tear she would deny, once her light runs low
  if (oil <= 5 && oil > 0) {
    ctx.fillStyle = 'rgba(174,216,230,0.95)';
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy - 4);
    ctx.quadraticCurveTo(cx - 20, cy + 4, cx - 23, cy + 9);
    ctx.quadraticCurveTo(cx - 27, cy + 4, cx - 24, cy - 4);
    ctx.fill();
  }
  // both hands pressed to the glass: she is holding the vault, and you
  for (const hx of [cx - 52, cx + 24]) {
    ctx.fillStyle = oil > 0 ? 'rgba(242,213,184,0.92)' : 'rgba(143,163,171,0.9)';
    ctx.beginPath(); ctx.ellipse(hx, cy + 40, 10, 13, hx < cx ? 0.4 : -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(28,20,16,0.55)'; ctx.lineWidth = 1.8;
    for (let finger = -1; finger <= 1; finger++) {
      ctx.beginPath();
      ctx.moveTo(hx + finger * 6, cy + 32);
      ctx.lineTo(hx + finger * 7, cy + 22);
      ctx.stroke();
    }
  }
  // her arm out to the lamp
  ctx.strokeStyle = '#0d2b3a'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(cx + 4, cy + 34); ctx.lineTo(lampX - 6, lampY + 4); ctx.stroke();
  ctx.fillStyle = oil > 0 ? '#f2d5b8' : '#8fa3ab';
  ctx.beginPath(); ctx.arc(lampX - 8, lampY + 2, 6, 0, Math.PI * 2); ctx.fill();
  // the lamp itself, flame sized by pips
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 3.8;
  ctx.strokeRect(lampX - 15, lampY - 19, 30, 40);
  ctx.beginPath(); ctx.moveTo(lampX - 15, lampY - 19); ctx.quadraticCurveTo(lampX, lampY - 34, lampX + 15, lampY - 19); ctx.stroke();
  ctx.fillStyle = '#7a5a24';
  ctx.fillRect(lampX - 15, lampY + 21, 30, 5);
  ctx.fillStyle = oil > 0 ? '#ffe9a8' : '#33555f';
  ctx.beginPath(); ctx.arc(lampX, lampY + 3, oil > 0 ? 8 + oil * 1.1 : 4.2, 0, Math.PI * 2); ctx.fill();
  if (oil > 0) { // flame teardrop, always pointing at her sky — BIG,
    // because this flame is the score the whole vault is spending
    ctx.fillStyle = 'rgba(255,190,110,0.95)';
    ctx.beginPath();
    ctx.moveTo(lampX, lampY - 12 - oil * 1.4);
    ctx.quadraticCurveTo(lampX + 9, lampY + 3, lampX, lampY + 10);
    ctx.quadraticCurveTo(lampX - 9, lampY + 3, lampX, lampY - 12 - oil * 1.4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,246,214,0.95)';
    ctx.beginPath();
    ctx.moveTo(lampX, lampY - 6 - oil);
    ctx.quadraticCurveTo(lampX + 4.5, lampY + 4, lampX, lampY + 9);
    ctx.quadraticCurveTo(lampX - 4.5, lampY + 4, lampX, lampY - 6 - oil);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = BRASS; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(cx, cy, R + 3, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = GOLD;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 + view.time * 0.00002;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (R + 3), cy + Math.sin(a) * (R + 3), 4, 0, Math.PI * 2); ctx.fill();
  }
  // her name tag hangs in SCREEN space under the porthole, wherever
  // gravity has carried it — it can never land across her face again
  const wrenScreen = roomToScreen(cx, cy, view.angle);
  uprightLabel(ctx, view, wrenScreen.x, wrenScreen.y + R + 26,
    oil > 0
      ? (state.flags.keyStage === 1 && !state.flags.keyTaken ? `WREN · ${oil} PIPS` : `WREN · ${oil} PIPS — HOLD ON`)
      : 'WREN · DARK — KNOCKING', {
      size: 13, color: oil > 0 ? '#ffe9a8' : '#e8a0a0', screen: true,
    });
}

function drawClueChart(ctx, state, view) {
  const spot = clueSpotPoint(state.config.clueSpot);
  const w = 92;
  const h = 66;
  const x = spot.x - w / 2;
  const y = spot.y - h / 2;
  const glow = !state.flags.clueSeen && Math.sin(view.time * 0.004) > 0.25;
  if (glow || state.flags.clueSeen) {
    ctx.fillStyle = state.flags.clueSeen ? 'rgba(233,196,106,0.20)' : 'rgba(233,196,106,0.13)';
    roundRect(ctx, x - 7, y - 7, w + 14, h + 14, 12); ctx.fill();
  }
  ctx.fillStyle = '#102e3a';
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4;
  roundRect(ctx, x, y, w, h, 7); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#7a5a24'; ctx.lineWidth = 1.6;
  roundRect(ctx, x + 5, y + 5, w - 10, h - 10, 5); ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 9px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE STARS REMEMBER', spot.x, y + 17);
  // one calm row of four symbols, nothing else competing for the eye
  state.config.symbolOrder.forEach((symbol, i) => {
    drawDialSymbol(ctx, symbol, x + 15 + i * 21, y + 38, 20, '#ffe9a8');
  });
  ctx.fillStyle = MIST;
  ctx.font = 'italic 10px Georgia, serif';
  ctx.fillText(state.flags.lensRead ? `lens code ${state.config.keypadCode}` : 'hidden in plain sight', spot.x, y + 59);
  ctx.textAlign = 'left';
}

function drawSafe(ctx, state, view) {
  const s = FURNITURE.safe;
  ctx.fillStyle = '#23343d';
  ctx.strokeStyle = BRASS; ctx.lineWidth = 3.4;
  roundRect(ctx, s.x, s.y, s.w, s.h, 12); ctx.fill(); ctx.stroke();
  if (state.flags.safeOpen) {
    ctx.fillStyle = '#07181e';
    roundRect(ctx, s.x + 14, s.y + 14, s.w - 28, s.h - 28, 9); ctx.fill();
    uprightLabel(ctx, view, s.x + 56, s.y + 40, 'SAFE · OPEN', { size: 14, color: GOLD });
    uprightLabel(ctx, view, s.x + 56, s.y + 112, 'the crank was here', { size: 12, color: MIST, minor: true });
    ctx.fillStyle = '#31454f';
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
    roundRect(ctx, s.x + s.w - 18, s.y + 8, 26, s.h - 16, 8); ctx.fill(); ctx.stroke();
  } else {
    const cx = s.x + s.w / 2;
    const cy = s.y + 62;
    ctx.fillStyle = '#0b222a';
    ctx.beginPath(); ctx.arc(cx, cy, 40, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 33, cy + Math.sin(a) * 33);
      ctx.lineTo(cx + Math.cos(a) * 39, cy + Math.sin(a) * 39);
      ctx.stroke();
    }
    drawDialSymbol(ctx, 'gear', cx, cy, 34, GOLD);
    uprightLabel(ctx, view, cx, s.y + s.h - 18, 'SAFE · DIAL LOCK', { size: 13 });
  }
}

function drawDeskDrawerChest(ctx, state, view) {
  const d = FURNITURE.desk;
  const rug = FURNITURE.rug;
  ctx.fillStyle = state.config.theme.rug;
  roundRect(ctx, rug.x, rug.y, rug.w, rug.h, 8); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
  roundRect(ctx, rug.x + 7, rug.y + 5, rug.w - 14, rug.h - 10, 6); ctx.stroke();
  // chest slides toward the new floor once gravity has spoken
  const gx = Math.sin(view.angle);
  const gy = Math.cos(view.angle);
  const slide = view.chestSlide * 64;
  const ch = FURNITURE.chest;
  const chx = ch.x + gx * slide;
  const chy = ch.y + gy * slide;
  ctx.fillStyle = '#6d4a2c';
  ctx.strokeStyle = BRASS; ctx.lineWidth = 3;
  roundRect(ctx, chx, chy, ch.w, ch.h, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8a5a3b';
  ctx.fillRect(chx, chy, ch.w, 15);
  ctx.fillStyle = GOLD;
  ctx.fillRect(chx + ch.w / 2 - 9, chy + 13, 18, 20);
  uprightLabel(ctx, view, chx + ch.w / 2, chy + 50, 'HEAVY', { size: 11, pill: false, minor: true });
  // desk + gravity drawer
  ctx.fillStyle = '#5c3d24';
  ctx.fillRect(d.x, d.y, d.w, 16);
  ctx.fillRect(d.x + 8, d.y + 16, 14, d.h - 16);
  ctx.fillRect(d.x + d.w - 22, d.y + 16, 14, d.h - 16);
  const dr = FURNITURE.drawer;
  const pull = state.flags.drawerOpen ? 26 : 0;
  ctx.fillStyle = state.flags.drawerOpen ? '#8a5a3b' : '#6d4a2c';
  ctx.strokeStyle = state.flags.drawerOpen ? '#9fe8b8' : BRASS;
  ctx.lineWidth = 2.8;
  roundRect(ctx, dr.x, dr.y + pull * 0.35, dr.w, dr.h, 8); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(dr.x + dr.w / 2, dr.y + pull * 0.35 + 26, 10, 0, Math.PI); ctx.stroke();
  uprightLabel(ctx, view, dr.x + dr.w / 2, dr.y + pull * 0.35 + 44,
    state.flags.drawerOpen ? 'DRAWER · OPEN' : 'DRAWER', { size: 12 });
  if (state.flags.drawerOpen && !state.flags.tokenTaken) {
    drawItemIcon(ctx, 'iron-token', dr.x + 28, dr.y + 20, 36);
    drawItemIcon(ctx, 'wren-note', dr.x + dr.w - 28, dr.y + 20, 36);
  }
  ctx.textAlign = 'left';
  // desk dressing: lamp, ledger, mug
  ctx.fillStyle = '#2e7d7b';
  ctx.fillRect(d.x + 22, d.y - 12, 44, 12);
  ctx.fillStyle = '#a63d40';
  ctx.fillRect(d.x + 28, d.y - 22, 36, 10);
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(d.x + d.w - 48, d.y - 24, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#264653'; ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('W', d.x + d.w - 48, d.y - 20);
  ctx.textAlign = 'left';
}

function drawCrankRing(ctx, state, view) {
  const r = FURNITURE.crankRing;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  ctx.strokeStyle = '#7a5a24'; ctx.lineWidth = 15;
  ctx.beginPath(); ctx.arc(cx, cy, 52, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, 52, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 - view.angle;
    ctx.fillStyle = BRASS;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 63, cy + Math.sin(a) * 63);
    ctx.rotate(a);
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
  }
  ctx.fillStyle = TEAL_DARK;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (state.flags.crankInstalled) {
    const a = view.crankSpin;
    ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.stroke();
    ctx.fillStyle = '#8a5a3b';
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke();
  } else {
    ctx.fillStyle = '#07181e';
    ctx.fillRect(cx - 13, cy - 13, 26, 26);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
    ctx.strokeRect(cx - 13, cy - 13, 26, 26);
  }
  ctx.textAlign = 'left';
}

function drawDoorAndKeypad(ctx, state, view) {
  const d = FURNITURE.door;
  const cx = d.x + 82;
  const cy = d.y + 118;
  const R = 74; // whole wheel in frame on every wall, cover included
  if (state.flags.doorOpen) {
    const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 210);
    glow.addColorStop(0, 'rgba(255,244,200,0.98)');
    glow.addColorStop(0.5, 'rgba(255,217,138,0.6)');
    glow.addColorStop(1, 'rgba(255,217,138,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, 210, 0, Math.PI * 2); ctx.fill();
  }
  // the doorway itself, counter-rotated like Wren: daylight and the
  // ladder out are always upright, so an open door reads as a door —
  // sky, rungs, and the swung wheel-door hinged open beside it
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-view.angle);
  if (state.flags.doorOpen) {
    const sky = ctx.createLinearGradient(0, -R, 0, R);
    sky.addColorStop(0, '#7ec8e8');
    sky.addColorStop(0.55, '#fff3cf');
    sky.addColorStop(1, '#ffd98a');
    ctx.fillStyle = sky;
    ctx.beginPath(); ctx.arc(14, 0, R - 8, 0, Math.PI * 2); ctx.fill();
    // sun disc high in the doorway, so the sky reads as sky at a glance
    const sun = ctx.createRadialGradient(44, -44, 2, 44, -44, 30);
    sun.addColorStop(0, 'rgba(255,252,230,1)');
    sun.addColorStop(0.45, 'rgba(255,236,170,0.95)');
    sun.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = sun;
    ctx.beginPath(); ctx.arc(44, -44, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const [cloudX, cloudY, cloudR] of [[-6, -38, 15], [30, -28, 11], [8, -48, 10]]) {
      ctx.beginPath(); ctx.arc(cloudX + 14, cloudY, cloudR, 0, Math.PI * 2); ctx.fill();
    }
    // two birds, tiny dark chevrons — outside is alive and waiting
    ctx.strokeStyle = 'rgba(30,60,80,0.85)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (const [bx, by, bs] of [[-24, -52, 7], [-6, -60, 5.5]]) {
      ctx.beginPath();
      ctx.moveTo(bx - bs, by); ctx.quadraticCurveTo(bx - bs / 2, by - bs * 0.7, bx, by);
      ctx.quadraticCurveTo(bx + bs / 2, by - bs * 0.7, bx + bs, by);
      ctx.stroke();
    }
    // ladder rungs climbing out into the light
    ctx.strokeStyle = '#5c3d24'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-2, R - 6); ctx.lineTo(-2, -R + 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(34, R - 6); ctx.lineTo(34, -R + 16); ctx.stroke();
    ctx.lineWidth = 5;
    for (let rung = 0; rung < 6; rung++) {
      const ry = R - 18 - rung * 22;
      ctx.beginPath(); ctx.moveTo(-2, ry); ctx.lineTo(34, ry); ctx.stroke();
    }
    // the swung-open wheel door, hinged at the left, spokes and all
    ctx.save();
    ctx.translate(-R - 4, 10);
    ctx.scale(0.46, 0.92);
    ctx.fillStyle = '#1d4a56';
    ctx.beginPath(); ctx.arc(0, 0, R - 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = 'rgba(201,151,63,0.8)'; ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
      ctx.lineTo(Math.cos(a) * (R - 12), Math.sin(a) * (R - 12));
      ctx.stroke();
    }
    ctx.fillStyle = BRASS;
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#7a5a24';
    ctx.fillRect(-R + 2, -34, 12, 20);
    ctx.fillRect(-R + 2, 16, 12, 20);
  }
  ctx.restore();
  ctx.strokeStyle = '#7a5a24'; ctx.lineWidth = 15;
  ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, Math.PI * 2); ctx.stroke();
  if (!state.flags.doorOpen) {
    ctx.fillStyle = '#1d4a56';
    ctx.beginPath(); ctx.arc(cx, cy, R - 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(201,151,63,0.65)'; ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 22, cy + Math.sin(a) * 22);
      ctx.lineTo(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8));
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(cx, cy, 44, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = BRASS;
    ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#07181e';
    ctx.beginPath(); ctx.arc(cx, cy - 4, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 3.4, cy - 2, 6.8, 15);
  }
  uprightLabel(ctx, view, cx, cy + R + 24,
    state.flags.doorOpen ? 'EXIT · OPEN — CLIMB' : state.flags.winchCharged ? 'DOOR · WINCH CHARGED' : 'CEILING DOOR · EXIT',
    { size: 15, color: state.flags.doorOpen ? '#ffe9a8' : INK });
  // keypad beside the door
  const k = FURNITURE.keypad;
  ctx.fillStyle = TEAL_DARK;
  ctx.strokeStyle = state.flags.keypadOk ? '#9fe8b8' : GOLD;
  ctx.lineWidth = 2.8;
  roundRect(ctx, k.x, k.y, k.w, k.h, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = state.flags.keypadOk ? '#2e7d5b' : '#07181e';
  ctx.fillRect(k.x + 6, k.y + 7, k.w - 12, 15);
  ctx.fillStyle = INK; ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(state.flags.keypadOk ? 'OK' : '····', k.x + k.w / 2, k.y + 19);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.fillStyle = '#1d4a56';
      ctx.strokeStyle = BRASS; ctx.lineWidth = 1.4;
      roundRect(ctx, k.x + 5 + c * 10, k.y + 28 + r * 15, 8, 11, 2.4); ctx.fill(); ctx.stroke();
    }
  }
  uprightLabel(ctx, view, k.x + k.w / 2, k.y - 12, 'KEYPAD', { size: 10, color: GOLD, minor: true });
}

function drawLooseObject(ctx, item) {
  const { def } = item;
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.angle);
  ctx.scale(1.3, 1.3);
  ctx.fillStyle = def.color;
  ctx.strokeStyle = 'rgba(6,22,28,0.6)';
  ctx.lineWidth = 1.8;
  if (def.kind === 'book' || def.kind === 'box' || def.kind === 'scroll') {
    roundRect(ctx, -def.w / 2, -def.h / 2, def.w, def.h, 3); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(244,234,213,0.75)';
    ctx.beginPath(); ctx.moveTo(-def.w / 2 + 4, 0); ctx.lineTo(def.w / 2 - 4, 0); ctx.stroke();
  } else if (def.kind === 'bottle' || def.kind === 'candle') {
    roundRect(ctx, -def.w / 2, -def.h / 2 + 6, def.w, def.h - 6, 4); ctx.fill(); ctx.stroke();
    ctx.fillRect(-3, -def.h / 2, 6, 8);
  } else if (def.kind === 'gear') {
    drawDialSymbol(ctx, 'gear', 0, 0, def.w + 8, def.color);
  } else if (def.kind === 'gem') {
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(10, 0); ctx.lineTo(0, 11); ctx.lineTo(-10, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (def.kind === 'wrench') {
    ctx.fillRect(-def.w / 2, -3.4, def.w, 6.8);
    ctx.beginPath(); ctx.arc(def.w / 2 - 2, 0, 7, 0, Math.PI * 2); ctx.fill();
  } else if (def.kind === 'cup') {
    ctx.beginPath();
    ctx.moveTo(-10, -8); ctx.lineTo(10, -8); ctx.lineTo(7, 8); ctx.lineTo(-7, 8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(0, 0, def.w / 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}


// The counterweight scale on its ceiling beam, with the lens cage beside
// it. Upright it hangs; upside-down it stands on the floor and can weigh.
function drawScale(ctx, state, view) {
  const s = FURNITURE.scale;
  const cx = s.x + s.w / 2;
  const beamY = s.y + 28;
  const tip = state.flags.scaleOpen ? 0 : Math.sin(view.time * 0.0016) * 0.045;
  ctx.strokeStyle = '#7a5a24'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, s.y - 4); ctx.lineTo(cx, beamY); ctx.stroke();
  ctx.fillStyle = BRASS;
  ctx.beginPath(); ctx.arc(cx, beamY, 10, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(cx, beamY);
  ctx.rotate(tip);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-62, 0); ctx.lineTo(62, 0); ctx.stroke();
  for (const side of [-1, 1]) {
    const px = side * 52;
    ctx.strokeStyle = MIST; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(px, 0); ctx.lineTo(px - 20, 32);
    ctx.moveTo(px, 0); ctx.lineTo(px + 20, 32);
    ctx.stroke();
    ctx.fillStyle = '#7a5a24';
    ctx.beginPath(); ctx.arc(px, 32, 23, 0.15 * Math.PI, 0.85 * Math.PI); ctx.fill();
  }
  if (state.flags.tokenTaken && !state.flags.scaleOpen) {
    drawItemIcon(ctx, 'iron-token', -52, 24, 32);
  }
  ctx.fillStyle = '#264653'; ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
  roundRect(ctx, 34, 6, 36, 26, 6); ctx.fill(); ctx.stroke();
  ctx.restore();
  // queued upright like every room label: never rotated, never covered
  uprightLabel(ctx, view, cx + 52, beamY + 20, `OIL ${pumpPips(state)}→WREN`, { size: 10, color: '#ffe9a8', minor: true });
  // lens cage under the beam: the prize, visible from the first frame
  const cageX = cx;
  const cageY = s.y + 80;
  ctx.strokeStyle = BRASS; ctx.lineWidth = 2.6;
  roundRect(ctx, cageX - 24, cageY - 20, 48, 40, 8); ctx.stroke();
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.moveTo(cageX + i * 14, cageY - 20); ctx.lineTo(cageX + i * 14, cageY + 20); ctx.stroke();
  }
  if (!state.flags.lensTaken) drawItemIcon(ctx, 'brass-lens', cageX, cageY, 34);
  uprightLabel(ctx, view, cx, s.y - 6,
    state.flags.scaleOpen
      ? (state.flags.oilRoute === 'pump' ? 'SCALE · PUMPED TO WREN' : 'SCALE · OIL KEPT')
      : 'SCALE · ROUTE THE OIL',
    { size: 12, color: state.flags.oilRoute === 'keep' ? '#ffb27a' : INK });
}

function drawVault(ctx, state, view, meta) {
  // frame + orientation ticks
  ctx.fillStyle = '#081c24';
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  roundRect(ctx, ROOM.x - 10, ROOM.y - 10, ROOM.size + 20, ROOM.size + 20, 20);
  ctx.fill(); ctx.stroke();
  ctx.save();
  roundRect(ctx, ROOM.x, ROOM.y, ROOM.size, ROOM.size, 14);
  ctx.clip();
  labelQueue = []; // room labels flush upright + clamped after the turn
  ctx.save();
  ctx.translate(ROOM_CENTER.x, ROOM_CENTER.y);
  ctx.rotate(view.angle);
  ctx.translate(-ROOM.size / 2, -ROOM.size / 2);
  drawRoomWalls(ctx, state, meta, view);
  drawShelfAndCrates(ctx, state, view);
  drawSandTank(ctx, state, view);
  drawPorthole(ctx, state, view);
  drawSafe(ctx, state, view);
  drawDeskDrawerChest(ctx, state, view);
  drawScale(ctx, state, view);
  drawCrankRing(ctx, state, view);
  drawDoorAndKeypad(ctx, state, view);
  drawClueChart(ctx, state, view);
  // hover highlight in room space
  const hot = roomHotspots(state).find((h) => h.id === view.hoverId);
  if (hot && !view.panel) {
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([9, 6]);
    roundRect(ctx, hot.rect.x - 4, hot.rect.y - 4, hot.rect.w + 8, hot.rect.h + 8, 12);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
  // daylight shaft in screen space when the door stands open: from the
  // door's real screen position, pouring down into the room
  if (state.flags.doorOpen) {
    const doorScreen = roomToScreen(FURNITURE.door.x + 82, FURNITURE.door.y + 118, view.angle);
    // contrast shaft: dark room, white-gold wedge with hard bright edges
    // and a hot core, so the daylight reads in one still frame
    const shaftGrad = ctx.createLinearGradient(doorScreen.x, doorScreen.y, doorScreen.x, ROOM.y + ROOM.size);
    shaftGrad.addColorStop(0, 'rgba(255,248,220,0.78)');
    shaftGrad.addColorStop(0.5, 'rgba(255,230,160,0.42)');
    shaftGrad.addColorStop(1, 'rgba(255,217,138,0.10)');
    ctx.fillStyle = shaftGrad;
    ctx.beginPath();
    ctx.moveTo(doorScreen.x - 58, doorScreen.y + 30);
    ctx.lineTo(doorScreen.x + 82, doorScreen.y + 30);
    ctx.lineTo(doorScreen.x + 196, ROOM.y + ROOM.size);
    ctx.lineTo(doorScreen.x - 196, ROOM.y + ROOM.size);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,244,200,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(doorScreen.x - 58, doorScreen.y + 30);
    ctx.lineTo(doorScreen.x - 196, ROOM.y + ROOM.size);
    ctx.moveTo(doorScreen.x + 82, doorScreen.y + 30);
    ctx.lineTo(doorScreen.x + 196, ROOM.y + ROOM.size);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,252,235,0.95)';
    for (let i = 0; i < 34; i++) {
      const t = ((i * 37) % 100) / 100;
      const sx = doorScreen.x - 44 + ((i * 53) % 120) + (t - 0.35) * 150;
      const sy = doorScreen.y + 50 + t * (ROOM.y + ROOM.size - doorScreen.y - 70);
      ctx.beginPath(); ctx.arc(sx, sy, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
  }
  // hanging lamp: swings against the turn, always upright — drawn
  // before the labels so it can never cover a word
  const lampX = ROOM_CENTER.x - 198 + Math.sin(view.lampSwing) * 90;
  const lampY = ROOM.y + 108 + Math.cos(view.lampSwing) * 8;
  ctx.strokeStyle = '#3d2c14'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(ROOM_CENTER.x - 198, ROOM.y); ctx.lineTo(lampX, lampY - 16); ctx.stroke();
  const lampGlow = ctx.createRadialGradient(lampX, lampY, 4, lampX, lampY, 190);
  lampGlow.addColorStop(0, state.wrenOil <= 2 ? 'rgba(255,190,110,0.20)' : 'rgba(255,220,150,0.34)');
  lampGlow.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = lampGlow;
  ctx.fillRect(ROOM.x, ROOM.y, ROOM.size, ROOM.size);
  ctx.fillStyle = BRASS;
  ctx.beginPath();
  ctx.moveTo(lampX - 26, lampY + 8); ctx.lineTo(lampX + 26, lampY + 8); ctx.lineTo(lampX + 12, lampY - 18); ctx.lineTo(lampX - 12, lampY - 18);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(lampX, lampY + 12, 9, 0, Math.PI * 2); ctx.fill();
  if (state.wrenOil <= 2) {
    ctx.fillStyle = `rgba(3,10,14,${0.42 - state.wrenOil * 0.1})`;
    ctx.fillRect(ROOM.x, ROOM.y, ROOM.size, ROOM.size);
  }
  // loose objects live in screen space: gravity is always down for them
  for (const item of view.loose) drawLooseObject(ctx, item);
  // rotation juice: dust raining off the beams and a visual-sound ring
  // with its word — the turn you can hear in a screenshot
  const juiceT = view.juiceFrozen ?? (view.juiceWord ? (view.time - view.juiceAt) / 900 : 1);
  if (view.juiceWord && juiceT < 1) {
    ctx.fillStyle = 'rgba(224,185,106,0.8)';
    for (let i = 0; i < 46; i++) {
      const dx = ROOM.x + ((i * 97) % ROOM.size);
      const dy = ROOM.y + ((i * 61 + juiceT * 340) % ROOM.size);
      ctx.beginPath(); ctx.arc(dx, dy, 1.6 + (i % 3), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(224,185,106,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(dx, dy - 16); ctx.lineTo(dx, dy - 3); ctx.stroke();
    }
    const ringR = 60 + juiceT * 210;
    ctx.strokeStyle = `rgba(255,233,168,${0.85 * (1 - juiceT)})`;
    ctx.lineWidth = 7 - juiceT * 4;
    ctx.beginPath(); ctx.arc(ROOM_CENTER.x, ROOM_CENTER.y, ringR, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(201,151,63,${0.6 * (1 - juiceT)})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ROOM_CENTER.x, ROOM_CENTER.y, ringR * 0.72, 0, Math.PI * 2); ctx.stroke();
  }
  flushLabels(ctx, view, state);
  // the visual-sound word rides above the labels, top-left of the room
  const juiceWordT = view.juiceFrozen ?? (view.juiceWord ? (view.time - view.juiceAt) / 900 : 1);
  if (view.juiceWord && juiceWordT < 1) {
    ctx.save();
    ctx.translate(view.juiceX ?? ROOM.x + 86, view.juiceY ?? ROOM.y + 122);
    ctx.rotate(-0.09);
    ctx.font = 'bold 30px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(6,18,22,0.92)';
    ctx.strokeText(view.juiceWord, 0, 0);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(view.juiceWord, 0, 0);
    ctx.restore();
    ctx.textAlign = 'left';
  }
  // THE BRASS KEY, hero of the frame: between its two falls it is the
  // biggest, brightest thing in the vault — falling with long streaks,
  // or waiting on its ledge with the leap's price written under it.
  if (state.flags.keyStage > 0 && !state.flags.keyTaken && view.keyEntity) {
    const k = view.keyEntity;
    const onLedge = state.flags.keyStage === 1 && k.y >= ROOM.y + 186;
    const pulse = 0.8 + Math.sin(view.time * 0.006) * 0.2;
    // motion streaks: thick tapered ribbons with a dark outline and a
    // white-gold core — the fall must read at thumbnail size, in one
    // still frame, against any wall the theme throws behind it
    for (const [dx, len, w] of [[-68, 128, 9], [-36, 172, 12], [0, 196, 14], [36, 172, 12], [68, 128, 9]]) {
      const topY = Math.max(ROOM.y + 8, k.y - 40 - len);
      const botY = k.y - 34;
      ctx.fillStyle = `rgba(6,18,22,${0.55 * pulse})`;
      ctx.beginPath();
      ctx.moveTo(k.x + dx - 2, topY);
      ctx.lineTo(k.x + dx + 2, topY);
      ctx.lineTo(k.x + dx + w / 2 + 4, botY);
      ctx.lineTo(k.x + dx - w / 2 - 4, botY);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,233,168,${0.92 * pulse})`;
      ctx.beginPath();
      ctx.moveTo(k.x + dx - 1.5, topY);
      ctx.lineTo(k.x + dx + 1.5, topY);
      ctx.lineTo(k.x + dx + w / 2, botY);
      ctx.lineTo(k.x + dx - w / 2, botY);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,252,235,${0.95 * pulse})`;
      ctx.beginPath();
      ctx.moveTo(k.x + dx - 1, topY + len * 0.35);
      ctx.lineTo(k.x + dx + 1, topY + len * 0.35);
      ctx.lineTo(k.x + dx + w / 4, botY);
      ctx.lineTo(k.x + dx - w / 4, botY);
      ctx.closePath(); ctx.fill();
    }
    const halo = ctx.createRadialGradient(k.x, k.y, 6, k.x, k.y, 104);
    halo.addColorStop(0, `rgba(255,240,196,${0.55 * pulse})`);
    halo.addColorStop(1, 'rgba(255,217,138,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(k.x, k.y, 104, 0, Math.PI * 2); ctx.fill();
    if (onLedge) {
      // the ledge itself, with sand heaped under it or bare iron showing
      ctx.fillStyle = '#5c3d24';
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
      roundRect(ctx, k.x - 96, k.y + 52, 192, 15, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(k.x - 96, k.y + 52, 192, 5);
      if (sandCushioned(state)) {
        ctx.fillStyle = '#e0b96a';
        ctx.beginPath();
        ctx.moveTo(k.x - 84, k.y + 52);
        ctx.quadraticCurveTo(k.x, k.y + 16, k.x + 84, k.y + 52);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(-0.55);
    // dark outline pass so the brass reads against any wall
    ctx.shadowColor = 'rgba(6,18,22,0.85)';
    ctx.shadowBlur = 14;
    drawItemIcon(ctx, 'brass-key', 0, 0, 176 * (view.keyScale || 1));
    ctx.shadowBlur = 0;
    drawItemIcon(ctx, 'brass-key', 0, 0, 176 * (view.keyScale || 1));
    ctx.restore();
    const keyLabel = state.flags.keyStage === 1
      ? `LEAP FOR THE KEY? −${leapOilCost(state)} PIP${leapOilCost(state) === 1 ? '' : 'S'}${sandCushioned(state) ? ' · SAND CUSHION' : ' · BARE IRON'}`
      : 'BRASS KEY — SECOND FALL';
    ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'center';
    const labelW = ctx.measureText(keyLabel).width + 30;
    const labelX = Math.min(ROOM.x + ROOM.size - labelW / 2 - 6, Math.max(ROOM.x + labelW / 2 + 6, k.x + (onLedge ? 44 : 0)));
    ctx.fillStyle = 'rgba(7,24,30,0.88)';
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2;
    roundRect(ctx, labelX - labelW / 2, k.y + (onLedge ? 76 : 66), labelW, 32, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(keyLabel, labelX, k.y + (onLedge ? 97 : 87));
    ctx.textAlign = 'left';
  }
  // THE KEY NET, caught: the first fall ends in a rope hammock centre
  // frame — key hero-sized in the mesh, streaks still on it, its price
  // written under it. The leap that never had to happen, in one frame.
  if (state.flags.keyCaught && view.keyEntity) {
    const k = view.keyEntity;
    const pulse = 0.8 + Math.sin(view.time * 0.006) * 0.2;
    for (const [dx, len, w] of [[-68, 128, 9], [-36, 172, 12], [0, 196, 14], [36, 172, 12], [68, 128, 9]]) {
      const topY = Math.max(ROOM.y + 8, k.y - 40 - len);
      const botY = k.y - 34;
      ctx.fillStyle = `rgba(255,233,168,${0.92 * pulse})`;
      ctx.beginPath();
      ctx.moveTo(k.x + dx - 1.5, topY);
      ctx.lineTo(k.x + dx + 1.5, topY);
      ctx.lineTo(k.x + dx + w / 2, botY);
      ctx.lineTo(k.x + dx - w / 2, botY);
      ctx.closePath(); ctx.fill();
    }
    const halo = ctx.createRadialGradient(k.x, k.y, 6, k.x, k.y, 116);
    halo.addColorStop(0, `rgba(255,240,196,${0.55 * pulse})`);
    halo.addColorStop(1, 'rgba(255,217,138,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(k.x, k.y, 116, 0, Math.PI * 2); ctx.fill();
    // hammock: two anchor ropes, sagging rim, diamond mesh
    ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(k.x - 132, k.y - 58); ctx.lineTo(k.x - 104, k.y + 34);
    ctx.moveTo(k.x + 132, k.y - 58); ctx.lineTo(k.x + 104, k.y + 34);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    for (const ax of [k.x - 132, k.x + 132]) { ctx.beginPath(); ctx.arc(ax, k.y - 58, 6, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = 'rgba(159,232,184,0.95)'; ctx.lineWidth = 2.8;
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const mx = k.x - 104 + t * 208;
      const sag = Math.sin(t * Math.PI) * 30;
      ctx.beginPath();
      ctx.moveTo(mx, k.y + 34 + sag * 0.25);
      ctx.quadraticCurveTo(k.x, k.y + 96, k.x + 104 - t * 208, k.y + 34 + sag * 0.25);
      ctx.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const yy = k.y + 44 + i * 11;
      const half = 104 - i * 13;
      ctx.beginPath();
      ctx.moveTo(k.x - half, yy - 8);
      ctx.quadraticCurveTo(k.x, yy + 16, k.x + half, yy - 8);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(-0.55);
    ctx.shadowColor = 'rgba(6,18,22,0.85)';
    ctx.shadowBlur = 14;
    drawItemIcon(ctx, 'brass-key', 0, 0, 176 * (view.keyScale || 1));
    ctx.shadowBlur = 0;
    drawItemIcon(ctx, 'brass-key', 0, 0, 176 * (view.keyScale || 1));
    ctx.restore();
    const netLabel = 'CAUGHT MID-FALL −1 · NO LEAP NEEDED';
    ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'center';
    const labelW = ctx.measureText(netLabel).width + 30;
    const labelX = Math.min(ROOM.x + ROOM.size - labelW / 2 - 6, Math.max(ROOM.x + labelW / 2 + 6, k.x + 44));
    ctx.fillStyle = 'rgba(7,24,30,0.88)';
    ctx.strokeStyle = '#9fe8b8'; ctx.lineWidth = 2.2;
    roundRect(ctx, labelX - labelW / 2, k.y + 104, labelW, 32, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c9f5d8';
    ctx.fillText(netLabel, labelX, k.y + 125);
    ctx.textAlign = 'left';
  }
  ctx.restore();
  // corner bolts on the frame
  ctx.fillStyle = GOLD;
  for (const [bx, by] of [[ROOM.x - 2, ROOM.y - 2], [ROOM.x + ROOM.size + 2, ROOM.y - 2], [ROOM.x - 2, ROOM.y + ROOM.size + 2], [ROOM.x + ROOM.size + 2, ROOM.y + ROOM.size + 2]]) {
    ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawEscapeOverlay(ctx, state, view, meta) {
  ctx.fillStyle = 'rgba(6,18,22,0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  panelBox(ctx, 390, 190, 500, 340);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('ESCAPED!', 640, 268);
  ctx.fillStyle = INK;
  ctx.font = '20px Georgia, serif';
  ctx.fillText('You climb out through the ceiling, toward Wren.', 640, 306);
  ctx.font = '18px Georgia, serif';
  ctx.fillStyle = MIST;
  ctx.fillText(`Run ${state.run} · seed ${state.seed} · ${state.rotations} turns · ${formatClock(elapsedSeconds(state))} · Wren's lamp ${state.wrenOil} pips`, 640, 344);
  ctx.fillText(`Escapes ${meta.escapes} · scratches on the wall ${meta.scratches}`, 640, 374);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'italic 17px Georgia, serif';
  ctx.textAlign = 'center'; wrapText(ctx, endingLine(state), 420, 398, 440, 22, 2); ctx.textAlign = 'center';
  ctx.fillStyle = MIST;
  ctx.font = 'italic 14.5px Georgia, serif';
  wrapText(ctx, storyLine(state), 420, 446, 440, 18, 1);
  const earned = featsFor(state)
    .map((id) => FEAT_DEFS.find((feat) => feat.id === id)?.label)
    .filter(Boolean);
  if (earned.length) {
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(`FEATS: ${earned.join(' · ')}`, 640, 472 - 14);
  }
  drawButton(ctx, UI_BUTTONS.nextRun, view, true, null);
  ctx.textAlign = 'left';
}

export function drawScene(ctx, state, view, meta) {
  drawBackdrop(ctx, view);
  drawTopHud(ctx, state);
  drawLeftPanel(ctx, state, meta);
  drawRightPanel(ctx, state, view, meta);
  drawVault(ctx, state, view, meta);
  drawInventoryBar(ctx, state, view);
  for (const p of view.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (view.panel === 'dial') drawDialPanel(ctx, state, view);
  if (view.panel === 'keypad') drawKeypadPanel(ctx, state, view);
  if (view.panel === 'scale') drawScalePanel(ctx, state, view);
  if (state.flags.escaped) drawEscapeOverlay(ctx, state, view, meta);
  if (view.tooltip && !state.flags.escaped) {
    ctx.font = 'bold 15px Georgia, serif';
    const w = ctx.measureText(view.tooltip.text).width + 24;
    const x = Math.min(1264 - w, Math.max(16, view.tooltip.x + 16));
    const y = Math.max(70, view.tooltip.y - 44);
    ctx.fillStyle = 'rgba(7,24,30,0.94)';
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, 32, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText(view.tooltip.text, x + 12, y + 21);
  }
}
