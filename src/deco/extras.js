// STUB — replaced by the decorations subagent.
export const EXTRAS = [{ id: 'present', name: 'Present', category: 'extras', kind: 'point', anchor: 'floor', size: 40, opts: {},
  icon: (ctx, s) => { ctx.fillStyle = '#36c'; ctx.fillRect(-s / 3, -s / 3, s / 1.5, s / 1.5); },
  draw: (ctx, it) => { ctx.fillStyle = '#36c'; ctx.fillRect(-it.size, -it.size, it.size * 2, it.size * 2); } }];
