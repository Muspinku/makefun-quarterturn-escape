// inventory.js — what the vault has given up so far. Every item is a tool,
// not a souvenir: select it, then click the thing it works on (crank ->
// ring, token -> scale, lens -> chart, key -> ceiling door, note -> read).
// The bar is always on screen, each slot an icon plus a readable name, so a
// screenshot always shows progress. Icons are drawn, never loaded.

export const ITEM_DEFS = {
  'crank-handle': { name: 'Crank Handle', use: 'select → click the ring', blurb: 'Square-shanked. Fits the great ring.' },
  'iron-token': { name: 'Iron Token', use: 'select → click the scale', blurb: 'Tally marks name its notch.' },
  'wren-note': { name: 'Wren\'s Note', use: 'click to read her note', blurb: '"Don\'t spend all my light. — W."' },
  'brass-lens': { name: 'Brass Lens', use: 'select → click the chart', blurb: 'Bends porthole light onto the chart.' },
  'brass-key': { name: 'Brass Key', use: 'select → click the door', blurb: 'Warm from two falls. Fits the door.' },
};

export const INVENTORY_SLOTS = 5;
export const INVENTORY_BAR = { x: 16, y: 638, w: 1248, h: 66, slotW: 204, slotH: 50, gap: 8 };

export function inventorySlotRect(index) {
  return {
    x: INVENTORY_BAR.x + 150 + index * (INVENTORY_BAR.slotW + INVENTORY_BAR.gap),
    y: INVENTORY_BAR.y + 8,
    w: INVENTORY_BAR.slotW,
    h: INVENTORY_BAR.slotH,
  };
}

// Vector icons, drawn centred at (cx, cy) inside a box of `size`.
export function drawItemIcon(ctx, itemId, cx, cy, size) {
  const s = size / 40;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineWidth = 3;
  if (itemId === 'brass-key') {
    ctx.strokeStyle = '#e9c46a'; ctx.fillStyle = '#c9973f';
    ctx.beginPath(); ctx.arc(-10, 0, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(18, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(12, 8); ctx.moveTo(18, 0); ctx.lineTo(18, 10); ctx.stroke();
  } else if (itemId === 'crank-handle') {
    ctx.strokeStyle = '#d9a441'; ctx.fillStyle = '#8a5a3b';
    ctx.beginPath(); ctx.moveTo(-14, 10); ctx.lineTo(-14, -4); ctx.lineTo(8, -4); ctx.stroke();
    ctx.fillRect(6, -12, 10, 18);
    ctx.fillStyle = '#c9973f'; ctx.fillRect(-19, 6, 10, 10);
  } else if (itemId === 'wren-note') {
    ctx.fillStyle = '#f4ead5'; ctx.strokeStyle = '#8a5a3b';
    ctx.fillRect(-13, -16, 26, 32); ctx.strokeRect(-13, -16, 26, 32);
    ctx.strokeStyle = '#264653'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(-8, -7 + i * 8); ctx.lineTo(8, -7 + i * 8); ctx.stroke();
    }
    ctx.fillStyle = '#a63d40';
    ctx.beginPath(); ctx.arc(8, 11, 4, 0, Math.PI * 2); ctx.fill();
  } else if (itemId === 'brass-lens') {
    ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(-3, -3, 13, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(94,200,216,0.45)';
    ctx.beginPath(); ctx.arc(-3, -3, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(6, 6); ctx.lineTo(16, 16); ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(-7, -8, 3, 0, Math.PI * 2); ctx.fill();
  } else { // iron-token
    ctx.fillStyle = '#5a6b73'; ctx.strokeStyle = '#e9c46a';
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#f4ead5'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(-7 + i * 7, -7); ctx.lineTo(-7 + i * 7, 7); ctx.stroke();
    }
  }
  ctx.restore();
}

export function itemName(itemId) {
  return ITEM_DEFS[itemId]?.name ?? itemId;
}
