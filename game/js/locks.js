// locks.js — the panels a player actually touches: the safe's symbol dial
// (lock 1), the counterweight scale notches (lock 3) and the door keypad
// (lock 4). Geometry is exported so
// input.js hit-tests exactly what render.js draws. Wrong tries shake and
// flash red; right ones click green and spill particles (see main.js).
import { DIAL_SYMBOLS, SYMBOL_NAMES, routeTurns } from './seed.js';
import { pumpPips } from './state.js';

// Vonis-3 mikro 2: dial modal shrunk so the turned room shows around it.
export const DIAL_PANEL = { x: 345, y: 70, w: 500, h: 520 };
export const KEYPAD_PANEL = { x: 410, y: 118, w: 460, h: 480 };
// The scale panel is the two-decision panel: dump the sand or keep its
// cushion, arm the notch, then route the oil.
export const SCALE_PANEL = { x: 330, y: 56, w: 620, h: 556 };

export function dialSymbolButtons() {
  return DIAL_SYMBOLS.map((symbol, i) => ({
    id: `dial:${symbol}`,
    symbol,
    rect: { x: DIAL_PANEL.x + 272 + (i % 2) * 116, y: DIAL_PANEL.y + 168 + Math.floor(i / 2) * 116, w: 106, h: 106 },
  }));
}

export function keypadButtons() {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⏎'];
  return keys.map((key, i) => ({
    id: `key:${key}`,
    key,
    rect: { x: KEYPAD_PANEL.x + 56 + (i % 3) * 118, y: KEYPAD_PANEL.y + 168 + Math.floor(i / 3) * 72, w: 104, h: 60 },
  }));
}

export function scaleNotchButtons() {
  return [1, 2, 3].map((notch, i) => ({
    id: `notch:${notch}`,
    notch,
    rect: { x: SCALE_PANEL.x + 110 + i * 140, y: SCALE_PANEL.y + 342, w: 124, h: 60 },
  }));
}

// Decision one: spend the sand into the counterweight (flicker −1 now,
// pump displaces +2 more gross = net +1 under current commitments,
// leap cushion gone, grit on the lens) or keep it heaped under the ledge.
export function scaleSandButton() {
  return {
    id: 'sand-dump',
    rect: { x: SCALE_PANEL.x + 32, y: SCALE_PANEL.y + 282, w: 556, h: 48 },
  };
}

// The two ways the displaced oil can go. Decision two: her light, or
// your shortcut. No undo either way.
export function scaleRouteButtons() {
  return [
    {
      id: 'route:pump', route: 'pump',
      rect: { x: SCALE_PANEL.x + 32, y: SCALE_PANEL.y + 414, w: 272, h: 108 },
    },
    {
      id: 'route:keep', route: 'keep',
      rect: { x: SCALE_PANEL.x + 316, y: SCALE_PANEL.y + 414, w: 272, h: 108 },
    },
  ];
}

export function panelCloseRect(panel) {
  return { x: panel.x + panel.w - 46, y: panel.y + 12, w: 34, h: 34 };
}

// The four dial symbols, drawn as vector glyphs (also used on the clue chart).
export function drawDialSymbol(ctx, symbol, cx, cy, size, color) {
  const s = size / 40;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  if (symbol === 'moon') {
    ctx.beginPath(); ctx.arc(0, 0, 15, Math.PI * 0.35, Math.PI * 1.65); ctx.stroke();
    ctx.beginPath(); ctx.arc(8, 0, 12, Math.PI * 0.45, Math.PI * 1.55, true); ctx.stroke();
  } else if (symbol === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 17 : 7.5;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  } else if (symbol === 'gear') {
    for (let i = 0; i < 8; i++) {
      ctx.save(); ctx.rotate((i * Math.PI) / 4); ctx.fillRect(-3.4, -18, 6.8, 8); ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0b222a';
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
  } else { // wave
    ctx.beginPath();
    for (let x = -17; x <= 17; x += 2) {
      const y = Math.sin((x / 17) * Math.PI * 1.6) * 8;
      if (x === -17) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let x = -17; x <= 17; x += 2) {
      const y = 11 + Math.sin((x / 17) * Math.PI * 1.6 + 1) * 5;
      if (x === -17) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function panelShell(ctx, panel, title, subtitle, shakeX) {
  ctx.save();
  ctx.translate(shakeX, 0);
  ctx.fillStyle = 'rgba(6, 18, 22, 0.22)'; // tilted room + side panels stay visible
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#12333d';
  ctx.strokeStyle = '#c9973f';
  ctx.lineWidth = 3;
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 18);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#0b222a';
  roundRect(ctx, panel.x + 10, panel.y + 10, panel.w - 20, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#f4ead5';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, panel.x + 28, panel.y + 42);
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillStyle = '#b8d4d8';
  ctx.fillText(subtitle, panel.x + 28, panel.y + 64);
  const close = panelCloseRect(panel);
  ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 2.4;
  roundRect(ctx, close.x, close.y, close.w, close.h, 8); ctx.stroke();
  ctx.fillStyle = '#f4ead5'; ctx.font = 'bold 19px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('×', close.x + close.w / 2, close.y + 24);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Lock 1 panel: a great brass dial that turns to each symbol clicked.
// Juri fix 2: this is the brief-checklist closeup — dial huge, the
// star-chart order repeated as a strip on the panel, keypad visible
// in the tilted room beside it, inventory along the bottom.
export function drawDialPanel(ctx, state, view) {
  const p = DIAL_PANEL;
  panelShell(ctx, p, 'LOCK 1 · SYMBOL DIAL', state.flags.safeOpen ? 'Open — the crank was the treasure.' : 'Turn the dial in the star chart\'s order.', view.shakeX);
  ctx.save();
  ctx.translate(view.shakeX, 0);
  // star-chart strip: the clue, on the panel it unlocks
  ctx.fillStyle = '#0b222a';
  ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 2.4;
  roundRect(ctx, p.x + 28, p.y + 88, p.w - 56, 64, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e9c46a'; ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('STAR CHART', p.x + 44, p.y + 126);
  if (state.flags.clueSeen) {
    state.config.symbolOrder.forEach((symbol, i) => {
      const sx = p.x + 196 + i * 72;
      drawDialSymbol(ctx, symbol, sx, p.y + 114, 44, '#ffe9a8');
      ctx.fillStyle = '#f4ead5'; ctx.font = 'bold 12.5px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText(SYMBOL_NAMES[symbol], sx, p.y + 144);
      if (i < 3) { ctx.fillStyle = '#e9c46a'; ctx.font = 'bold 22px Georgia, serif'; ctx.fillText('›', sx + 36, p.y + 122); }
    });
  } else {
    ctx.fillStyle = '#b8d4d8'; ctx.font = 'italic 17px Georgia, serif';
    ctx.fillText('— unread. Find the chart on the wall. —', p.x + 196, p.y + 126);
  }
  const cx = p.x + 150;
  const cy = p.y + 302;
  ctx.fillStyle = '#0b222a';
  ctx.beginPath(); ctx.arc(cx, cy, 118, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = '#7a5a24'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 100, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = i % 6 === 0 ? 5 : 2.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 106, cy + Math.sin(a) * 106);
    ctx.lineTo(cx + Math.cos(a) * 116, cy + Math.sin(a) * 116);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(view.dialAngle);
  ctx.fillStyle = '#e9c46a';
  ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(13, -66); ctx.lineTo(-13, -66); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#c9973f';
  ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#264653'; ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('SAFE', cx, cy + 6);
  // sequence slots, big
  for (let i = 0; i < 4; i++) {
    const sx = p.x + 52 + i * 56;
    const sy = p.y + 452;
    ctx.fillStyle = view.flash === 'bad' ? '#7a2e35' : view.flash === 'good' ? '#2e7d5b' : '#0b222a';
    ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 2.4;
    roundRect(ctx, sx, sy, 48, 48, 10); ctx.fill(); ctx.stroke();
    if (view.dialEntry[i]) drawDialSymbol(ctx, view.dialEntry[i], sx + 24, sy + 24, 34, '#f4ead5');
  }
  // Vonis-2 perintah 3: the keypad, close up and readable, beside the
  // dial — lock 4 previewed on lock 1's panel, digits legible, no
  // dead dark corner left in the modal.
  {
    const kx = p.x + 272; const ky = p.y + 404; const kw = 214; const kh = 88;
    ctx.fillStyle = '#0b222a';
    ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 2.4;
    roundRect(ctx, kx, ky, kw, kh, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e9c46a'; ctx.font = 'bold 13.5px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillText('KEYPAD · LOCK 4', kx + 10, ky + 22);
    ctx.fillStyle = '#07181e';
    roundRect(ctx, kx + 140, ky + 7, 62, 22, 6); ctx.fill();
    ctx.fillStyle = '#f4ead5'; ctx.font = 'bold 15px "Courier New", monospace'; ctx.textAlign = 'center';
    ctx.fillText(state.flags.keypadOk ? 'OPEN' : '· · · ·', kx + 171, ky + 23);
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⏎'];
    keys.forEach((key, i) => {
      const cellX = kx + 8 + (i % 6) * 33;
      const cellY = ky + 36 + Math.floor(i / 6) * 26;
      ctx.fillStyle = key === '⏎' ? '#1d5c43' : '#1d4a56';
      ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 1.4;
      roundRect(ctx, cellX, cellY, 30, 22, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f4ead5'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText(key, cellX + 15, cellY + 16);
    });
  }
  for (const btn of dialSymbolButtons()) {
    const hot = view.hoverId === btn.id;
    ctx.fillStyle = hot ? '#1d4a56' : '#0f2c36';
    ctx.strokeStyle = hot ? '#ffe9a8' : '#c9973f';
    ctx.lineWidth = hot ? 3.6 : 2.4;
    roundRect(ctx, btn.rect.x, btn.rect.y, btn.rect.w, btn.rect.h, 16); ctx.fill(); ctx.stroke();
    drawDialSymbol(ctx, btn.symbol, btn.rect.x + btn.rect.w / 2, btn.rect.y + 44, 62, '#e9c46a');
    ctx.fillStyle = '#f4ead5'; ctx.font = 'bold 18px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(SYMBOL_NAMES[btn.symbol], btn.rect.x + btn.rect.w / 2, btn.rect.y + 92);
  }
  ctx.restore();
}
// Lock 4 panel: keypad display, digit grid, and the brass-key slot status.
export function drawKeypadPanel(ctx, state, view) {
  const p = KEYPAD_PANEL;
  panelShell(ctx, p, 'LOCK 4 · DOOR KEYPAD', 'Four digits read through the brass lens, then the key.', view.shakeX);
  ctx.save();
  ctx.translate(view.shakeX, 0);
  const display = view.keypadEntry.padEnd(4, '·').split('').join(' ');
  ctx.fillStyle = view.flash === 'bad' ? '#7a2e35' : state.flags.keypadOk ? '#2e7d5b' : '#07181e';
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 2.6;
  roundRect(ctx, p.x + 56, p.y + 92, 348, 58, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f4ead5'; ctx.font = 'bold 38px "Courier New", monospace'; ctx.textAlign = 'center';
  ctx.fillText(state.flags.keypadOk ? 'OPEN' : display, p.x + 230, p.y + 134);
  for (const btn of keypadButtons()) {
    const hot = view.hoverId === btn.id;
    ctx.fillStyle = btn.key === '⏎' ? (hot ? '#2e7d5b' : '#1d5c43') : hot ? '#1d4a56' : '#0f2c36';
    ctx.strokeStyle = hot ? '#ffe9a8' : '#c9973f';
    ctx.lineWidth = hot ? 3.2 : 2;
    roundRect(ctx, btn.rect.x, btn.rect.y, btn.rect.w, btn.rect.h, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f4ead5'; ctx.font = 'bold 30px Georgia, serif';
    ctx.fillText(btn.key === '⏎' ? 'ENTER' : btn.key, btn.rect.x + btn.rect.w / 2, btn.rect.y + 40);
  }
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = state.flags.keyTaken ? '#9fe8b8' : '#e8a0a0';
  ctx.fillText(
    state.flags.keyTaken
      ? (state.flags.winchCharged
        ? '◆ Key in hand, winch charged — after green, the door hauls open sideways.'
        : '◆ Brass key in hand — after green, turn upside-down, click the door.')
      : '◆ No brass key yet. Leap for the ledge, or let it fall twice.',
    p.x + p.w / 2, p.y + p.h - 20,
  );
  ctx.restore();
}

// Lock 3 panel: the counterweight scale upside-down, and the decision.
// Arm the notch the token's tally marks name, then ROUTE the oil the
// counterweight displaces: pump it out to Wren (+2 pips, bright four-
// turn escape) or keep it (lens lantern + door winch charged, leap for
// the ledge key, out in two turns in her dimming light). The sand gauge
// prices the leap before you choose. See puzzles.js weighToken/leapForKey.
export function drawScalePanel(ctx, state, view) {
  const p = SCALE_PANEL;
  // Juri fix 4: the balance is the picture — huge beam and pans, text
  // cut to the decision, PUMP (green) vs KEEP (burnt orange) shouting.
  panelShell(ctx, p, 'LOCK 3 · COUNTERWEIGHT SCALE', state.config.theme.order === 'long' ? 'LONG ORDER — two decisions, neither undone.' : 'Two decisions, neither undone.', view.shakeX);
  ctx.save();
  ctx.translate(view.shakeX, 0);
  const cx = p.x + p.w / 2;
  const beamY = p.y + 132;
  const armed = view.scaleNotch ?? null;
  const tip = view.flash === 'bad' ? 0.16 : state.flags.scaleOpen ? 0 : armed ? 0.02 : 0.06;
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, beamY); ctx.lineTo(cx, beamY + 104); ctx.stroke();
  ctx.fillStyle = '#c9973f';
  ctx.beginPath(); ctx.arc(cx, beamY, 16, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(cx, beamY);
  ctx.rotate(tip);
  ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(-232, 0); ctx.lineTo(232, 0); ctx.stroke();
  for (const side of [-1, 1]) {
    const px = side * 208;
    ctx.strokeStyle = '#b8d4d8'; ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(px, 0); ctx.lineTo(px - 48, 70);
    ctx.moveTo(px, 0); ctx.lineTo(px + 48, 70);
    ctx.stroke();
    ctx.fillStyle = '#7a5a24';
    ctx.beginPath(); ctx.arc(px, 70, 54, 0.15 * Math.PI, 0.85 * Math.PI); ctx.fill();
  }
  ctx.fillStyle = '#5a6b73'; ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.arc(-208, 52, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#f4ead5'; ctx.lineWidth = 4.6;
  for (let i = 0; i < state.config.tokenWeight; i++) {
    const tx = -208 + (i - (state.config.tokenWeight - 1) / 2) * 15;
    ctx.beginPath(); ctx.moveTo(tx, 36); ctx.lineTo(tx, 68); ctx.stroke();
  }
  ctx.fillStyle = '#8a5a1e'; ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3.6;
  roundRect(ctx, 172, 16, 72, 56, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 20px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('OIL', 208, 42);
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(`${pumpPips(state)} PIPS`, 208, 62);
  ctx.restore();
  const dumped = state.flags.sandDumped;
  const cushioned = !dumped && state.sandSide > 0;
  ctx.font = 'bold 19px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = dumped ? '#ffb27a' : cushioned ? '#9fe8b8' : '#e8a0a0';
  ctx.fillText(
    dumped ? 'SAND SPENT — ledge bare' : cushioned ? 'SAND HEAPED — leap −1 pip' : 'SAND AWAY — leap −2 pips',
    cx, p.y + 268,
  );
  const sandBtn = scaleSandButton();
  const sandHot = view.hoverId === sandBtn.id && !dumped;
  ctx.fillStyle = dumped ? '#3a2c14' : sandHot ? '#8a5a1e' : '#5c421c';
  ctx.strokeStyle = dumped ? '#7a5a24' : sandHot ? '#ffe9a8' : '#e9c46a';
  ctx.lineWidth = sandHot ? 3.6 : 2.6;
  roundRect(ctx, sandBtn.rect.x, sandBtn.rect.y, sandBtn.rect.w, sandBtn.rect.h, 12);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = dumped ? '#c9a86a' : '#ffe9a8';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText(
    dumped ? `✓ SAND DUMPED · pump +${pumpPips(state)} · net +1` : `DUMP THE SAND?  −1 now · pump +${pumpPips(state) + 2} · net +1`,
    cx, sandBtn.rect.y + 32,
  );
  for (const btn of scaleNotchButtons()) {
    const hot = view.hoverId === btn.id;
    const isArmed = armed === btn.notch;
    ctx.fillStyle = isArmed ? '#8a5a1e' : hot ? '#1d4a56' : '#0f2c36';
    ctx.strokeStyle = isArmed || hot ? '#ffe9a8' : '#c9973f';
    ctx.lineWidth = isArmed || hot ? 3.6 : 2.4;
    roundRect(ctx, btn.rect.x, btn.rect.y, btn.rect.w, btn.rect.h, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f4ead5'; ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText('I'.repeat(btn.notch), btn.rect.x + btn.rect.w / 2, btn.rect.y + 34);
    ctx.font = 'bold 14px Georgia, serif'; ctx.fillStyle = isArmed ? '#ffe9a8' : '#b8d4d8';
    ctx.fillText(isArmed ? `NOTCH ${btn.notch} ARMED` : `NOTCH ${btn.notch}`, btn.rect.x + btn.rect.w / 2, btn.rect.y + 54);
  }
  const turns = routeTurns(state.config.theme);
  const routes = [
    {
      btn: scaleRouteButtons()[0],
      title: `PUMP TO WREN +${pumpPips(state)}`,
      lines: ['Her lamp flares bright.', `Out in ${turns.pump} turns.`],
      fill: '#14532d', hotFill: '#1d7a43',
    },
    {
      btn: scaleRouteButtons()[1], title: 'KEEP THE OIL +0',
      lines: ['Lens + winch charged.', `Leap out in ${turns.leap} turns.`],
      fill: '#7c2d12', hotFill: '#9a3412',
    },
  ];
  for (const r of routes) {
    const hot = view.hoverId === r.btn.id;
    const ready = armed !== null;
    ctx.fillStyle = ready ? (hot ? r.hotFill : r.fill) : '#12262e';
    ctx.strokeStyle = ready ? (hot ? '#ffffff' : '#ffe9a8') : '#3d5a63';
    ctx.lineWidth = hot && ready ? 4 : 3;
    roundRect(ctx, r.btn.rect.x, r.btn.rect.y, r.btn.rect.w, r.btn.rect.h, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ready ? '#ffffff' : '#6d8a91';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText(r.title, r.btn.rect.x + r.btn.rect.w / 2, r.btn.rect.y + 42);
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillStyle = ready ? '#ffe9a8' : '#55707a';
    r.lines.forEach((line, i) => {
      ctx.fillText(line, r.btn.rect.x + r.btn.rect.w / 2, r.btn.rect.y + 72 + i * 23);
    });
  }
  ctx.restore();
}
