// locks.js — the panels a player actually touches: the safe's symbol dial
// (lock 1), the counterweight scale notches (lock 3) and the door keypad
// (lock 4). Geometry is exported so
// input.js hit-tests exactly what render.js draws. Wrong tries shake and
// flash red; right ones click green and spill particles (see main.js).
import { DIAL_SYMBOLS, SYMBOL_NAMES, routeTurns } from './seed.js';
import { pumpPips } from './state.js';

export const DIAL_PANEL = { x: 380, y: 138, w: 520, h: 440 };
export const KEYPAD_PANEL = { x: 410, y: 118, w: 460, h: 480 };
// The scale panel is the two-decision panel: dump the sand or keep its
// cushion, arm the notch, then route the oil.
export const SCALE_PANEL = { x: 326, y: 84, w: 560, h: 502 };

export function dialSymbolButtons() {
  return DIAL_SYMBOLS.map((symbol, i) => ({
    id: `dial:${symbol}`,
    symbol,
    rect: { x: DIAL_PANEL.x + 268 + (i % 2) * 116, y: DIAL_PANEL.y + 150 + Math.floor(i / 2) * 116, w: 104, h: 104 },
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
    rect: { x: SCALE_PANEL.x + 96 + i * 128, y: SCALE_PANEL.y + 276, w: 112, h: 56 },
  }));
}

// Decision one: spend the sand into the counterweight (flicker −1 now,
// pump displaces +2 more gross = net +1 under current commitments,
// leap cushion gone, grit on the lens) or keep it heaped under the ledge.
export function scaleSandButton() {
  return {
    id: 'sand-dump',
    rect: { x: SCALE_PANEL.x + 28, y: SCALE_PANEL.y + 228, w: 504, h: 40 },
  };
}

// The two ways the displaced oil can go. Decision two: her light, or
// your shortcut. No undo either way.
export function scaleRouteButtons() {
  return [
    {
      id: 'route:pump', route: 'pump',
      rect: { x: SCALE_PANEL.x + 28, y: SCALE_PANEL.y + 342, w: 248, h: 100 },
    },
    {
      id: 'route:keep', route: 'keep',
      rect: { x: SCALE_PANEL.x + 284, y: SCALE_PANEL.y + 342, w: 248, h: 100 },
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
  ctx.fillStyle = 'rgba(6, 18, 22, 0.38)'; // side panels stay readable behind the decision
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
  ctx.font = 'bold 27px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, panel.x + 28, panel.y + 42);
  ctx.font = '16px Georgia, serif';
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
export function drawDialPanel(ctx, state, view) {
  const p = DIAL_PANEL;
  panelShell(ctx, p, 'LOCK 1 · SYMBOL DIAL SAFE', 'Turn the dial in the star chart\'s order. Keys 1–4 work too.', view.shakeX);
  ctx.save();
  ctx.translate(view.shakeX, 0);
  const cx = p.x + 138;
  const cy = p.y + 252;
  ctx.fillStyle = '#0b222a';
  ctx.beginPath(); ctx.arc(cx, cy, 104, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = '#7a5a24'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 88, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = i % 6 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 94, cy + Math.sin(a) * 94);
    ctx.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(view.dialAngle);
  ctx.fillStyle = '#e9c46a';
  ctx.beginPath(); ctx.moveTo(0, -84); ctx.lineTo(11, -58); ctx.lineTo(-11, -58); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#c9973f';
  ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#264653'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('SAFE', cx, cy + 5);
  // sequence slots
  for (let i = 0; i < 4; i++) {
    const sx = p.x + 66 + i * 50;
    const sy = p.y + 382;
    ctx.fillStyle = view.flash === 'bad' ? '#7a2e35' : view.flash === 'good' ? '#2e7d5b' : '#0b222a';
    ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 2;
    roundRect(ctx, sx, sy, 42, 42, 9); ctx.fill(); ctx.stroke();
    if (view.dialEntry[i]) drawDialSymbol(ctx, view.dialEntry[i], sx + 21, sy + 21, 30, '#f4ead5');
  }
  for (const btn of dialSymbolButtons()) {
    const hot = view.hoverId === btn.id;
    ctx.fillStyle = hot ? '#1d4a56' : '#0f2c36';
    ctx.strokeStyle = hot ? '#ffe9a8' : '#c9973f';
    ctx.lineWidth = hot ? 3.4 : 2.2;
    roundRect(ctx, btn.rect.x, btn.rect.y, btn.rect.w, btn.rect.h, 14); ctx.fill(); ctx.stroke();
    drawDialSymbol(ctx, btn.symbol, btn.rect.x + 52, btn.rect.y + 42, 52, '#e9c46a');
    ctx.fillStyle = '#f4ead5'; ctx.font = 'bold 16px Georgia, serif';
    ctx.fillText(SYMBOL_NAMES[btn.symbol], btn.rect.x + 52, btn.rect.y + 88);
  }
  ctx.fillStyle = '#b8d4d8'; ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText(state.flags.clueSeen ? 'The chart order is in your log, left.' : 'You have not read the chart yet…', p.x + p.w / 2, p.y + p.h - 18);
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
    ctx.fillStyle = '#f4ead5'; ctx.font = 'bold 27px Georgia, serif';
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
  panelShell(ctx, p, 'LOCK 3 · COUNTERWEIGHT SCALE', state.config.theme.order === 'long' ? 'LONG ORDER: lens wall came first. Two decisions, neither undone.' : 'Two decisions: the sand, then the oil. Neither can be undone.', view.shakeX);
  ctx.save();
  ctx.translate(view.shakeX, 0);
  const cx = p.x + p.w / 2;
  const beamY = p.y + 108;
  const armed = view.scaleNotch ?? null;
  const tip = view.flash === 'bad' ? 0.16 : state.flags.scaleOpen ? 0 : armed ? 0.02 : 0.06;
  // pillar and beam
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, beamY); ctx.lineTo(cx, beamY + 84); ctx.stroke();
  ctx.fillStyle = '#c9973f';
  ctx.beginPath(); ctx.arc(cx, beamY, 13, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(cx, beamY);
  ctx.rotate(tip);
  ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-186, 0); ctx.lineTo(186, 0); ctx.stroke();
  for (const side of [-1, 1]) {
    const px = side * 168;
    ctx.strokeStyle = '#b8d4d8'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(px, 0); ctx.lineTo(px - 38, 56);
    ctx.moveTo(px, 0); ctx.lineTo(px + 38, 56);
    ctx.stroke();
    ctx.fillStyle = '#7a5a24';
    ctx.beginPath(); ctx.arc(px, 56, 42, 0.15 * Math.PI, 0.85 * Math.PI); ctx.fill();
  }
  // the iron token in the left pan, tally marks up
  ctx.fillStyle = '#5a6b73'; ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-168, 42, 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#f4ead5'; ctx.lineWidth = 3.6;
  for (let i = 0; i < state.config.tokenWeight; i++) {
    const tx = -168 + (i - (state.config.tokenWeight - 1) / 2) * 12;
    ctx.beginPath(); ctx.moveTo(tx, 30); ctx.lineTo(tx, 54); ctx.stroke();
  }
  // the displaced oil in the right pan: the thing you are about to route
  ctx.fillStyle = '#8a5a1e'; ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3;
  roundRect(ctx, 138, 14, 60, 46, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('OIL', 168, 36);
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText(`${pumpPips(state)} PIPS`, 168, 52);
  ctx.restore();
  // sand gauge + Wren's pips: the price tag, readable before choosing
  const dumped = state.flags.sandDumped;
  const cushioned = !dumped && state.sandSide > 0;
  ctx.fillStyle = '#f4ead5'; ctx.font = 'italic 15.5px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(`Token: ${state.config.tokenWeightName}, ${state.config.tokenWeight} tally mark${state.config.tokenWeight === 1 ? '' : 's'} · Wren's lamp now ${'●'.repeat(state.wrenOil)}${'○'.repeat(Math.max(0, 8 - state.wrenOil))} ${state.wrenOil} pips`, cx, p.y + 198);
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = dumped ? '#ffb27a' : cushioned ? '#9fe8b8' : '#e8a0a0';
  ctx.fillText(
    dumped
      ? 'SAND SPENT into the counterweight — ledge bare, grit on the lens'
      : cushioned
        ? 'SAND heaped under the ledge — leap costs −1 pip'
        : 'SAND poured away — bare iron, leap costs −2 pips',
    cx, p.y + 218,
  );
  // decision one, on the brass: dump the sand or keep its cushion
  const sandBtn = scaleSandButton();
  const sandHot = view.hoverId === sandBtn.id && !dumped;
  ctx.fillStyle = dumped ? '#3a2c14' : sandHot ? '#8a5a1e' : '#5c421c';
  ctx.strokeStyle = dumped ? '#7a5a24' : sandHot ? '#ffe9a8' : '#e9c46a';
  ctx.lineWidth = sandHot ? 3.4 : 2.4;
  roundRect(ctx, sandBtn.rect.x, sandBtn.rect.y, sandBtn.rect.w, sandBtn.rect.h, 11);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = dumped ? '#c9a86a' : '#ffe9a8';
  ctx.font = 'bold 15.5px Georgia, serif';
  ctx.fillText(
    dumped
      ? `✓ SAND DUMPED — flicker paid · pump displaces +${pumpPips(state)} gross · net +1`
      : `DUMP THE SAND?  flicker −1 now · pump displaces +${pumpPips(state) + 2} gross · net +1`,
    cx, sandBtn.rect.y + 27,
  );
  // notch buttons: arm first
  for (const btn of scaleNotchButtons()) {
    const hot = view.hoverId === btn.id;
    const isArmed = armed === btn.notch;
    ctx.fillStyle = isArmed ? '#8a5a1e' : hot ? '#1d4a56' : '#0f2c36';
    ctx.strokeStyle = isArmed || hot ? '#ffe9a8' : '#c9973f';
    ctx.lineWidth = isArmed || hot ? 3.4 : 2.2;
    roundRect(ctx, btn.rect.x, btn.rect.y, btn.rect.w, btn.rect.h, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f4ead5'; ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText('I'.repeat(btn.notch), btn.rect.x + btn.rect.w / 2, btn.rect.y + 29);
    ctx.font = 'bold 12.5px Georgia, serif'; ctx.fillStyle = isArmed ? '#ffe9a8' : '#b8d4d8';
    ctx.fillText(isArmed ? `NOTCH ${btn.notch} ARMED` : `NOTCH ${btn.notch}`, btn.rect.x + btn.rect.w / 2, btn.rect.y + 48);
  }
  // route buttons: decision two, both prices written on the brass
  const turns = routeTurns(state.config.theme);
  const routes = [
    {
      btn: scaleRouteButtons()[0],
      title: `PUMP TO WREN  +${pumpPips(state)} PIPS`,
      lines: dumped
        ? ['Sand rides the pump down.', 'Rail forecast is exact.', `Door overhead · ${turns.pump} turns`]
        : ['Her lamp flares. Lens reads', 'on its wall, door overhead.', `Rail forecast is exact · ${turns.pump} turns`],
      fill: '#1d5c43', hotFill: '#2e7d5b',
    },
    {
      btn: scaleRouteButtons()[1], title: 'KEEP THE OIL  +0',
      lines: dumped
        ? ['Lens + winch charged, grit', 'on the glass. Flicker paid.', 'Rail forecast is exact.']
        : ['Lens + winch charged. Leap', `for the key, out in ${turns.leap} turns.`, 'Her lamp pays for your speed'],
      fill: '#6d3a1e', hotFill: '#8a4a24',
    },
  ];
  for (const r of routes) {
    const hot = view.hoverId === r.btn.id;
    const ready = armed !== null;
    ctx.fillStyle = ready ? (hot ? r.hotFill : r.fill) : '#12262e';
    ctx.strokeStyle = ready ? (hot ? '#ffe9a8' : '#e9c46a') : '#3d5a63';
    ctx.lineWidth = hot && ready ? 3.6 : 2.4;
    roundRect(ctx, r.btn.rect.x, r.btn.rect.y, r.btn.rect.w, r.btn.rect.h, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ready ? '#f4ead5' : '#6d8a91';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(r.title, r.btn.rect.x + r.btn.rect.w / 2, r.btn.rect.y + 32);
    ctx.font = '15px Georgia, serif';
    ctx.fillStyle = ready ? '#ffe9a8' : '#55707a';
    r.lines.forEach((line, i) => {
      ctx.fillText(line, r.btn.rect.x + r.btn.rect.w / 2, r.btn.rect.y + 56 + i * 19);
    });
  }
  ctx.fillStyle = '#b8d4d8'; ctx.font = 'italic 14.5px Georgia, serif';
  ctx.fillText(armed === null
    ? 'Arm a notch first (keys 1–3). The route you pick cannot be undone.'
    : `Notch ${armed} armed. Now choose where the oil goes — there is no undo.`, cx, p.y + p.h - 14);
  ctx.restore();
}
