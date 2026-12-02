// STUB — replaced by the ornaments subagent.
export const ORNAMENTS = [{ id: 'heart', name: 'Heart', category: 'ornaments', kind: 'point', anchor: 'tree', size: 30, opts: { image: null },
  options: [{ key: 'image', label: 'Your image', type: 'image' }],
  icon: (ctx, s) => { ctx.fillStyle = '#e44'; ctx.fillRect(-s / 3, -s / 3, s / 1.5, s / 1.5); },
  draw: (ctx, it) => { ctx.fillStyle = '#e44'; ctx.fillRect(-it.size, -it.size, it.size * 2, it.size * 2); } }];
