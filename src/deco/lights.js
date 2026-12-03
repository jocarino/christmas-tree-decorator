// Light strands: 20 bulb types × animated patterns. Every pattern is a pure function of
// (bulb index, count, distance along strand, time, per-bulb hash) — no per-frame randomness.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const frac = (v) => v - Math.floor(v);

/** Deterministic hash of up to three ints -> 0..1. */
function hash(a, b, c = 0) {
  let x = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1103515245);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// ---------- colour helpers ----------
const hexCache = new Map();
function rgbOf(hex) {
  let c = hexCache.get(hex);
  if (!c) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    const v = m ? parseInt(m[1], 16) : 0xffd27a;
    c = [v >> 16, (v >> 8) & 255, v & 255];
    hexCache.set(hex, c);
  }
  return c;
}
const WHITE = [255, 255, 255], SHADOW = [28, 20, 24];
const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
function hsl(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => { const k = (n + h * 12) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)];
}
const hslCache = new WeakMap();
function toHsl(c) {
  let o = hslCache.get(c);
  if (o) return o;
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = frac(h / 6);
  }
  o = [h, s, l];
  hslCache.set(c, o);
  return o;
}
/** Bulb body colour: dark when off, toward white when on, white-hot on flashes (k > 1). */
function glass(b, whiten = 0.7) {
  const L = Math.min(1, b.k);
  const c = L < 0.5 ? mix(b.rgb, SHADOW, 0.65 * (1 - L * 2)) : mix(b.rgb, WHITE, Math.min(0.9, (L - 0.5) * whiten + Math.max(0, b.k - 1) * 0.6));
  return css(c);
}

// ---------- glow sprites: one shared atlas canvas so thousands of blits batch on the GPU ----------
const CELL = 64, ATLAS = 1024, PER_ROW = ATLAS / CELL;
let atlas = null, actx = null;
const sprites = new Map(); // key -> cell index
function sprite(kind, rgb) {
  const q = [rgb[0] & 0xf0 | 8, rgb[1] & 0xf0 | 8, rgb[2] & 0xf0 | 8];
  const key = kind + q.join(',');
  let cell = sprites.get(key);
  if (cell !== undefined) return cell;
  if (!atlas) { atlas = document.createElement('canvas'); atlas.width = atlas.height = ATLAS; actx = atlas.getContext('2d'); }
  if (sprites.size >= PER_ROW * PER_ROW) { sprites.clear(); actx.clearRect(0, 0, ATLAS, ATLAS); } // shortcut: wipe when full; only hue-cycling patterns get near 256 colours
  cell = sprites.size;
  const x = (cell % PER_ROW) * CELL + CELL / 2, y = Math.floor(cell / PER_ROW) * CELL + CELL / 2;
  const g = actx.createRadialGradient(x, y, 0, x, y, CELL / 2 - 1);
  if (kind === 'glow') { // hot core + halo in one sprite: one blit per bulb
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.07, css(mix(q, WHITE, 0.6), 0.95));
    g.addColorStop(0.17, css(q, 0.5));
    g.addColorStop(0.32, css(q, 0.22));
    g.addColorStop(0.55, css(q, 0.08));
    g.addColorStop(0.8, css(q, 0.02));
    g.addColorStop(1, css(q, 0));
  } else {
    g.addColorStop(0, css(mix(q, WHITE, 0.25), 0.6));
    g.addColorStop(0.2, css(q, 0.42));
    g.addColorStop(0.5, css(q, 0.14));
    g.addColorStop(0.78, css(q, 0.04));
    g.addColorStop(1, css(q, 0));
  }
  actx.fillStyle = g;
  actx.fillRect(x - CELL / 2, y - CELL / 2, CELL, CELL);
  sprites.set(key, cell);
  return cell;
}
function blit(ctx, cell, x, y, R) {
  ctx.drawImage(atlas, (cell % PER_ROW) * CELL, Math.floor(cell / PER_ROW) * CELL, CELL, CELL, x - R, y - R, R * 2, R * 2);
}

// Static bulb bodies are pre-rendered (per style / colour / brightness step) into a second atlas:
// one drawImage per bulb instead of several tiny path fills. Cell = 64px at 2px per scene unit, socket at (32, 12).
const BCELL = 64, BATLAS = 2048, BROW = BATLAS / BCELL, BS = 2, BOX = 32, BOY = 12;
let batlas = null, bctx = null;
const bodies = new Map();
function bodyCell(style, st, r, b, night = false) { // night: the body with an additive copy baked on top (looks lit)
  const q = [b.rgb[0] & 0xe0 | 16, b.rgb[1] & 0xe0 | 16, b.rgb[2] & 0xe0 | 16], kq = Math.round(clamp(b.k, 0, 1.6) * 5) / 5;
  const key = style + r + q.join(',') + ':' + kq + (night ? 'n' : '');
  let cell = bodies.get(key);
  if (cell !== undefined) return cell;
  if (!batlas) { batlas = document.createElement('canvas'); batlas.width = batlas.height = BATLAS; bctx = batlas.getContext('2d'); }
  if (bodies.size >= BROW * BROW) { bodies.clear(); bctx.clearRect(0, 0, BATLAS, BATLAS); } // shortcut: wipe when full; only several rainbow strings get near 1024
  cell = bodies.size;
  const x = (cell % BROW) * BCELL, y = Math.floor(cell / BROW) * BCELL;
  bctx.save();
  bctx.beginPath(); bctx.rect(x, y, BCELL, BCELL); bctx.clip();
  bctx.setTransform(BS, 0, 0, BS, x + BOX, y + BOY);
  st.body(bctx, r, { rgb: q, k: kq, h: 0 }, 0);
  if (night) { bctx.globalCompositeOperation = 'lighter'; bctx.globalAlpha = Math.min(1, 0.5 * kq); st.body(bctx, r, { rgb: q, k: kq, h: 0 }, 0); }
  bctx.restore();
  bodies.set(key, cell);
  return cell;
}

// ---------- patterns ----------
export const PATTERNS = [
  { id: 'steady', name: 'Steady' },
  { id: 'twinkle', name: 'Twinkle' },
  { id: 'chase', name: 'Chase' },
  { id: 'breathe', name: 'Fade / breathe' },
  { id: 'alternate', name: 'Alternate' },
  { id: 'rainbow', name: 'Rainbow wave' },
  { id: 'strobe', name: 'Strobe' },
  { id: 'sparkle', name: 'Sparkle' },
  { id: 'glow', name: 'Slow colour cycle' },
  { id: 'wave', name: 'Waves' },
  { id: 'fill', name: 'Sequential fill' },
  { id: 'fireworks', name: 'Fireworks' },
  { id: 'flicker', name: 'Candle flicker' },
];

// (i, n, s, T, h, seed) -> brightness (1 = fully on; > 1 = white-hot flash)
const PAT = {
  steady: () => 1,
  twinkle: (i, n, s, T, h) => { const w = 0.5 + 0.5 * Math.sin(T * (1.2 + h * 1.8) + h * 40); return 0.2 + 0.8 * w * w; },
  chase: (i, n, s, T) => { const p = (((i - T * 6) % 4) + 4) % 4, d = Math.min(p, 4 - p); return 0.1 + 0.95 * Math.max(0, 1 - d) ** 2; },
  breathe: (i, n, s, T) => 0.1 + 0.9 * (0.5 - 0.5 * Math.cos(T * 1.7)),
  alternate: (i, n, s, T) => { const a = 0.5 + 0.5 * Math.tanh(5 * Math.sin(Math.PI * T * 1.1)); return 0.08 + 0.92 * (i % 2 ? a : 1 - a); },
  rainbow: () => 1,
  strobe: (i, n, s, T) => (T % 2.4 < 1.2 ? ((T * 14) | 0) % 2 ? 0.04 : 1.5 : 0.18),
  sparkle: (i, n, s, T, h, seed) => {
    const x = T * 4 + h * 7, r = hash(seed, i, Math.floor(x));
    return r > 0.88 ? 0.45 + 0.8 * (1 - frac(x)) ** 2 : 0.45; // gentle glint: big white-hot flashes read as broken shards
  },
  glow: (i, n, s, T) => 0.85 + 0.15 * Math.sin(T * 0.9),
  wave: (i, n, s, T) => 0.12 + 0.88 * (0.5 + 0.5 * Math.sin(s * 0.022 - T * 3)) ** 1.6,
  fill: (i, n, s, T) => {
    const f = (T * 0.32) % 1.35, x = i / Math.max(1, n);
    if (f > 1) return 1.05 - (f - 1) / 0.35;
    return x < f ? (f - x < 0.04 ? 1.4 : 1) : 0.06;
  },
  fireworks: (i, n, s, T, h, seed) => {
    let k = 0.06;
    for (const off of [0, 0.7]) {
      const x = (T + off) / 1.4, b = Math.floor(x), age = frac(x), c = hash(seed, b, 99) * n;
      const r = age * Math.max(6, n * 0.16), d = Math.abs(i - c) - r;
      k += Math.exp(-(d * d) / (1.5 + age * 5)) * (1 - age) ** 1.5 * (1 + 0.6 * hash(seed, i, b));
    }
    return k * 1.3;
  },
  flicker: (i, n, s, T, h) => 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(T * 11 + h * 30)) * (0.5 + 0.5 * Math.sin(T * 7.3 + h * 13 + Math.sin(T * 3.1 + h))),
};

function shade(b, pattern, n, T, seed, base, bright) {
  b.k = (PAT[pattern] || PAT.steady)(b.i, n, b.s, T, b.h, seed) * bright;
  if (pattern === 'rainbow') b.rgb = hsl(frac(b.s / 650 - T * 0.25), 1, 0.56);
  else if (pattern === 'glow') { const [h, s, l] = toHsl(base); b.rgb = hsl(frac(h + T * 0.06), Math.max(s, 0.8), clamp(l, 0.5, 0.64)); }
  else if (pattern === 'fireworks' && b.k > 1) b.rgb = mix(base, WHITE, Math.min(0.6, b.k - 1));
  else b.rgb = base;
}

// ---------- bulb bodies (local coords: socket at 0,0, bulb hangs along +y) ----------
const SOCKET = '#1d4322';
function socket(c, r, w = 0.84, h = 0.95, col = SOCKET) {
  c.fillStyle = col;
  c.fillRect(-r * w / 2, -r * 0.45, r * w, r * h);
}
function teardrop(c, r) {
  c.beginPath();
  c.moveTo(-r * 0.38, r * 0.4);
  c.bezierCurveTo(-r * 1.05, r * 1.0, -r * 0.7, r * 2.2, 0, r * 2.85);
  c.bezierCurveTo(r * 0.7, r * 2.2, r * 1.05, r * 1.0, r * 0.38, r * 0.4);
  c.closePath();
}
const HI = 'rgba(255,255,255,0.6)';

const STYLES = {
  mini: { gd: 1.5, halo: 3.6, nh: 0.65, rot: true, body(c, r, b) {
    socket(c, r);
    c.fillStyle = glass(b); c.beginPath(); c.ellipse(0, r * 1.5, r * 0.62, r * 1.08, 0, 0, TAU); c.fill();
    c.fillStyle = HI; c.beginPath(); c.ellipse(-r * 0.22, r * 1.25, r * 0.14, r * 0.4, 0, 0, TAU); c.fill();
  } },
  c9: { gd: 1.5, halo: 3, nh: 1.7, rot: true, body(c, r, b) { // big transparent faceted glass cone
    socket(c, r, 0.84, 1.0);
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = r * 0.1; c.beginPath();
    for (const y of [-0.2, 0.1]) { c.moveTo(-r * 0.42, r * y); c.lineTo(r * 0.42, r * y); }
    c.stroke();
    teardrop(c, r); c.fillStyle = css(mix(b.rgb, WHITE, 0.15), 0.35); c.fill(); // see-through glass
    c.fillStyle = glass(b); c.globalAlpha = 0.6; c.fill(); c.globalAlpha = 1;
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = r * 0.07; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = r * 0.06; c.beginPath(); // facets
    for (const x of [-0.5, -0.17, 0.17, 0.5]) { c.moveTo(x * r * 0.75, r * 0.45); c.quadraticCurveTo(x * r * 1.5, r * 1.6, 0, r * 2.8); }
    c.stroke();
    c.fillStyle = css(mix(b.rgb, WHITE, 0.4 + 0.5 * Math.min(1, b.k)), 0.9); // filament glowing inside
    c.beginPath(); c.ellipse(0, r * 1.0, r * 0.13, r * 0.38, 0, 0, TAU); c.fill();
    c.fillStyle = HI; c.beginPath(); c.ellipse(-r * 0.42, r * 1.3, r * 0.12, r * 0.6, -0.3, 0, TAU); c.fill();
  } },
  c7: { gd: 1.25, halo: 3.2, nh: 1.1, rot: true, body(c, r, b) { // small opaque painted ceramic "strawberry", matte
    socket(c, r, 0.95, 0.85, '#2a2a2a');
    c.beginPath(); c.moveTo(-r * 0.5, r * 0.35);
    c.bezierCurveTo(-r * 1.15, r * 0.65, -r * 0.8, r * 1.9, 0, r * 2.3);
    c.bezierCurveTo(r * 0.8, r * 1.9, r * 1.15, r * 0.65, r * 0.5, r * 0.35); c.closePath();
    c.fillStyle = glass(b, 0.4); c.fill();
    const g = c.createLinearGradient(-r, 0, r, 0); // soft matte shading, no specular (cached in the body atlas)
    g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
    c.fillStyle = g; c.fill();
    c.fillStyle = 'rgba(0,0,0,0.28)'; // painted dimples
    for (const [x, y] of [[-0.45, 0.8], [0, 0.75], [0.45, 0.8], [-0.25, 1.25], [0.25, 1.25], [-0.5, 1.4], [0.5, 1.4], [0, 1.7], [-0.2, 2.0], [0.2, 2.0]]) { c.beginPath(); c.arc(x * r, y * r, r * 0.08, 0, TAU); c.fill(); }
  } },
  dot: { gd: 0, halo: 5, glowOnly: true, rot: false, body(c, r, b) {
    c.fillStyle = glass(b); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    if (b.k > 0.5) { c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(0, 0, r * 0.45, 0, TAU); c.fill(); }
  } },
  globe: { gd: 1.2, halo: 3.2, nh: 1.7, rot: true, body(c, r, b) {
    socket(c, r, 0.6, 0.7);
    c.fillStyle = glass(b); c.beginPath(); c.arc(0, r * 1.2, r, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = r * 0.12; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.arc(-r * 0.35, r * 0.85, r * 0.24, 0, TAU); c.fill();
  } },
  star: { gd: 1.15, halo: 3.2, nh: 0.8, bloom: 1.7, rot: true, body(c, r, b) {
    socket(c, r, 0.5, 0.6);
    c.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU, rr = k % 2 ? r * 0.48 : r * 1.15;
      c.lineTo(Math.sin(a) * rr, r * 1.15 - Math.cos(a) * rr);
    }
    c.closePath(); c.fillStyle = glass(b); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = r * 0.1; c.stroke();
  } },
  snowflake: { gd: 1.15, halo: 2.8, nh: 0.8, bloom: 1.5, rot: true, body(c, r, b) {
    const y0 = r * 1.15;
    c.strokeStyle = glass(b); c.lineWidth = r * 0.24; c.lineCap = 'round'; c.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU, sx = Math.sin(a), cy = Math.cos(a);
      c.moveTo(0, y0); c.lineTo(sx * r * 1.15, y0 - cy * r * 1.15);
      const mx = sx * r * 0.6, my = y0 - cy * r * 0.6;
      for (const d of [-0.7, 0.7]) c.moveTo(mx, my), c.lineTo(mx + Math.sin(a + d) * r * 0.42, my - Math.cos(a + d) * r * 0.42);
    }
    c.stroke();
    c.fillStyle = b.k > 0.5 ? '#fff' : glass(b); c.beginPath(); c.arc(0, y0, r * 0.28, 0, TAU); c.fill();
  } },
  candle: { live: true, gd: -2.55, halo: 3.6, nh: 1.1, rot: false, body(c, r, b, t) {
    c.fillStyle = '#2b5a2b'; c.fillRect(-r * 0.55, -r * 0.15, r * 1.1, r * 0.45);
    c.fillStyle = '#f4ecd2'; c.fillRect(-r * 0.32, -r * 1.95, r * 0.64, r * 1.85);
    c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(r * 0.12, -r * 1.95, r * 0.2, r * 1.85);
    const fs = 0.85 + 0.15 * Math.sin(t * 14 + b.h * 30), fy = -r * 2.55, fh = r * 0.95 * fs, fw = r * 0.4;
    c.beginPath(); c.moveTo(0, fy - fh); c.quadraticCurveTo(fw * 1.7, fy + fh * 0.25, 0, fy + fh * 0.5); c.quadraticCurveTo(-fw * 1.7, fy + fh * 0.25, 0, fy - fh);
    c.fillStyle = glass(b); c.fill();
    c.fillStyle = 'rgba(255,255,240,0.9)'; c.beginPath(); c.ellipse(0, fy + fh * 0.15, fw * 0.4, fh * 0.35, 0, 0, TAU); c.fill();
  } },
  bubble: { live: true, gd: -2.2, halo: 3, nh: 0.8, rot: false, body(c, r, b, t) {
    const base = mix(b.rgb, SHADOW, 0.35);
    c.fillStyle = css(base); c.beginPath(); c.moveTo(-r * 0.75, r * 0.6); c.lineTo(-r * 0.45, -r * 0.5); c.lineTo(r * 0.45, -r * 0.5); c.lineTo(r * 0.75, r * 0.6); c.closePath(); c.fill();
    c.fillStyle = css(mix(b.rgb, WHITE, 0.15 + 0.35 * Math.min(1, b.k)), 0.9); c.fillRect(-r * 0.3, -r * 4.1, r * 0.6, r * 3.65);
    c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(-r * 0.22, -r * 4.0, r * 0.12, r * 3.4);
    c.fillStyle = 'rgba(255,255,255,0.85)';
    for (let j = 0; j < 4; j++) {
      const p = frac(t * 0.9 + b.h + j / 4);
      c.beginPath(); c.arc(Math.sin(p * 20 + j) * r * 0.08, -r * 0.6 - p * r * 3.3, r * (0.08 + 0.06 * p), 0, TAU); c.fill();
    }
    c.fillStyle = css(base); c.beginPath(); c.arc(0, -r * 4.1, r * 0.3, Math.PI, 0); c.fill();
  } },
  edison: { gd: 1.55, halo: 3, nh: 1.5, rot: true, body(c, r, b) {
    socket(c, r, 0.7, 0.95, '#a8834a');
    c.strokeStyle = 'rgba(60,40,10,0.6)'; c.lineWidth = r * 0.07; c.beginPath();
    for (const y of [-0.25, -0.05, 0.15, 0.35]) { c.moveTo(-r * 0.35, r * y); c.lineTo(r * 0.35, r * y); }
    c.stroke();
    c.beginPath(); c.arc(0, r * 1.55, r, 0, TAU);
    c.fillStyle = css(mix(b.rgb, [70, 40, 10], 0.45), 0.3 + 0.25 * Math.min(1, b.k)); c.fill();
    c.strokeStyle = 'rgba(255,240,210,0.45)'; c.lineWidth = r * 0.08; c.stroke();
    c.strokeStyle = glass(b, 0.9); c.lineWidth = r * 0.13; c.lineJoin = 'round'; c.beginPath();
    c.moveTo(-r * 0.2, r * 0.55); c.lineTo(-r * 0.32, r * 1.55); c.lineTo(-r * 0.16, r * 1.85); c.lineTo(0, r * 1.45);
    c.lineTo(r * 0.16, r * 1.85); c.lineTo(r * 0.32, r * 1.55); c.lineTo(r * 0.2, r * 0.55); c.stroke();
  } },
  macaron: { gd: 1.05, halo: 3, nh: 1, rot: true, body(c, r, b) {
    socket(c, r, 0.4, 0.5);
    const y = r * 1.05, col = glass(b, 0.5);
    c.fillStyle = col; c.beginPath(); c.ellipse(0, y + r * 0.3, r, r * 0.42, 0, 0, TAU); c.fill();
    c.fillStyle = '#fff6e6'; c.fillRect(-r * 0.92, y - r * 0.12, r * 1.84, r * 0.26);
    c.fillStyle = col; c.beginPath(); c.ellipse(0, y - r * 0.18, r, r * 0.48, 0, Math.PI, TAU); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(-r * 0.35, y - r * 0.38, r * 0.3, r * 0.1, -0.2, 0, TAU); c.fill();
  } },
  holly: { gd: 1.4, halo: 3, nh: 1, rot: true, body(c, r, b) { // holly sprig: two leaves + three berries
    c.fillStyle = '#123d1a'; c.strokeStyle = 'rgba(120,190,110,0.5)'; c.lineWidth = r * 0.07;
    for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(0, r * 0.4);
      c.quadraticCurveTo(s * r * 0.9, -r * 0.2, s * r * 1.9, r * 0.25);
      c.quadraticCurveTo(s * r * 1.0, r * 1.1, 0, r * 0.4); c.fill();
      c.beginPath(); c.moveTo(0, r * 0.4); c.lineTo(s * r * 1.75, r * 0.28); c.stroke();
    }
    const L = Math.min(1, b.k); // off berries go dark in their own hue (dark green stays green), not grey
    c.fillStyle = L < 0.5 ? css(mix(b.rgb, [b.rgb[0] * 0.3, b.rgb[1] * 0.3, b.rgb[2] * 0.3], 0.75 * (1 - L * 2))) : glass(b, 0.5);
    for (const [x, y] of [[-0.5, 1.2], [0.5, 1.2], [0, 1.75]]) { c.beginPath(); c.arc(x * r, y * r, r * 0.55, 0, TAU); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,0.6)';
    for (const [x, y] of [[-0.5, 1.2], [0.5, 1.2], [0, 1.75]]) { c.beginPath(); c.arc((x - 0.18) * r, (y - 0.18) * r, r * 0.14, 0, TAU); c.fill(); }
  } },
  pixel: { gd: 0.8, halo: 3.6, nh: 0.7, rot: false, body(c, r, b) {
    c.fillStyle = '#151515'; c.beginPath(); c.roundRect(-r, -r * 0.2, r * 2, r * 2, r * 0.4); c.fill();
    c.fillStyle = glass(b); c.beginPath(); c.arc(0, r * 0.8, r * 0.62, 0, TAU); c.fill();
  } },
  lantern: { gd: 1.6, halo: 2.6, nh: 2, rot: true, body(c, r, b) {
    c.strokeStyle = '#3a2a1a'; c.lineWidth = r * 0.12; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, r * 0.6); c.stroke();
    c.fillStyle = glass(b, 0.55); c.beginPath(); c.ellipse(0, r * 1.6, r, r * 0.95, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(80,30,0,0.25)'; c.lineWidth = r * 0.08; c.beginPath();
    for (const k of [0.35, 0.7]) c.ellipse(0, r * 1.6, r * k, r * 0.95, 0, 0, TAU);
    for (const y of [-0.5, 0, 0.5]) { const w = Math.sqrt(1 - (y / 0.95) ** 2) * r; c.moveTo(-w, r * (1.6 + y)); c.lineTo(w, r * (1.6 + y)); }
    c.stroke();
    c.fillStyle = '#3a2a1a'; c.fillRect(-r * 0.4, r * 0.55, r * 0.8, r * 0.2); c.fillRect(-r * 0.4, r * 2.5, r * 0.8, r * 0.2);
  } },
};

// ---------- layout ----------
/** Resample used by icons (draw() uses env.resample). Same semantics as the engine's. */
function resampleLocal(path, spacing) {
  const out = [];
  const total = path[path.length - 1].s;
  let j = 1;
  for (let d = 0; d <= total; d += spacing) {
    while (j < path.length - 1 && path[j].s < d) j++;
    const a = path[j - 1], b = path[j], k = b.s === a.s ? 0 : (d - a.s) / (b.s - a.s);
    out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, s: d });
  }
  return out;
}

function colorsOf(type, item) {
  return type.colors.map((c, k) => rgbOf((k < type.pick && item.opts[k ? 'color' + (k + 1) : 'color']) || c));
}

/** Diamond mesh over the front of the cone (net lights). Returns nodes + edge segments. */
function netLayout(item, g, sp) {
  let from = item.opts.from ?? 0.12, to = item.opts.to ?? 0.95;
  if (from > to) [from, to] = [to, from];
  from = Math.max(0.04, from);
  const rows = Math.max(2, Math.round(((to - from) * g.height) / (sp * 0.7)));
  const K = Math.max(3, Math.round((g.halfWidthAt(to) * 2) / sp));
  const grid = [], bulbs = [], wires = [];
  for (let r = 0; r <= rows; r++) {
    const v = from + ((to - from) * r) / rows, hw = g.halfWidthAt(v) * 0.92, odd = r % 2, row = [];
    for (let c = 0; c <= K - odd; c++) {
      const th = (-0.5 + (c + odd * 0.5) / K) * Math.PI * 0.94, z = Math.cos(th);
      row.push({ x: g.cx + Math.sin(th) * hw, y: g.topY + v * g.height + z * hw * 0.12, z, s: v * g.height * 2.2 + Math.abs(th) * 40 });
    }
    grid.push(row);
  }
  for (let r = 0; r < rows; r++) {
    const odd = r % 2, next = grid[r + 1];
    grid[r].forEach((p, c) => {
      for (const nc of odd ? [c, c + 1] : [c - 1, c]) if (next[nc]) wires.push([p, next[nc]]);
    });
  }
  grid.flat().forEach((p, i) => bulbs.push({ ...p, i, h: hash(item.id, i), a: 0 }));
  return { bulbs, wires, n: bulbs.length };
}

/** Net lights redrawn along a user path: a 3-row diamond mesh band centred on the path. */
function netBand(item, path, sp, resample) {
  const pts = resample(path, sp * 0.5), w = sp * 0.45, grid = [], bulbs = [], wires = [];
  pts.forEach((p, i) => {
    const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
    const l = Math.hypot(q.x - o.x, q.y - o.y) || 1, nx = (o.y - q.y) / l, ny = (q.x - o.x) / l;
    grid.push([-1, 0, 1].map((k) => ((i + k) & 1 ? null : { x: p.x + nx * w * k, y: p.y + ny * w * k, z: p.z, s: p.s })));
  });
  for (let i = 0; i < grid.length - 1; i++) {
    grid[i].forEach((p, k) => { if (p) for (const q of [grid[i + 1][k - 1], grid[i + 1][k + 1]]) if (q) wires.push([p, q]); });
  }
  grid.flat().filter(Boolean).forEach((p, i) => bulbs.push({ ...p, i, h: hash(item.id, i), a: 0 }));
  return { bulbs, wires, n: bulbs.length };
}

function layout(type, item, path, g, resample, T) {
  const o = item.opts, sp = Math.max(4, +o.spacing || type.opts.spacing), id = item.id | 0;
  let L;
  if (type.layout === 'net') L = item.mode === 'path' && path.length > 1 ? netBand(item, path, sp, resample) : netLayout(item, g, sp);
  else {
    const bulbs = [], wires = [path], pts = path.length > 1 ? resample(path, sp) : [];
    const mult = type.layout === 'drop' ? 6 : type.layout === 'cluster' ? 4 : 1;
    pts.forEach((p, i) => {
      const h = hash(id, i);
      if (type.layout === 'drop') {
        const m = 2 + ((h * 4) | 0), len = m * 8.5;
        wires.push([p, { x: p.x, y: p.y + len, z: p.z }]);
        for (let j = 0; j < m; j++) bulbs.push({ x: p.x, y: p.y + (j + 1) * 8.5, z: p.z, s: p.s + j * 30, i: i * 6 + j, h: hash(id, i, j + 1), a: 0 });
      } else if (type.layout === 'cluster') {
        for (let j = 0; j < 4; j++) {
          const hj = hash(id, i, j + 7), a = hash(id, i, j + 20) * TAU, d = 4 + hj * 9;
          const q = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d * 0.8 + 3, z: p.z, s: p.s, i: i * 4 + j, h: hj, a: 0 };
          wires.push([p, q]);
          bulbs.push(q);
        }
      } else bulbs.push({ x: p.x, y: p.y, z: p.z, s: p.s, i, h, a: (h - 0.5) * (type.tilt ?? 0.9) });
    });
    L = { bulbs, wires, n: pts.length * mult };
  }
  L.sp = sp;
  const cols = colorsOf(type, item), nc = cols.length, st = STYLES[type.style], r = type.r;
  const pattern = o.pattern || type.opts.pattern, bright = o.brightness ?? 1;
  for (const b of L.bulbs) {
    shade(b, pattern, L.n, T, id, cols[Math.floor(b.i / (type.layout === 'drop' ? 6 : 1)) % nc], bright);
    const d = st ? st.gd * r : 0, a = st?.rot ? b.a : 0;
    b.gx = b.x - Math.sin(a) * d;
    b.gy = b.y + Math.cos(a) * d;
  }
  return L;
}

// ---------- rendering ----------
function strokeWires(ctx, type, wires, back) {
  ctx.beginPath();
  for (const w of wires) {
    let pen = false;
    for (let i = 0; i < w.length; i++) {
      const p = w[i], q = w[i + 1];
      const on = (p.z < 0) === back && (!q || (q.z < 0) === back);
      if (on && q) { if (!pen) ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); pen = true; } else pen = false;
    }
  }
  ctx.strokeStyle = type.wire;
  ctx.lineWidth = type.wireW ?? 1.3;
  ctx.globalAlpha = back ? 0.4 : 0.9;
  ctx.stroke();
}

/** LED rope: a continuous tube, coloured per sample. */
function drawRope(ctx, type, L, back, t) {
  const bs = L.bulbs;
  ctx.lineCap = 'round';
  for (const [w, light] of [[type.r * 1.3, false], [type.r * 0.55, true]]) {
    ctx.lineWidth = w * (back ? 0.8 : 1);
    for (let i = 0; i < bs.length - 1; i++) {
      const a = bs[i], b = bs[i + 1];
      if ((a.z < 0) !== back) continue;
      ctx.globalAlpha = back ? 0.4 : light ? 1 : 0.85;
      ctx.strokeStyle = light ? glass(a) : css(mix(a.rgb, SHADOW, 0.25), 0.55);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
}

function render(ctx, type, L, pass, dark, t, isIcon = false) {
  const st = STYLES[type.style], r = type.r, R = Math.max(r * (type.halo ?? st?.halo ?? 3), 8) * (isIcon ? 0.5 : 1); // icons: tight halos so they stay inside the thumbnail
  if (pass === 'glow') {
    if (dark < 0.01) return;
    ctx.globalCompositeOperation = 'lighter';
    // Light spill on the foliage: big soft sprites are fill-rate heavy, so only ~30 per strand, grown to overlap.
    const stride = Math.max(1, Math.ceil(L.bulbs.length / 30)), RS = Math.max(R * 3.4, Math.min(90, stride * L.sp * 0.8));
    const spillA = Math.min(0.35, (0.07 * R * 3.4 * stride) / RS) * (type.style === 'rope' ? 0.5 : 1);
    const bodied = st && !st.glowOnly, lit = [];
    L.bulbs.forEach((b, idx) => {
      const w = (b.z < 0 ? 0.3 : 1) * dark, k = Math.min(b.k, 2) * w;
      if (k < 0.02) return;
      if (!isIcon && idx % stride === 0 && b.z >= 0) { ctx.globalAlpha = Math.min(1, spillA * k); blit(ctx, sprite('halo', b.rgb), b.gx, b.gy, RS); }
      if (bodied && b.z >= 0) { // style-sized soft halo; the lit body is drawn on top below
        ctx.globalAlpha = Math.min(1, 0.85 * k); blit(ctx, sprite('glow', b.rgb), b.gx, b.gy, R * (st.nh ?? 1));
        lit.push(b);
      } else { ctx.globalAlpha = Math.min(1, 0.95 * k); blit(ctx, sprite('glow', b.rgb), b.gx, b.gy, R * 1.35); }
    });
    if (lit.length) { // keep each type recognisable at night: lit body over the dark overlay, then an additive bloom
      const M = ctx.getTransform();
      ctx.globalCompositeOperation = 'source-over';
      for (const b of lit) { ctx.globalAlpha = dark * clamp(b.k, 0, 1); drawBody(ctx, M, type, st, b, 1, t, true); }
      if (st.bloom) { // static bodies have the additive copy baked in; shaped glows (stars, flakes) get a scaled-up additive pass
        ctx.globalCompositeOperation = 'lighter';
        for (const b of lit) { ctx.globalAlpha = Math.min(1, 0.5 * b.k * dark); drawBody(ctx, M, type, st, b, st.bloom ?? 1, t); }
      }
      ctx.setTransform(M);
    }
    ctx.globalAlpha = 1;
    return;
  }
  const back = pass === 'back';
  if (type.style === 'rope') return drawRope(ctx, type, L, back, t);
  strokeWires(ctx, type, L.wires, back);
  if (!back && dark < 0.6) { // daylight "it's on" halo (the glow pass takes over at night)
    ctx.globalCompositeOperation = 'lighter';
    for (const b of L.bulbs) {
      if (b.z < 0 || b.k < 0.15) continue;
      ctx.globalAlpha = Math.min(1, 0.32 * Math.min(b.k, 1.6));
      blit(ctx, sprite('halo', b.rgb), b.gx, b.gy, R * 0.85);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = back ? 0.45 : 1;
  const sc = back ? 0.82 : 1, M = ctx.getTransform();
  for (const b of L.bulbs) if ((b.z < 0) === back) drawBody(ctx, M, type, st, b, sc, t);
  ctx.setTransform(M);
  ctx.globalAlpha = 1;
  ctx.lineCap = ctx.lineJoin = 'butt';
  ctx.lineJoin = 'miter';
}

/** One bulb body, scaled by sc about its glow centre. setTransform from the base matrix M is much cheaper than save/translate/rotate/restore. */
function drawBody(ctx, M, type, st, b, sc, t, night = false) { // b.cell: bulbs are rebuilt every frame, so it is shared by the passes
  const r = type.r, a = st.rot ? b.a : 0, cs = Math.cos(a) * sc, sn = Math.sin(a) * sc, d = st.gd * r * (1 - sc);
  const x = b.x - Math.sin(a) * d, y = b.y + Math.cos(a) * d;
  ctx.setTransform(M.a * cs + M.c * sn, M.b * cs + M.d * sn, M.c * cs - M.a * sn, M.d * cs - M.b * sn, M.a * x + M.c * y + M.e, M.b * x + M.d * y + M.f);
  if (st.live) st.body(ctx, r, b, t);
  else { const cell = night ? (b.ncell ??= bodyCell(type.style, st, r, b, true)) : (b.cell ??= bodyCell(type.style, st, r, b)); ctx.drawImage(batlas, (cell % BROW) * BCELL, Math.floor(cell / BROW) * BCELL, BCELL, BCELL, -BOX / BS, -BOY / BS, BCELL / BS, BCELL / BS); }
}

const cache = new WeakMap(); // item -> { t, L } so the three passes share one layout per frame

function draw(ctx, item, env) {
  let c = cache.get(item);
  if (!c || c.t !== env.t) {
    c = { t: env.t, L: layout(this, item, env.strandPath(item), env.geom, env.resample, env.t * (item.opts.speed ?? 1)) };
    cache.set(item, c);
  }
  render(ctx, this, c.L, env.pass, env.dark, env.t);
}

function icon(ctx, size, t) {
  const k = (size / 104) * (this.iconK ?? 1.6);
  ctx.save();
  ctx.scale(k, k);
  const span = 74 / (this.iconK ?? 1.6), dy = this.iconDy ?? 0, item = { id: 7, opts: { ...this.opts } };
  let path = [];
  for (let i = 0; i <= 60; i++) {
    const u = i / 60;
    path.push({ x: -span / 2 + span * u, y: dy - span * 0.12 + Math.abs(Math.sin(u * TAU)) * span * 0.26, z: 1 });
  }
  path.forEach((p, i) => (p.s = i ? path[i - 1].s + Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y) : 0));
  const total = path[path.length - 1].s;
  item.opts.spacing = this.layout === 'net' ? 11 : total / ((this.iconN ?? 6) - 0.6);
  if (this.style === 'rope') item.opts.spacing = 4;
  const g = { cx: 0, topY: -span * 0.55, height: span * 1.1, halfWidthAt: (v) => v * span * 0.48 };
  const L = layout(this, item, path, g, resampleLocal, t * (this.opts.speed ?? 1));
  render(ctx, this, L, 'front', 0, t, true);
  render(ctx, this, L, 'glow', 0.55, t, true);
  ctx.restore();
}

// ---------- catalogue ----------
const patternChoices = PATTERNS.map((p) => ({ value: p.id, label: p.name }));

function light(d) {
  const sp = d.spacing;
  const opts = { turns: d.turns ?? 5.5, from: d.from ?? 0.08, to: d.to ?? 0.97, pattern: d.pattern, speed: 1, brightness: 1, spacing: sp };
  const pick = d.pick ?? 0;
  for (let k = 0; k < pick; k++) opts[k ? 'color' + (k + 1) : 'color'] = d.colors[k];
  const options = [
    { key: 'pattern', label: 'Pattern', type: 'select', choices: patternChoices },
    { key: 'speed', label: 'Speed', type: 'range', min: 0.2, max: 3, step: 0.05 },
    { key: 'brightness', label: 'Brightness', type: 'range', min: 0.2, max: 1.5, step: 0.05 },
    ...(d.layout === 'net' ? [] : [{ key: 'turns', label: 'Turns', type: 'range', min: 1, max: 12, step: 0.25 }]),
    { key: 'spacing', label: d.layout === 'net' ? 'Mesh size' : 'Bulb spacing', type: 'range', min: Math.max(5, Math.round(sp * 0.5)), max: Math.round(sp * 2.5), step: 1 },
    { key: 'from', label: 'Start height', type: 'range', min: 0, max: 1, step: 0.01 },
    { key: 'to', label: 'End height', type: 'range', min: 0, max: 1, step: 0.01 },
  ];
  for (let k = 0; k < pick; k++) options.push({ key: k ? 'color' + (k + 1) : 'color', label: pick > 1 ? `Colour ${k + 1}` : 'Colour', type: 'color' });
  return {
    category: 'lights', kind: 'strand', anchor: 'tree', snap: null, unique: false, layer: 'normal', glow: true, size: 26,
    wire: '#1f3a22', ...d, pick, opts, options, draw, icon,
  };
}

const GREEN = '#1f3a22', COPPER = '#b8733a', WHITEW = '#dfe6ea', BLACK = '#1a1a1a', GOLD = '#b8963e';

export const LIGHTS = [
  light({ id: 'warm-mini', name: 'Warm White Mini', style: 'mini', r: 4, spacing: 22, pattern: 'steady', colors: ['#ffc870'], pick: 1, iconK: 2.4 }),
  light({ id: 'cool-mini', name: 'Cool White Mini', style: 'mini', r: 4, spacing: 22, pattern: 'sparkle', colors: ['#d8f0ff'], pick: 1, wire: WHITEW, iconK: 2.4 }),
  light({ id: 'multi-mini', name: 'Multicolour Mini', style: 'mini', r: 4, spacing: 22, pattern: 'chase', colors: ['#ff3b3b', '#ffd23f', '#35d06c', '#3b8bff', '#ff6ad5', '#ff9a3b'], iconK: 2.4 }),
  light({ id: 'c9-retro', name: 'Classic C9 Retro', style: 'c9', r: 8.5, spacing: 48, turns: 4.5, pattern: 'steady', colors: ['#e03131', '#2b9a48', '#1c7ed6', '#f59f00', '#e64980'], iconK: 1.45, iconN: 5 }),
  light({ id: 'c7-ceramic', name: 'C7 Ceramic', style: 'c7', r: 6, spacing: 36, pattern: 'alternate', colors: ['#c92a2a', '#2f9e44', '#e8b400', '#1864ab', '#e8590c'], wire: BLACK, iconK: 1.8 }),
  light({ id: 'fairy', name: 'Warm Fairy (copper wire)', style: 'dot', r: 1.8, spacing: 11, turns: 7, pattern: 'twinkle', colors: ['#ffc56b'], pick: 1, wire: COPPER, wireW: 0.8, iconK: 2.8, iconN: 10 }),
  light({ id: 'icicle', name: 'Icicle Drops', style: 'dot', layout: 'drop', r: 2.3, halo: 3.2, spacing: 22, turns: 5, pattern: 'wave', colors: ['#e7f5ff'], pick: 1, wire: WHITEW, wireW: 0.9, iconK: 1.9, iconN: 7, iconDy: -16 }),
  light({ id: 'net', name: 'Net Lights', style: 'dot', layout: 'net', r: 2.4, spacing: 30, from: 0.12, to: 0.95, pattern: 'fill', colors: ['#ffd27a'], pick: 1, wire: GREEN, wireW: 0.8, iconK: 1.5 }),
  light({ id: 'globe', name: 'Globe Lights', style: 'globe', r: 5.5, spacing: 34, pattern: 'twinkle', colors: ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#da77f2'], wire: WHITEW, iconK: 2 }),
  light({ id: 'stars', name: 'Star Bulbs', style: 'star', r: 6, spacing: 34, pattern: 'twinkle', colors: ['#ffd43b', '#ff6b6b', '#74c0fc'], iconK: 2 }),
  light({ id: 'snowflakes', name: 'Snowflake Lights', style: 'snowflake', r: 7, spacing: 40, pattern: 'glow', colors: ['#a5d8ff'], pick: 1, wire: WHITEW, iconK: 1.7, iconN: 5 }),
  light({ id: 'candles', name: 'Candle Clips', style: 'candle', r: 5, spacing: 42, turns: 4.5, pattern: 'flicker', colors: ['#ffa53a'], pick: 1, iconK: 1.9, iconN: 5, iconDy: 12 }),
  light({ id: 'rope', name: 'LED Rope Light', style: 'rope', r: 4.5, spacing: 9, turns: 5, pattern: 'wave', colors: ['#ff3355'], pick: 1, iconK: 2.2 }),
  light({ id: 'bubble', name: 'Vintage Bubble Lights', style: 'bubble', r: 5, spacing: 44, turns: 4.5, pattern: 'steady', colors: ['#ff6b6b', '#ffd43b', '#51cf66', '#4dabf7', '#f783ac'], iconK: 1.9, iconN: 5, iconDy: 14 }),
  light({ id: 'edison', name: 'Edison Filament', style: 'edison', r: 7.5, spacing: 46, turns: 4.5, pattern: 'steady', colors: ['#ffa94d'], pick: 1, wire: BLACK, iconK: 1.55, iconN: 5 }),
  light({ id: 'macaron', name: 'Pastel Macarons', style: 'macaron', r: 6, spacing: 32, pattern: 'twinkle', colors: ['#ffb3d1', '#a8f0dc', '#fff0a0', '#cdb8ff', '#ffcf9e'], wire: WHITEW, iconK: 2 }),
  light({ id: 'red-green', name: 'Red & Green Berries', style: 'holly', r: 5, spacing: 28, pattern: 'alternate', colors: ['#e03131', '#2f9e44'], pick: 2, iconK: 2.2 }),
  light({ id: 'pixel', name: 'Rainbow Pixels', style: 'pixel', r: 3.8, spacing: 18, pattern: 'rainbow', colors: ['#ff4040', '#40ff80', '#4080ff'], wire: BLACK, iconK: 2.3, iconN: 8 }),
  light({ id: 'firefly', name: 'Firefly Clusters', style: 'dot', layout: 'cluster', r: 1.6, spacing: 30, turns: 6, pattern: 'twinkle', colors: ['#d4f56b'], pick: 1, wire: GOLD, wireW: 0.7, iconK: 2.5, iconN: 5 }),
  light({ id: 'lanterns', name: 'Paper Lanterns', style: 'lantern', r: 7.5, spacing: 50, turns: 4, pattern: 'breathe', colors: ['#ff8787', '#ffd43b', '#ffa94d', '#f783ac'], iconK: 1.55, iconN: 5, iconDy: -6 }),
];
