// inventory.js — what the vault has given up so far. The bar is always on
// screen (bottom of the frame), each slot an icon plus a readable name, so a
// screenshot always shows progress. Icons are drawn, never loaded.

export const ITEM_DEFS = {
  'brass-token': { name: 'Brass Token', blurb: 'Stamped: QUARTERTURN. A souvenir, or a warning.' },
  'crank-handle': { name: 'Crank Handle', blurb: 'Square-shanked. Fits the great ring.' },
  'code-paper': { name: 'Code Paper', blurb: 'Four digits in a stranger\'s hand.' },
  'brass-key': { name: 'Brass Key', blurb: 'Warm from the fall. Fits the round door.' },
};

export const INVENTORY_BAR = { x: 16, y: 638, w: 1248, h: 66, slotW: 210, slotH: 50, gap: 10 };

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
  } else if (itemId === 'code-paper') {
    ctx.fillStyle = '#f4ead5'; ctx.strokeStyle = '#8a5a3b';
    ctx.fillRect(-13, -16, 26, 32); ctx.strokeRect(-13, -16, 26, 32);
    ctx.strokeStyle = '#264653'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(-8, -7 + i * 8); ctx.lineTo(8, -7 + i * 8); ctx.stroke();
    }
  } else { // brass-token
    ctx.fillStyle = '#e9c46a'; ctx.strokeStyle = '#8a5a3b';
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#264653'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, 8, Math.PI * 0.2, Math.PI * 1.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, -7); ctx.lineTo(12, -12); ctx.stroke();
  }
  ctx.restore();
}

export function itemName(itemId) {
  return ITEM_DEFS[itemId]?.name ?? itemId;
}
