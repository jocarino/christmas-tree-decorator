// STUB — replaced by the tree subagent.
export const TREE_TYPES = [{ id: 'fir', name: 'Fir', defaults: { color: '#2f6b3a', snow: 0 } }];
export const POTS = [{ id: 'terracotta', name: 'Terracotta pot', defaultColor: '#b5532f' }];
export function getTreeGeom(tree) {
  const height = 300 + tree.height * 380, width = 200 + tree.width * 300;
  const floorY = 830, baseY = floorY - 70, topY = baseY - height, cx = 800;
  const halfWidthAt = (v) => (width / 2) * Math.max(0, Math.min(1, v));
  return { cx, topY, baseY, floorY, height, width, halfWidthAt,
    contains: (x, y) => { const v = (y - topY) / height; return v >= 0 && v <= 1 && Math.abs(x - cx) <= halfWidthAt(v); } };
}
export function drawTree(ctx, tree) {
  const g = getTreeGeom(tree);
  ctx.fillStyle = tree.potColor; ctx.fillRect(g.cx - 50, g.baseY, 100, g.floorY - g.baseY);
  ctx.fillStyle = tree.color; ctx.beginPath(); ctx.moveTo(g.cx, g.topY); ctx.lineTo(g.cx + g.width / 2, g.baseY); ctx.lineTo(g.cx - g.width / 2, g.baseY); ctx.fill();
}
