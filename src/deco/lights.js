// STUB — replaced by the lights subagent.
export const PATTERNS = [{ id: 'steady', name: 'Steady' }, { id: 'twinkle', name: 'Twinkle' }];
export const LIGHTS = [{ id: 'warm', name: 'Warm White', category: 'lights', kind: 'strand', glow: true, opts: { turns: 5, pattern: 'steady', speed: 1 },
  options: [{ key: 'pattern', label: 'Pattern', type: 'select', choices: PATTERNS.map((p) => ({ value: p.id, label: p.name })) }],
  icon: (ctx, s) => { ctx.fillStyle = '#ffd'; ctx.beginPath(); ctx.arc(0, 0, s * 0.2, 0, 7); ctx.fill(); },
  draw: (ctx, it, env) => { for (const p of env.resample(env.strandPath(it), 24)) { if ((env.pass === 'back') !== (p.z < 0) && env.pass !== 'glow') continue; ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, 7); ctx.fill(); } } }];
