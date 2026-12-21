// input.js — mouse and keyboard, mapped to named actions. Hit-testing uses
// the same geometry render.js draws: panel buttons first, then the upright
// HUD, then the room itself with the mouse rotated back into room space.
import { ROOM, roomHotspots, screenToRoom, pointInRect } from './room.js';
import { DIAL_PANEL, KEYPAD_PANEL, dialSymbolButtons, keypadButtons, panelCloseRect } from './locks.js';
import { inventorySlotRect } from './inventory.js';
import { UI_BUTTONS } from './render.js';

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
  for (const btn of [UI_BUTTONS.rotateLeft, UI_BUTTONS.rotateRight, UI_BUTTONS.hint, UI_BUTTONS.restart]) {
    if (pointInRect(px, py, btn.rect)) return { id: btn.id, label: btn.label };
  }
  for (let i = 0; i < state.items.length; i++) {
    if (pointInRect(px, py, inventorySlotRect(i))) {
      return { id: `item:${state.items[i]}`, label: 'Inspect item' };
    }
  }
  if (state.flags.keyRevealed && !state.flags.keyTaken && view.keyEntity) {
    if (Math.hypot(px - view.keyEntity.x, py - view.keyEntity.y) < 42) {
      return { id: 'fallen-key', label: 'Brass key — pick it up' };
    }
  }
  if (px >= ROOM.x && px <= ROOM.x + ROOM.size && py >= ROOM.y && py <= ROOM.y + ROOM.size) {
    const roomPoint = screenToRoom(px, py, view.angle);
    // keypad and clue are small: test them before the big furniture
    const spots = roomHotspots(state);
    const ordered = [...spots.filter((h) => h.id === 'keypad' || h.id === 'clue'),
      ...spots.filter((h) => h.id !== 'keypad' && h.id !== 'clue')];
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
