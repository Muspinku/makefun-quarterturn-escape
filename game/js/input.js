// input.js — mouse and keyboard, mapped to named actions. Hit-testing uses
// the same geometry render.js draws: panel buttons first, then the upright
// HUD, then the room itself with the mouse rotated back into room space.
import { ROOM, roomHotspots, screenToRoom, pointInRect } from './room.js';
import { DIAL_PANEL, KEYPAD_PANEL, SCALE_PANEL, dialSymbolButtons, keypadButtons, scaleNotchButtons, scaleRouteButtons, scaleSandButton, panelCloseRect } from './locks.js';
import { leapOilCost, sandCushioned, pumpPips } from './state.js';
import { inventorySlotRect } from './inventory.js';
import { UI_BUTTONS } from './render.js';
import { depthButtons, SEAL_DEFS, TOOL_DEFS, depthFlags, knockAvailable } from './depth.js';
import { routeTurns } from './seed.js';

// What is under the cursor right now: { id, label } or null.
export function pickAt(state, view, px, py) {
  if (state.flags.escaped) {
    return pointInRect(px, py, UI_BUTTONS.nextRun.rect)
      ? { id: 'next-run', label: 'Next run — a new seeded vault' } : null;
  }
  if (view.panel === 'dial') {
    if (pointInRect(px, py, panelCloseRect(DIAL_PANEL))) return { id: 'close-panel', label: 'Close (Esc)' };
    for (const btn of dialSymbolButtons()) {
      if (pointInRect(px, py, btn.rect)) return { id: btn.id, label: `Turn dial to ${btn.symbol.toUpperCase()}` };
    }
    return null;
  }
  if (view.panel === 'keypad') {
    if (pointInRect(px, py, panelCloseRect(KEYPAD_PANEL))) return { id: 'close-panel', label: 'Close (Esc)' };
    for (const btn of keypadButtons()) {
      if (pointInRect(px, py, btn.rect)) return { id: btn.id, label: btn.key === '⏎' ? 'Enter code' : `Key ${btn.key}` };
    }
    return null;
  }
  if (view.panel === 'scale') {
    if (pointInRect(px, py, panelCloseRect(SCALE_PANEL))) return { id: 'close-panel', label: 'Close (Esc)' };
    if (pointInRect(px, py, scaleSandButton().rect)) {
      return {
        id: 'sand-dump',
        label: state.flags.sandDumped
          ? `Sand already spent — flicker paid, pump displaces +${pumpPips(state)} gross (net +1), ledge bare, lens grit`
          : `Dump the sand: flicker −1 now, pump displaces +${pumpPips(state) + 2} gross (net +1), cushion gone, grit −1`,
      };
    }
    for (const btn of scaleNotchButtons()) {
      if (pointInRect(px, py, btn.rect)) return { id: btn.id, label: `Arm notch ${btn.notch}` };
    }
    for (const btn of scaleRouteButtons()) {
      if (pointInRect(px, py, btn.rect)) {
        return {
          id: btn.id,
          label: btn.route === 'pump'
            ? (state.flags.sandDumped ? `Pump sand + oil to Wren — blazing, ${routeTurns(state.config.theme).pump} turns` : `Pump the oil to Wren — bright, ${routeTurns(state.config.theme).pump} turns`)
            : (state.flags.sandDumped ? `Keep the oil — winch route, ${routeTurns(state.config.theme).winch} turns (leap is bare)` : `Keep the oil — lens + winch charged, leap in ${routeTurns(state.config.theme).leap} turns`),
        };
      }
    }
    return null;
  }
  if (state.flags.tokenTaken) {
    for (const btn of depthButtons()) {
      if (pointInRect(px, py, btn.rect)) {
        const d = depthFlags(state);
        const def = btn.kind === 'seal' ? SEAL_DEFS[btn.key] : TOOL_DEFS[btn.key];
        const chosenTool = btn.kind === 'tool' && d.tool === btn.key && !d.toolUsed;
        return {
          id: chosenTool ? 'tool:use' : btn.id,
          label: chosenTool
            ? `Use the ${def.name}: ${def.promise} — price: ${def.price}`
            : `${def.name}: ${def.promise} — price: ${def.price}`,
        };
      }
    }
  }
  if (pointInRect(px, py, UI_BUTTONS.knock.rect)) {
    const d = depthFlags(state);
    return {
      id: 'knock',
      label: d.knocked
        ? 'She answered: +2 poured, pump −2, cushion scattered'
        : knockAvailable(state)
          ? 'KNOCK: Wren answers +2 now — pump −2, next turn dims double, cushion scattered (order vs tool priced exact)'
          : 'Knock at the drawer, before you turn away — she answers +2, pump −2',
    };
  }
  for (const btn of [UI_BUTTONS.rotateLeft, UI_BUTTONS.rotateRight, UI_BUTTONS.hint, UI_BUTTONS.restart]) {
    if (pointInRect(px, py, btn.rect)) return { id: btn.id, label: btn.label };
  }
  for (let i = 0; i < state.items.length; i++) {
    if (pointInRect(px, py, inventorySlotRect(i))) {
      return { id: `item:${state.items[i]}`, label: view.selectedItem === state.items[i] ? 'Selected — now click what it works on' : 'Select item, then click its target' };
    }
  }
  if (state.flags.keyStage >= 1 && !state.flags.keyTaken && view.keyEntity) {
    if (Math.hypot(px - view.keyEntity.x, py - view.keyEntity.y) < 76) {
      return state.flags.keyStage === 1
        ? {
          id: 'leap-key',
          label: `LEAP for the ledge key — sloshes −${leapOilCost(state)} pip${leapOilCost(state) === 1 ? '' : 's'} of Wren's oil${sandCushioned(state) ? ' (sand cushion)' : ' (bare iron)'}`,
        }
        : { id: 'fallen-key', label: 'Brass key — pick it up' };
    }
  }
  if (px >= ROOM.x && px <= ROOM.x + ROOM.size && py >= ROOM.y && py <= ROOM.y + ROOM.size) {
    const roomPoint = screenToRoom(px, py, view.angle);
    // keypad and clue are small: test them before the big furniture
    const spots = roomHotspots(state);
    const small = ['keypad', 'clue', 'scale', 'sand'];
    const ordered = [...spots.filter((h) => small.includes(h.id)),
      ...spots.filter((h) => !small.includes(h.id))];
    for (const spot of ordered) {
      if (pointInRect(roomPoint.x, roomPoint.y, spot.rect)) return { id: spot.id, label: spot.label };
    }
  }
  return null;
}

export function attachInput(canvas, app) {
  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('mousemove', (event) => {
    const point = toCanvas(event);
    app.onHover(point.x, point.y);
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = toCanvas(event);
    app.onClick(point.x, point.y);
  });
  canvas.addEventListener('touchstart', (event) => {
    const touch = event.changedTouches[0];
    const point = toCanvas(touch);
    app.onClick(point.x, point.y);
    event.preventDefault();
  }, { passive: false });
  window.addEventListener('keydown', (event) => {
    app.onKey(event.key);
    if (['ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
  });
}
