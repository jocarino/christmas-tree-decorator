// STUB — replaced by the decorations subagent.
const ball = (ctx, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); };
export const BAUBLES = [{ id: 'red', name: 'Red', category: 'baubles', kind: 'point', anchor: 'tree', size: 22, opts: { color: '#c33' },
  options: [{ key: 'color', label: 'Colour', type: 'color' }], icon: (ctx, s) => ball(ctx, s * 0.4, '#c33'), draw: (ctx, it) => ball(ctx, it.size, it.opts.color) }];
