// Light strands: 20 bulb types × animated patterns. Every pattern is a pure function of
// (bulb index, count, distance along strand, time, per-bulb hash) — no per-frame randomness.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { TAU } from './draw-utils.js';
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

const FW_OFF = [0, 0.7];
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
    for (const off of FW_OFF) {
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
/** Resample used by icons. Same semantics as the engine's. */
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

function layout(type, item, path, g, resample, T) {
  const o = item.opts, sp = Math.max(4, +o.spacing || type.opts.spacing), id = item.id | 0;
  let L;
  if (type.layout === 'net') L = netLayout(item, g, sp); // 2D layout only draws icons, which never have a drawn path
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


// =====================================================================================
// 3D (three.js). Units: metres. One InstancedMesh per bulb part; per-frame colours only.
// =====================================================================================
const M_PER_U = 0.0027; // metres per old 2D scene unit (sizes, spacings, and pattern distances)
const V3 = THREE.Vector3;
const DOWN = new V3(0, -1, 0), UPV = new V3(0, 1, 0);
const sharedG = (g) => { g.userData.shared = true; return g; };

// Glow material: diffuse = material colour × the bulb's hue (so unlit bulbs keep their colour by day),
// emissive = the per-instance / per-vertex colour itself (pushed above 1 → bloom).
function glowShader(sh) {
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <color_fragment>', `#ifdef USE_COLOR
      float glowMx = max(max(vColor.r, vColor.g), max(vColor.b, 1e-5));
      diffuseColor.rgb *= mix(vec3(1.0), vColor / glowMx, GLOW_TINT);
    #endif`)
    .replace('#include <emissivemap_fragment>', `#ifdef USE_COLOR
      totalEmissiveRadiance = vColor;
    #endif`);
}
const matCache = new Map();
function glowMat(p) {
  const key = 'g' + JSON.stringify(p);
  let m = matCache.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({
    color: p.color ?? '#ffffff', roughness: p.rough ?? 0.35, metalness: 0, flatShading: !!p.flat, vertexColors: !!p.vc,
    transparent: p.opacity != null, opacity: p.opacity ?? 1, depthWrite: p.opacity == null,
  });
  m.defines = { GLOW_TINT: (p.tint ?? 1).toFixed(2) };
  m.onBeforeCompile = glowShader;
  m.userData.shared = true;
  matCache.set(key, m);
  return m;
}
function solidMat(color, rough = 0.6, metal = 0, extra = {}) {
  const key = 's' + color + rough + metal + JSON.stringify(extra);
  let m = matCache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }); m.userData.shared = true; matCache.set(key, m); }
  return m;
}

let haloTex = null;
function haloTexture() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,255,255,0.55)'); g.addColorStop(0.4, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  haloTex = new THREE.CanvasTexture(c);
  haloTex.userData.shared = true;
  return haloTex;
}

// ---------- unit bulb geometry (scaled by the bulb radius r; socket at the origin) ----------
const lathe = (prof, seg = 12) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const cyl = (r0, r1, h, y, seg = 8) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(0, y, 0);
const sph = (r, x, y, z, sx = 1, sy = 1, sz = 1, ws = 12, hs = 8) => new THREE.SphereGeometry(r, ws, hs).scale(sx, sy, sz).translate(x, y, z);
const socketG = (w = 0.84, h = 0.95) => cyl(w / 2, w / 2, h, 0.45 - h / 2);
function starShape(n, ro, ri) {
  const s = new THREE.Shape();
  for (let k = 0; k < n * 2; k++) { const a = (k / (n * 2)) * TAU, rr = k % 2 ? ri : ro; s[k ? 'lineTo' : 'moveTo'](Math.sin(a) * rr, Math.cos(a) * rr); }
  return s;
}
function hollyLeaf() {
  const s = new THREE.Shape(), N = 7;
  s.moveTo(0, 0);
  for (let k = 1; k <= N; k++) { const t = k / N; s.lineTo(1.9 * t, (k % 2 ? 0.55 : 0.32) * Math.sin(Math.PI * t)); }
  for (let k = N - 1; k >= 1; k--) { const t = k / N; s.lineTo(1.9 * t, -(k % 2 ? 0.55 : 0.32) * Math.sin(Math.PI * t)); }
  s.lineTo(0, 0);
  return s;
}
function bumpy(g, amt, seed) { // painted-ceramic dimples: small deterministic radial dents
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 - amt * hash(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50) + seed);
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Per style: parts (geometry + material + glow gain; gain 0 = unlit solid), gc (glow centre, for halos),
 * frame ('hang' = socket on the wire, bulb pointing down/out; 'up' = standing upright facing out).
 */
const STYLE3D = {
  mini: () => ({ frame: 'hang', gc: [0, -1.5, 0], parts: [
    { g: socketG(), m: solidMat('#1d4322') },
    { g: sph(1, 0, -1.45, 0, 0.36, 0.7, 0.36), gain: 1.4, m: glowMat({ tint: 0.3 }) },
    { g: sph(1, 0, -1.5, 0, 0.62, 1.08, 0.62), gain: 0.45, m: glowMat({ rough: 0.12, opacity: 0.55, tint: 1 }) },
  ] }),
  c9: () => ({ frame: 'hang', gc: [0, -1.3, 0], parts: [
    { g: socketG(0.84, 1.0), m: solidMat('#1d4322') },
    { g: sph(1, 0, -1.05, 0, 0.16, 0.42, 0.16), gain: 2, m: glowMat({ tint: 0 }) },
    { g: lathe([[0, -2.85], [0.28, -2.5], [0.56, -2.0], [0.76, -1.45], [0.78, -1.0], [0.62, -0.62], [0.4, -0.42], [0.38, -0.3]], 8),
      gain: 0.55, m: glowMat({ rough: 0.08, opacity: 0.62, flat: true, tint: 1 }) },
  ] }),
  c7: () => ({ frame: 'hang', gc: [0, -1.3, 0], parts: [
    { g: socketG(0.95, 0.85), m: solidMat('#2a2a2a', 0.5, 0.4) },
    { g: bumpy(lathe([[0, -2.3], [0.42, -2.08], [0.72, -1.65], [0.84, -1.05], [0.72, -0.6], [0.5, -0.38], [0, -0.36]], 14), 0.07, 3),
      gain: 0.75, m: glowMat({ rough: 0.85, tint: 1 }) },
  ] }),
  dot: () => ({ frame: 'up', gc: [0, 0, 0], parts: [
    { g: sph(1, 0, 0, 0, 1, 1, 1, 8, 6), gain: 1.6, m: glowMat({ tint: 0.4 }) },
  ] }),
  globe: () => ({ frame: 'hang', gc: [0, -1.25, 0], parts: [
    { g: socketG(0.6, 0.7), m: solidMat('#e8e8e8', 0.4) },
    { g: sph(0.45, 0, -1.25, 0), gain: 1.6, m: glowMat({ tint: 0.2 }) },
    { g: sph(1, 0, -1.25, 0, 1, 1, 1, 16, 12), gain: 0.5, m: glowMat({ rough: 0.55, opacity: 0.8, tint: 1 }) },
  ] }),
  star: () => ({ frame: 'hang', gc: [0, -1.15, 0], parts: [
    { g: socketG(0.5, 0.6), m: solidMat('#1d4322') },
    { g: new THREE.ExtrudeGeometry(starShape(5, 1.2, 0.5), { depth: 0.3, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1 }).translate(0, -1.2, -0.15),
      gain: 1.1, m: glowMat({ rough: 0.3, tint: 1 }) },
  ] }),
  snowflake: () => {
    const arms = [sph(0.3, 0, 0, 0)];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      arms.push(new THREE.BoxGeometry(0.2, 1.25, 0.16).translate(0, 0.62, 0).rotateZ(a));
      for (const d of [-0.75, 0.75]) arms.push(new THREE.BoxGeometry(0.15, 0.48, 0.14).translate(0, 0.24, 0).rotateZ(d).translate(0, 0.62, 0).rotateZ(a));
    }
    return { frame: 'hang', gc: [0, -1.25, 0], parts: [
      { g: socketG(0.4, 0.5), m: solidMat('#dfe6ea', 0.4) },
      { g: mergeGeometries(arms).translate(0, -1.3, 0), gain: 1.1, m: glowMat({ rough: 0.25, tint: 0.7 }) },
    ] };
  },
  candle: () => ({ frame: 'up', gc: [0, 2.45, 0], flame: 2.05, parts: [
    { g: new THREE.BoxGeometry(1.1, 0.45, 0.7).translate(0, 0.05, 0), m: solidMat('#2b5a2b', 0.5, 0.3) },
    { g: cyl(0.32, 0.32, 1.85, 1.12, 12), m: solidMat('#f4ecd2', 0.7) },
    { g: cyl(0.03, 0.03, 0.2, 2.1, 4), m: solidMat('#222222') },
    { g: lathe([[0, 0], [0.26, 0.15], [0.4, 0.48], [0.3, 0.85], [0.13, 1.12], [0, 1.35]], 10), gain: 1.6, m: glowMat({ tint: 0.5 }), flame: true },
  ] }),
  bubble: () => ({ frame: 'up', gc: [0, 2.3, 0], bubbles: true, parts: [
    { g: mergeGeometries([cyl(0.45, 0.75, 1.1, 0), cyl(0.3, 0.32, 0.25, 4.2)]), gain: 0.35, m: glowMat({ rough: 0.5, tint: 1 }) },
    { g: cyl(0.3, 0.3, 3.7, 2.35, 10), gain: 0.85, m: glowMat({ rough: 0.1, opacity: 0.75, tint: 1 }) },
  ] }),
  edison: () => {
    const fil = new THREE.CatmullRomCurve3([[-0.2, -0.45], [-0.32, -1.55], [-0.16, -1.85], [0, -1.45], [0.16, -1.85], [0.32, -1.55], [0.2, -0.45]].map(([x, y]) => new V3(x, y, 0)), false, 'catmullrom', 0.1);
    return { frame: 'hang', gc: [0, -1.5, 0], parts: [
      { g: mergeGeometries([socketG(0.7, 0.95), cyl(0.38, 0.38, 0.06, 0.2), cyl(0.38, 0.38, 0.06, 0), cyl(0.38, 0.38, 0.06, -0.2)]), m: solidMat('#a8834a', 0.35, 0.9) },
      { g: new THREE.TubeGeometry(fil, 40, 0.06, 5), gain: 3.2, m: glowMat({ tint: 0 }) },
      { g: sph(1, 0, -1.55, 0, 1, 1.05, 1, 18, 14), gain: 0.12, m: glowMat({ color: '#ffe2b0', rough: 0.05, opacity: 0.28, tint: 0.4 }) },
    ] };
  },
  macaron: () => ({ frame: 'hang', gc: [0, -1.05, 0], parts: [
    { g: socketG(0.4, 0.5), m: solidMat('#f2f2f2', 0.5) },
    { g: mergeGeometries([
      new THREE.SphereGeometry(1, 18, 6, 0, TAU, 0, Math.PI / 2).scale(1, 0.46, 1).translate(0, -0.95, 0),
      new THREE.SphereGeometry(1, 18, 6, 0, TAU, Math.PI / 2, Math.PI / 2).scale(1, 0.4, 1).translate(0, -1.2, 0),
    ]), gain: 0.55, m: glowMat({ rough: 0.75, tint: 1 }) },
    { g: cyl(0.9, 0.9, 0.26, -1.07, 18), m: solidMat('#fff6e6', 0.9) },
  ] }),
  holly: () => {
    const leaf = new THREE.ExtrudeGeometry(hollyLeaf(), { depth: 0.06, bevelEnabled: false }).translate(0, 0, -0.03);
    return { frame: 'hang', gc: [0, -1.35, 0.3], tilt: 0.4, parts: [
      { g: mergeGeometries([leaf.clone().rotateZ(0.35).rotateY(0.2).translate(0.05, -0.35, 0), leaf.clone().rotateZ(Math.PI - 0.35).rotateY(-0.2).translate(-0.05, -0.35, 0)]),
        m: solidMat('#1a5a26', 0.35, 0, { side: THREE.DoubleSide }) },
      { g: mergeGeometries([sph(0.5, -0.48, -1.0, 0.25), sph(0.5, 0.48, -1.0, 0.25), sph(0.5, 0, -1.55, 0.3)]), gain: 0.95, m: glowMat({ rough: 0.25, tint: 1 }) },
    ] };
  },
  pixel: () => ({ frame: 'up', gc: [0, -0.8, 0.5], parts: [
    { g: new THREE.BoxGeometry(1.7, 1.7, 1.1).translate(0, -0.8, -0.2), m: solidMat('#151515', 0.5) },
    { g: new THREE.BoxGeometry(1.15, 1.15, 0.5).translate(0, -0.8, 0.4), gain: 1.5, m: glowMat({ rough: 0.4, tint: 0.6 }) },
  ] }),
  lantern: () => {
    const prof = [];
    for (let k = 0; k <= 40; k++) { const t = k / 40, a = Math.PI * (1 - t); prof.push([Math.max(0.001, Math.sin(a) * (0.94 + 0.06 * Math.cos(t * TAU * 9))), -1.6 + Math.cos(a) * 0.95]); }
    return { frame: 'hang', gc: [0, -1.6, 0], tilt: 0.3, parts: [
      { g: mergeGeometries([cyl(0.05, 0.05, 0.6, -0.3, 4), cyl(0.34, 0.34, 0.12, -0.66, 12), cyl(0.3, 0.3, 0.1, -2.53, 12)]), m: solidMat('#3a2a1a', 0.7) },
      { g: lathe(prof, 18), gain: 0.6, m: glowMat({ rough: 0.95, tint: 1 }) },
    ] };
  },
};
const styleCache = new Map();
function style3d(name) {
  let s = styleCache.get(name);
  if (!s) { s = STYLE3D[name](); s.parts.forEach((p) => sharedG(p.g)); styleCache.set(name, s); }
  return s;
}
let bubbleGeo = null;

// ---------- 3D layout ----------
const _x = new V3(), _y = new V3(), _z = new V3(), _t = new V3(), _o = new V3(), _p = new V3(), _sc = new V3();
/** Bulb frame: socket at p, scaled by r. 'hang': bulb along local −Y pointing down/out, +Z outward. */
function frameAt(m, p, out, tan, r, mode, wob) {
  if (mode === 'hang') {
    _y.copy(out).multiplyScalar(0.75).addScaledVector(DOWN, 0.66).addScaledVector(tan, wob).normalize().negate();
  } else _y.copy(UPV);
  _z.copy(out).addScaledVector(_y, -out.dot(_y)).normalize();
  _x.crossVectors(_y, _z);
  m.makeBasis(_x, _y, _z).scale(_sc.set(r, r, r));
  m.setPosition(_o.copy(p).addScaledVector(out, r * 0.4));
  return m;
}
const horiz = (n, out) => { out.set(n.x, 0, n.z); if (out.lengthSq() < 1e-8) out.set(0, 0, 1); return out.normalize(); };

function netGrid(item, env, sp) { // diamond mesh over the front of the cone
  const g = env.geom, o = item.opts;
  let from = o.from ?? 0.12, to = o.to ?? 0.95;
  if (from > to) [from, to] = [to, from];
  from = Math.max(0.04, from);
  const rows = Math.max(2, Math.round(((to - from) * g.height) / (sp * 0.7)));
  const span = Math.PI * 0.94, K = Math.max(3, Math.round((g.radiusAt(to) * span) / sp));
  const grid = [], Rmax = g.radiusAt(to) * 1.02 + 0.02;
  for (let r = 0; r <= rows; r++) {
    const v = from + ((to - from) * r) / rows, odd = r % 2, row = [], R = g.radiusAt(v) * 1.02 + 0.02, y = g.topY - v * (g.topY - g.baseY);
    for (let c = 0; c <= K - odd; c++) {
      const th = (-0.5 + (c + odd * 0.5) / K) * span, p = new V3(Math.sin(th) * R, y, Math.cos(th) * R);
      p.n = new V3(Math.sin(th), 0.25, Math.cos(th)).normalize();
      p.s = v * g.height + Math.abs(th) * R;
      p.w = (R / Rmax) ** 2; // the mesh bunches up near the tip: dim those halos
      row.push(p);
    }
    grid.push(row);
  }
  const segs = [];
  for (let r = 0; r < rows; r++) {
    const odd = r % 2, next = grid[r + 1];
    grid[r].forEach((p, c) => { for (const nc of odd ? [c, c + 1] : [c - 1, c]) if (next[nc]) segs.push(p, next[nc]); });
  }
  return { nodes: grid.flat(), segs };
}
function netBand3(path, sp, resample) { // in path mode: a 3-row diamond band centred on the path
  const pts = resample(path, sp * 0.5), w = sp * 0.45, grid = [];
  pts.forEach((p, i) => {
    const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
    const side = _t.subVectors(q, o).cross(p.n).normalize();
    grid.push([-1, 0, 1].map((k) => {
      if ((i + k) & 1) return null;
      const n = p.clone().addScaledVector(side, w * k);
      n.n = p.n; n.s = p.s;
      return n;
    }));
  });
  const segs = [];
  for (let i = 0; i < grid.length - 1; i++) grid[i].forEach((p, k) => { if (p) for (const q of [grid[i + 1][k - 1], grid[i + 1][k + 1]]) if (q) segs.push(p, q); });
  return { nodes: grid.flat().filter(Boolean), segs };
}

/** -> { bulbs: [{ m: Matrix4, s, i, h, c }], segs: V3[] (extra wire segments), n, wire: bool } */
function layout3d(type, item, env, path, sp, r, st) {
  const id = item.id | 0, nc = type.colors.length, bulbs = [], segs = [], out = new V3(), tan = new V3();
  const push = (p, n, s, i, h, c, mode, wob = 0) => bulbs.push({ m: frameAt(new THREE.Matrix4(), p, horiz(n, out), tan, r, mode, wob), s, i, h, c, w: p.w ?? 1 });
  if (type.layout === 'net') {
    const N = item.mode === 'path' && path.length > 1 ? netBand3(path, sp, env.resample) : netGrid(item, env, sp);
    tan.set(1, 0, 0);
    N.nodes.forEach((p, i) => push(p, p.n, p.s, i, hash(id, i), i % nc, 'up'));
    return { bulbs, segs: N.segs, n: N.nodes.length, wire: false };
  }
  const pts = path.length > 1 ? env.resample(path, sp) : [];
  pts.forEach((p, i) => {
    const h = hash(id, i);
    tan.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
    if (type.layout === 'drop') {
      const m = 2 + ((h * 4) | 0), step = 0.024;
      segs.push(p, p.clone().addScaledVector(DOWN, m * step));
      for (let j = 0; j < m; j++) push(_p.copy(p).addScaledVector(DOWN, (j + 1) * step), p.n, p.s + j * 0.08, i * 6 + j, hash(id, i, j + 1), i % nc, 'up');
    } else if (type.layout === 'cluster') {
      horiz(p.n, out);
      for (let j = 0; j < 4; j++) {
        const hj = hash(id, i, j + 7), a = hash(id, i, j + 20) * TAU, d = 0.012 + hj * 0.024;
        const q = p.clone().addScaledVector(tan, Math.cos(a) * d).addScaledVector(UPV, Math.sin(a) * d * 0.8 + 0.008).addScaledVector(out, 0.008 + hj * 0.01);
        segs.push(p, q);
        push(q, p.n, p.s, i * 4 + j, hj, i % nc, 'up');
      }
    } else push(p, p.n, p.s, i, h, i % nc, st.frame, (h - 0.5) * (st.tilt ?? type.tilt ?? 0.9));
  });
  const mult = type.layout === 'drop' ? 6 : type.layout === 'cluster' ? 4 : 1;
  return { bulbs, segs, n: pts.length * mult, wire: true };
}

const noRay = (o) => { o.raycast = () => {}; return o; }; // the engine adds its own fat hit tube for strands
const wireMatFor = (c) => solidMat(c, 0.55, c === COPPER || c === GOLD ? 0.7 : 0.1);

function build3d(item, env) {
  const type = this, o = item.opts, group = new THREE.Group(), path = env.strandPath(item);
  let sp = +o.spacing || type.opts.spacing;
  if (sp > 1) sp *= M_PER_U; // saved games from the 2D version stored spacing in scene units
  sp = Math.max(0.008, sp);
  const r = type.r * M_PER_U, cols = colorsOf(type, item).map((c) => new THREE.Color(`rgb(${c[0]},${c[1]},${c[2]})`));
  const U = { cols: cols.map((c) => [c.r, c.g, c.b]), hsl: colorsOf(type, item).map(toHsl), parts: [] };
  group.userData.lt = U;
  if (path.length < 2) return group;
  const wireR = (type.wireW ?? 1.3) * 0.0017;

  if (type.style === 'rope') { // continuous glowing tube, coloured per ring
    const curve = new THREE.CatmullRomCurve3(path), segs = Math.max(8, Math.min(1500, Math.round(path[path.length - 1].s / sp))), radial = 6;
    const core = new THREE.TubeGeometry(curve, segs, r * 0.7, radial);
    core.setAttribute('color', new THREE.BufferAttribute(new Float32Array(core.attributes.position.count * 3), 3));
    group.add(noRay(new THREE.Mesh(core, glowMat({ vc: true, tint: 0.6 }))));
    group.add(noRay(new THREE.Mesh(new THREE.TubeGeometry(curve, segs, r, 8), solidMat('#ffffff', 0.15, 0, { transparent: true, opacity: 0.22, depthWrite: false }))));
    Object.assign(U, { rope: core.attributes.color, ring: radial + 1, n: segs + 1, total: path[path.length - 1].s });
    const hp = new Float32Array((segs + 1) * 3);
    for (let i = 0; i <= segs; i++) curve.getPointAt(i / segs, _p).toArray(hp, i * 3);
    addHalo(group, U, hp, r * 9, new Float32Array(segs + 1).fill(1), 1);
    return group;
  }

  const st = style3d(type.style);
  const L = layout3d(type, item, env, path, sp, r, st), nb = L.bulbs.length;
  if (L.wire) group.add(noRay(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), Math.min(1200, path.length * 2), wireR, 4), wireMatFor(type.wire))));
  if (L.segs.length) {
    const g = new THREE.BufferGeometry().setFromPoints(L.segs);
    group.add(noRay(new THREE.LineSegments(g, lineMat(type.wire))));
  }
  if (!nb) return group;
  for (const part of st.parts) {
    const mesh = noRay(new THREE.InstancedMesh(part.g, part.m, nb));
    if (part.flame) { mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); U.flame = mesh; U.flameY = st.flame; }
    else L.bulbs.forEach((b, i) => mesh.setMatrixAt(i, b.m));
    if (part.gain) { mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nb * 3), 3); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); U.parts.push({ a: mesh.instanceColor, gain: part.gain }); }
    group.add(mesh);
  }
  if (st.bubbles) {
    bubbleGeo ??= sharedG(new THREE.SphereGeometry(1, 6, 4));
    const mesh = noRay(new THREE.InstancedMesh(bubbleGeo, glowMat({ tint: 0, rough: 0.2 }), nb * 4));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nb * 12).fill(1.6), 3);
    U.bubbles = mesh;
    group.add(mesh);
  }
  // per-bulb data as typed arrays (update3d allocates nothing)
  U.n = L.n; U.count = nb;
  U.bi = new Int32Array(nb); U.bs = new Float32Array(nb); U.bh = new Float32Array(nb); U.bc = new Uint8Array(nb); U.frames = new Float32Array(nb * 16);
  const hp = new Float32Array(nb * 3), hw = new Float32Array(nb), gc = new V3(...st.gc);
  L.bulbs.forEach((b, i) => {
    U.bi[i] = b.i; U.bs[i] = b.s / M_PER_U; U.bh[i] = b.h; U.bc[i] = b.c; hw[i] = b.w;
    b.m.toArray(U.frames, i * 16);
    _p.copy(gc).applyMatrix4(b.m).toArray(hp, i * 3);
  });
  addHalo(group, U, hp, r * Math.min(4, type.halo ?? STYLES[type.style].halo ?? 3) * 5, hw, clamp(sp / 0.12, 0.15, 1) * (type.layout ? 0.35 : 1)); // dense strings: dimmer halos or they fog up
  U.dens = clamp(sp / 0.1, 0.35, 1) * (type.layout === 'net' ? 0.4 : type.layout ? 0.55 : 1); // ...and a gentler night boost: hundreds of tiny emitters bloom into fog
  return group;
}

// one material per wire colour / halo size (a handful of fixed values), shared by every strand
const lineMats = new Map(), haloMats = new Map();
const lineMat = (c) => lineMats.get(c) ?? lineMats.set(c, sharedM(new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.85 }))).get(c);
const haloMat = (size) => haloMats.get(size) ?? haloMats.set(size, sharedM(new THREE.PointsMaterial({ size, map: haloTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }))).get(size);
const sharedM = (m) => { m.userData.shared = true; return m; };

/** Soft additive halo per bulb (night bokeh): one Points cloud per string, colours written in update3d. */
function addHalo(group, U, hp, size, hw, strength) {
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
  hg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(hp.length), 3).setUsage(THREE.DynamicDrawUsage));
  const halo = noRay(new THREE.Points(hg, haloMat(size)));
  halo.renderOrder = 2;
  Object.assign(U, { halo: hg.attributes.color, haloObj: halo, hw, hstr: strength });
  group.add(halo);
}

// ---------- per-frame colours ----------
const srgb2lin = (x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
const C = [0, 0, 0];
function hslTo(h, s, l) { // -> C (linear)
  const a = s * Math.min(l, 1 - l);
  for (let j = 0; j < 3; j++) {
    const n = j === 0 ? 0 : j === 1 ? 8 : 4, k = (n + h * 12) % 12;
    C[j] = srgb2lin(l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  }
}
/** Brightness of bulb (i, s, h) into return value, colour into C. */
function bulbColor(U, pattern, f, i, n, s, h, ci, T, seed, bright) {
  const k = f(i, n, s, T, h, seed) * bright;
  if (pattern === 'rainbow') hslTo(frac(s / 650 - T * 0.25), 1, 0.56);
  else if (pattern === 'glow') { const q = U.hsl[ci]; hslTo(frac(q[0] + T * 0.06), Math.max(q[1], 0.8), clamp(q[2], 0.5, 0.64)); }
  else {
    const c = U.cols[ci];
    C[0] = c[0]; C[1] = c[1]; C[2] = c[2];
    if (pattern === 'fireworks' && k > 1) { const w = Math.min(0.6, k - 1); for (let j = 0; j < 3; j++) C[j] += (1 - C[j]) * w; }
  }
  return k;
}
const CAP = 2.6, LCAP = 1.5; // max channel / max luminance of a bulb's emissive
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();

// Pattern time per strand, advanced by dt * speed: T = t * speed would jump the pattern on every Speed slider step.
const phase = new Map(); // item id -> pattern time (survives rebuilds and undo)

function update3d(obj, item, env) {
  const U = obj.userData.lt;
  if (!U || !U.n) return;
  const ha = U.halo.array;
  const o = item.opts, bright = o.brightness ?? 1, seed = item.id | 0;
  const T = (phase.get(seed) ?? 0) + (env.dt || 0) * (o.speed ?? 1);
  phase.set(seed, T);
  const pattern = o.pattern || this.opts.pattern, f = PAT[pattern] || PAT.steady, dark = env.dark;
  // steady colours only change with the room light / brightness: skip rewriting and re-uploading them otherwise
  const sig = pattern === 'steady' ? dark.toFixed(3) + '|' + bright : null;
  const still = sig !== null && U.sig === sig;
  U.sig = sig;
  const dens = U.dens ?? 1, mul = 1 + 1.5 * dark * dens, nc = U.cols.length, capK = 0.45 + 0.55 * dens;
  if (U.rope && !still) {
    const a = U.rope.array, ring = U.ring, segs = U.n - 1, ha = U.halo.array;
    for (let i = 0; i < U.n; i++) {
      const s = (i / segs) * U.total / M_PER_U;
      const k = Math.max(0.04, bulbColor(U, pattern, f, i, U.n, s, hash(seed, i), 0, T, seed, bright)) * 1.5 * mul;
      for (let v = i * ring * 3, e = v + ring * 3; v < e; v += 3) { a[v] = C[0] * k; a[v + 1] = C[1] * k; a[v + 2] = C[2] * k; }
      const hb = k * 0.25 * dark;
      ha[i * 3] = C[0] * hb; ha[i * 3 + 1] = C[1] * hb; ha[i * 3 + 2] = C[2] * hb;
    }
    U.rope.needsUpdate = true;
    U.halo.needsUpdate = true;
    U.haloObj.visible = dark > 0.03;
    return;
  }
  if (U.rope) return;
  const parts = U.parts, np = parts.length, hk = 0.8 * dark * U.hstr, hw = U.hw;
  for (let b = 0; b < (still ? 0 : U.count); b++) {
    const k = Math.max(0.03, bulbColor(U, pattern, f, U.bi[b], U.n, U.bs[b], U.bh[b], U.bc[b] % nc, T, seed, bright));
    const j3 = b * 3, km = k * mul, cmax = capK * Math.min(CAP / Math.max(C[0], C[1], C[2], 1e-3), LCAP / Math.max(0.2126 * C[0] + 0.7152 * C[1] + 0.0722 * C[2], 0.02));
    for (let p = 0; p < np; p++) {
      const a = parts[p].a.array, g = Math.min(km * parts[p].gain, cmax); // capped: huge HDR values make the bloom kernel show as squares
      a[j3] = C[0] * g; a[j3 + 1] = C[1] * g; a[j3 + 2] = C[2] * g;
    }
    const hb = Math.min(k, 1.6) * hk * hw[b];
    ha[j3] = C[0] * hb; ha[j3 + 1] = C[1] * hb; ha[j3 + 2] = C[2] * hb;
  }
  if (!still) {
    for (let p = 0; p < np; p++) parts[p].a.needsUpdate = true;
    U.halo.needsUpdate = true;
  }
  U.haloObj.visible = dark > 0.03;
  if (U.flame) { // flicker: stretch/sway each flame a little
    for (let b = 0; b < U.count; b++) {
      const h = U.bh[b], sy = 0.85 + 0.15 * Math.sin(env.t * 14 + h * 30) + 0.05 * Math.sin(env.t * 23 + h * 7);
      _m2.makeScale(0.9 + 0.1 * Math.sin(env.t * 9 + h * 11), sy, 0.9 + 0.1 * Math.sin(env.t * 9 + h * 11)).setPosition(0.02 * Math.sin(env.t * 6 + h * 17), U.flameY, 0);
      U.flame.setMatrixAt(b, _m.fromArray(U.frames, b * 16).multiply(_m2));
    }
    U.flame.instanceMatrix.needsUpdate = true;
  }
  if (U.bubbles) { // bubbles rising in each tube
    for (let b = 0; b < U.count; b++) {
      _m.fromArray(U.frames, b * 16);
      for (let j = 0; j < 4; j++) {
        const p = frac(T * 0.9 + U.bh[b] + j / 4), s = 0.08 + 0.07 * p;
        _m2.makeScale(s, s, s).setPosition(Math.sin(p * 20 + j) * 0.08, 0.7 + p * 3.3, 0);
        U.bubbles.setMatrixAt(b * 4 + j, _m2.premultiply(_m));
      }
    }
    U.bubbles.instanceMatrix.needsUpdate = true;
  }
}

// ---------- catalogue ----------
const patternChoices = PATTERNS.map((p) => ({ value: p.id, label: p.name }));
const r005 = (v) => Math.max(0.005, Math.round(v * 200) / 200);

function light(d) {
  const sp = r005(d.spacing * M_PER_U); // d.spacing in old 2D units -> metres
  const opts = { turns: d.turns ?? 5.5, from: d.from ?? 0.08, to: d.to ?? 0.97, pattern: d.pattern, speed: 1, brightness: 1, spacing: sp };
  const pick = d.pick ?? 0;
  for (let k = 0; k < pick; k++) opts[k ? 'color' + (k + 1) : 'color'] = d.colors[k];
  const options = [
    { key: 'pattern', label: 'Pattern', type: 'select', choices: patternChoices },
    { key: 'speed', label: 'Speed', type: 'range', min: 0.2, max: 3, step: 0.05 },
    { key: 'brightness', label: 'Brightness', type: 'range', min: 0.2, max: 1.5, step: 0.05 },
    ...(d.layout === 'net' ? [] : [{ key: 'turns', label: 'Turns', type: 'range', min: 1, max: 12, step: 0.25 }]),
    { key: 'spacing', label: d.layout === 'net' ? 'Mesh size (m)' : 'Bulb spacing (m)', type: 'range', min: r005(sp * 0.5), max: r005(sp * 2.5), step: 0.005 },
    { key: 'from', label: 'Start height', type: 'range', min: 0, max: 1, step: 0.01 },
    { key: 'to', label: 'End height', type: 'range', min: 0, max: 1, step: 0.01 },
  ];
  for (let k = 0; k < pick; k++) options.push({ key: k ? 'color' + (k + 1) : 'color', label: pick > 1 ? `Colour ${k + 1}` : 'Colour', type: 'color' });
  return {
    category: 'lights', kind: 'strand', anchor: 'tree', snap: null, unique: false, layer: 'normal', glow: true, size: d.r * M_PER_U,
    wire: '#1f3a22', ...d, pick, opts, options, icon, build3d, update3d, liveOpts: ['pattern', 'speed', 'brightness'],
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
