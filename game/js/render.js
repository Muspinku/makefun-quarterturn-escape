// render.js — every pixel of QUARTERTURN, drawn as vector art on one canvas:
// the rotating teal-and-brass vault, the upright HUD that never turns with
// it, the inventory bar, lock panels, loose objects raining sideways, dust,
// lamp swing and particles. Screenshot-first: dense, readable, no empty air.
import { ROOM, ROOM_CENTER, FURNITURE, clueSpotPoint, roomHotspots } from './room.js';
import { INVENTORY_BAR, inventorySlotRect, drawItemIcon, itemName, ITEM_DEFS } from './inventory.js';
import { drawDialPanel, drawKeypadPanel, drawDialSymbol, roundRect } from './locks.js';
import { locksOpened, objectiveFor, elapsedSeconds, formatClock, hasItem } from './state.js';
import { SYMBOL_NAMES, SEEDED_ROOM_COUNT } from './seed.js';

export const UI_BUTTONS = {
  rotateLeft: { id: 'rotate-left', rect: { x: 918, y: 150, w: 158, h: 64 }, label: '◀ ROTATE' },
  rotateRight: { id: 'rotate-right', rect: { x: 1088, y: 150, w: 158, h: 64 }, label: 'ROTATE ▶' },
  hint: { id: 'hint', rect: { x: 918, y: 470, w: 158, h: 52 }, label: 'HINT' },
  restart: { id: 'restart', rect: { x: 1088, y: 470, w: 158, h: 52 }, label: 'RESET RUN' },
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
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText('crank the vault — gravity changes walls', 300, 47);
  ctx.textAlign = 'right';
  ctx.fillStyle = INK;
  ctx.font = 'bold 19px Georgia, serif';
  const locks = locksOpened(state);
  ctx.fillText(`RUN ${state.run} · SEED ${state.seed}   LOCKS ${locks}/3 ${'★'.repeat(locks)}${'·'.repeat(3 - locks)}   OIL ${state.oil}   TURNS ${state.rotations}   ${formatClock(elapsedSeconds(state))}`, 1246, 46);
}

function drawLeftPanel(ctx, state, meta) {
  panelBox(ctx, 16, 74, 298, 552);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('VAULT LOG', 36, 108);
  const f = state.flags;
  const rows = [
    ['LOCK 1 · SYMBOL DIAL SAFE', f.safeOpen, f.safeOpen ? 'crank handle won' : 'chart order turns it'],
    ['LOCK 2 · GRAVITY DRAWER', f.drawerOpen && f.paperTaken, f.paperTaken ? 'code paper + key fell' : 'one turn shakes it loose'],
    ['LOCK 3 · KEYPAD + KEY', f.doorOpen, f.doorOpen ? 'the round door is open' : 'digits, then the key'],
  ];
  rows.forEach(([title, done, note], i) => {
    const y = 128 + i * 58;
    ctx.fillStyle = done ? '#1d5c43' : TEAL_DARK;
    ctx.strokeStyle = done ? '#9fe8b8' : BRASS;
    ctx.lineWidth = 2;
    roundRect(ctx, 32, y, 266, 48, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = done ? '#9fe8b8' : GOLD;
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText(done ? '✓' : '○', 44, y + 32);
    ctx.fillStyle = INK;
    ctx.font = 'bold 14.5px Georgia, serif';
    ctx.fillText(title, 74, y + 21);
    ctx.fillStyle = MIST;
    ctx.font = 'italic 14px Georgia, serif';
    ctx.fillText(note, 74, y + 40);
  });
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('STAR CHART', 36, 326);
  if (f.clueSeen) {
    state.config.symbolOrder.forEach((symbol, i) => {
      const x = 52 + i * 62;
      ctx.fillStyle = TEAL_DARK;
      ctx.strokeStyle = BRASS; ctx.lineWidth = 2;
      roundRect(ctx, x - 24, 338, 50, 56, 9); ctx.fill(); ctx.stroke();
      drawDialSymbol(ctx, symbol, x + 1, 360, 34, GOLD);
      ctx.fillStyle = INK; ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText(SYMBOL_NAMES[symbol], x + 1, 388);
      ctx.textAlign = 'left';
      if (i < 3) { ctx.fillStyle = GOLD; ctx.font = 'bold 18px Georgia, serif'; ctx.fillText('›', x + 30, 368); }
    });
  } else {
    ctx.fillStyle = MIST;
    ctx.font = 'italic 15.5px Georgia, serif';
    wrapText(ctx, 'A framed chart hides in plain sight somewhere on these walls. Click it.', 36, 352, 258, 21, 3);
  }
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('OBJECTIVE', 36, 430);
  ctx.fillStyle = INK;
  ctx.font = '16.5px Georgia, serif';
  wrapText(ctx, objectiveFor(state).replace('Objective: ', ''), 36, 454, 260, 22, 3);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'italic 15.5px Georgia, serif';
  wrapText(ctx, state.message, 36, 532, 260, 20, 4);
  ctx.fillStyle = MIST;
  ctx.font = '14.5px Georgia, serif';
  ctx.fillText(`Escapes ${meta.escapes} · scratches kept ${meta.scratches}`, 36, 600);
  ctx.fillText(meta.bestRotations ? `Best escape: ${meta.bestRotations} turns · ${formatClock(meta.bestTime || 0)}` : 'No escape yet. The wall is listening.', 36, 582);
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

function drawRightPanel(ctx, state, view) {
  panelBox(ctx, 898, 74, 366, 552);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('THE GREAT RING', 918, 108);
  ctx.fillStyle = MIST;
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText(state.flags.crankInstalled ? 'Crank fitted. One turn = 90° of gravity.' : 'The ring socket is empty. Win the crank.', 918, 132);
  drawButton(ctx, UI_BUTTONS.rotateLeft, view, state.flags.crankInstalled && state.oil > 0, 'Q · counter-turn');
  drawButton(ctx, UI_BUTTONS.rotateRight, view, state.flags.crankInstalled && state.oil > 0, 'E · quarter-turn');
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
  ctx.fillStyle = INK; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('DOOR', -30, 5);
  ctx.restore();
  ctx.fillStyle = INK; ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(names[orient], cx, cy + 88);
  ctx.textAlign = 'left';
  // oil gauge
  ctx.fillStyle = GOLD; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('LAMP OIL', 1088, 252);
  ctx.fillStyle = TEAL_DARK; ctx.strokeStyle = BRASS; ctx.lineWidth = 2;
  roundRect(ctx, 1088, 262, 158, 24, 8); ctx.fill(); ctx.stroke();
  const oilFrac = Math.max(0, state.oil / 20);
  ctx.fillStyle = state.oil <= 3 ? '#c1666b' : GOLD;
  if (oilFrac > 0) { roundRect(ctx, 1091, 265, 152 * oilFrac, 18, 6); ctx.fill(); }
  ctx.fillStyle = INK; ctx.font = '15px Georgia, serif';
  ctx.fillText(`${state.oil} turns of light`, 1088, 308);
  ctx.fillStyle = MIST; ctx.font = 'italic 14.5px Georgia, serif';
  wrapText(ctx, 'Oil is generous; a reset keeps every scratch on the wall.', 1088, 332, 156, 19, 3);
  // chain diagram
  ctx.fillStyle = GOLD; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('THE CHAIN', 918, 416);
  ctx.fillStyle = INK; ctx.font = '15.5px Georgia, serif';
  const chain = 'chart → dial → crank → TURN → drawer + key → keypad → door';
  wrapText(ctx, chain, 918, 440, 326, 21, 2);
  drawButton(ctx, UI_BUTTONS.hint, view, true, null);
  drawButton(ctx, UI_BUTTONS.restart, view, true, null);
  ctx.fillStyle = MIST; ctx.font = '14.5px Georgia, serif';
  ctx.fillText('Click objects · Q/E turn · H hint · R reset · Esc close', 918, 552);
  ctx.fillStyle = GOLD; ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(`${SEEDED_ROOM_COUNT.toLocaleString('en-US')} seeded rooms remember you`, 918, 582);
  ctx.fillStyle = MIST; ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText('12 charts × 24 orders × 8 keys × 4 doors', 918, 604);
}

function drawInventoryBar(ctx, state, view) {
  panelBox(ctx, INVENTORY_BAR.x, INVENTORY_BAR.y, INVENTORY_BAR.w, INVENTORY_BAR.h);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('INVENTORY', 34, INVENTORY_BAR.y + 40);
  for (let i = 0; i < 4; i++) {
    const rect = inventorySlotRect(i);
    const itemId = state.items[i];
    const hot = view.hoverId === `item:${itemId}` && itemId;
    ctx.fillStyle = itemId ? (hot ? '#1d4a56' : TEAL) : 'rgba(11,34,42,0.65)';
    ctx.strokeStyle = itemId ? (hot ? '#ffe9a8' : GOLD) : '#33555f';
    ctx.lineWidth = hot ? 3 : 2;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 11);
    ctx.fill(); ctx.stroke();
    if (itemId) {
      drawItemIcon(ctx, itemId, rect.x + 34, rect.y + 25, 42);
      ctx.fillStyle = INK;
      ctx.font = 'bold 17px Georgia, serif';
      ctx.fillText(itemName(itemId), rect.x + 64, rect.y + 23);
      ctx.fillStyle = MIST;
      ctx.font = 'italic 12.5px Georgia, serif';
      const label = itemId === 'code-paper' ? `digits: ${state.config.keypadCode}` : ITEM_DEFS[itemId].blurb.split('.')[0];
      ctx.fillText(label.slice(0, 30), rect.x + 64, rect.y + 41);
    } else {
      ctx.fillStyle = '#4d6d75';
      ctx.font = 'italic 15px Georgia, serif';
      ctx.fillText('— empty —', rect.x + 58, rect.y + 31);
    }
  }
  ctx.fillStyle = MIST;
  ctx.font = 'italic 14px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText('what gravity gave up', 1246, INVENTORY_BAR.y + 40);
  ctx.textAlign = 'left';
}

// ---- the vault itself, in room space (rotated as one body) ----

function drawRoomWalls(ctx, state, meta) {
  const grad = ctx.createLinearGradient(0, 0, 0, 552);
  grad.addColorStop(0, '#1d5563');
  grad.addColorStop(0.7, '#14424f');
  grad.addColorStop(1, '#0e303c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 552, 552);
  // wall panels + rivets
  ctx.strokeStyle = 'rgba(11,34,42,0.55)';
  ctx.lineWidth = 2;
  for (let x = 69; x < 552; x += 69) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 552); ctx.stroke(); }
  for (let y = 69; y < 552; y += 69) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(552, y); ctx.stroke(); }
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
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('— THIS SIDE WAS DOWN, ONCE —', 276, 548);
  ctx.textAlign = 'left';
  // pipes along the left wall
  ctx.strokeStyle = '#8a6a35'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(18, 40); ctx.lineTo(18, 512); ctx.stroke();
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(15, 40); ctx.lineTo(15, 512); ctx.stroke();
  for (const y of [110, 250, 390]) {
    ctx.fillStyle = '#7a5a24';
    ctx.fillRect(6, y, 26, 14);
  }
  // pressure gauge
  ctx.fillStyle = '#f4ead5'; ctx.strokeStyle = BRASS; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(492, 52, 27, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#a63d40'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(492, 52); ctx.lineTo(492 + Math.cos(state.orientation * 1.7) * 19, 52 + Math.sin(state.orientation * 1.7) * 19); ctx.stroke();
  ctx.fillStyle = '#264653'; ctx.font = 'bold 9px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('GRAVITY', 492, 70);
  ctx.textAlign = 'left';
  // tally scratches: every escape, kept forever
  ctx.strokeStyle = 'rgba(244,234,213,0.85)';
  ctx.lineWidth = 2.4;
  const scratches = Math.min(60, meta.scratches);
  for (let i = 0; i < scratches; i++) {
    const gx = 44 + Math.floor(i / 5) * 34;
    const gy = 196 + (i % 5) * 0; // groups along one band
    const sx = gx + (i % 5) * 6;
    if (i % 5 === 4) { ctx.beginPath(); ctx.moveTo(gx - 2, gy + 16); ctx.lineTo(gx + 26, gy - 2); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(sx, gy); ctx.lineTo(sx, gy + 16); ctx.stroke(); }
  }
  if (scratches > 0) {
    ctx.fillStyle = 'rgba(244,234,213,0.8)';
    ctx.font = 'italic 12px Georgia, serif';
    ctx.fillText('your scratches', 44, 190);
  }
}

function drawShelfAndCrates(ctx) {
  const s = FURNITURE.shelf;
  ctx.fillStyle = '#5c3d24';
  ctx.fillRect(s.x, s.y + 40, s.w, 10);
  ctx.fillRect(s.x, s.y + 84, s.w, 10);
  const bookColors = ['#a63d40', '#2e7d7b', '#e9c46a', '#5ec8d8', '#c1666b', '#7fb069', '#8a5a3b', '#264653'];
  bookColors.forEach((color, i) => {
    ctx.fillStyle = color;
    const bh = 30 + ((i * 7) % 12);
    ctx.fillRect(s.x + 10 + i * 17, s.y + 40 - bh, 13, bh);
  });
  for (let i = 0; i < 4; i++) { // bottles
    const bx = s.x + 152 + i * 16;
    ctx.fillStyle = ['#7fb069', '#5ec8d8', '#e9c46a', '#c1666b'][i];
    ctx.fillRect(bx, s.y + 16, 11, 24);
    ctx.fillRect(bx + 3, s.y + 8, 5, 9);
  }
  for (let i = 0; i < 6; i++) { // ledgers, lower shelf
    ctx.fillStyle = bookColors[(i + 3) % bookColors.length];
    ctx.fillRect(s.x + 12 + i * 20, s.y + 56, 16, 28);
  }
  ctx.fillStyle = '#e8dcc3';
  ctx.beginPath(); ctx.arc(s.x + 196, s.y + 70, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = BRASS; ctx.lineWidth = 2; ctx.stroke();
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
  ctx.fillStyle = GOLD; ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('LOOSE', c.x + 34, c.y + 30);
}

function drawPorthole(ctx, view) {
  const p = FURNITURE.porthole;
  const cx = p.x + 56;
  const cy = p.y + 56;
  ctx.fillStyle = '#0a1e33';
  ctx.beginPath(); ctx.arc(cx, cy, 50, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 26; i++) {
    const sx = cx - 44 + ((i * 37) % 88);
    const sy = cy - 44 + ((i * 53) % 88);
    if (Math.hypot(sx - cx, sy - cy) < 46) {
      ctx.fillStyle = i % 5 === 0 ? GOLD : '#d9ecf2';
      ctx.beginPath(); ctx.arc(sx, sy, i % 5 === 0 ? 2.4 : 1.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawDialSymbol(ctx, 'moon', cx + 20, cy - 18, 34, '#f4ead5');
  ctx.strokeStyle = BRASS; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.arc(cx, cy, 52, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = GOLD;
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + view.time * 0.00002;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52, 3.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawClueChart(ctx, state, view) {
  const spot = clueSpotPoint(state.config.clueSpot);
  const w = 104;
  const h = 76;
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
  state.config.symbolOrder.forEach((symbol, i) => {
    drawDialSymbol(ctx, symbol, x + 17 + i * 24, y + 42, 24, '#ffe9a8');
    if (i < 3) {
      ctx.fillStyle = GOLD; ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText('›', x + 29 + i * 24, y + 47);
    }
  });
  ctx.fillStyle = MIST;
  ctx.font = 'italic 10px Georgia, serif';
  ctx.fillText('hidden in plain sight', spot.x, y + 68);
  ctx.textAlign = 'left';
}

function drawSafe(ctx, state) {
  const s = FURNITURE.safe;
  ctx.fillStyle = '#23343d';
  ctx.strokeStyle = BRASS; ctx.lineWidth = 3.4;
  roundRect(ctx, s.x, s.y, s.w, s.h, 12); ctx.fill(); ctx.stroke();
  if (state.flags.safeOpen) {
    ctx.fillStyle = '#07181e';
    roundRect(ctx, s.x + 14, s.y + 14, s.w - 28, s.h - 28, 9); ctx.fill();
    ctx.fillStyle = GOLD; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('SAFE · OPEN', s.x + 56, s.y + 42);
    ctx.fillStyle = MIST; ctx.font = 'italic 13px Georgia, serif';
    ctx.fillText('the crank was here', s.x + 56, s.y + 66);
    ctx.textAlign = 'left';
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
    ctx.fillStyle = INK; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('SAFE · DIAL LOCK', cx, s.y + s.h - 16);
    ctx.textAlign = 'left';
  }
}

function drawDeskDrawerChest(ctx, state, view) {
  const d = FURNITURE.desk;
  const rug = FURNITURE.rug;
  ctx.fillStyle = '#7a2e35';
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
  ctx.fillStyle = INK; ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('HEAVY', chx + ch.w / 2, chy + 44);
  ctx.textAlign = 'left';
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
  ctx.fillStyle = INK; ctx.font = 'bold 12.5px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(state.flags.drawerOpen ? 'GRAVITY DRAWER · OPEN' : 'DRAWER · SHUT FAST', dr.x + dr.w / 2, dr.y + pull * 0.35 + 46);
  if (state.flags.drawerOpen && !state.flags.paperTaken) {
    drawItemIcon(ctx, 'code-paper', dr.x + 30, dr.y + 22, 34);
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
  ctx.fillText('OIL', d.x + d.w - 48, d.y - 20);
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
  ctx.fillStyle = INK; ctx.font = 'bold 12.5px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(state.flags.crankInstalled ? 'CRANK · TURN ME' : 'GREAT RING', state.flags.crankInstalled ? cx - 26 : cx, cy + 84);
  ctx.textAlign = 'left';
}

function drawDoorAndKeypad(ctx, state, view) {
  const d = FURNITURE.door;
  const cx = d.x + 82;
  const cy = d.y + 118;
  if (state.flags.doorOpen) {
    const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 150);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.55, 'rgba(255,217,138,0.55)');
    glow.addColorStop(1, 'rgba(255,217,138,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, 150, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(cx, cy, 76, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe1a0';
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy + 76); ctx.lineTo(cx + 70, cy + 76); ctx.lineTo(cx + 130, cy + 140); ctx.lineTo(cx - 90, cy + 140);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = '#7a5a24'; ctx.lineWidth = 17;
  ctx.beginPath(); ctx.arc(cx, cy, 84, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, 84, 0, Math.PI * 2); ctx.stroke();
  if (!state.flags.doorOpen) {
    ctx.fillStyle = '#1d4a56';
    ctx.beginPath(); ctx.arc(cx, cy, 76, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(201,151,63,0.65)'; ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24);
      ctx.lineTo(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(cx, cy, 48, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = BRASS;
    ctx.beginPath(); ctx.arc(cx, cy, 23, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#07181e';
    ctx.beginPath(); ctx.arc(cx, cy - 4, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 3.4, cy - 2, 6.8, 15);
  } else {
    ctx.save();
    ctx.translate(cx - 62, cy + 6);
    ctx.fillStyle = 'rgba(29,74,86,0.94)';
    ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = 'rgba(201,151,63,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(cx + 16, cy, 62, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = state.flags.doorOpen ? '#5c3d24' : INK; ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(state.flags.doorOpen ? 'EXIT · OPEN' : 'ROUND DOOR · EXIT', cx, cy + 116);
  ctx.textAlign = 'left';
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
  ctx.fillStyle = GOLD; ctx.font = 'bold 9px Georgia, serif';
  ctx.fillText('KEYPAD', k.x + k.w / 2 + 2, k.y + k.h + 15);
  ctx.textAlign = 'left';
}

function drawLooseObject(ctx, item) {
  const { def } = item;
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.angle);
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
  ctx.save();
  ctx.translate(ROOM_CENTER.x, ROOM_CENTER.y);
  ctx.rotate(view.angle);
  ctx.translate(-ROOM.size / 2, -ROOM.size / 2);
  drawRoomWalls(ctx, state, meta);
  drawShelfAndCrates(ctx);
  drawPorthole(ctx, view);
  drawSafe(ctx, state);
  drawDeskDrawerChest(ctx, state, view);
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
  // loose objects live in screen space: gravity is always down for them
  for (const item of view.loose) drawLooseObject(ctx, item);
  // the fallen brass key, glinting on the new floor
  if (state.flags.keyRevealed && !state.flags.keyTaken && view.keyEntity) {
    const k = view.keyEntity;
    const pulse = 0.6 + Math.sin(view.time * 0.006) * 0.4;
    ctx.fillStyle = `rgba(233,196,106,${0.25 * pulse})`;
    ctx.beginPath(); ctx.arc(k.x, k.y, 34, 0, Math.PI * 2); ctx.fill();
    drawItemIcon(ctx, 'brass-key', k.x, k.y, 54);
    ctx.fillStyle = INK; ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('BRASS KEY', k.x, k.y + 38);
    ctx.textAlign = 'left';
  }
  // hanging lamp: swings against the turn, always upright
  const lampX = ROOM_CENTER.x + 168 + Math.sin(view.lampSwing) * 90;
  const lampY = ROOM.y + 108 + Math.cos(view.lampSwing) * 8;
  ctx.strokeStyle = '#3d2c14'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(ROOM_CENTER.x + 168, ROOM.y); ctx.lineTo(lampX, lampY - 16); ctx.stroke();
  const glow = ctx.createRadialGradient(lampX, lampY, 4, lampX, lampY, 190);
  glow.addColorStop(0, state.oil <= 3 ? 'rgba(255,190,110,0.28)' : 'rgba(255,220,150,0.34)');
  glow.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(ROOM.x, ROOM.y, ROOM.size, ROOM.size);
  ctx.fillStyle = BRASS;
  ctx.beginPath();
  ctx.moveTo(lampX - 26, lampY + 8); ctx.lineTo(lampX + 26, lampY + 8); ctx.lineTo(lampX + 12, lampY - 18); ctx.lineTo(lampX - 12, lampY - 18);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(lampX, lampY + 12, 9, 0, Math.PI * 2); ctx.fill();
  if (state.oil <= 3) {
    ctx.fillStyle = `rgba(3,10,14,${0.34 - state.oil * 0.07})`;
    ctx.fillRect(ROOM.x, ROOM.y, ROOM.size, ROOM.size);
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
  ctx.fillText('You step out over what used to be the ceiling.', 640, 306);
  ctx.font = '18px Georgia, serif';
  ctx.fillStyle = MIST;
  ctx.fillText(`Run ${state.run} · seed ${state.seed} · ${state.rotations} turns · ${formatClock(elapsedSeconds(state))} · oil left ${state.oil}`, 640, 344);
  ctx.fillText(`Escapes ${meta.escapes} · scratches on the wall ${meta.scratches}`, 640, 374);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillText('The next vault is already turning. A new seed, a new chart.', 640, 410);
  drawButton(ctx, UI_BUTTONS.nextRun, view, true, null);
  ctx.textAlign = 'left';
}

export function drawScene(ctx, state, view, meta) {
  drawBackdrop(ctx, view);
  drawTopHud(ctx, state);
  drawLeftPanel(ctx, state, meta);
  drawRightPanel(ctx, state, view);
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
