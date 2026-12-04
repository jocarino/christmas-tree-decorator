// Procedural canvas textures for the room (generated once, cached).
import { TAU, rng, canvasTex } from './util3d.js';

const cache = {};
const once = (key, make) => cache[key] || (cache[key] = make());
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
const speckle = (c, W, H, r, n, amp) => { for (let i = 0; i < n; i++) { const g = r() < 0.5 ? 0 : 255; c.fillStyle = `rgba(${g},${g},${g},${r() * amp})`; c.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); } };

/** Honey floorboards, 2 m × 2 m per tile, boards run along Z. */
export const floor = () => once('floor', () => canvasTex(1024, 1024, (c, W, H) => {
  const r = rng(11), bw = W / 8;
  for (let i = 0; i < 8; i++) {
    let y = -r() * 400;
    while (y < H) {
      const len = 350 + r() * 500, tone = r();
      const col = [138 + tone * 40, 88 + tone * 28, 52 + tone * 18].map((v) => v | 0);
      c.fillStyle = `rgb(${col})`; c.fillRect(i * bw, y, bw, len);
      for (let k = 0; k < 26; k++) { // grain
        c.strokeStyle = `rgba(${r() < 0.5 ? '60,30,12' : '255,220,170'},${0.05 + r() * 0.12})`; c.lineWidth = 0.6 + r() * 1.6;
        const x = i * bw + r() * bw; c.beginPath(); c.moveTo(x, y);
        c.bezierCurveTo(x + (r() - 0.5) * 10, y + len / 3, x + (r() - 0.5) * 10, y + (2 * len) / 3, x + (r() - 0.5) * 6, y + len); c.stroke();
      }
      if (r() < 0.25) { c.fillStyle = 'rgba(60,30,12,0.35)'; c.beginPath(); c.ellipse(i * bw + r() * bw, y + r() * len, 4 + r() * 5, 8 + r() * 8, 0, 0, TAU); c.fill(); }
      c.fillStyle = 'rgba(30,14,6,0.7)'; c.fillRect(i * bw, y, bw, 3);
      y += len;
    }
    c.fillStyle = 'rgba(30,14,6,0.75)'; c.fillRect(i * bw, 0, 3, H);
    c.fillStyle = 'rgba(255,225,180,0.12)'; c.fillRect(i * bw + 3, 0, 2, H);
  }
}));

/** Deep red striped wallpaper with cream sprigs, 0.5 m tile. */
export const wallpaper = () => once('paper', () => canvasTex(256, 256, (c, W, H) => {
  c.fillStyle = '#8e3b2e'; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(105,32,24,0.6)'; c.fillRect(0, 0, 44, H); c.fillRect(128, 0, 44, H);
  c.fillStyle = 'rgba(232,190,120,0.22)'; c.fillRect(44, 0, 3, H); c.fillRect(124, 0, 3, H); c.fillRect(172, 0, 3, H); c.fillRect(252, 0, 3, H);
  const sprig = (x, y, s) => {
    c.fillStyle = 'rgba(255,226,170,0.32)';
    c.beginPath(); c.ellipse(x, y, 4 * s, 10 * s, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(x - 7 * s, y + 7 * s, 3.2 * s, 7 * s, -0.9, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(x + 7 * s, y + 7 * s, 3.2 * s, 7 * s, 0.9, 0, TAU); c.fill();
    c.fillStyle = 'rgba(240,200,110,0.45)'; c.beginPath(); c.arc(x, y - 13 * s, 2.6 * s, 0, TAU); c.fill();
  };
  sprig(86, 50, 1.2); sprig(214, 178, 1.2); sprig(86, 178, 0.8); sprig(214, 50, 0.8);
  speckle(c, W, H, rng(3), 2500, 0.05);
}));

/** Dark wood panelling, 1.2 m tile; the panels occupy the bottom 0.95 m. */
export const wainscot = () => once('wain', () => canvasTex(512, 512, (c, W, H) => {
  c.fillStyle = '#6b4128'; c.fillRect(0, 0, W, H);
  const top = H * (1 - 0.95 / 1.2), ph = H - top;
  const r = rng(5);
  for (let i = 0; i < 2; i++) {
    const x = i * 256 + 26, y = top + ph * 0.18, w = 204, h = ph * 0.66;
    c.fillStyle = 'rgba(0,0,0,0.3)'; rr(c, x - 3, y - 3, w + 6, h + 6, 4); c.fill();
    c.fillStyle = 'rgba(255,220,170,0.14)'; c.fillRect(x - 3, y + h + 1, w + 6, 3);
    const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#80502f'); g.addColorStop(1, '#5e3820');
    c.fillStyle = g; rr(c, x, y, w, h, 3); c.fill();
    for (let k = 0; k < 14; k++) { c.strokeStyle = `rgba(40,20,8,${0.08 + r() * 0.1})`; c.lineWidth = 1; const yy = y + r() * h; c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w, yy + (r() - 0.5) * 6); c.stroke(); }
  }
  speckle(c, W, H, r, 3000, 0.06);
}));

export const grain = () => once('grain', () => canvasTex(256, 256, (c, W, H) => {
  const r = rng(21);
  c.fillStyle = '#d6c2a6'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    c.strokeStyle = `rgba(80,45,20,${0.08 + r() * 0.2})`; c.lineWidth = 0.6 + r() * 2;
    const y = r() * H; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(W / 3, y + (r() - 0.5) * 14, (2 * W) / 3, y + (r() - 0.5) * 14, W, y); c.stroke();
  }
  speckle(c, W, H, r, 1500, 0.06);
}));

export const plaster = () => once('plaster', () => canvasTex(256, 256, (c, W, H) => {
  c.fillStyle = '#e8e2d8'; c.fillRect(0, 0, W, H);
  const r = rng(8);
  for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.05})`; c.beginPath(); c.arc(r() * W, r() * H, 6 + r() * 30, 0, TAU); c.fill(); }
  speckle(c, W, H, r, 4000, 0.08);
}));

/** Brick, 1 m tile. */
export const brick = () => once('brick', () => canvasTex(512, 512, (c, W, H) => {
  const r = rng(13), bh = H / 14, bw = W / 4.5;
  c.fillStyle = '#cbbba4'; c.fillRect(0, 0, W, H);
  for (let row = 0; row < 14; row++) {
    const off = (row % 2) * bw / 2;
    for (let x = -bw; x < W + bw; x += bw) {
      const t = r(), col = [150 + t * 50, 62 + t * 30, 42 + t * 20].map((v) => v | 0);
      c.fillStyle = `rgb(${col})`; rr(c, x + off + 3, row * bh + 3, bw - 6, bh - 6, 3); c.fill();
      c.fillStyle = 'rgba(255,220,180,0.10)'; c.fillRect(x + off + 4, row * bh + 4, bw - 8, 3);
      c.fillStyle = 'rgba(40,10,5,0.18)'; c.fillRect(x + off + 4, row * bh + bh - 7, bw - 8, 3);
    }
  }
  speckle(c, W, H, r, 6000, 0.1);
}));

export const fabric = () => once('fabric', () => canvasTex(128, 128, (c, W, H) => {
  c.fillStyle = '#e4e4e4'; c.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) { c.fillStyle = `rgba(0,0,0,${0.05 + (y % 4) * 0.02})`; c.fillRect(0, y, W, 1); }
  for (let x = 0; x < W; x += 2) { c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(x, 0, 1, H); }
  speckle(c, W, H, rng(4), 900, 0.12);
}, { repeat: [4, 4] }));

export const tartan = () => once('tartan', () => canvasTex(128, 128, (c, W) => {
  c.fillStyle = '#a3192b'; c.fillRect(0, 0, W, W);
  c.globalAlpha = 0.55;
  c.fillStyle = '#123d24'; c.fillRect(0, 40, W, 34); c.fillRect(40, 0, 34, W);
  c.fillStyle = '#0d1d3a'; c.fillRect(0, 50, W, 12); c.fillRect(50, 0, 12, W);
  c.fillStyle = '#f2c94c'; c.fillRect(0, 100, W, 3); c.fillRect(100, 0, 3, W);
  c.fillStyle = '#ffffff'; c.fillRect(0, 20, W, 2); c.fillRect(20, 0, 2, W);
  c.globalAlpha = 1;
}, { repeat: [2, 2] }));

export const plate = () => once('plate', () => canvasTex(128, 128, (c, W) => {
  c.fillStyle = '#f6f3ec'; c.fillRect(0, 0, W, W);
  c.strokeStyle = '#2a4f9a'; c.lineWidth = 6; c.beginPath(); c.arc(64, 64, 58, 0, TAU); c.stroke();
  c.lineWidth = 2; c.beginPath(); c.arc(64, 64, 48, 0, TAU); c.stroke();
  c.fillStyle = '#3b63b8';
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; c.beginPath(); c.arc(64 + Math.cos(a) * 53, 64 + Math.sin(a) * 53, 3, 0, TAU); c.fill(); }
  c.globalAlpha = 0.7; c.beginPath(); c.arc(64, 64, 18, 0, TAU); c.fill();
  c.globalAlpha = 1; c.fillStyle = '#f6f3ec'; c.beginPath(); c.arc(64, 64, 9, 0, TAU); c.fill();
}, { wrap: false }));

export const cardboard = () => once('card', () => canvasTex(128, 128, (c, W, H) => {
  c.fillStyle = '#d8d0c4'; c.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 5) { c.fillStyle = 'rgba(0,0,0,0.04)'; c.fillRect(0, y, W, 2); }
  speckle(c, W, H, rng(9), 700, 0.1);
  c.fillStyle = 'rgba(200,170,110,0.6)'; c.fillRect(54, 0, 20, H);
}));

export const painting = () => once('paint', () => canvasTex(256, 192, (c, W, H) => {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f2b878'); g.addColorStop(0.55, '#f6d9b0'); g.addColorStop(1, '#dfe6ee');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#fff2d0'; c.beginPath(); c.arc(190, 70, 18, 0, TAU); c.fill();
  c.fillStyle = '#c7d3df'; c.beginPath(); c.moveTo(0, 130); c.quadraticCurveTo(90, 95, 160, 125); c.quadraticCurveTo(210, 140, 256, 118); c.lineTo(256, 192); c.lineTo(0, 192); c.fill();
  c.fillStyle = '#f4f7fa'; c.beginPath(); c.moveTo(0, 155); c.quadraticCurveTo(120, 128, 256, 150); c.lineTo(256, 192); c.lineTo(0, 192); c.fill();
  for (const [x, s] of [[30, 1], [55, 0.7], [210, 0.9], [235, 0.6]]) { c.fillStyle = '#2f5a3e'; c.beginPath(); c.moveTo(x, 150 - 60 * s); c.lineTo(x + 18 * s, 152); c.lineTo(x - 18 * s, 152); c.fill(); }
  c.fillStyle = '#a8322a'; c.fillRect(105, 118, 44, 30); c.fillStyle = '#5b2a1c'; c.beginPath(); c.moveTo(100, 120); c.lineTo(127, 100); c.lineTo(154, 120); c.fill();
  c.fillStyle = '#ffd36b'; c.fillRect(114, 126, 9, 9); c.fillRect(131, 126, 9, 9);
}, { wrap: false }));

export const books = () => once('books', () => canvasTex(512, 128, (c, W, H) => {
  const r = rng(17), cols = ['#7a1f24', '#1f4a3a', '#2c3e6b', '#8a6a2a', '#5a2b4a', '#3d5a2a', '#9a4a22', '#e2d2b0'];
  c.fillStyle = '#20140c'; c.fillRect(0, 0, W, H);
  let x = 0;
  while (x < W) {
    const w = 10 + r() * 18, h = H * (0.7 + r() * 0.3), col = cols[(r() * cols.length) | 0];
    if (r() < 0.08) { x += 14; continue; }
    c.fillStyle = col; c.fillRect(x, H - h, w - 1, h);
    c.fillStyle = 'rgba(255,215,120,0.55)'; c.fillRect(x + 2, H - h + 10, w - 5, 2); c.fillRect(x + 2, H - 14, w - 5, 2);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x + w - 3, H - h, 2, h);
    x += w;
  }
}, { wrap: false }));

/** Round rug: red/green/gold medallion (square canvas mapped onto a CircleGeometry). */
export const rug = () => once('rug', () => canvasTex(512, 512, (c) => {
  c.scale(0.5, 0.5); // drawn in 1024 units; 512² is plenty for a 1.75 m disc
  const W = 1024, C = W / 2, ring = (r, col) => { c.fillStyle = col; c.beginPath(); c.arc(C, C, r, 0, TAU); c.fill(); };
  ring(512, '#efe0bd'); ring(498, '#8a2420'); ring(470, '#e2b860'); ring(458, '#2e5a3a'); ring(410, '#e2b860'); ring(402, '#9c2c26');
  c.fillStyle = '#e2b860';
  for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU, x = C + Math.cos(a) * 434, y = C + Math.sin(a) * 434; c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(-12, 0); c.lineTo(0, -9); c.lineTo(12, 0); c.lineTo(0, 9); c.fill(); c.restore(); }
  c.strokeStyle = 'rgba(226,184,96,0.7)'; c.lineWidth = 6; c.beginPath(); c.arc(C, C, 330, 0, TAU); c.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU; c.save(); c.translate(C, C); c.rotate(a);
    c.fillStyle = '#2e5a3a'; c.beginPath(); c.ellipse(0, -220, 44, 90, 0, 0, TAU); c.fill();
    c.fillStyle = '#e2b860'; c.beginPath(); c.ellipse(0, -220, 16, 46, 0, 0, TAU); c.fill(); c.restore();
  }
  ring(120, '#e2b860'); ring(108, '#2e5a3a'); ring(60, '#9c2c26'); ring(30, '#e2b860');
  c.setTransform(1, 0, 0, 1, 0, 0);
  speckle(c, 512, 512, rng(19), 7500, 0.08);
}, { wrap: false }));

/** Window glass: clear in the middle, frosted snowy corners. */
export const frost = () => once('frost', () => canvasTex(256, 256, (c, W, H) => {
  c.fillStyle = 'rgba(200,220,255,0.06)'; c.fillRect(0, 0, W, H);
  for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) {
    const g = c.createRadialGradient(x, y, 0, x, y, 110); g.addColorStop(0, 'rgba(245,250,255,0.85)'); g.addColorStop(0.45, 'rgba(235,245,255,0.35)'); g.addColorStop(1, 'rgba(235,245,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  const g = c.createLinearGradient(0, H, 0, H - 60); g.addColorStop(0, 'rgba(250,252,255,0.9)'); g.addColorStop(1, 'rgba(250,252,255,0)');
  c.fillStyle = g; c.fillRect(0, H - 60, W, 60);
}, { wrap: false }));

/** Snowy night outside the window. */
export const night = () => once('night', () => canvasTex(1024, 512, (c, W, H) => {
  const r = rng(23);
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1533'); g.addColorStop(0.5, '#1f3264'); g.addColorStop(0.72, '#3f5590'); g.addColorStop(1, '#5a6ea4');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; const s = r() < 0.1 ? 2 : 1.2; c.fillRect(r() * W, r() * H * 0.55, s, s); }
  const mx = W * 0.58, my = H * 0.3;
  const mg = c.createRadialGradient(mx, my, 10, mx, my, 120); mg.addColorStop(0, 'rgba(255,250,220,0.55)'); mg.addColorStop(1, 'rgba(255,250,220,0)');
  c.fillStyle = mg; c.fillRect(0, 0, W, H);
  c.fillStyle = '#fbf6de'; c.beginPath(); c.arc(mx, my, 26, 0, TAU); c.fill();
  c.fillStyle = 'rgba(200,200,180,0.35)'; c.beginPath(); c.arc(mx - 8, my - 5, 6, 0, TAU); c.arc(mx + 9, my + 7, 4, 0, TAU); c.fill();
  // hills
  const hill = (y0, amp, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 16) c.lineTo(x, y0 + Math.sin(x * 0.006 + amp) * 22 + Math.sin(x * 0.017) * 8); c.lineTo(W, H); c.fill(); };
  hill(H * 0.6, 1, '#8fa6cf'); hill(H * 0.7, 3, '#b9c8e6'); hill(H * 0.8, 5, '#dfe8f8');
  // pines with snow
  for (let i = 0; i < 34; i++) {
    const x = r() * W, base = H * (0.62 + r() * 0.25), s = 0.5 + r() * 0.9;
    c.fillStyle = '#16263f';
    for (let k = 0; k < 4; k++) { const y = base - k * 18 * s; c.beginPath(); c.moveTo(x, y - 30 * s); c.lineTo(x + (22 - k * 4) * s, y); c.lineTo(x - (22 - k * 4) * s, y); c.fill(); }
    c.fillStyle = 'rgba(235,242,255,0.8)';
    for (let k = 0; k < 4; k++) { const y = base - k * 18 * s; c.beginPath(); c.moveTo(x, y - 30 * s); c.lineTo(x + 8 * s, y - 18 * s); c.lineTo(x - 8 * s, y - 18 * s); c.fill(); }
  }
  // distant cottage with a warm window
  const hx = W * 0.36, hy = H * 0.66;
  c.fillStyle = '#2a2236'; c.fillRect(hx, hy, 60, 34); c.beginPath(); c.moveTo(hx - 8, hy); c.lineTo(hx + 30, hy - 26); c.lineTo(hx + 68, hy); c.fill();
  c.fillStyle = '#eef3ff'; c.beginPath(); c.moveTo(hx - 8, hy); c.lineTo(hx + 30, hy - 26); c.lineTo(hx + 68, hy); c.lineTo(hx + 60, hy - 4); c.lineTo(hx + 30, hy - 20); c.lineTo(hx, hy - 4); c.fill();
  c.fillStyle = '#ffc86a'; c.fillRect(hx + 10, hy + 10, 12, 12); c.fillRect(hx + 38, hy + 10, 12, 12);
}, { wrap: false }));

export const glow = () => once('glow', () => canvasTex(128, 128, (c, W) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(0.6, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, W);
}, { wrap: false }));

export const dot = () => once('dot', () => canvasTex(32, 32, (c) => {
  const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 32, 32);
}, { wrap: false }));

export const sparkle = () => once('sparkle', () => canvasTex(64, 64, (c) => {
  c.translate(32, 32);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, rad = i % 2 ? 6 : 32; c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } c.fill();
}, { wrap: false }));

export const flame = () => once('flame', () => canvasTex(64, 128, (c, W, H) => {
  // layered soft teardrops: red edge → orange → yellow-white core
  c.filter = 'blur(4px)';
  for (const [s, col] of [[1, 'rgba(255,60,10,0.55)'], [0.78, 'rgba(255,140,30,0.8)'], [0.5, 'rgba(255,220,120,0.95)'], [0.28, 'rgba(255,255,230,1)']]) {
    c.save(); c.translate(W / 2, H - 4); c.scale(s, s * 0.95 + 0.05);
    c.fillStyle = col; c.beginPath(); c.moveTo(0, -118); c.bezierCurveTo(14, -80, 28, -44, 24, -22); c.bezierCurveTo(18, 0, -18, 0, -24, -22); c.bezierCurveTo(-28, -44, -14, -80, 0, -118); c.fill();
    c.restore();
  }
  c.filter = 'none';
}, { wrap: false }));

export const arrow = () => once('arrow', () => canvasTex(128, 128, (c) => {
  c.translate(64, 64);
  c.beginPath(); c.moveTo(-18, -54); c.lineTo(18, -54); c.lineTo(18, 0); c.lineTo(42, 0); c.lineTo(0, 54); c.lineTo(-42, 0); c.lineTo(-18, 0); c.closePath();
  c.lineJoin = 'round'; c.lineWidth = 10; c.strokeStyle = 'rgba(70,35,5,0.9)'; c.stroke();
  const g = c.createLinearGradient(0, -54, 0, 54); g.addColorStop(0, '#fff2b0'); g.addColorStop(1, '#f2a91a');
  c.fillStyle = g; c.fill();
}, { wrap: false }));

export const label = (text) => once('label|' + text, () => canvasTex(512, 128, (c, W, H) => {
  c.font = 'bold 50px Georgia, "Times New Roman", serif';
  const tw = Math.min(W - 24, c.measureText(text).width + 56), x = (W - tw) / 2;
  c.fillStyle = 'rgba(52,26,14,0.9)'; rr(c, x, 18, tw, H - 36, 26); c.fill();
  c.lineWidth = 5; c.strokeStyle = '#e8b54a'; rr(c, x + 4, 22, tw - 8, H - 44, 22); c.stroke();
  c.fillStyle = '#fff4e0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2, H / 2 + 2, W - 60);
}, { wrap: false }));

/** Equirectangular warm-room panorama for PMREM reflections. */
export const envPano = () => once('envpano', () => canvasTex(256, 128, (c, W, H) => {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#f2e2c4'); g.addColorStop(0.3, '#d9bf98'); g.addColorStop(0.36, '#8e3b2e'); g.addColorStop(0.62, '#7a3326'); g.addColorStop(0.66, '#5a3420'); g.addColorStop(1, '#3a2416');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#9fb2e8'; c.fillRect(W * 0.72, H * 0.3, 18, 22);          // window
  const f = c.createRadialGradient(W * 0.6, H * 0.6, 0, W * 0.6, H * 0.6, 20); f.addColorStop(0, '#ffd08a'); f.addColorStop(1, 'rgba(255,140,40,0)');
  c.fillStyle = f; c.fillRect(0, 0, W, H);                                  // fire
  c.fillStyle = '#fff3d6'; c.fillRect(W * 0.2, H * 0.05, 30, 8);              // ceiling light
}, { wrap: false }));

// ---------- extra locations ----------
/** Stacked round logs (cabin walls), 1 m tile, logs run along U. */
export const logs = () => once('logs', () => canvasTex(256, 256, (c, W, H) => {
  const r = rng(41), n = 4, lh = H / n;
  for (let i = 0; i < n; i++) {
    const y = i * lh, g = c.createLinearGradient(0, y, 0, y + lh);
    g.addColorStop(0, '#3e2414'); g.addColorStop(0.18, '#8a5a34'); g.addColorStop(0.5, '#a4703f'); g.addColorStop(0.82, '#7a4c2a'); g.addColorStop(1, '#2e190c');
    c.fillStyle = g; c.fillRect(0, y, W, lh);
    for (let k = 0; k < 10; k++) { c.strokeStyle = `rgba(50,25,10,${0.1 + r() * 0.15})`; c.lineWidth = 1; const yy = y + 8 + r() * (lh - 16); c.beginPath(); c.moveTo(0, yy); c.lineTo(W, yy + (r() - 0.5) * 4); c.stroke(); }
    c.fillStyle = 'rgba(240,230,210,0.5)'; c.fillRect(0, y + lh - 3, W, 3); // chinking
  }
  speckle(c, W, H, r, 1500, 0.06);
}));

/** Vertical boards (tinted by the material colour), 1 m tile. */
export const planks = () => once('planks', () => canvasTex(256, 256, (c, W, H) => {
  const r = rng(43), n = 6, bw = W / n;
  for (let i = 0; i < n; i++) {
    const t = 200 + r() * 40 | 0; c.fillStyle = `rgb(${t},${t - 8},${t - 20})`; c.fillRect(i * bw, 0, bw, H);
    for (let k = 0; k < 12; k++) { c.strokeStyle = `rgba(60,35,15,${0.06 + r() * 0.12})`; c.lineWidth = 0.6 + r(); const x = i * bw + r() * bw; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + (r() - 0.5) * 6, H / 3, x + (r() - 0.5) * 6, (2 * H) / 3, x, H); c.stroke(); }
    c.fillStyle = 'rgba(30,15,5,0.55)'; c.fillRect(i * bw, 0, 2, H);
    c.fillStyle = 'rgba(30,15,5,0.6)'; c.beginPath(); c.arc(i * bw + bw / 2, 20, 2, 0, TAU); c.arc(i * bw + bw / 2, H - 20, 2, 0, TAU); c.fill(); // nails
  }
}));

/** Black-and-cream checkerboard lino, 0.6 m tile. */
export const checker = () => once('checker', () => canvasTex(256, 256, (c, W, H) => {
  const n = 4, s = W / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { c.fillStyle = (i + j) % 2 ? '#2d2a2e' : '#f1e8d6'; c.fillRect(i * s, j * s, s, s); }
  speckle(c, W, H, rng(45), 2500, 0.06);
}));

/** Pale blue kitchen tiles with a little flower, 0.5 m tile. */
export const tiles = () => once('tiles', () => canvasTex(256, 256, (c, W, H) => {
  const n = 4, s = W / n;
  c.fillStyle = '#f4efe4'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    c.fillStyle = '#d7e5ec'; rr(c, i * s + 3, j * s + 3, s - 6, s - 6, 4); c.fill();
    c.fillStyle = '#5f8fb0'; for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(i * s + s / 2 + Math.cos(k * TAU / 4) * 7, j * s + s / 2 + Math.sin(k * TAU / 4) * 7, 5, 3, k * TAU / 4, 0, TAU); c.fill(); }
    c.fillStyle = '#e8b54a'; c.beginPath(); c.arc(i * s + s / 2, j * s + s / 2, 3, 0, TAU); c.fill();
  }
}));

/** Red-and-cream stripes (awnings, candy cane posts). */
export const stripes = () => once('stripes', () => canvasTex(128, 128, (c, W, H) => {
  for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#f6ecd8' : '#b3202a'; c.fillRect(i * W / 4, 0, W / 4, H); }
}));

/** Stormy night sea with a snowy far shore, wrapped round the lighthouse lantern room. */
export const sea = () => once('sea', () => canvasTex(1024, 256, (c, W, H) => {
  const r = rng(47);
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1533'); g.addColorStop(0.5, '#28406e'); g.addColorStop(0.56, '#1a2c4c'); g.addColorStop(1, '#0d1a30');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 180; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; c.fillRect(r() * W, r() * H * 0.45, 1.3, 1.3); }
  c.fillStyle = '#c9d6ee'; for (let x = 0; x < W; x += 8) c.fillRect(x, H * 0.5 - 4 - Math.abs(Math.sin(x * 0.01)) * 10, 8, 14); // far snowy shore
  for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(200,220,255,${0.15 + r() * 0.3})`; c.lineWidth = 1; const x = r() * W, y = H * 0.58 + r() * H * 0.42; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 10, y - 3, x + 20 + r() * 20, y); c.stroke(); }
}, { wrap: true }));
