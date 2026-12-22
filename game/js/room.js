// room.js — the vault's floor plan: one square room, drawn in room space and
// rotated as a whole, plus the twelve loose objects gravity throws around.
// Hotspots live in room space; input.js rotates the mouse back into it.

export const VIEW_W = 1280;
export const VIEW_H = 720;
// Juri-bayangan fix 1 + Vonis-2 perintah 6: the room is the product,
// so it owns the frame. 620px of the 1280 width (height-bound: HUD
// above, inventory below), side panels trimmed to pay for it.
// Interior stays 552 room-space units; ROOM_SCALE maps them onto the
// bigger screen square.
export const ROOM = { x: 330, y: 44, size: 620 };
export const ROOM_CENTER = { x: ROOM.x + ROOM.size / 2, y: ROOM.y + ROOM.size / 2 };
export const ROOM_UNITS = 552;
export const ROOM_SCALE = ROOM.size / ROOM_UNITS;

// Furniture rectangles in room space (0..552), named for the outline.
export const FURNITURE = {
  shelf: { x: 30, y: 84, w: 152, h: 88 },
  // Wren's porthole is a hero surface, not a detail: big enough that her
  // face, her scarf and the lamp your turns are spending read in one frame.
  porthole: { x: 382, y: 44, w: 146, h: 146 },
  safe: { x: 34, y: 356, w: 140, h: 140 },
  desk: { x: 196, y: 430, w: 204, h: 92 },
  drawer: { x: 226, y: 446, w: 144, h: 52 },
  chest: { x: 252, y: 372, w: 118, h: 62 },
  crankRing: { x: 216, y: 190, w: 120, h: 120 },
  // door wheel pulled in from the wall edge so the whole ring stays in
  // frame on every orientation (cover shot included), keypad clear of it
  door: { x: 356, y: 196, w: 172, h: 236 },
  keypad: { x: 502, y: 250, w: 44, h: 108 },
  crates: { x: 34, y: 250, w: 84, h: 92 },
  rug: { x: 150, y: 500, w: 252, h: 34 },
  // The counterweight scale hangs from the ceiling beam: useless upright,
  // standing on the floor only when the vault is fully upside-down. Its
  // dropped counterweight displaces the oil you must route — to Wren, or
  // kept for the lens lantern and door winch.
  scale: { x: 196, y: 30, w: 168, h: 104 },
  // Sand ballast tank on the pipe wall: pours with every turn's direction
  // and heaps under the key ledge — or leaves it bare iron. It prices
  // the leap, so it is drawn big and labelled with its current price.
  sandTank: { x: 30, y: 180, w: 66, h: 64 },
};

// The 12 places the star-chart clue can hang (seed: clueSpot).
export const CLUE_SPOTS = [
  { x: 138, y: 196 }, { x: 276, y: 104 }, { x: 414, y: 196 },
  { x: 92, y: 306 }, { x: 276, y: 168 }, { x: 452, y: 150 },
  { x: 104, y: 330 }, { x: 298, y: 404 }, { x: 470, y: 452 },
  { x: 150, y: 478 }, { x: 276, y: 52 }, { x: 276, y: 250 },
];

// The 8 places the brass key can hide (seed: keySpot); screenX is where it
// lands after its second fall, on the lens wall.
export const KEY_SPOTS = [
  { x: 228, y: 96, screenX: 430 }, { x: 104, y: 348, screenX: 470 },
  { x: 300, y: 438, screenX: 560 }, { x: 298, y: 380, screenX: 610 },
  { x: 454, y: 170, screenX: 700 }, { x: 66, y: 210, screenX: 390 },
  { x: 76, y: 242, screenX: 660 }, { x: 196, y: 508, screenX: 520 },
];

// Twelve loose objects: the room's small change, thrown by every rotation.
export const LOOSE_OBJECTS = [
  { id: 'book-red', kind: 'book', color: '#a63d40', w: 53, h: 19 },
  { id: 'book-teal', kind: 'book', color: '#2e7d7b', w: 46, h: 17 },
  { id: 'bottle', kind: 'bottle', color: '#7fb069', w: 22, h: 53 },
  { id: 'cup', kind: 'cup', color: '#e8dcc3', w: 31, h: 25 },
  { id: 'gear', kind: 'gear', color: '#c9973f', w: 40, h: 40 },
  { id: 'coin', kind: 'coin', color: '#e9c46a', w: 25, h: 25 },
  { id: 'scroll', kind: 'scroll', color: '#efe3c2', w: 56, h: 19 },
  { id: 'candle', kind: 'candle', color: '#f4ead5', w: 19, h: 40 },
  { id: 'wrench', kind: 'wrench', color: '#9db4c0', w: 53, h: 16 },
  { id: 'gem', kind: 'gem', color: '#5ec8d8', w: 28, h: 28 },
  { id: 'box', kind: 'box', color: '#8a5a3b', w: 46, h: 37 },
  { id: 'ball', kind: 'ball', color: '#c1666b', w: 31, h: 31 },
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
    { id: 'drawer', label: state.flags.drawerOpen ? 'Gravity drawer — token + Wren\'s note' : 'Desk drawer — its wall must become the floor', rect: FURNITURE.drawer },
    { id: 'scale', label: state.flags.scaleOpen ? (state.flags.oilRoute === 'pump' ? 'Scale — oil pumped to Wren' : 'Scale — oil kept: lens + winch charged') : 'Counterweight scale — weigh upside-down, route the oil', rect: FURNITURE.scale },
    { id: 'sand', label: state.flags.sandDumped ? 'Sand spent — flicker paid, pump repriced on the rail (net +1), ledge bare, lens grit' : 'Sand ballast — cushion, or dump it (net +1 pump) and lose the cushion', rect: FURNITURE.sandTank },
    { id: 'door', label: state.flags.doorOpen ? 'Open door — ESCAPE' : state.flags.winchCharged ? 'Door — winch charged: hauls open sideways' : 'Ceiling door — opens only upside-down', rect: FURNITURE.door },
    { id: 'keypad', label: 'Door keypad — four digits', rect: FURNITURE.keypad },
    { id: 'shelf', label: 'Shelf of bottles and ledgers', rect: FURNITURE.shelf },
    { id: 'porthole', label: 'Porthole — Wren and her lamp, outside', rect: FURNITURE.porthole },
    { id: 'chest', label: 'Sliding chest — heavy, loose', rect: FURNITURE.chest },
  ];
}

export function pointInRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

// Screen point -> room space, undoing the vault's current rotation.
export function screenToRoom(px, py, angleRad) {
  const dx = (px - ROOM_CENTER.x) / ROOM_SCALE;
  const dy = (py - ROOM_CENTER.y) / ROOM_SCALE;
  const cos = Math.cos(-angleRad);
  const sin = Math.sin(-angleRad);
  return {
    x: dx * cos - dy * sin + ROOM_UNITS / 2,
    y: dx * sin + dy * cos + ROOM_UNITS / 2,
  };
}

// Room-space point -> screen, for particles and the fallen key's sparkle.
export function roomToScreen(rx, ry, angleRad) {
  const dx = (rx - ROOM_UNITS / 2) * ROOM_SCALE;
  const dy = (ry - ROOM_UNITS / 2) * ROOM_SCALE;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return {
    x: ROOM_CENTER.x + dx * cos - dy * sin,
    y: ROOM_CENTER.y + dx * sin + dy * cos,
  };
}
