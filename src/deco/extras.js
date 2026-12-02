import { TAU, shade, rgba, mix, rng, twinkle, circle, ellipse, starPath, softShadow, capAndLoop, sprite, forStrand, pointIcon, strandIcon } from './draw-utils.js';
import { glint, hollyLeaf } from './baubles.js';
import { drawBow, snowflakeArm } from './toppers.js';

const col = (key = 'color', label = 'Colour') => ({ key, label, type: 'color' });
const turnsOpt = { key: 'turns', label: 'Turns', type: 'range', min: 1, max: 10, step: 0.5 };
const fromOpt = { key: 'from', label: 'Start (top)', type: 'range', min: 0, max: 0.9, step: 0.01 };
const toOpt = { key: 'to', label: 'End (bottom)', type: 'range', min: 0.1, max: 1, step: 0.01 };
const strandOpts = [turnsOpt, fromOpt, toOpt];
const sel = (key, label, choices) => ({ key, label, type: 'select', choices: choices.map(([value, l]) => ({ value, label: l })) });
const PATTERN = sel('pattern', 'Pattern', [['plain', 'Plain'], ['stripes', 'Stripes'], ['dots', 'Dots'], ['stars', 'Stars']]);

// ---------------- strands ----------------
function strand(id, name, opts, options, draw, iconScale = 1) {
  return {
    id, name, category: 'extras', kind: 'strand', anchor: 'tree', snap: null, unique: false, layer: 'normal', glow: false, size: 12,
    opts: { turns: 4, from: 0.1, to: 0.95, ...opts }, options: [...options, ...strandOpts],
    draw, icon: strandIcon(iconScale),
  };
}
/** Connect consecutive visible points into one polyline path. */
function strandLine(item, env, spacing) {
  const p = new Path2D();
  let last = -2;
  forStrand(item, env, spacing, (pt, i) => { p[i === last + 1 ? 'lineTo' : 'moveTo'](pt.x, pt.y); last = i; });
  return p;
}
function tinsel(ctx, it, env) {
  const o = it.opts, t = env.t || 0, L = 9 * (o.fluff ?? 1), B = 5;
  const buckets = Array.from({ length: B }, () => new Path2D());
  const core = strandLine(it, env, 3);
  const back = env.pass === 'back';
  ctx.strokeStyle = shade(o.color, back ? -0.8 : -0.6); ctx.lineWidth = 3; ctx.stroke(core);
  forStrand(it, env, 2.2, (p, i) => {
    const R = rng(i * 7 + 3);
    for (let k = 0; k < 7; k++) {
      const a = R() * TAU, l = L * (0.45 + R() * 0.6), ph = R() * 30;
      const v = (Math.sin(t * 2.2 + ph + p.s * 0.03) + 1) / 2;
      const b = Math.min(B - 1, Math.floor((v * 0.7 + R() * 0.3) * B));
      const x2 = p.x + Math.cos(a) * l, y2 = p.y + Math.sin(a) * l * 0.85 + l * 0.15;
      buckets[b].moveTo(p.x + Math.cos(a) * 1.5, p.y + Math.sin(a) * 1.5); buckets[b].lineTo(x2, y2);
    }
  });
  ctx.lineWidth = 1.1; ctx.lineCap = 'round';
  buckets.forEach((path, b) => {
    const k = -0.55 + (b / (B - 1)) * 1.25;
    ctx.strokeStyle = b === B - 1 ? (back ? shade(o.color, 0.1) : 'rgba(255,255,245,0.95)') : shade(o.color, back ? Math.min(0, k) - 0.4 : Math.min(0.8, k));
    ctx.stroke(path);
  });
}
function beadSprite(color, r, dim, kind = 'bead') {
  const S = Math.ceil(r * 4);
  return sprite(`${kind}|${color}|${r}|${dim}`, S, (x, s) => {
    const c = dim ? mix(color, '#000000', 0.45) : color;
    const g = x.createRadialGradient(-s * 0.35, -s * 0.4, s * 0.05, 0, 0, s);
    if (kind === 'pearl') { g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, c); g.addColorStop(0.85, shade(color, dim ? -0.6 : -0.25)); g.addColorStop(1, shade(color, -0.5)); }
    else { g.addColorStop(0, shade(color, dim ? 0.1 : 0.6)); g.addColorStop(0.35, c); g.addColorStop(1, shade(color, dim ? -0.8 : -0.6)); }
    x.fillStyle = g; circle(x, 0, 0, s * 0.96); x.fill();
    if (!dim) { x.fillStyle = `rgba(255,255,255,${kind === 'pearl' ? 0.7 : 0.9})`; ellipse(x, -s * 0.35, -s * 0.4, s * 0.22, s * 0.14, -0.6); x.fill(); }
    if (kind === 'pearl') { const g2 = x.createRadialGradient(s * 0.3, s * 0.3, 0, s * 0.3, s * 0.3, s * 0.7); g2.addColorStop(0, 'rgba(255,180,220,0.3)'); g2.addColorStop(1, 'rgba(255,180,220,0)'); x.fillStyle = g2; circle(x, 0, 0, s); x.fill(); }
  });
}
function beads(ctx, it, env, r, kind, pick) {
  const back = env.pass === 'back';
  ctx.strokeStyle = back ? 'rgba(120,100,60,0.5)' : 'rgba(200,170,90,0.8)'; ctx.lineWidth = 0.8;
  ctx.stroke(strandLine(it, env, 4));
  forStrand(it, env, r * 2.05, (p, i) => {
    const [c, rr, k] = pick ? pick(i) : [it.opts.color, r, kind];
    if (k === 'popcorn') { popcorn(ctx, p.x, p.y, rr, i, back); return; }
    ctx.drawImage(beadSprite(c, rr, back ? 1 : 0, k), p.x - rr, p.y - rr, rr * 2, rr * 2);
  });
}
function popcorn(ctx, x, y, r, i, back) {
  const R = rng(i + 11);
  for (let k = 0; k < 5; k++) {
    const a = R() * TAU, d = r * 0.45 * R(), s = r * (0.45 + R() * 0.3);
    const g = ctx.createRadialGradient(x + Math.cos(a) * d - s * 0.3, y + Math.sin(a) * d - s * 0.3, 0, x + Math.cos(a) * d, y + Math.sin(a) * d, s);
    g.addColorStop(0, back ? '#b9ad94' : '#fffdf4'); g.addColorStop(1, back ? '#7d6f55' : '#e6cf9c');
    ctx.fillStyle = g; circle(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, s); ctx.fill();
  }
}
function ribbon(ctx, it, env) {
  // A flat band lying on the cone: its width runs down the tree surface, so offset vertically (not along the path normal).
  const o = it.opts, w = o.width ?? 13, back = env.pass === 'back', h = w / 2;
  let prev = null;
  forStrand(it, env, 2.5, (p, i) => {
    if (prev && prev.i === i - 1) {
      const dx = p.x - prev.x, x1 = p.x + Math.sign(dx) * 0.6; // tiny overlap hides seams
      const lit = back ? -0.6 : -0.3 + 0.45 * p.z - 0.15 * Math.sign(dx) * (1 - p.z); // front-lit, slight left/right fall-off
      const quad = (y0, y1, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(prev.x, prev.y + y0); ctx.lineTo(x1, p.y + y0); ctx.lineTo(x1, p.y + y1); ctx.lineTo(prev.x, prev.y + y1); ctx.fill(); };
      quad(-h, h, shade(o.color, lit));
      quad(-h * 0.45, -h * 0.05, back ? shade(o.color, lit + 0.08) : `rgba(255,240,235,${0.12 + 0.3 * Math.max(0, p.z)})`);
      quad(h * 0.55, h, shade(o.color, lit - 0.25, 0.8));
      if (o.edge) { quad(-h, -h * 0.78, shade(o.color2, back ? -0.55 : lit * 0.5 + 0.1)); quad(h * 0.78, h, shade(o.color2, back ? -0.6 : lit * 0.5 - 0.1)); }
    }
    prev = { x: p.x, y: p.y, i };
  });
}
function paperChain(ctx, it, env) {
  const o = it.opts, cs = [o.color, o.color2, o.color3], back = env.pass === 'back';
  forStrand(it, env, 9, (p, i, dim, ang) => {
    const c = cs[i % 3];
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
    if (i % 2) {
      ctx.fillStyle = shade(c, back ? -0.6 : -0.15); ctx.beginPath(); ctx.roundRect(-8, -1.8, 16, 3.6, 1.8); ctx.fill();
      ctx.fillStyle = shade(c, back ? -0.4 : 0.3); ctx.fillRect(-6, -1.6, 12, 1);
    } else {
      ctx.strokeStyle = shade(c, back ? -0.7 : -0.45); ctx.lineWidth = 3.4; ellipse(ctx, 0, 0, 7.5, 4.6); ctx.stroke();
      ctx.strokeStyle = shade(c, back ? -0.5 : 0.05); ctx.lineWidth = 2.4; ctx.stroke();
      if (!back) { ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(0, 0, 7.5, 4.6, 0, Math.PI * 1.1, Math.PI * 1.7); ctx.stroke(); }
    }
    ctx.restore();
  });
}

// ---------------- point items on the tree ----------------
function point(id, name, size, opts, options, draw, icon = [1.2, 0], extra = {}) {
  const t = { id, name, category: 'extras', kind: 'point', anchor: 'tree', snap: null, unique: false, layer: 'normal', glow: false, size, opts, options, ...extra,
    draw(ctx, it, env) { if (env.pass === 'glow') return; draw(ctx, it.size, it.opts, env.t || 0, it); } };
  t.icon = pointIcon(icon[0], icon[1]);
  return t;
}
function hangLoop(ctx, r, top, color = '#c9a24e') {
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(0.8, r * 0.05);
  ctx.beginPath(); ctx.ellipse(0, top - r * 0.12, r * 0.1, r * 0.14, 0, 0, TAU); ctx.stroke();
}

function candyCane(ctx, r, o) {
  const w = r * 0.26;
  const path = new Path2D();
  path.moveTo(r * 0.2, r * 1.0); path.lineTo(r * 0.2, -r * 0.45); path.arc(-r * 0.15, -r * 0.45, r * 0.35, 0, Math.PI, true); path.lineTo(-r * 0.5, -r * 0.25);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.save(); ctx.translate(r * 0.08, r * 0.1); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = w * 1.1; ctx.stroke(path); ctx.restore();
  ctx.strokeStyle = shade(o.color2, -0.15); ctx.lineWidth = w; ctx.stroke(path);
  ctx.strokeStyle = o.color2; ctx.lineWidth = w * 0.75; ctx.stroke(path);
  ctx.lineCap = 'butt'; ctx.setLineDash([w * 0.55, w * 0.65]); ctx.strokeStyle = o.color; ctx.lineWidth = w; ctx.stroke(path);
  ctx.setLineDash([w * 0.2, w * 1.0]); ctx.lineDashOffset = -w * 0.7; ctx.strokeStyle = '#2f8a48'; ctx.lineWidth = w * 0.9; ctx.stroke(path);
  ctx.setLineDash([]); ctx.lineCap = 'round';
  ctx.save(); ctx.translate(-w * 0.2, -w * 0.08); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = w * 0.18; ctx.stroke(path); ctx.restore();
  ctx.save(); ctx.translate(w * 0.25, 0); ctx.strokeStyle = 'rgba(80,0,10,0.25)'; ctx.lineWidth = w * 0.2; ctx.stroke(path); ctx.restore();
}
function pinecone(ctx, r, o) {
  ctx.strokeStyle = '#7a5a32'; ctx.lineWidth = Math.max(0.8, r * 0.05); ctx.beginPath(); ctx.moveTo(0, -r * 0.75); ctx.lineTo(0, -r * 1.05); ctx.stroke();
  hangLoop(ctx, r, -r * 1.05, '#b8323a');
  softShadow(ctx, r * 0.15, r * 0.25, r * 0.6, r * 1.0, 0.25);
  ctx.fillStyle = shade(o.color, -0.6); ellipse(ctx, 0, r * 0.1, r * 0.45, r * 0.85); ctx.fill();
  const rows = 9;
  for (let i = 0; i < rows; i++) {
    const v = i / (rows - 1), y = -r * 0.7 + v * r * 1.55, hw = Math.sin(0.25 + v * 2.6) * r * 0.5, n = 4 + (i % 2);
    for (let j = 0; j < n; j++) {
      const k = (j + 0.5) / n * 2 - 1, x = k * hw, s = r * (0.13 + 0.06 * Math.sin(v * 3));
      const g = ctx.createLinearGradient(x, y - s, x, y + s);
      g.addColorStop(0, shade(o.color, -0.35)); g.addColorStop(0.7, shade(o.color, 0.1 - Math.abs(k) * 0.35)); g.addColorStop(1, shade(o.color, 0.3 - Math.abs(k) * 0.3));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x - s * 1.1, y - s * 0.4); ctx.quadraticCurveTo(x - s, y + s * 0.9, x, y + s); ctx.quadraticCurveTo(x + s, y + s * 0.9, x + s * 1.1, y - s * 0.4); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = shade(o.color, -0.6, 0.6); ctx.lineWidth = Math.max(0.4, r * 0.02); ctx.stroke();
      if (o.snow) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ellipse(ctx, x, y + s * 0.85, s * 0.6, s * 0.22); ctx.fill(); }
    }
  }
}
function icicle(ctx, r, o, t, it) {
  const top = -r * 0.85, tip = r * 1.35, w = r * 0.32;
  const path = new Path2D();
  path.moveTo(-w, top);
  path.bezierCurveTo(-w * 0.9, top + r * 0.6, -w * 0.25, tip - r * 0.6, 0, tip);
  path.bezierCurveTo(w * 0.3, tip - r * 0.6, w * 1.0, top + r * 0.5, w, top);
  path.closePath();
  const g = ctx.createLinearGradient(-w, 0, w, 0);
  g.addColorStop(0, rgba(o.color, 0.55)); g.addColorStop(0.3, 'rgba(255,255,255,0.85)'); g.addColorStop(0.55, rgba(o.color, 0.35)); g.addColorStop(1, rgba(mix(o.color, '#000000', 0.3), 0.75));
  ctx.fillStyle = g; ctx.fill(path);
  ctx.save(); ctx.clip(path);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(0.5, r * 0.04);
  for (let i = 0; i < 6; i++) { const y = top + r * 0.1 + i * r * 0.36; ctx.beginPath(); ctx.moveTo(-w, y); ctx.quadraticCurveTo(0, y + r * 0.2, w, y - r * 0.05); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(0.6, r * 0.05);
  ctx.beginPath(); ctx.moveTo(-w * 0.5, top + r * 0.1); ctx.bezierCurveTo(-w * 0.45, top + r * 0.7, -w * 0.15, tip - r * 0.7, -w * 0.02, tip - r * 0.15); ctx.stroke();
  ctx.strokeStyle = rgba(o.color, 0.9); ctx.lineWidth = Math.max(0.4, r * 0.025); ctx.stroke(path);
  const k = twinkle(t, (it.id | 0) * 1.7, 1.2, 8);
  if (k > 0.05) glint(ctx, -w * 0.3, tip - r * 0.45, r * 0.3 * k, k);
  capAndLoop(ctx, r * 0.7, top + r * 0.05, '#c9ccd2');
}
function gingerbread(ctx, r, o) {
  const body = new Path2D();
  body.arc(0, -r * 0.55, r * 0.33, 0, TAU);
  body.roundRect(-r * 0.32, -r * 0.3, r * 0.64, r * 0.75, r * 0.2);
  for (const s of [-1, 1]) {
    body.ellipse(s * r * 0.45, -r * 0.13, r * 0.3, r * 0.14, s * -0.35, 0, TAU);
    body.ellipse(s * r * 0.22, r * 0.55, r * 0.15, r * 0.36, s * -0.25, 0, TAU);
  }
  ctx.save(); ctx.translate(r * 0.06, r * 0.08); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fill(body); ctx.restore();
  const g = ctx.createRadialGradient(-r * 0.2, -r * 0.5, r * 0.1, 0, 0, r * 1.1);
  g.addColorStop(0, shade(o.color, 0.25)); g.addColorStop(1, shade(o.color, -0.3));
  ctx.fillStyle = g; ctx.fill(body);
  ctx.strokeStyle = shade(o.color, -0.45); ctx.lineWidth = Math.max(0.6, r * 0.03); ctx.stroke(body);
  ctx.strokeStyle = '#fffaf0'; ctx.lineWidth = Math.max(0.8, r * 0.055); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const zig = (x0, y0, x1, y1, n = 4) => { ctx.beginPath(); for (let i = 0; i <= n; i++) { const k = i / n, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k + (i % 2 ? r * 0.06 : -r * 0.06); ctx[i ? 'lineTo' : 'moveTo'](x, y); } ctx.stroke(); };
  for (const s of [-1, 1]) { zig(s * r * 0.62, -r * 0.3, s * r * 0.66, -r * 0.03, 3); zig(s * r * 0.17, r * 0.78, s * r * 0.37, r * 0.72, 3); }
  ctx.beginPath(); ctx.arc(0, -r * 0.5, r * 0.15, 0.4, Math.PI - 0.4); ctx.stroke();
  ctx.fillStyle = '#2a1508'; circle(ctx, -r * 0.11, -r * 0.62, r * 0.045); ctx.fill(); circle(ctx, r * 0.11, -r * 0.62, r * 0.045); ctx.fill();
  ctx.fillStyle = 'rgba(230,90,90,0.5)'; circle(ctx, -r * 0.2, -r * 0.48, r * 0.05); ctx.fill(); circle(ctx, r * 0.2, -r * 0.48, r * 0.05); ctx.fill();
  [[o.color2, -0.12], ['#2f8a48', 0.08], [o.color2, 0.28]].forEach(([c, y]) => {
    const bg = ctx.createRadialGradient(-r * 0.02, y * r - r * 0.02, 0, 0, y * r, r * 0.07);
    bg.addColorStop(0, shade(c, 0.5)); bg.addColorStop(1, c); ctx.fillStyle = bg; circle(ctx, 0, y * r, r * 0.065); ctx.fill();
  });
  ctx.strokeStyle = '#b8323a'; ctx.lineWidth = Math.max(0.8, r * 0.05); ctx.beginPath(); ctx.ellipse(0, -r * 0.98, r * 0.09, r * 0.13, 0, 0, TAU); ctx.stroke();
}
function hollySprig(ctx, r, o) {
  softShadow(ctx, r * 0.1, r * 0.2, r * 0.9, r * 0.6, 0.22);
  for (const [a, len] of [[-2.7, 0.95], [-0.45, 1.0], [1.35, 0.8]]) {
    ctx.save(); ctx.rotate(a); hollyLeaf(ctx, r * len, r * 0.3, o.color);
    const g = ctx.createLinearGradient(0, -r * 0.3, 0, r * 0.3); g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0.2)');
    hollyLeaf(ctx, r * len, r * 0.3, g); ctx.restore();
  }
  for (const [x, y] of [[-r * 0.1, -r * 0.05], [r * 0.12, -r * 0.1], [0, r * 0.13]]) {
    const g = ctx.createRadialGradient(x - r * 0.05, y - r * 0.05, 0, x, y, r * 0.16);
    g.addColorStop(0, shade(o.color2, 0.5)); g.addColorStop(0.5, o.color2); g.addColorStop(1, shade(o.color2, -0.5));
    ctx.fillStyle = g; circle(ctx, x, y, r * 0.15); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; circle(ctx, x - r * 0.05, y - r * 0.05, r * 0.035); ctx.fill();
  }
}
function bell(ctx, r, o, t, it) {
  ctx.save(); ctx.translate(0, -r * 0.7); ctx.rotate(Math.sin(t * 1.6 + (it.id | 0)) * 0.1); ctx.translate(0, r * 0.7);
  softShadow(ctx, r * 0.15, r * 0.4, r * 0.85, r * 0.75, 0.25);
  const path = new Path2D();
  path.moveTo(-r * 0.2, -r * 0.62); path.bezierCurveTo(-r * 0.55, -r * 0.62, -r * 0.5, r * 0.2, -r * 0.8, r * 0.55);
  path.quadraticCurveTo(0, r * 0.75, r * 0.8, r * 0.55); path.bezierCurveTo(r * 0.5, r * 0.2, r * 0.55, -r * 0.62, r * 0.2, -r * 0.62); path.closePath();
  ctx.fillStyle = shade(o.color, -0.6); ellipse(ctx, 0, r * 0.56, r * 0.78, r * 0.17); ctx.fill();
  const cg = ctx.createRadialGradient(-r * 0.03, r * 0.66, 0, 0, r * 0.7, r * 0.15); cg.addColorStop(0, shade(o.color, 0.5)); cg.addColorStop(1, shade(o.color, -0.4));
  ctx.fillStyle = cg; circle(ctx, 0, r * 0.68, r * 0.14); ctx.fill();
  const g = ctx.createLinearGradient(-r * 0.8, 0, r * 0.8, 0);
  g.addColorStop(0, shade(o.color, -0.45)); g.addColorStop(0.28, shade(o.color, 0.55)); g.addColorStop(0.45, o.color); g.addColorStop(0.8, shade(o.color, -0.35)); g.addColorStop(1, shade(o.color, -0.6));
  ctx.fillStyle = g; ctx.fill(path);
  ctx.strokeStyle = shade(o.color, -0.3); ctx.lineWidth = Math.max(0.8, r * 0.06);
  ctx.beginPath(); ctx.moveTo(-r * 0.76, r * 0.5); ctx.quadraticCurveTo(0, r * 0.68, r * 0.76, r * 0.5); ctx.stroke();
  ctx.strokeStyle = shade(o.color, 0.3, 0.7); ctx.lineWidth = Math.max(0.6, r * 0.035);
  ctx.beginPath(); ctx.moveTo(-r * 0.6, r * 0.33); ctx.quadraticCurveTo(0, r * 0.48, r * 0.6, r * 0.33); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,240,0.7)'; ellipse(ctx, -r * 0.28, -r * 0.2, r * 0.06, r * 0.22, 0.15); ctx.fill();
  hangLoop(ctx, r, -r * 0.62, shade(o.color, -0.2));
  ctx.translate(0, -r * 0.6); drawBow(ctx, r * 0.55, o.color2, 0.9);
  ctx.restore();
}
function crystal(ctx, r, o, t, it) {
  ctx.strokeStyle = 'rgba(230,230,240,0.7)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(0, -r * 1.0); ctx.lineTo(0, -r * 0.62); ctx.stroke();
  hangLoop(ctx, r, -r * 1.0, '#c9ccd2');
  const spin = Math.cos(t * 0.8 + (it.id | 0));
  ctx.save(); ctx.scale(0.35 + 0.65 * Math.abs(spin), 1); ctx.rotate(0);
  const g = ctx.createLinearGradient(-r * 0.6, -r * 0.6, r * 0.6, r * 0.6);
  g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, rgba(o.color, 0.75)); g.addColorStop(1, rgba(o.color, 0.95));
  ctx.fillStyle = g; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(0.4, r * 0.02); ctx.lineJoin = 'round';
  for (let i = 0; i < 6; i++) { ctx.save(); ctx.rotate((i * TAU) / 6); snowflakeArm(ctx, r * 0.58, r * 0.07); ctx.restore(); }
  ctx.fillStyle = '#fff'; starPath(ctx, 6, r * 0.16, r * 0.08, 0); ctx.fill();
  ctx.restore();
  const k = (spin + 1) / 2;
  if (k > 0.85) glint(ctx, r * 0.15, -r * 0.2, r * 0.35 * (k - 0.85) / 0.15, 0.9);
}

// ---------------- floor items ----------------
function floorItem(id, name, size, opts, options, draw, icon = [1.15, 0]) {
  const t = { id, name, category: 'extras', kind: 'point', anchor: 'floor', snap: null, unique: false, layer: 'normal', glow: false, size, opts, options,
    draw(ctx, it, env) { if (env.pass === 'glow') return; draw(ctx, it.size, it.opts, env.t || 0, it); } };
  t.icon = pointIcon(icon[0], icon[1]);
  return t;
}
/** Wrapping-paper pattern in rect 0..w x 0..h (already clipped / transformed). */
function wrapPattern(ctx, w, h, o, s) {
  ctx.fillStyle = o.color; ctx.fillRect(-1, -1, w + 2, h + 2);
  const c2 = o.color3 || mix(o.color, '#ffffff', 0.7);
  if (o.pattern === 'stripes') {
    ctx.fillStyle = rgba(c2, 0.85);
    for (let x = -h; x < w + h; x += s * 0.5) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + s * 0.18, 0); ctx.lineTo(x + s * 0.18 + h * 0.6, h); ctx.lineTo(x + h * 0.6, h); ctx.fill(); }
  } else if (o.pattern === 'dots') {
    ctx.fillStyle = rgba(c2, 0.9);
    for (let y = s * 0.15, r = 0; y < h + s * 0.2; y += s * 0.26, r++) for (let x = (r % 2) * s * 0.15; x < w + s * 0.2; x += s * 0.3) { circle(ctx, x, y, s * 0.055); ctx.fill(); }
  } else if (o.pattern === 'stars') {
    ctx.fillStyle = rgba(c2, 0.95);
    for (let y = s * 0.18, r = 0; y < h + s * 0.2; y += s * 0.34, r++) for (let x = (r % 2) * s * 0.2 + s * 0.1; x < w + s * 0.2; x += s * 0.4) { starPath(ctx, 5, s * 0.09, s * 0.04, -Math.PI / 2, x, y); ctx.fill(); }
  }
}
/** Cuboid present: bottom at y=+S. w,h = front face size, d = depth offset. */
function box(ctx, S, w, h, d, o) {
  const x0 = -w / 2 - d * 0.25, y1 = S, y0 = S - h, dx = d * 0.55, dy = d * 0.5;
  softShadow(ctx, dx * 0.4, S, w * 0.75 + d * 0.3, S * 0.12, 0.35);
  // front
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip(); ctx.translate(x0, y0); wrapPattern(ctx, w, h, o, S);
  let g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0.22)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.restore();
  // side
  ctx.save(); ctx.beginPath(); ctx.moveTo(x0 + w, y0); ctx.lineTo(x0 + w + dx, y0 - dy); ctx.lineTo(x0 + w + dx, y1 - dy); ctx.lineTo(x0 + w, y1); ctx.closePath(); ctx.clip();
  ctx.transform(1, -dy / dx, 0, 1, x0 + w, y0); wrapPattern(ctx, dx, h, o, S); ctx.fillStyle = 'rgba(20,0,0,0.35)'; ctx.fillRect(-1, -1, dx + 2, h + 2);
  ctx.restore();
  // top
  ctx.save(); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx, y0 - dy); ctx.lineTo(x0 + w + dx, y0 - dy); ctx.lineTo(x0 + w, y0); ctx.closePath(); ctx.clip();
  ctx.transform(1, 0, dx / d, -dy / d, x0, y0); wrapPattern(ctx, w, d, o, S); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-1, -1, w + 2, d + 2);
  ctx.restore();
  // ribbon
  const rw = Math.max(3, w * 0.13), cx = x0 + w / 2;
  const rib = (c, a = 1) => shade(o.color2, c, a);
  ctx.fillStyle = rib(0); ctx.fillRect(cx - rw / 2, y0, rw, h);
  ctx.fillStyle = rib(-0.35); ctx.beginPath(); ctx.moveTo(x0 + w, y0 + h / 2 - rw / 2); ctx.lineTo(x0 + w + dx, y0 + h / 2 - rw / 2 - dy); ctx.lineTo(x0 + w + dx, y0 + h / 2 + rw / 2 - dy); ctx.lineTo(x0 + w, y0 + h / 2 + rw / 2); ctx.fill();
  ctx.fillStyle = rib(0.15);
  ctx.beginPath(); ctx.moveTo(cx - rw / 2, y0); ctx.lineTo(cx - rw / 2 + dx, y0 - dy); ctx.lineTo(cx + rw / 2 + dx, y0 - dy); ctx.lineTo(cx + rw / 2, y0); ctx.fill();
  const my = y0 - dy / 2, mx = x0 + dx / 2;
  ctx.beginPath(); ctx.moveTo(mx, my - rw * 0.4); ctx.lineTo(mx + w, my - rw * 0.4); ctx.lineTo(mx + w, my + rw * 0.4); ctx.lineTo(mx, my + rw * 0.4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(cx - rw * 0.25, y0, rw * 0.15, h);
  // edges
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.8; ctx.strokeRect(x0, y0, w, h);
  ctx.save(); ctx.translate(cx + dx / 2, my); drawBow(ctx, Math.min(w, h) * 0.42 + S * 0.08, o.color2, 0.6); ctx.restore();
}
function hatBox(ctx, S, o) {
  const rx = S * 0.82, ry = rx * 0.3, yb = S - ry, h = S * 0.95, yt = yb - h;
  softShadow(ctx, 0, S - ry * 0.2, rx * 1.2, ry * 0.9, 0.35);
  const body = new Path2D(); body.moveTo(-rx, yt); body.lineTo(-rx, yb); body.ellipse(0, yb, rx, ry, 0, Math.PI, 0, true); body.lineTo(rx, yt); body.closePath();
  ctx.save(); ctx.clip(body); ctx.translate(-rx, yt - ry); wrapPattern(ctx, rx * 2, h + ry * 2, o, S); ctx.restore();
  let g = ctx.createLinearGradient(-rx, 0, rx, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.4)'); g.addColorStop(0.3, 'rgba(255,255,255,0.15)'); g.addColorStop(0.6, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = g; ctx.fill(body);
  // ribbon down the front
  const rw = S * 0.13;
  ctx.fillStyle = shade(o.color2, 0); ctx.fillRect(-rw / 2, yt, rw, h + ry);
  ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-rw * 0.3, yt, rw * 0.15, h + ry);
  // lid
  const lr = rx * 1.06, lry = ry * 1.06, lh = S * 0.2;
  const lidSide = new Path2D(); lidSide.moveTo(-lr, yt - lh); lidSide.lineTo(-lr, yt); lidSide.ellipse(0, yt, lr, lry, 0, Math.PI, 0, true); lidSide.lineTo(lr, yt - lh); lidSide.closePath();
  g = ctx.createLinearGradient(-lr, 0, lr, 0);
  g.addColorStop(0, shade(o.lid, -0.45)); g.addColorStop(0.3, shade(o.lid, 0.2)); g.addColorStop(1, shade(o.lid, -0.5));
  ctx.fillStyle = g; ctx.fill(lidSide);
  ctx.fillStyle = shade(o.color2, -0.1); ctx.fillRect(-rw / 2, yt - lh, rw, lh + lry);
  g = ctx.createLinearGradient(0, yt - lh - lry, 0, yt - lh + lry);
  g.addColorStop(0, shade(o.lid, 0.35)); g.addColorStop(1, shade(o.lid, 0));
  ctx.fillStyle = g; ellipse(ctx, 0, yt - lh, lr, lry); ctx.fill();
  ctx.fillStyle = shade(o.color2, 0.1); ctx.fillRect(-rw / 2, yt - lh - lry, rw, lry * 2);
  ctx.save(); ctx.translate(0, yt - lh); drawBow(ctx, S * 0.55, o.color2, 0.5); ctx.restore();
}
function teddy(ctx, S, o) {
  softShadow(ctx, 0, S * 0.95, S * 0.85, S * 0.15, 0.35);
  const fur = (x, y, rx, ry, k = 0) => {
    const g = ctx.createRadialGradient(x - rx * 0.3, y - ry * 0.35, 0, x, y, Math.max(rx, ry) * 1.05);
    g.addColorStop(0, shade(o.color, 0.25 + k)); g.addColorStop(0.7, shade(o.color, k)); g.addColorStop(1, shade(o.color, -0.35 + k));
    ctx.fillStyle = g; ellipse(ctx, x, y, rx, ry); ctx.fill();
  };
  const pad = (x, y, rx, ry) => { ctx.fillStyle = mix(o.color, '#f3dcc0', 0.6); ellipse(ctx, x, y, rx, ry); ctx.fill(); };
  fur(-S * 0.42, S * 0.72, S * 0.26, S * 0.22); fur(S * 0.42, S * 0.72, S * 0.26, S * 0.22);
  pad(-S * 0.5, S * 0.74, S * 0.13, S * 0.15); pad(S * 0.5, S * 0.74, S * 0.13, S * 0.15);
  fur(0, S * 0.35, S * 0.48, S * 0.55);
  pad(0, S * 0.45, S * 0.28, S * 0.32);
  fur(-S * 0.5, S * 0.25, S * 0.17, S * 0.32, -0.05); fur(S * 0.5, S * 0.25, S * 0.17, S * 0.32, -0.05);
  fur(-S * 0.33, -S * 0.62, S * 0.15, S * 0.15); fur(S * 0.33, -S * 0.62, S * 0.15, S * 0.15);
  pad(-S * 0.33, -S * 0.62, S * 0.08, S * 0.08); pad(S * 0.33, -S * 0.62, S * 0.08, S * 0.08);
  fur(0, -S * 0.35, S * 0.4, S * 0.36);
  pad(0, -S * 0.25, S * 0.17, S * 0.13);
  ctx.fillStyle = '#2a1a12'; ellipse(ctx, 0, -S * 0.3, S * 0.07, S * 0.05); ctx.fill();
  circle(ctx, -S * 0.15, -S * 0.42, S * 0.045); ctx.fill(); circle(ctx, S * 0.15, -S * 0.42, S * 0.045); ctx.fill();
  ctx.fillStyle = '#fff'; circle(ctx, -S * 0.165, -S * 0.435, S * 0.015); ctx.fill(); circle(ctx, S * 0.135, -S * 0.435, S * 0.015); ctx.fill();
  ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = Math.max(0.8, S * 0.02); ctx.beginPath(); ctx.moveTo(0, -S * 0.26); ctx.lineTo(0, -S * 0.2); ctx.arc(-S * 0.05, -S * 0.2, S * 0.05, 0, Math.PI * 0.8); ctx.moveTo(0, -S * 0.2); ctx.arc(S * 0.05, -S * 0.2, S * 0.05, Math.PI, Math.PI * 0.2, true); ctx.stroke();
  // scarf
  const g = ctx.createLinearGradient(0, -S * 0.1, 0, S * 0.1); g.addColorStop(0, shade(o.color2, 0.2)); g.addColorStop(1, shade(o.color2, -0.3));
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -S * 0.04, S * 0.36, S * 0.1, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(S * 0.12, -S * 0.02); ctx.lineTo(S * 0.3, S * 0.4); ctx.lineTo(S * 0.14, S * 0.42); ctx.lineTo(S * 0.02, 0); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (const y of [S * 0.12, S * 0.24]) { ctx.beginPath(); ctx.moveTo(S * 0.08 + y * 0.42, y - S * 0.02); ctx.lineTo(S * 0.17 + y * 0.42, y - S * 0.02); ctx.lineTo(S * 0.18 + y * 0.42, y + S * 0.02); ctx.lineTo(S * 0.09 + y * 0.42, y + S * 0.02); ctx.fill(); }
}

// ---------------- tree skirt ----------------
function skirt(ctx, S, o, t) {
  const rx = S, ry = S * 0.24;
  softShadow(ctx, 0, ry * 0.2, rx * 1.1, ry * 1.4, 0.35);
  const outline = new Path2D(), n = 14;
  if (o.pattern === 'gold' || o.pattern === 'knit') {
    for (let i = 0; i <= n * 4; i++) { const a = (i / (n * 4)) * TAU, k = 1 - 0.05 * Math.abs(Math.sin((a * n) / 2)); outline[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rx * k, Math.sin(a) * ry * k); }
  } else outline.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.save(); ctx.clip(outline);
  if (o.pattern === 'plaid') {
    ctx.fillStyle = o.color; ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
    ctx.save(); ctx.scale(1, 0.3); ctx.rotate(Math.PI / 4);
    const u = 22;
    ctx.fillStyle = rgba(o.color2, 0.5);
    for (let i = -12; i <= 12; i += 2) { ctx.fillRect(i * u - 8, -rx * 2, 16, rx * 4); ctx.fillRect(-rx * 2, i * u - 8, rx * 4, 16); }
    ctx.fillStyle = 'rgba(255,230,150,0.6)';
    for (let i = -11; i <= 11; i += 2) { ctx.fillRect(i * u - 1, -rx * 2, 2, rx * 4); ctx.fillRect(-rx * 2, i * u - 1, rx * 4, 2); }
    ctx.restore();
  } else if (o.pattern === 'knit') {
    ctx.fillStyle = o.color; ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
    for (let b = 0; b < 9; b++) {
      const k = 0.35 + b * 0.075, band = b === 3 || b === 6;
      for (let i = 0; i < 70; i++) {
        const a = (i / 70) * TAU, x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
        ctx.strokeStyle = band ? o.color2 : shade(o.color, (i + b) % 2 ? -0.2 : 0.12); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - 2.5, y - 2); ctx.lineTo(x, y + 1.5); ctx.lineTo(x + 2.5, y - 2); ctx.stroke();
      }
      if (b === 4 || b === 5) for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; ctx.fillStyle = o.color2; ctx.save(); ctx.translate(Math.cos(a) * rx * (0.35 + 4.5 * 0.075), Math.sin(a) * ry * (0.35 + 4.5 * 0.075)); ctx.rotate(Math.PI / 4); ctx.fillRect(-2.5, -2.5, 5, 5); ctx.restore(); }
    }
  } else if (o.pattern === 'gold') {
    const g = ctx.createRadialGradient(-rx * 0.2, -ry * 0.4, 0, 0, 0, rx);
    g.addColorStop(0, shade(o.color, 0.5)); g.addColorStop(0.5, o.color); g.addColorStop(1, shade(o.color, -0.4));
    ctx.fillStyle = g; ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
    const R = rng(5);
    for (let i = 0; i < 140; i++) {
      const a = R() * TAU, d = Math.sqrt(R()), x = Math.cos(a) * rx * d, y = Math.sin(a) * ry * d, k = twinkle(t, R() * 40, 1.3, 8);
      ctx.fillStyle = k > 0.3 ? `rgba(255,255,230,${k})` : shade(o.color, R() - 0.4, 0.8);
      ellipse(ctx, x, y, 1.6, 0.9); ctx.fill();
    }
  } else { // velvet
    const g = ctx.createRadialGradient(0, -ry * 0.3, 0, 0, 0, rx);
    g.addColorStop(0, shade(o.color, 0.2)); g.addColorStop(0.6, o.color); g.addColorStop(1, shade(o.color, -0.45));
    ctx.fillStyle = g; ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
    for (let i = 0; i < 16; i++) { // soft folds
      const a = (i / 16) * TAU;
      ctx.strokeStyle = i % 2 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.08)'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * rx * 0.3, Math.sin(a) * ry * 0.3); ctx.lineTo(Math.cos(a) * rx, Math.sin(a) * ry); ctx.stroke();
    }
  }
  // inner shade where the pot stands + front lip shading
  const g2 = ctx.createRadialGradient(0, -ry * 0.1, 0, 0, -ry * 0.1, rx * 0.35);
  g2.addColorStop(0, 'rgba(0,0,0,0.35)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.scale(1, ry / rx); ctx.fillStyle = g2; circle(ctx, 0, -ry * 0.1 * rx / ry, rx * 0.35); ctx.fill(); ctx.restore();
  ctx.restore();
  if (o.pattern === 'velvet' || o.pattern === 'plaid') { // fur trim / fringe
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * TAU, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
      if (o.pattern === 'velvet') {
        const g = ctx.createRadialGradient(x - 2, y - 3, 0, x, y, 9);
        g.addColorStop(0, '#ffffff'); g.addColorStop(1, mix(o.color2, '#a0a4b0', 0.35));
        ctx.fillStyle = g; ellipse(ctx, x, y, 9, 6.5); ctx.fill();
      } else {
        ctx.strokeStyle = shade(o.color, -0.2); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x * 1.04, y * 1.04 + (Math.sin(a) > 0 ? 4 : 1)); ctx.stroke();
      }
    }
  } else {
    ctx.strokeStyle = shade(o.pattern === 'gold' ? o.color : o.color2, o.pattern === 'gold' ? -0.3 : 0); ctx.lineWidth = 2.5; ctx.stroke(outline);
  }
}

export const EXTRAS = [
  // strands
  strand('tinsel-gold', 'Gold Tinsel', { color: '#e0b23e', fluff: 1 }, [col(), { key: 'fluff', label: 'Fluffiness', type: 'range', min: 0.5, max: 1.8, step: 0.05 }], tinsel),
  strand('tinsel-silver', 'Silver Tinsel', { color: '#c4cad6', fluff: 1 }, [col(), { key: 'fluff', label: 'Fluffiness', type: 'range', min: 0.5, max: 1.8, step: 0.05 }], tinsel),
  strand('beads-red', 'Red Bead Garland', { color: '#c0182c' }, [col()], (ctx, it, env) => beads(ctx, it, env, 3.6, 'bead'), 2),
  strand('beads-pearl', 'Pearl Strand', { color: '#efe6d8' }, [col()], (ctx, it, env) => beads(ctx, it, env, 2.6, 'pearl'), 2.4),
  strand('ribbon', 'Satin Ribbon', { color: '#b3122a', color2: '#e6c15c', edge: true, width: 13 }, [col(), col('color2', 'Edge colour'), { key: 'edge', label: 'Gold edges', type: 'checkbox' }, { key: 'width', label: 'Width', type: 'range', min: 6, max: 24, step: 1 }], ribbon, 1.4),
  strand('popcorn-cranberry', 'Popcorn & Cranberry', { color: '#9e1424' }, [col('color', 'Cranberry')],
    (ctx, it, env) => beads(ctx, it, env, 3.4, null, (i) => (i % 4 === 3 ? [it.opts.color, 3.0, 'bead'] : [null, 3.6, 'popcorn'])), 2),
  strand('paper-chain', 'Paper Chain', { color: '#c8202f', color2: '#2f8a48', color3: '#e7b94a' }, [col('color', 'Colour 1'), col('color2', 'Colour 2'), col('color3', 'Colour 3')], paperChain, 1.6),

  // points on the tree
  point('candy-cane', 'Candy Cane', 22, { color: '#d41f2c', color2: '#fbf6ee' }, [col('color', 'Stripes'), col('color2', 'Base')], candyCane, [1.05, 0.15]),
  point('red-bow', 'Red Bow', 20, { color: '#c4162b' }, [col()], (ctx, r, o) => { softShadow(ctx, r * 0.1, r * 0.3, r * 0.8, r * 0.4, 0.25); drawBow(ctx, r * 1.05, o.color, 0.9); }, [1.0, 0.1]),
  point('pinecone', 'Pinecone', 22, { color: '#8a5a2e', snow: true }, [col(), { key: 'snow', label: 'Snowy tips', type: 'checkbox' }], pinecone, [1.2, -0.05]),
  point('icicle', 'Glass Icicle', 24, { color: '#a9d8f5' }, [col('color', 'Tint')], icicle, [1.3, 0.15]),
  point('gingerbread', 'Gingerbread Man', 24, { color: '#b8733a', color2: '#d9302f' }, [col('color', 'Cookie'), col('color2', 'Buttons')], gingerbread, [1.15, -0.05]),
  point('holly', 'Holly Sprig', 22, { color: '#2a6a35', color2: '#c8142a' }, [col('color', 'Leaves'), col('color2', 'Berries')], hollySprig, [1.05, 0]),
  point('bell', 'Jingle Bell', 22, { color: '#d9ad45', color2: '#c4162b' }, [col('color', 'Metal'), col('color2', 'Bow')], bell, [1.15, -0.1]),
  point('crystal-flake', 'Crystal Snowflake', 22, { color: '#8fcff5' }, [col('color', 'Tint')], crystal, [1.1, -0.15]),

  // floor
  floorItem('present-box', 'Present', 45, { color: '#2a5fa8', color2: '#e6c15c', color3: '#ffffff', pattern: 'stars' }, [col('color', 'Wrap'), col('color3', 'Pattern colour'), col('color2', 'Ribbon'), PATTERN],
    (ctx, S, o) => box(ctx, S, S * 1.5, S * 1.05, S * 0.55, o)),
  floorItem('present-tall', 'Tall Present', 45, { color: '#2f7a46', color2: '#c4162b', color3: '#f4e7c8', pattern: 'stripes' }, [col('color', 'Wrap'), col('color3', 'Pattern colour'), col('color2', 'Ribbon'), PATTERN],
    (ctx, S, o) => box(ctx, S, S * 0.85, S * 1.55, S * 0.4, o), [1.2, 0.05]),
  floorItem('present-flat', 'Flat Gift', 45, { color: '#c4162b', color2: '#f2f2f2', color3: '#ffffff', pattern: 'dots' }, [col('color', 'Wrap'), col('color3', 'Pattern colour'), col('color2', 'Ribbon'), PATTERN],
    (ctx, S, o) => box(ctx, S, S * 1.7, S * 0.55, S * 0.75, o), [1.15, 0.3]),
  floorItem('hat-box', 'Round Hat Box', 45, { color: '#e9b7c4', color2: '#7a2a4a', color3: '#ffffff', lid: '#7a2a4a', pattern: 'dots' }, [col('color', 'Box'), col('lid', 'Lid'), col('color3', 'Pattern colour'), col('color2', 'Ribbon'), PATTERN],
    hatBox, [1.15, 0.0]),
  floorItem('teddy', 'Teddy Bear', 40, { color: '#a8703f', color2: '#c4162b' }, [col('color', 'Fur'), col('color2', 'Scarf')], teddy, [1.1, 0.1]),

  // tree skirt
  {
    id: 'tree-skirt', name: 'Tree Skirt', category: 'extras', kind: 'point', anchor: 'tree', snap: 'base', unique: true, layer: 'under', glow: false, size: 150,
    opts: { pattern: 'velvet', color: '#a3121f', color2: '#ffffff' },
    options: [sel('pattern', 'Style', [['velvet', 'Velvet & fur'], ['knit', 'Knitted'], ['plaid', 'Plaid'], ['gold', 'Gold satin']]), col('color', 'Colour'), col('color2', 'Trim / accent')],
    draw(ctx, it, env) { if (env.pass !== 'glow') skirt(ctx, it.size, it.opts, env.t || 0); },
    icon: pointIcon(1.2, 0, 150),
  },
];
