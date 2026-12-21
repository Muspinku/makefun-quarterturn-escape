// room.js — the vault's floor plan: one square room, drawn in room space and
// rotated as a whole, plus the twelve loose objects gravity throws around.
// Hotspots live in room space; input.js rotates the mouse back into it.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const ROOM = { x: 330, y: 74, size: 552 };
export const ROOM_CENTER = { x: ROOM.x + ROOM.size / 2, y: ROOM.y + ROOM.size / 2 };

// Furniture rectangles in room space (0..552), named for the outline.
export const FURNITURE = {
  shelf: { x: 30, y: 78, w: 216, h: 92 },
  porthole: { x: 398, y: 66, w: 112, h: 112 },
  safe: { x: 34, y: 356, w: 140, h: 140 },
  desk: { x: 196, y: 430, w: 204, h: 92 },
  drawer: { x: 226, y: 446, w: 144, h: 52 },
  chest: { x: 252, y: 386, w: 92, h: 48 },
  crankRing: { x: 216, y: 190, w: 120, h: 120 },
  door: { x: 368, y: 196, w: 172, h: 236 },
  keypad: { x: 508, y: 258, w: 36, h: 92 },
  crates: { x: 34, y: 250, w: 84, h: 92 },
  rug: { x: 150, y: 500, w: 252, h: 34 },
};

// The 12 places the star-chart clue can hang (seed: clueSpot).
export const CLUE_SPOTS = [
  { x: 138, y: 196 }, { x: 276, y: 104 }, { x: 414, y: 196 },
  { x: 92, y: 306 }, { x: 276, y: 168 }, { x: 452, y: 150 },
  { x: 104, y: 330 }, { x: 298, y: 404 }, { x: 470, y: 452 },
  { x: 150, y: 478 }, { x: 276, y: 52 }, { x: 276, y: 250 },
];

// The 8 places the brass key can hide (seed: keySpot); screenX is where it
// lands on the new floor after the first rotation shakes it loose.
export const KEY_SPOTS = [
  { x: 228, y: 96, screenX: 430 }, { x: 104, y: 348, screenX: 470 },
  { x: 300, y: 438, screenX: 560 }, { x: 298, y: 380, screenX: 610 },
  { x: 454, y: 170, screenX: 700 }, { x: 66, y: 210, screenX: 390 },
  { x: 76, y: 242, screenX: 660 }, { x: 196, y: 508, screenX: 520 },
];

// Twelve loose objects: the room's small change, thrown by every rotation.
export const LOOSE_OBJECTS = [
  { id: 'book-red', kind: 'book', color: '#a63d40', w: 34, h: 12 },
  { id: 'book-teal', kind: 'book', color: '#2e7d7b', w: 30, h: 11 },
  { id: 'bottle', kind: 'bottle', color: '#7fb069', w: 14, h: 34 },
  { id: 'cup', kind: 'cup', color: '#e8dcc3', w: 20, h: 16 },
  { id: 'gear', kind: 'gear', color: '#c9973f', w: 26, h: 26 },
  { id: 'coin', kind: 'coin', color: '#e9c46a', w: 16, h: 16 },
  { id: 'scroll', kind: 'scroll', color: '#efe3c2', w: 36, h: 12 },
  { id: 'candle', kind: 'candle', color: '#f4ead5', w: 12, h: 26 },
  { id: 'wrench', kind: 'wrench', color: '#9db4c0', w: 34, h: 10 },
  { id: 'gem', kind: 'gem', color: '#5ec8d8', w: 18, h: 18 },
  { id: 'box', kind: 'box', color: '#8a5a3b', w: 30, h: 24 },
  { id: 'ball', kind: 'ball', color: '#c1666b', w: 20, h: 20 },
];

export function clueSpotPoint(spotIndex) {
  return CLUE_SPOTS[spotIndex % CLUE_SPOTS.length];
}

export function keySpotPoint(spotIndex) {
  return KEY_SPOTS[spotIndex % KEY_SPOTS.length];
}

// Clickable regions in room space, with the label the tooltip shows.
export function roomHotspots(state) {
  const clue = clueSpotPoint(state.config.clueSpot);
  return [
    { id: 'clue', label: 'Star chart — a clue in plain sight', rect: { x: clue.x - 52, y: clue.y - 38, w: 104, h: 76 } },
    { id: 'safe', label: state.flags.safeOpen ? 'Safe (open)' : 'Safe — symbol dial lock', rect: FURNITURE.safe },
    { id: 'crank', label: state.flags.crankInstalled ? 'Crank ring — turn the vault' : 'Great ring — square socket', rect: FURNITURE.crankRing },
    { id: 'drawer', label: state.flags.drawerOpen ? 'Gravity drawer (sprung)' : 'Desk drawer — shut fast', rect: FURNITURE.drawer },
    { id: 'door', label: state.flags.doorOpen ? 'Round door — ESCAPE' : 'Round door — keyhole + bolt', rect: FURNITURE.door },
    { id: 'keypad', label: 'Door keypad — four digits', rect: FURNITURE.keypad },
    { id: 'shelf', label: 'Shelf of bottles and ledgers', rect: FURNITURE.shelf },
    { id: 'porthole', label: 'Porthole — the stars are sideways', rect: FURNITURE.porthole },
    { id: 'chest', label: 'Sliding chest — heavy, loose', rect: FURNITURE.chest },
  ];
}

export function pointInRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

// Screen point -> room space, undoing the vault's current rotation.
export function screenToRoom(px, py, angleRad) {
  const dx = px - ROOM_CENTER.x;
  const dy = py - ROOM_CENTER.y;
  const cos = Math.cos(-angleRad);
  const sin = Math.sin(-angleRad);
  return {
    x: dx * cos - dy * sin + ROOM.size / 2,
    y: dx * sin + dy * cos + ROOM.size / 2,
  };
}

// Room-space point -> screen, for particles and the fallen key's sparkle.
export function roomToScreen(rx, ry, angleRad) {
  const dx = rx - ROOM.size / 2;
  const dy = ry - ROOM.size / 2;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return {
    x: ROOM_CENTER.x + dx * cos - dy * sin,
    y: ROOM_CENTER.y + dx * sin + dy * cos,
  };
}
