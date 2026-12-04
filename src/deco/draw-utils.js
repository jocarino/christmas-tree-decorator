// Shared drawing helpers for baubles / toppers / extras.
export const TAU = Math.PI * 2;
/** Colour option for a catalogue entry. */
export const col = (key = 'color', label = 'Colour') => ({ key, label, type: 'color' });

const rgbCache = new Map();
export function rgb(hex) {
  let c = rgbCache.get(hex);
  if (!c) {
    let h = String(hex || '#888').replace('#', '');
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    const n = parseInt(h, 16) || 0;
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, c);
  }
  return c;
}
/** amt in -1..1: negative darkens toward black, positive lightens toward white. */
export function shade(hex, amt, a = 1) {
  const [r, g, b] = rgb(hex);
  const f = (v) => Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt);
  return `rgba(${f(r)},${f(g)},${f(b)},${a})`;
}
export const rgba = (hex, a) => shade(hex, 0, a);
export const mix = (h1, h2, k) => {
  const a = rgb(h1), b = rgb(h2);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join('');
};

/** Deterministic PRNG (mulberry32). */
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth twinkle 0..1 that is mostly 0 with soft peaks. */
export const twinkle = (t, phase, speed = 1.6, sharp = 10) => Math.pow(Math.max(0, Math.sin(t * speed + phase)), sharp);

export function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
export function ellipse(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU); }

export function starPath(ctx, n, ro, ri, rot = -Math.PI / 2, cx = 0, cy = 0) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, r = i % 2 ? ri : ro;
    ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
}

/** Faceted 3D star: each arm split into a lit and a shaded half. */
export function facetStar(ctx, n, ro, ri, col, rot = -Math.PI / 2) {
  for (let i = 0; i < n; i++) {
    const a = rot + (i * TAU) / n, al = a - Math.PI / n, ar = a + Math.PI / n;
    const tip = [Math.cos(a) * ro, Math.sin(a) * ro];
    for (const [side, aa] of [[0, al], [1, ar]]) {
      const lit = Math.cos(a - (side ? 0.4 : -0.4) + Math.PI * 0.75); // light from top-left
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(...tip); ctx.lineTo(Math.cos(aa) * ri, Math.sin(aa) * ri); ctx.closePath();
      ctx.fillStyle = shade(col, side ? -0.35 + lit * 0.25 : 0.12 + lit * 0.3);
      ctx.fill();
    }
  }
  starPath(ctx, n, ro, ri, rot);
  ctx.strokeStyle = shade(col, -0.5, 0.6); ctx.lineWidth = Math.max(0.6, ro * 0.03); ctx.lineJoin = 'round'; ctx.stroke();
}

/** Soft drop shadow ellipse. */
export function softShadow(ctx, x, y, rx, ry, a = 0.25) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y);
  ctx.fillStyle = g; circle(ctx, x, y, rx); ctx.fill(); ctx.restore();
}

/** Sphere shading overlay (call inside a clip of radius r): darkens lower-right, adds rim + specular. */
export function sphereShade(ctx, r, { spec = 1, matte = false, rim = 0.5, dark = 0.55 } = {}) {
  let g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
  g.addColorStop(0, 'rgba(255,255,255,0.12)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(20,5,0,${dark})`);
  ctx.fillStyle = g; ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 3.2);
  if (rim) { // warm bounce light, lower right
    g = ctx.createRadialGradient(r * 0.55, r * 0.6, r * 0.55, r * 0.3, r * 0.35, r * 1.1);
    g.addColorStop(0, 'rgba(255,220,170,0)'); g.addColorStop(0.75, 'rgba(255,220,170,0)');
    g.addColorStop(0.92, `rgba(255,225,180,${0.35 * rim})`); g.addColorStop(1, 'rgba(255,225,180,0)');
    ctx.fillStyle = g; ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 3.2);
  }
  if (spec) {
    if (matte) {
      g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, 0, -r * 0.35, -r * 0.4, r * 0.75);
      g.addColorStop(0, `rgba(255,255,255,${0.28 * spec})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; circle(ctx, -r * 0.35, -r * 0.4, r * 0.75); ctx.fill();
    } else {
      g = ctx.createRadialGradient(-r * 0.38, -r * 0.42, 0, -r * 0.38, -r * 0.42, r * 0.42);
      g.addColorStop(0, `rgba(255,255,255,${0.95 * spec})`); g.addColorStop(0.25, `rgba(255,255,255,${0.55 * spec})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ellipse(ctx, -r * 0.38, -r * 0.42, r * 0.42, r * 0.32, -0.6); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${0.9 * spec})`; ellipse(ctx, -r * 0.42, -r * 0.47, r * 0.12, r * 0.07, -0.6); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${0.35 * spec})`; ellipse(ctx, r * 0.3, r * 0.55, r * 0.16, r * 0.06, -0.7); ctx.fill();
    }
  }
}

/** Metal cap + wire hanger loop sitting on top of a bauble whose top is at y = top. */
export function capAndLoop(ctx, r, top, metal = '#d9b25a') {
  const w = r * 0.42, h = r * 0.3, y = top - h * 0.7;
  ctx.lineWidth = Math.max(0.8, r * 0.07); ctx.strokeStyle = shade(metal, -0.25);
  ctx.beginPath(); ctx.ellipse(0, y - r * 0.12, r * 0.15, r * 0.2, 0, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, shade(metal, -0.45)); g.addColorStop(0.3, shade(metal, 0.55)); g.addColorStop(0.55, metal); g.addColorStop(1, shade(metal, -0.5));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(-w / 2, y, w, h, Math.min(2, w * 0.15)); ctx.fill();
  ctx.fillStyle = shade(metal, -0.55, 0.6);
  for (let i = 1; i < 4; i++) ctx.fillRect(-w / 2 + (w * i) / 4 - 0.3, y + h * 0.15, Math.max(0.5, r * 0.025), h * 0.75);
  ctx.fillStyle = shade(metal, -0.6, 0.7); ctx.fillRect(-w / 2, y + h - Math.max(0.6, h * 0.15), w, Math.max(0.6, h * 0.15));
}

/** Gradient sphere sprite cache (for beads etc.). */
const sprites = new Map();
export function sprite(key, size, draw) {
  let c = sprites.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = Math.ceil(size * 2);
    const x = c.getContext('2d');
    x.translate(size, size);
    draw(x, size);
    sprites.set(key, c);
  }
  return c;
}

export function resample(path, spacing) {
  const out = [];
  if (path.length < 2) return out;
  const total = path[path.length - 1].s;
  let j = 1;
  for (let d = 0; d <= total; d += spacing) {
    while (j < path.length - 1 && path[j].s < d) j++;
    const a = path[j - 1], b = path[j], k = b.s === a.s ? 0 : (d - a.s) / (b.s - a.s);
    out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, s: d });
  }
  return out;
}

/** A sagging swag path for strand thumbnails. */
export function swagPath(size) {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const k = i / 40, x = (k - 0.5) * size * 0.95;
    pts.push({ x, y: -size * 0.18 + Math.sin(k * Math.PI) * size * 0.3 + Math.sin(k * Math.PI * 3) * size * 0.04, z: 1 });
  }
  let s = 0;
  pts.forEach((p, i) => { if (i) s += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y); p.s = s; });
  return pts;
}

/** Build a point-type icon by calling draw() with a fake item scaled to fit. ext = half-extent of drawing in item radii, dy = vertical centre offset in radii. */
export function pointIcon(ext = 1.2, dy = 0, R = 30) {
  return function (ctx, size, t = 0) {
    const k = size / 2 / (ext * R);
    ctx.save();
    ctx.scale(k, k);
    ctx.translate(0, -dy * R);
    this.draw(ctx, { id: 7, size: R, rot: 0, scale: 1, opts: { ...this.opts } }, { t, dark: 0, pass: 'front', icon: true });
    ctx.restore();
  };
}

/** Strand icon: draw the strand along a swag. */
export function strandIcon(scale = 1) {
  return function (ctx, size, t = 0) {
    ctx.save();
    ctx.scale(scale, scale);
    const path = swagPath(size / scale);
    this.draw(ctx, { id: 7, opts: { ...this.opts } }, { t, dark: 0, pass: 'front', icon: true, strandPath: () => path, resample });
    ctx.restore();
  };
}

/** Iterate resampled strand points visible in this pass. cb(p, i, dim, tangentAngle). dim = 0 front, 1 back. */
export function forStrand(item, env, spacing, cb) {
  if (env.pass === 'glow') return;
  const pts = (env.resample || resample)(env.strandPath(item), spacing);
  const back = env.pass === 'back';
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if ((p.z < 0) !== back) continue;
    const a = pts[Math.min(i + 1, pts.length - 1)], b = pts[Math.max(i - 1, 0)];
    cb(p, i, back ? 1 : 0, Math.atan2(a.y - b.y, a.x - b.x), pts);
  }
}
