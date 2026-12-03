import { TAU, shade, rgba, mix, rng, twinkle, circle, ellipse, starPath, softShadow, capAndLoop, sprite, forStrand, pointIcon, strandIcon } from './draw-utils.js';
import { glint, hollyLeaf } from './baubles.js';
import { drawBow, snowflakeArm } from './toppers.js';
import { THREE, geo, canvasTex, mat, tick, makeBow, snowflakeGeo, bandGeo, tangentAt, glitterNormal, loopGeo, addGlints } from './three-utils.js';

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
    id, name, category: 'extras', kind: 'strand', anchor: 'tree', snap: null, unique: false, layer: 'normal', glow: false, size: 0.012,
    opts: { turns: 4, from: 0.1, to: 0.95, ...opts }, options: [...options, ...strandOpts],
    draw, icon: strandIcon(iconScale),
    build3d: (it, env) => build3d(id, it, env), update3d,
  };
}
/** Connect consecutive visible points into one polyline path. */
function strandLine(item, env, spacing) {
  const p = new Path2D();
  let last = -2;
  forStrand(item, env, spacing, (pt, i) => { p[i === last + 1 ? 'lineTo' : 'moveTo'](pt.x, pt.y); last = i; });
  return p;
}
// Tinsel = a static base (cached like the other strands) + a light shimmer pass over only the strands currently catching light.
const TINSEL_B = 5;
const tinselColor = (o, b, back) => {
  const k = -0.55 + (b / (TINSEL_B - 1)) * 1.25;
  return b === TINSEL_B - 1 ? (back ? shade(o.color, 0.1) : 'rgba(255,255,245,0.95)') : shade(o.color, back ? Math.min(0, k) - 0.4 : Math.min(0.8, k));
};
const tinselGeo = new WeakMap();
function tinselSegs(it, env) {
  const path = env.strandPath(it), key = env.pass + '|' + (it.opts.fluff ?? 1);
  let m = tinselGeo.get(path);
  if (!m) tinselGeo.set(path, (m = new Map()));
  let segs = m.get(key);
  if (!segs) {
    const L = 9 * (it.opts.fluff ?? 1), out = [];
    forStrand(it, env, 2.4, (p, i) => {
      const R = rng(i * 7 + 3);
      for (let k = 0; k < 7; k++) {
        const a = R() * TAU, l = L * (0.45 + R() * 0.6), ph = R() * 30 + p.s * 0.03;
        out.push(p.x + Math.cos(a) * 1.5, p.y + Math.sin(a) * 1.5, p.x + Math.cos(a) * l, p.y + Math.sin(a) * l * 0.85 + l * 0.15, ph, R());
      }
    });
    segs = new Float32Array(out);
    m.set(key, segs);
  }
  return segs;
}
function tinsel(ctx, it, env) {
  const o = it.opts, back = env.pass === 'back';
  if (env.pass === 'glow') return;
  const segs = tinselSegs(it, env);
  cachedStrand(ctx, it, env, (c) => {
    c.strokeStyle = shade(o.color, back ? -0.8 : -0.6); c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(strandLine(it, env, 3));
    const buckets = Array.from({ length: TINSEL_B - 1 }, () => new Path2D());
    for (let j = 0; j < segs.length; j += 6) { const b = Math.min(TINSEL_B - 2, Math.floor(segs[j + 5] * (TINSEL_B - 1))); buckets[b].moveTo(segs[j], segs[j + 1]); buckets[b].lineTo(segs[j + 2], segs[j + 3]); }
    c.lineWidth = 1.1; c.lineCap = 'round';
    buckets.forEach((path, b) => { c.strokeStyle = tinselColor(o, b, back); c.stroke(path); });
  });
  // shimmer: a travelling wave lights up a fraction of the strands
  const t = (env.t || 0) * 2.2, mid = new Path2D(), top = new Path2D();
  for (let j = 0; j < segs.length; j += 6) {
    const v = Math.sin(t + segs[j + 4]) * 0.7 + segs[j + 5] * 0.3;
    if (v < 0.55) continue;
    const p = v > 0.78 ? top : mid;
    p.moveTo(segs[j], segs[j + 1]); p.lineTo(segs[j + 2], segs[j + 3]);
  }
  ctx.lineWidth = 1.1; ctx.lineCap = 'round';
  ctx.strokeStyle = tinselColor(o, TINSEL_B - 2, back); ctx.stroke(mid);
  ctx.strokeStyle = tinselColor(o, TINSEL_B - 1, back); ctx.stroke(top);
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
function beads(ctx, it, env, r, kind, pick) { cachedStrand(ctx, it, env, (c) => beadsDraw(c, it, env, r, kind, pick)); }
function beadsDraw(ctx, it, env, r, kind, pick) {
  const back = env.pass === 'back';
  ctx.strokeStyle = back ? 'rgba(120,100,60,0.5)' : 'rgba(200,170,90,0.8)'; ctx.lineWidth = 0.8;
  ctx.stroke(strandLine(it, env, 4));
  forStrand(it, env, r * 2.05, (p, i) => {
    const [c, rr, k] = pick ? pick(i) : [it.opts.color, r, kind];
    if (k === 'popcorn') { popcorn(ctx, p.x, p.y, rr, i, back); return; }
    ctx.drawImage(beadSprite(c, rr, back ? 1 : 0, k), p.x - rr, p.y - rr, rr * 2, rr * 2);
  });
}
// 8 pre-rendered kernel shapes (4x supersampled), reused along the strand instead of 5 gradients per kernel per frame.
const POP_VARIANTS = 8, POP_EXT = 1.25;
function popcorn(ctx, x, y, r, i, back) {
  const v = i % POP_VARIANTS, S = Math.ceil(r * POP_EXT * 4);
  const spr = sprite(`pop|${v}|${r}|${back}`, S, (c, s) => {
    c.scale(s / (r * POP_EXT), s / (r * POP_EXT));
    const R = rng(v + 11);
    for (let k = 0; k < 5; k++) {
      const a = R() * TAU, d = r * 0.45 * R(), sz = r * (0.45 + R() * 0.3), cx = Math.cos(a) * d, cy = Math.sin(a) * d;
      const g = c.createRadialGradient(cx - sz * 0.3, cy - sz * 0.3, 0, cx, cy, sz);
      g.addColorStop(0, back ? '#b9ad94' : '#fffdf4'); g.addColorStop(1, back ? '#7d6f55' : '#e6cf9c');
      c.fillStyle = g; circle(c, cx, cy, sz); c.fill();
    }
  });
  const e = r * POP_EXT;
  ctx.drawImage(spr, x - e, y - e, e * 2, e * 2);
}
/** Static strands (no animation) are rendered once per pass into an offscreen canvas keyed on path + opts + zoom. */
const stripCache = new WeakMap();
function cachedStrand(ctx, it, env, draw) {
  if (env.icon || env.pass === 'glow') return draw(ctx);
  const path = env.strandPath(it), m = ctx.getTransform(), res = Math.hypot(m.a, m.b) || 1;
  const key = env.pass + '|' + JSON.stringify(it.opts) + '|' + res.toFixed(3);
  let e = stripCache.get(it);
  if (!e || e.path !== path) stripCache.set(it, (e = { path, m: new Map() }));
  let c = e.m.get(key);
  if (!c) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of path) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const pad = 30; x0 = Math.floor(x0 - pad); y0 = Math.floor(y0 - pad); x1 = Math.ceil(x1 + pad); y1 = Math.ceil(y1 + pad);
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil((x1 - x0) * res)); cv.height = Math.max(1, Math.ceil((y1 - y0) * res));
    const x = cv.getContext('2d');
    x.setTransform(res, 0, 0, res, -x0 * res, -y0 * res);
    draw(x);
    c = { cv, x0, y0, w: cv.width / res, h: cv.height / res };
    if (e.m.size > 6) e.m.clear();
    e.m.set(key, c);
  }
  ctx.drawImage(c.cv, c.x0, c.y0, c.w, c.h);
}
const ribbon = (ctx, it, env) => cachedStrand(ctx, it, env, (c) => ribbonDraw(c, it, env));
function ribbonDraw(ctx, it, env) {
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
function paperChain(ctx, it, env) { cachedStrand(ctx, it, env, (c) => paperChainDraw(c, it, env)); }
function paperChainDraw(ctx, it, env) {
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
  const t = { id, name, category: 'extras', kind: 'point', anchor: 'tree', snap: null, unique: false, layer: 'normal', glow: false, size: size / 400, opts, options, ...extra,
    build3d: (it, env) => build3d(id, it, env), update3d,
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
  // dark outline + drop shadow so the clear glass reads against the bright window
  ctx.save(); ctx.translate(r * 0.08, r * 0.1); ctx.fillStyle = 'rgba(10,25,45,0.35)'; ctx.fill(path); ctx.restore();
  ctx.strokeStyle = rgba(mix(o.color, '#0a1a30', 0.75), 0.85); ctx.lineWidth = Math.max(1, r * 0.09); ctx.stroke(path);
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
  softShadow(ctx, r * 0.1, r * 0.2, r * 1.0, r * 0.7, 0.4);
  const leaves = [[-2.7, 0.95], [-0.45, 1.0], [1.35, 0.8]];
  // dark offset + slightly enlarged copy = drop shadow and outline, so the leaves don't melt into green foliage
  for (const [a, len] of leaves) { ctx.save(); ctx.translate(r * 0.05, r * 0.08); ctx.rotate(a); ctx.translate(-r * 0.04, 0); ctx.scale(1.08, 1.3); hollyLeaf(ctx, r * len, r * 0.3, 'rgba(6,22,10,0.7)'); ctx.restore(); }
  for (const [a, len] of leaves) {
    ctx.save(); ctx.rotate(a); hollyLeaf(ctx, r * len, r * 0.3, o.color);
    const g = ctx.createLinearGradient(0, -r * 0.3, 0, r * 0.3); g.addColorStop(0, 'rgba(255,255,255,0.32)'); g.addColorStop(0.5, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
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
  ctx.save(); ctx.scale(0.35 + 0.65 * Math.abs(spin), 1);
  // drop shadow + dark outline pass under the flake
  ctx.fillStyle = ctx.strokeStyle = rgba(mix(o.color, '#0a1a30', 0.8), 0.55); ctx.lineWidth = Math.max(1, r * 0.08); ctx.lineJoin = 'round';
  for (let i = 0; i < 6; i++) { ctx.save(); ctx.translate(r * 0.05, r * 0.06); ctx.rotate((i * TAU) / 6); snowflakeArm(ctx, r * 0.58, r * 0.07); ctx.restore(); }
  for (let i = 0; i < 6; i++) { ctx.save(); ctx.rotate((i * TAU) / 6); snowflakeArm(ctx, r * 0.58, r * 0.07); ctx.restore(); }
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
  const t = { id, name, category: 'extras', kind: 'point', anchor: 'floor', snap: null, unique: false, layer: 'normal', glow: false, size: size / 220, opts, options,
    build3d: (it, env) => build3d(id, it, env), update3d,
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
// A wide draped disc the pot stands on: scalloped edge, radial folds, a style-specific fabric and trim.
// The static fabric is cached per (style, colours, size); only the gold glitter is animated.
const skirtCache = new Map();
const SK_RES = 2, SK_FOLDS = 18;
function skirtOutline(rx, ry, scallop) {
  const p = new Path2D(), n = 180;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU, k = scallop ? 1 + 0.045 * Math.abs(Math.sin((a * SK_FOLDS) / 2)) : 1;
    p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rx * k, Math.sin(a) * ry * k);
  }
  p.closePath();
  return p;
}
function skirtFabric(c, rx, ry, o) {
  const R = rx * 1.1, H = ry * 1.1;
  if (o.pattern === 'plaid') {
    c.fillStyle = o.color; c.fillRect(-R, -H, R * 2, H * 2);
    c.save(); c.scale(1, ry / rx); c.rotate(Math.PI / 4);
    const u = rx / 9;
    c.fillStyle = rgba(o.color2, 0.5);
    for (let i = -12; i <= 12; i += 2) { c.fillRect(i * u - u * 0.35, -R * 2, u * 0.7, R * 4); c.fillRect(-R * 2, i * u - u * 0.35, R * 4, u * 0.7); }
    c.fillStyle = 'rgba(255,230,150,0.55)';
    for (let i = -11; i <= 11; i += 2) { c.fillRect(i * u - 1, -R * 2, 2, R * 4); c.fillRect(-R * 2, i * u - 1, R * 4, 2); }
    c.restore();
  } else if (o.pattern === 'knit') {
    c.fillStyle = shade(o.color, -0.08); c.fillRect(-R, -H, R * 2, H * 2);
    // rows of V stitches on concentric rings, batched into one path per tone
    const tones = [new Path2D(), new Path2D(), new Path2D()], rows = 14;
    for (let b = 0; b < rows; b++) {
      const k = 0.22 + (b / (rows - 1)) * 0.82, n = Math.round(30 + 120 * k), tone = b === 4 || b === 10 ? 2 : b % 2;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
        tones[tone].moveTo(x - 3, y - 2.4); tones[tone].lineTo(x, y + 1.8); tones[tone].lineTo(x + 3, y - 2.4);
      }
    }
    c.lineWidth = 2.4; c.lineCap = 'round'; c.lineJoin = 'round';
    [shade(o.color, 0.18), shade(o.color, -0.2), o.color2].forEach((st, i) => { c.strokeStyle = st; c.stroke(tones[i]); });
    c.fillStyle = o.color2; // Fair-Isle diamonds between the bands
    const k = 0.22 + (7 / 13) * 0.82;
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; c.save(); c.translate(Math.cos(a) * rx * k, Math.sin(a) * ry * k); c.scale(1, 0.75); c.rotate(Math.PI / 4); c.fillRect(-4, -4, 8, 8); c.restore(); }
  } else if (o.pattern === 'gold') {
    const g = c.createRadialGradient(-rx * 0.25, -ry * 0.5, 0, 0, 0, rx);
    g.addColorStop(0, shade(o.color, 0.45)); g.addColorStop(0.55, o.color); g.addColorStop(1, shade(o.color, -0.35));
    c.fillStyle = g; c.fillRect(-R, -H, R * 2, H * 2);
  } else { // velvet
    const g = c.createRadialGradient(0, -ry * 0.3, 0, 0, 0, rx);
    g.addColorStop(0, shade(o.color, 0.15)); g.addColorStop(0.6, o.color); g.addColorStop(1, shade(o.color, -0.4));
    c.fillStyle = g; c.fillRect(-R, -H, R * 2, H * 2);
  }
  // radial folds as one conic gradient: dark valley at each scallop dip, sheen on the ridge, lit from the upper left
  const sheen = o.pattern === 'gold' ? 0.32 : o.pattern === 'velvet' ? 0.16 : 0.09;
  c.save(); c.scale(1, ry / rx);
  const cg = c.createConicGradient(0, 0, 0);
  for (let i = 0; i < SK_FOLDS; i++) {
    const lit = 0.5 + 0.5 * Math.cos(((i + 0.5) / SK_FOLDS) * TAU + 2.2);
    cg.addColorStop(i / SK_FOLDS, `rgba(0,0,0,${0.2 + 0.1 * (1 - lit)})`);
    cg.addColorStop((i + 0.4) / SK_FOLDS, `rgba(255,255,255,${sheen * (0.3 + lit)})`);
    cg.addColorStop((i + 0.75) / SK_FOLDS, 'rgba(0,0,0,0.05)');
  }
  cg.addColorStop(1, 'rgba(0,0,0,0.25)');
  c.fillStyle = cg; c.beginPath(); c.arc(0, 0, rx * 1.1, 0, TAU); c.arc(0, 0, rx * 0.28, 0, TAU, true); c.fill(); // ring: folds fade out under the pot
  c.restore();
  // shade under the tree + darker outer front edge
  c.save(); c.scale(1, ry / rx);
  let g = c.createRadialGradient(0, -rx * 0.1, rx * 0.05, 0, 0, rx);
  g.addColorStop(0, 'rgba(10,4,2,0.55)'); g.addColorStop(0.35, 'rgba(10,4,2,0.12)'); g.addColorStop(0.8, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
  c.fillStyle = g; circle(c, 0, 0, rx * 1.1); c.fill();
  c.restore();
}
function skirtTrim(c, outline, rx, ry, o) {
  if (o.pattern === 'velvet') { // fur band: a soft grey base with fluffy white dabs, lit from above
    c.strokeStyle = mix(o.color2, '#8f96a6', 0.45); c.lineWidth = 8; c.lineJoin = 'round'; c.stroke(outline);
    const R = rng(9), lite = new Path2D(), dim = new Path2D();
    for (let i = 0; i < 220; i++) {
      const a = (i / 220) * TAU, x = Math.cos(a) * rx + (R() - 0.5) * 4, y = Math.sin(a) * ry + (R() - 0.5) * 4, r = 2.2 + R() * 1.6;
      const p = R() < 0.25 + 0.2 * Math.sin(a) ? dim : lite;
      p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU);
    }
    c.fillStyle = mix(o.color2, '#a9afbd', 0.4); c.fill(dim);
    c.fillStyle = o.color2; c.fill(lite);
  } else if (o.pattern === 'plaid') { // fringe
    c.strokeStyle = shade(o.color, -0.25); c.lineWidth = 1.4; c.beginPath();
    for (let i = 0; i < 160; i++) { const a = (i / 160) * TAU, x = Math.cos(a) * rx, y = Math.sin(a) * ry, l = Math.sin(a) > 0 ? 6 : 2; c.moveTo(x, y); c.lineTo(x * 1.02, y + l); }
    c.stroke();
    c.strokeStyle = rgba(o.color2, 0.9); c.lineWidth = 2.5; c.stroke(outline);
  } else if (o.pattern === 'knit') { // crochet edge
    c.strokeStyle = o.color2; c.lineWidth = 3.5; c.stroke(outline);
    c.strokeStyle = shade(o.color, 0.3); c.lineWidth = 2; c.setLineDash([3, 3]); c.stroke(outline); c.setLineDash([]);
  } else { // gold cord
    c.strokeStyle = shade(o.color, -0.4); c.lineWidth = 3.5; c.stroke(outline);
    c.strokeStyle = shade(o.color, 0.45); c.lineWidth = 1.2; c.setLineDash([4, 3]); c.stroke(outline); c.setLineDash([]);
  }
}
function renderSkirt(S, o) {
  const rx = S, ry = S * 0.32, pad = 16, cv = document.createElement('canvas');
  cv.width = Math.ceil((rx + pad) * 2 * SK_RES); cv.height = Math.ceil((ry + pad) * 2 * SK_RES);
  const c = cv.getContext('2d');
  c.setTransform(SK_RES, 0, 0, SK_RES, cv.width / 2, cv.height / 2);
  const outline = skirtOutline(rx, ry, o.pattern !== 'velvet' && o.pattern !== 'plaid');
  softShadow(c, 0, ry * 0.25, rx * 1.05, ry * 1.2, 0.35);
  c.save(); c.translate(0, 5); c.fillStyle = shade(o.color, -0.6); c.fill(outline); c.restore(); // fabric thickness at the front lip
  c.save(); c.clip(outline); skirtFabric(c, rx, ry, o); c.restore();
  skirtTrim(c, outline, rx, ry, o);
  return cv;
}
function skirt(ctx, S, o, t) {
  const key = [o.pattern, o.color, o.color2, S].join('|');
  let cv = skirtCache.get(key);
  if (!cv) { if (skirtCache.size > 12) skirtCache.clear(); cv = renderSkirt(S, o); skirtCache.set(key, cv); }
  ctx.drawImage(cv, -cv.width / SK_RES / 2, -cv.height / SK_RES / 2, cv.width / SK_RES, cv.height / SK_RES);
  if (o.pattern === 'gold') { // animated glitter on the satin
    const R = rng(5), rx = S, ry = S * 0.32;
    ctx.fillStyle = '#fffbe6';
    for (let i = 0; i < 70; i++) {
      const a = R() * TAU, d = 0.3 + 0.68 * Math.sqrt(R()), k = twinkle(t, R() * 40, 1.3, 8);
      if (k < 0.15) continue;
      ctx.globalAlpha = k; ellipse(ctx, Math.cos(a) * rx * d, Math.sin(a) * ry * d, 2.2 * k + 0.6, 1.2 * k + 0.4); ctx.fill();
    }
    ctx.globalAlpha = 1;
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
  point('candy-cane', 'Candy Cane', 28, { color: '#d41f2c', color2: '#fbf6ee' }, [col('color', 'Stripes'), col('color2', 'Base')], candyCane, [1.05, 0.15]),
  point('red-bow', 'Red Bow', 30, { color: '#c4162b' }, [col()], (ctx, r, o) => { softShadow(ctx, r * 0.1, r * 0.3, r * 0.8, r * 0.4, 0.25); drawBow(ctx, r * 1.05, o.color, 0.9); }, [1.0, 0.1]),
  point('pinecone', 'Pinecone', 26, { color: '#8a5a2e', snow: true }, [col(), { key: 'snow', label: 'Snowy tips', type: 'checkbox' }], pinecone, [1.2, -0.05]),
  point('icicle', 'Glass Icicle', 32, { color: '#a9d8f5' }, [col('color', 'Tint')], icicle, [1.3, 0.15]),
  point('gingerbread', 'Gingerbread Man', 28, { color: '#b8733a', color2: '#d9302f' }, [col('color', 'Cookie'), col('color2', 'Buttons')], gingerbread, [1.15, -0.05]),
  point('holly', 'Holly Sprig', 34, { color: '#2a6a35', color2: '#c8142a' }, [col('color', 'Leaves'), col('color2', 'Berries')], hollySprig, [1.05, 0]),
  point('bell', 'Jingle Bell', 26, { color: '#d9ad45', color2: '#c4162b' }, [col('color', 'Metal'), col('color2', 'Bow')], bell, [1.15, -0.1]),
  point('crystal-flake', 'Crystal Snowflake', 32, { color: '#8fcff5' }, [col('color', 'Tint')], crystal, [1.1, -0.15]),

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
    id: 'tree-skirt', name: 'Tree Skirt', category: 'extras', kind: 'point', anchor: 'tree', snap: 'base', unique: true, layer: 'under', glow: false, size: 1.0,
    build3d: (it, env) => build3d('tree-skirt', it, env), update3d,
    opts: { pattern: 'velvet', color: '#a3121f', color2: '#ffffff' },
    options: [sel('pattern', 'Style', [['velvet', 'Velvet & fur'], ['knit', 'Knitted'], ['plaid', 'Plaid'], ['gold', 'Gold satin']]), col('color', 'Colour'), col('color2', 'Trim / accent')],
    draw(ctx, it, env) { if (env.pass !== 'glow') skirt(ctx, it.size, it.opts, env.t || 0); },
    icon: pointIcon(1.15, 0, 225),
  },
];

// ======================= 3D =======================
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _t = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const whiten = (c, k) => new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k);
const sphere = () => geo('x-sphere', () => new THREE.SphereGeometry(1, 16, 12));
const sphereHi = () => geo('x-sphereHi', () => new THREE.SphereGeometry(1, 28, 20));
const sideOf = (t, n, out) => out.crossVectors(t, n).normalize(); // in the foliage surface, across the strand

// ---------- strands (world space) ----------
function instanced(root, g, m, n) {
  const im = new THREE.InstancedMesh(g, m, Math.max(1, n));
  im.count = n;
  root.add(im);
  return im;
}
/** Spheres every `gap` along the strand; pick(i) → [radius, colour, which mesh index]. */
function beadStrand(root, env, it, gap, meshes, pick) {
  const pts = env.resample(env.strandPath(it), gap), counts = meshes.map(() => 0), plan = [];
  pts.forEach((p, i) => { const [r, c, k] = pick(i); plan.push([p, r, c, k]); counts[k]++; });
  const ims = meshes.map(([g, m], k) => instanced(root, g, m, counts[k]));
  const R = rng(3), idx = meshes.map(() => 0), col = new THREE.Color();
  for (const [p, r, c, k] of plan) {
    _q.setFromAxisAngle(_a.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), R() * TAU);
    _m.compose(p, _q, _s.setScalar(r));
    ims[k].setMatrixAt(idx[k], _m);
    if (c) ims[k].setColorAt(idx[k], col.set(c));
    idx[k]++;
  }
  return root;
}
const popcornGeo = () => geo('x-popcorn', () => {
  let g = new THREE.IcosahedronGeometry(1, 2);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVerts(g);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _p.fromBufferAttribute(p, i);
    const k = 0.75 + 0.35 * Math.abs(Math.sin(_p.x * 5.1) * Math.sin(_p.y * 4.3 + 1) * Math.sin(_p.z * 6.2 + 2)) + 0.15 * Math.sin(_p.x * 9 + _p.y * 7);
    p.setXYZ(i, _p.x * k, _p.y * k, _p.z * k);
  }
  g.computeVertexNormals();
  return g;
});
/** Weld duplicate vertices (position only) so displacement keeps the surface closed. */
function mergeVerts(g) {
  const p = g.attributes.position, map = new Map(), pos = [], idx = [];
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    let j = map.get(key);
    if (j == null) { j = pos.length / 3; map.set(key, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    idx.push(j);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx);
  return out;
}

const STRAND3 = {
  tinsel(root, env, it) {
    const o = it.opts, pts = env.resample(env.strandPath(it), 0.012), K = 9, n = pts.length * K;
    const blade = geo('x-blade', () => new THREE.PlaneGeometry(0.0045, 1).translate(0, 0.5, 0));
    const m = mat(root, env, { color: o.color, metalness: 1, roughness: 0.32, side: THREE.DoubleSide, env: 0.9 }, THREE.MeshStandardMaterial);
    const im = instanced(root, blade, m, n), R = rng(7), L = 0.055 * (o.fluff ?? 1);
    const base = new Float32Array(n), ph = new Float32Array(n), col = new THREE.Color();
    let j = 0;
    pts.forEach((p, i) => {
      tangentAt(pts, i, _t);
      for (let k = 0; k < K; k++, j++) {
        const a = R() * TAU;
        sideOf(_t, p.n, _a); _b.crossVectors(_a, _t); // _a, _b span the plane across the strand
        const y = _a.clone().multiplyScalar(Math.cos(a)).addScaledVector(_b, Math.sin(a)).addScaledVector(_t, (R() - 0.5) * 0.8);
        y.y -= 0.35; y.normalize(); // strands droop a little
        const x = _t.clone().addScaledVector(y, -_t.dot(y)).normalize(), z = new THREE.Vector3().crossVectors(x, y);
        _m.makeBasis(x, y, z).scale(_s.set(1, L * (0.5 + R() * 0.7), 1)).setPosition(p);
        im.setMatrixAt(j, _m);
        base[j] = 0.55 + R() * 0.7; ph[j] = R() * 30 + p.s * 4;
        im.setColorAt(j, col.setScalar(base[j]));
      }
    });
    const core = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.length > 1 ? pts : [new THREE.Vector3(), new THREE.Vector3(0, 0.01, 0)]), Math.min(1200, pts.length), 0.004, 4), m);
    root.add(core);
    root.userData.tinsel = { im, base, ph };
  },
  'beads-red'(root, env, it) {
    const m = mat(root, env, { color: '#ffffff', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
    beadStrand(root, env, it, 0.023, [[sphere(), m]], () => [0.011, it.opts.color, 0]);
  },
  'beads-pearl'(root, env, it) {
    const m = mat(root, env, { color: '#cfcfcf', roughness: 0.35, iridescence: 1, iridescenceIOR: 1.9, sheen: 0.4, sheenColor: '#ffd8ea', clearcoat: 0.6, env: 0.45 });
    beadStrand(root, env, it, 0.016, [[sphere(), m]], () => [0.0078, it.opts.color, 0]);
  },
  'popcorn-cranberry'(root, env, it) {
    const pop = mat(root, env, { color: '#fff4dc', roughness: 0.85, sheen: 0.4, sheenColor: '#ffffff' });
    const berry = mat(root, env, { color: it.opts.color, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
    beadStrand(root, env, it, 0.021, [[popcornGeo(), pop], [sphere(), berry]], (i) => (i % 4 === 3 ? [0.0085, null, 1] : [0.0115, null, 0]));
  },
  ribbon(root, env, it) {
    const o = it.opts, pts = env.resample(env.strandPath(it), 0.01), w = (o.width ?? 13) * 0.004;
    if (pts.length < 2) return;
    const dirs = pts.map((p, i) => sideOf(tangentAt(pts, i, _t), p.n, new THREE.Vector3()));
    const off = pts.map((p) => p.clone().addScaledVector(p.n, 0.004));
    const map = canvasTex(`x-ribbon|${o.color}|${o.color2}|${o.edge}`, 4, 128, (c, W, H) => {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, shade(o.color, -0.15)); g.addColorStop(0.35, shade(o.color, 0.18)); g.addColorStop(0.6, o.color); g.addColorStop(1, shade(o.color, -0.3));
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      if (o.edge) { c.fillStyle = o.color2; c.fillRect(0, 0, W, H * 0.12); c.fillRect(0, H * 0.88, W, H * 0.12); }
    });
    const m = mat(root, env, { map, roughness: 0.38, sheen: 1, sheenColor: whiten(o.color, 0.5), sheenRoughness: 0.3, clearcoat: 0.25, side: THREE.DoubleSide, metalness: 0, env: 0.5 });
    root.add(new THREE.Mesh(bandGeo(off, dirs, w, 0.1), m));
  },
  'paper-chain'(root, env, it) {
    const o = it.opts, pts = env.resample(env.strandPath(it), 0.045), cs = [o.color, o.color2, o.color3].map((c) => new THREE.Color(c));
    const link = geo('x-link', () => new THREE.CylinderGeometry(1, 1, 1, 20, 1, true));
    const m = mat(root, env, { color: '#ffffff', roughness: 0.85, side: THREE.DoubleSide }, THREE.MeshStandardMaterial);
    const im = instanced(root, link, m, pts.length);
    pts.forEach((p, i) => {
      tangentAt(pts, i, _t); sideOf(_t, p.n, _a);
      const ax = i % 2 ? p.n.clone() : _a.clone(); // alternate ring planes so links interlock
      ax.addScaledVector(_t, -ax.dot(_t)).normalize();
      const z = new THREE.Vector3().crossVectors(_t, ax);
      _m.makeBasis(_t, ax, z).scale(_s.set(0.034, 0.013, 0.02)).setPosition(p);
      im.setMatrixAt(i, _m);
      im.setColorAt(i, cs[i % 3]);
    });
  },
};
STRAND3['tinsel-gold'] = STRAND3['tinsel-silver'] = STRAND3.tinsel;

// ---------- points on the tree (unit space, scaled by item.size; origin = hook, hang −Y, out +Z) ----------
const hook = (root, env, color = '#c9a24e', y = 0) => {
  const l = new THREE.Mesh(loopGeo(), mat(root, env, { color, metalness: 1, roughness: 0.3 }, THREE.MeshStandardMaterial));
  l.position.y = y - 0.08;
  return l;
};
const caneCurve = () => {
  const p = [];
  for (let i = 0; i <= 8; i++) p.push(new THREE.Vector3(0.35, -2.1 + (i / 8) * 1.75, 0));
  for (let i = 1; i <= 14; i++) { const a = (i / 14) * Math.PI; p.push(new THREE.Vector3(Math.cos(a) * 0.35, -0.35 + Math.sin(a) * 0.35, 0)); }
  p.push(new THREE.Vector3(-0.36, -0.5, 0), new THREE.Vector3(-0.34, -0.62, 0));
  return new THREE.CatmullRomCurve3(p);
};
const leafGeo = () => geo('x-leaf', () => {
  const s = new THREE.Shape(), n = 7, w = 0.22;
  s.moveTo(0, 0);
  for (let i = 1; i <= n; i++) { const k = i / n, ww = Math.sin(k * Math.PI) * w; s.lineTo(k, (i % 2 ? 1 : 0.62) * ww + (i === n ? 0 : 0)); }
  for (let i = n - 1; i >= 1; i--) { const k = i / n, ww = Math.sin(k * Math.PI) * w; s.lineTo(k, -(i % 2 ? 1 : 0.62) * ww); }
  s.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(s, 4), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, -0.25 * (p.getX(i) - 0.5) ** 2 - 0.6 * p.getY(i) ** 2); // curl
  g.computeVertexNormals();
  return g;
});
const gingerGeo = () => geo('x-ginger', () => {
  const s = new THREE.Shape();
  s.moveTo(0.17, 0.28);
  s.absarc(0, 0.55, 0.32, -1.0, Math.PI + 1.0, false);
  s.lineTo(-0.6, 0.15); s.absarc(-0.62, 0, 0.15, Math.PI / 2, (3 * Math.PI) / 2, false);
  s.lineTo(-0.3, -0.12); s.lineTo(-0.32, -0.45); s.lineTo(-0.49, -0.95);
  s.absarc(-0.36, -0.98, 0.13, Math.PI, TAU, false);
  s.lineTo(0, -0.58); s.lineTo(0.23, -0.98);
  s.absarc(0.36, -0.98, 0.13, Math.PI, TAU, false);
  s.lineTo(0.32, -0.45); s.lineTo(0.3, -0.12); s.lineTo(0.62, -0.15);
  s.absarc(0.62, 0, 0.15, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(0.17, 0.28);
  return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -0.06);
});
const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))), pts.length * 6, r, 6);
const icingGeo = () => geo('x-icing', () => {
  const parts = [], z = 0.13;
  const zig = (x0, y0, x1, y1, n, amp) => { const p = []; for (let i = 0; i <= n; i++) { const k = i / n, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), s = (i % 2 ? 1 : -1) * amp; p.push([x0 + dx * k - (dy / l) * s, y0 + dy * k + (dx / l) * s, z]); } return p; };
  parts.push(zig(-0.5, 0.08, -0.5, -0.08, 4, 0.05), zig(0.5, 0.08, 0.5, -0.08, 4, 0.05), zig(-0.33, -0.8, -0.43, -0.9, 4, 0.05), zig(0.33, -0.8, 0.43, -0.9, 4, 0.05));
  const smile = []; for (let i = 0; i <= 6; i++) { const a = Math.PI * (1.2 + 0.6 * (i / 6)); smile.push([Math.cos(a) * 0.15, 0.53 + Math.sin(a) * 0.15, z + 0.02]); }
  parts.push(smile);
  const gs = parts.map((p) => tube(p, 0.022));
  const out = new THREE.BufferGeometry(), pos = [], nor = [], idx = [];
  let off = 0;
  for (const g of gs) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); idx.push(...g.index.array.map((i) => i + off)); off += g.attributes.position.count; g.dispose(); }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx);
  return out;
});
const latheG = (key, pts, seg = 32) => geo(key, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg));
const icicleGeo = () => geo('x-icicle', () => {
  const pts = [];
  for (let i = 0; i <= 24; i++) { const k = i / 24; pts.push(new THREE.Vector2(Math.max(0.004, 0.3 * Math.pow(1 - k, 1.3) * (1 + 0.15 * Math.sin(k * 20))), -0.2 - k * 2.3)); }
  pts.reverse();
  const g = new THREE.LatheGeometry(pts, 24), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // spiral ridges
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), k = 1 + 0.14 * Math.sin(a * 6 + y * 5);
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
});

const POINT3 = {
  'candy-cane'(root, env, o) {
    const map = canvasTex(`x-cane|${o.color}|${o.color2}`, 128, 64, (c, w, h) => {
      c.fillStyle = o.color2; c.fillRect(0, 0, w, h);
      const band = (x, wd, col) => { c.fillStyle = col; for (const dx of [-w, 0, w]) { c.beginPath(); c.moveTo(x + dx, 0); c.lineTo(x + dx + wd, 0); c.lineTo(x + dx + wd + w * 0.5, h); c.lineTo(x + dx + w * 0.5, h); c.fill(); } };
      band(0, w * 0.32, o.color); band(w * 0.6, w * 0.08, '#2f8a48');
    }, true, 14, 1);
    const g = geo('x-cane', () => new THREE.TubeGeometry(caneCurve(), 80, 0.11, 14));
    const m = new THREE.Mesh(g, mat(root, env, { map, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 }));
    m.position.z = 0.3;
    root.add(m);
  },
  'red-bow'(root, env, o) {
    const b = makeBow(root, env, o.color, 0.9);
    b.position.set(0, -0.15, 0.3);
    root.add(b);
  },
  pinecone(root, env, o) {
    const g = new THREE.Group(); g.position.z = 0.45; root.add(g);
    const N = 90, ga = Math.PI * (3 - Math.sqrt(5)), R = rng(11), col = new THREE.Color();
    const scaleG = geo('x-scale', () => new THREE.SphereGeometry(1, 10, 6).translate(0.75, 0, 0));
    const sm = mat(root, env, { color: '#ffffff', roughness: 0.8 }, THREE.MeshStandardMaterial);
    const im = instanced(g, scaleG, sm, N);
    const snow = o.snow ? instanced(g, sphere(), mat(root, env, { color: '#ffffff', roughness: 0.9 }, THREE.MeshStandardMaterial), N) : null;
    for (let i = 0; i < N; i++) {
      const h = (i + 0.5) / N, y = -1.95 + h * 1.65, rr = 0.36 * Math.pow(Math.sin(Math.PI * Math.min(1, h * 1.05)), 0.7) + 0.04, a = i * ga, sz = 0.55 + 0.6 * Math.sin(Math.PI * h);
      const out = _a.set(Math.cos(a), -0.55 + h * 0.4, Math.sin(a)).normalize(), up = _b.set(0, 1, 0), z = new THREE.Vector3().crossVectors(out, up).normalize(), yy = new THREE.Vector3().crossVectors(z, out);
      _p.set(Math.cos(a) * rr * 0.6, y, Math.sin(a) * rr * 0.6);
      _m.makeBasis(out, yy, z).scale(_s.set(0.2 * sz, 0.06 * sz, 0.16 * sz)).setPosition(_p);
      im.setMatrixAt(i, _m);
      im.setColorAt(i, col.set(o.color).multiplyScalar(0.7 + R() * 0.5));
      if (snow) { _p.addScaledVector(out, 0.27 * sz).addScaledVector(yy, 0.05 * sz); _m.makeBasis(out, yy, z).scale(_s.set(0.07 * sz, 0.03 * sz, 0.08 * sz)).setPosition(_p); snow.setMatrixAt(i, _m); }
    }
    const core = new THREE.Mesh(sphere(), mat(root, env, { color: shade(o.color, -0.6), roughness: 0.9 }, THREE.MeshStandardMaterial));
    core.scale.set(0.24, 0.8, 0.24); core.position.y = -1.1;
    const stem = new THREE.Mesh(geo('x-stem', () => new THREE.CylinderGeometry(0.03, 0.04, 0.3, 6)), mat(root, env, { color: '#6b4a2a', roughness: 0.9 }, THREE.MeshStandardMaterial));
    stem.position.y = -0.2;
    g.add(core, stem, hook(root, env, '#b8323a'));
  },
  icicle(root, env, o) {
    const ice = mat(root, env, { color: whiten(o.color, 0.4), transmission: 1, roughness: 0.06, thickness: 0.4, ior: 1.31, attenuationColor: o.color, attenuationDistance: 0.5, clearcoat: 1, env: 1.3 });
    const m = new THREE.Mesh(icicleGeo(), ice);
    const cap = new THREE.Mesh(geo('x-icap', () => new THREE.CylinderGeometry(0.16, 0.2, 0.14, 16).translate(0, -0.17, 0)), mat(root, env, { color: '#d8dde6', metalness: 1, roughness: 0.25 }, THREE.MeshStandardMaterial));
    const g = new THREE.Group(); g.position.z = 0.35;
    g.add(m, cap, hook(root, env, '#d8dde6'));
    root.add(g);
  },
  gingerbread(root, env, o) {
    const g = new THREE.Group(); g.position.set(0, -0.95, 0.3);
    const cookie = new THREE.Mesh(gingerGeo(), mat(root, env, { color: o.color, roughness: 0.75, sheen: 0.3, sheenColor: whiten(o.color, 0.4) }));
    const icing = new THREE.Mesh(icingGeo(), mat(root, env, { color: '#fffdf6', roughness: 0.4, clearcoat: 0.5 }));
    const btn = mat(root, env, { color: o.color2, roughness: 0.2, clearcoat: 1 });
    const eye = mat(root, env, { color: '#3a1d10', roughness: 0.3 }, THREE.MeshStandardMaterial);
    for (const y of [0.12, -0.08, -0.28]) { const b = new THREE.Mesh(sphere(), btn); b.scale.set(0.07, 0.07, 0.04); b.position.set(0, y, 0.12); g.add(b); }
    for (const x of [-0.11, 0.11]) { const e = new THREE.Mesh(sphere(), eye); e.scale.set(0.045, 0.045, 0.025); e.position.set(x, 0.62, 0.12); g.add(e); }
    const ribbon = new THREE.Mesh(loopGeo(), mat(root, env, { color: o.color2, roughness: 0.5 }, THREE.MeshStandardMaterial));
    ribbon.scale.setScalar(1.3); ribbon.position.y = 0.95;
    g.add(cookie, icing, ribbon);
    root.add(g);
  },
  holly(root, env, o) {
    const g = new THREE.Group(); g.position.set(0, -0.15, 0.3);
    const lm = mat(root, env, { color: o.color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, side: THREE.DoubleSide });
    for (const [a, len] of [[-2.6, 0.95], [-0.4, 1.0], [0.95, 0.8], [2.1, 0.7]]) {
      const l = new THREE.Mesh(leafGeo(), lm);
      l.rotation.set(0.25, 0, a); l.scale.setScalar(len);
      g.add(l);
    }
    const bm = mat(root, env, { color: o.color2, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
    for (const [x, y] of [[0, 0], [0.16, -0.08], [0.03, -0.18]]) { const b = new THREE.Mesh(sphereHi(), bm); b.scale.setScalar(0.11); b.position.set(x, y, 0.12); g.add(b); }
    root.add(g);
  },
  bell(root, env, o) {
    const swing = new THREE.Group(); swing.position.z = 0.4;
    const metal = mat(root, env, { color: o.color, metalness: 1, roughness: 0.22, side: THREE.DoubleSide, env: 1.2 });
    const body = new THREE.Mesh(latheG('x-bell', [[0.62, -1.2], [0.64, -1.13], [0.52, -1.04], [0.44, -0.82], [0.4, -0.58], [0.32, -0.38], [0.17, -0.28], [0.001, -0.26]]), metal);
    const clapper = new THREE.Mesh(sphere(), metal); clapper.scale.setScalar(0.13); clapper.position.y = -1.13;
    const bow = makeBow(root, env, o.color2, 0.7); bow.scale.setScalar(0.5); bow.position.set(0, -0.28, 0.2);
    swing.add(body, clapper, bow, hook(root, env, o.color, 0));
    root.add(swing);
    root.userData.anim = (t, it) => { swing.rotation.z = Math.sin(t * 1.8 + (it.id | 0)) * 0.12; clapper.position.x = Math.sin(t * 1.8 + (it.id | 0) - 0.6) * 0.06; };
  },
  'crystal-flake'(root, env, o) {
    const ice = mat(root, env, { color: o.color, transmission: 0.7, roughness: 0.05, thickness: 0.3, metalness: 0.1, iridescence: 0.8, clearcoat: 1, env: 1.3 });
    const f = new THREE.Mesh(snowflakeGeo(), ice); f.scale.setScalar(0.85); f.position.y = -1.05;
    const thread = new THREE.Mesh(geo('x-thread', () => new THREE.CylinderGeometry(0.008, 0.008, 0.2, 4).translate(0, -0.1, 0)), mat(root, env, { color: '#e8e8f0', roughness: 0.6 }, THREE.MeshStandardMaterial));
    const g = new THREE.Group(); g.position.z = 0.35; g.add(f, thread);
    root.add(g);
    addGlints(g, 3, 5, 0.6, f.position, 0.5);
    root.userData.anim = (t, it) => { f.rotation.y = t * 0.6 + (it.id | 0); };
  },
};

// ---------- floor (unit space, scaled by item.size; rests on y = 0) ----------
const TILE = 0.55; // wrap pattern repeat (unit space)
function wrapTex(o) {
  return canvasTex(`x-wrap|${o.pattern}|${o.color}|${o.color3}`, 256, 256, (c, w) => {
    c.fillStyle = o.color; c.fillRect(0, 0, w, w);
    const c2 = o.color3 || mix(o.color, '#ffffff', 0.7);
    c.fillStyle = c2;
    if (o.pattern === 'stripes') for (let x = -w; x < w * 2; x += w / 4) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w * 0.09, 0); c.lineTo(x + w * 0.09 + w, w); c.lineTo(x + w, w); c.fill(); }
    else if (o.pattern === 'dots') { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { circle(c, (x + (y % 2) * 0.5) * w / 4 + w / 8, y * w / 4 + w / 8, w * 0.045); c.fill(); if (y % 2 && x === 3) { circle(c, w / 8 - w / 8, y * w / 4 + w / 8, w * 0.045); c.fill(); } } }
    else if (o.pattern === 'stars') for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { starPath(c, 5, w * 0.08, w * 0.035, -Math.PI / 2, (x + (y % 2) * 0.5) * w / 3 + w / 6, y * w / 3 + w / 6); c.fill(); }
  });
}
/** Box with UVs in unit-space metres / TILE so the pattern keeps its scale on every face. */
const boxGeo = (w, h, d) => geo(`x-box|${w}|${h}|${d}`, () => {
  const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / TILE, uv.getY(i) * dims[f][1] / TILE); }
  return g;
});
const shadows = (g) => { g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; };
function present(root, env, o, w, h, d) {
  const paper = mat(root, env, { map: wrapTex(o), roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.3, metalness: 0 });
  const rib = mat(root, env, { color: o.color2, roughness: 0.35, sheen: 1, sheenColor: whiten(o.color2, 0.5) });
  const box = new THREE.Mesh(boxGeo(w, h, d), paper);
  const rw = Math.min(w, d) * 0.14;
  const r1 = new THREE.Mesh(geo(`x-rib|${w}|${h}|${d}|1`, () => new THREE.BoxGeometry(w + 0.012, h + 0.012, rw).translate(0, h / 2, 0)), rib);
  const r2 = new THREE.Mesh(geo(`x-rib|${w}|${h}|${d}|2`, () => new THREE.BoxGeometry(rw, h + 0.012, d + 0.012).translate(0, h / 2, 0)), rib);
  const bow = makeBow(root, env, o.color2, 0.6);
  bow.scale.setScalar(Math.min(w, d) * 0.42); bow.rotation.x = -1.0; bow.position.y = h + 0.02;
  root.add(shadows(new THREE.Group().add(box, r1, r2, bow)));
}
const furMat = (root, env, color, k = 0.6) => mat(root, env, { color, roughness: 1, sheen: 1, sheenColor: whiten(color, 0.45), sheenRoughness: 0.5, normalMap: glitterNormal(), normalScale: new THREE.Vector2(k, k) });

const FLOOR3 = {
  'present-box': (root, env, o) => present(root, env, o, 1.5, 1.0, 1.2),
  'present-tall': (root, env, o) => present(root, env, o, 0.85, 1.6, 0.85),
  'present-flat': (root, env, o) => present(root, env, o, 1.7, 0.5, 1.3),
  'hat-box'(root, env, o) {
    const body = new THREE.Mesh(geo('x-hatbody', () => {
      const g = new THREE.CylinderGeometry(0.75, 0.75, 0.9, 48, 1).translate(0, 0.45, 0), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (TAU * 0.75) / TILE, uv.getY(i) * 0.9 / TILE);
      return g;
    }), mat(root, env, { map: wrapTex(o), roughness: 0.6, metalness: 0 }));
    const lid = new THREE.Mesh(geo('x-hatlid', () => new THREE.CylinderGeometry(0.79, 0.79, 0.2, 48).translate(0, 0.98, 0)), mat(root, env, { color: o.lid, roughness: 0.5, clearcoat: 0.3 }));
    const band = new THREE.Mesh(geo('x-hatband', () => new THREE.CylinderGeometry(0.8, 0.8, 0.09, 48, 1, true).translate(0, 0.98, 0)), mat(root, env, { color: o.color2, roughness: 0.35, sheen: 1, sheenColor: whiten(o.color2, 0.5), side: THREE.DoubleSide }));
    const bow = makeBow(root, env, o.color2, 0.6); bow.scale.setScalar(0.45); bow.rotation.x = -1.0; bow.position.y = 1.1;
    root.add(shadows(new THREE.Group().add(body, lid, band, bow)));
  },
  teddy(root, env, o) {
    const fur = furMat(root, env, o.color), light = furMat(root, env, whiten(o.color, 0.45)), dark = mat(root, env, { color: '#1c120c', roughness: 0.25, clearcoat: 1 });
    const scarf = mat(root, env, { color: o.color2, roughness: 0.9, sheen: 1, sheenColor: whiten(o.color2, 0.4) });
    const g = new THREE.Group();
    const S = (m, sx, sy, sz, x, y, z) => { const s = new THREE.Mesh(sphereHi(), m); s.scale.set(sx, sy, sz); s.position.set(x, y, z); g.add(s); return s; };
    const C = (m, r, l, x, y, z, rx, rz) => { const c = new THREE.Mesh(geo('x-cap', () => new THREE.CapsuleGeometry(1, 1, 6, 12)), m); c.scale.set(r, l, r); c.position.set(x, y, z); c.rotation.set(rx, 0, rz); g.add(c); };
    S(fur, 0.5, 0.56, 0.45, 0, 0.6, 0); // body
    S(light, 0.32, 0.36, 0.1, 0, 0.55, 0.38); // tummy
    S(fur, 0.38, 0.36, 0.35, 0, 1.3, 0.02); // head
    for (const sd of [-1, 1]) {
      S(fur, 0.13, 0.13, 0.08, sd * 0.28, 1.6, 0); S(light, 0.08, 0.08, 0.04, sd * 0.28, 1.6, 0.06); // ears
      S(dark, 0.045, 0.05, 0.03, sd * 0.13, 1.4, 0.32); // eyes
      C(fur, 0.12, 0.2, sd * 0.48, 0.72, 0.12, 0.3, sd * 0.6); // arms
      C(fur, 0.14, 0.22, sd * 0.25, 0.17, 0.32, Math.PI / 2, 0); // legs
      S(light, 0.11, 0.11, 0.04, sd * 0.25, 0.17, 0.66); // foot pads
    }
    S(light, 0.17, 0.13, 0.13, 0, 1.22, 0.31); // muzzle
    S(dark, 0.06, 0.045, 0.04, 0, 1.28, 0.44); // nose
    const sc = new THREE.Mesh(geo('x-scarf', () => new THREE.TorusGeometry(0.3, 0.075, 10, 32).rotateX(Math.PI / 2)), scarf); sc.position.y = 1.02; g.add(sc);
    const tail = new THREE.Mesh(geo('x-scarftail', () => new THREE.BoxGeometry(0.13, 0.36, 0.05)), scarf); tail.position.set(0.18, 0.86, 0.3); tail.rotation.z = 0.25; g.add(tail);
    root.add(shadows(g));
  },
  'tree-skirt'(root, env, o) {
    const scallop = o.pattern === 'knit' || o.pattern === 'gold';
    const disc = geo(`x-skirt|${scallop}`, () => {
      const g = new THREE.RingGeometry(0.14, 1, 180, 10).rotateX(-Math.PI / 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x);
        const k = scallop ? 1 + 0.035 * Math.abs(Math.sin(a * 9)) * r : 1;
        p.setXYZ(i, x * k, 0.006 + 0.022 * r * (0.5 + 0.5 * Math.sin(a * 18)) * Math.min(1, r * 1.6), z * k);
      }
      g.computeVertexNormals();
      return g;
    });
    const P = {
      velvet: { roughness: 0.8, sheen: 0.7, sheenColor: whiten(o.color, 0.2), sheenRoughness: 0.35 },
      knit: { roughness: 1, normalMap: glitterNormal(), normalScale: new THREE.Vector2(0.4, 0.4) },
      plaid: { roughness: 0.95 },
      gold: { color: mix(o.color, '#d4a84a', 0.65), metalness: 0.75, roughness: 0.3, clearcoat: 0.6, env: 1.1 },
    }[o.pattern] || {};
    if (o.pattern === 'knit' || o.pattern === 'plaid') P.map = skirtTex(o);
    else if (!P.color) P.color = o.color;
    const m = new THREE.Mesh(disc, mat(root, env, { side: THREE.DoubleSide, metalness: 0, env: 0.25, ...P }));
    m.receiveShadow = true;
    root.add(m);
    // trim around the edge
    const trimR = 1 + (scallop ? 0.02 : 0);
    if (o.pattern === 'velvet') {
      const fur = new THREE.Mesh(geo('x-furtrim', () => new THREE.TorusGeometry(1, 0.055, 10, 120).rotateX(Math.PI / 2).scale(1, 0.7, 1).translate(0, 0.04, 0)), furMat(root, env, o.color2, 1.4));
      root.add(fur);
    } else {
      const cord = new THREE.Mesh(geo(`x-cord|${trimR}`, () => new THREE.TorusGeometry(trimR, 0.014, 6, 160).rotateX(Math.PI / 2).translate(0, 0.022, 0)),
        mat(root, env, o.pattern === 'gold' ? { color: o.color2, metalness: 1, roughness: 0.3 } : { color: o.color2, roughness: 0.7 }, THREE.MeshStandardMaterial));
      root.add(cord);
    }
    if (o.pattern === 'gold') addGlints(root, 14, 9, 0.75, new THREE.Vector3(0, -0.72, 0), 0.06, (q) => q.y > 0.6);
  },
};
function skirtTex(o) {
  return canvasTex(`x-skirt|${o.pattern}|${o.color}|${o.color2}`, 1024, 1024, (c, S) => {
    const h = S / 2;
    c.fillStyle = o.color; c.fillRect(0, 0, S, S);
    if (o.pattern === 'plaid') {
      c.save(); c.translate(h, h); c.rotate(Math.PI / 4);
      const u = S / 18;
      c.fillStyle = rgba(o.color2, 0.5);
      for (let i = -14; i <= 14; i += 2) { c.fillRect(i * u - u * 0.35, -S, u * 0.7, S * 2); c.fillRect(-S, i * u - u * 0.35, S * 2, u * 0.7); }
      c.fillStyle = 'rgba(255,230,150,0.55)';
      for (let i = -13; i <= 13; i += 2) { c.fillRect(i * u - 2, -S, 4, S * 2); c.fillRect(-S, i * u - 2, S * 2, 4); }
      c.restore();
    } else { // knit: V stitches in concentric rows + Fair-Isle accent bands
      c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round';
      for (let b = 0; b < 22; b++) {
        const k = 0.12 + (b / 21) * 0.88, n = Math.round(40 + 200 * k), tone = b === 7 || b === 15 ? o.color2 : shade(o.color, b % 2 ? 0.18 : -0.18);
        c.strokeStyle = tone; c.beginPath();
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU, x = h + Math.cos(a) * h * k, y = h + Math.sin(a) * h * k, ca = Math.cos(a), sa = Math.sin(a);
          // V pointing outward, drawn in the local (radial, tangential) frame
          const r0 = -7, r1 = 7, t0 = 6;
          c.moveTo(x + ca * r0 - sa * t0, y + sa * r0 + ca * t0); c.lineTo(x + ca * r1, y + sa * r1); c.lineTo(x + ca * r0 + sa * t0, y + sa * r0 - ca * t0);
        }
        c.stroke();
      }
      c.fillStyle = o.color2;
      const k = 0.12 + (11 / 21) * 0.88;
      for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; c.save(); c.translate(h + Math.cos(a) * h * k, h + Math.sin(a) * h * k); c.rotate(a + Math.PI / 4); c.fillRect(-10, -10, 20, 20); c.restore(); }
    }
  });
}

function build3d(id, it, env) {
  const root = new THREE.Group();
  if (it.kind === 'strand') { STRAND3[id](root, env, it); return root; }
  (POINT3[id] || FLOOR3[id])(root, env, it.opts);
  root.scale.setScalar(it.size);
  return root;
}
const _c = new THREE.Color();
function update3d(obj, it, env) {
  tick(obj, env);
  obj.userData.anim?.(env.t || 0, it);
  const ts = obj.userData.tinsel;
  if (ts) { // shimmer: a travelling wave brightens a fraction of the blades
    const t = (env.t || 0) * 2.2, { im, base, ph } = ts;
    for (let i = 0; i < base.length; i++) { const k = Math.max(0, Math.sin(t + ph[i])); im.setColorAt(i, _c.setScalar(base[i] * (1 + 1.6 * k ** 12))); }
    im.instanceColor.needsUpdate = true;
  }
}
