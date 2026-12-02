// STUB — replaced by the decorations subagent.
export const TOPPERS = [{ id: 'star5', name: '5-Point Star', category: 'toppers', kind: 'point', anchor: 'tree', snap: 'top', unique: true, size: 40, opts: {},
  icon: (ctx, s) => { ctx.fillStyle = '#fd3'; ctx.fillRect(-s / 3, -s / 3, s / 1.5, s / 1.5); },
  draw: (ctx, it) => { ctx.fillStyle = '#fd3'; ctx.fillRect(-it.size / 2, -it.size, it.size, it.size); } }];
