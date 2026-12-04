// Flat cut-out ornaments (wood / painted / glitter / gold foil / acrylic) that can carry a photo.
// Every shape is ONE Path2D in a unit box (-50..50) used for fill, image clip, border and shadow.
// Drawing happens in unit space (ctx.scale(size / 50)), so pixel widths are divided by k.
// In 3D (ornaments3d.js) the same outline is extruded into a slab and the face is painted by drawFace().
import { buildOrnament3d, updateOrnament3d } from './ornaments3d.js';

import { TAU } from './draw-utils.js';

const poly = (pts) => 'M' + pts.map((p) => p.map((n) => n.toFixed(2)).join(' ')).join(' L') + 'Z';
const ngon = (n, r, rot = -Math.PI / 2, cx = 0, cy = 0, r2 = null) => {
  const pts = [];
  const m = r2 ? n * 2 : n;
  for (let i = 0; i < m; i++) {
    const a = rot + (i * TAU) / m, rr = r2 && i % 2 ? r2 : r;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return poly(pts);
};
const circle = (cx, cy, r) => `M${cx + r} ${cy} A${r} ${r} 0 1 1 ${cx - r} ${cy} A${r} ${r} 0 1 1 ${cx + r} ${cy}Z`;
// rotated bar from radius r0 to r1 along angle a, width w (all same winding so nonzero unions don't cancel)
const bar = (a, r0, r1, w, ox = 0, oy = 0) => {
  const c = Math.cos(a), s = Math.sin(a), nx = -s * w / 2, ny = c * w / 2;
  return poly([[ox + c * r0 + nx, oy + s * r0 + ny], [ox + c * r1 + nx, oy + s * r1 + ny], [ox + c * r1 - nx, oy + s * r1 - ny], [ox + c * r0 - nx, oy + s * r0 - ny]]);
};

function snowflakePath() {
  let d = ngon(6, 13, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6 - Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    d += bar(a, 0, 48, 8);
    for (const [r, len] of [[24, 15], [36, 10]]) for (const sg of [-1, 1]) d += bar(a + sg * 0.8, 0, len, 6, ca * r, sa * r);
  }
  return d;
}

// ---------- decorative details (unit coords, already clipped to the shape) ----------
const dots = (ctx, list, r) => list.forEach(([x, y, c]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); });
const line = (ctx, color, w, fn) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); fn(); ctx.stroke(); };
const squiggle = (ctx, x0, x1, y, amp = 3, n = 4) => {
  ctx.moveTo(x0, y);
  for (let i = 1; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; ctx.quadraticCurveTo(x - (x1 - x0) / n / 2, y + (i % 2 ? -amp : amp), x, y); }
};
function cuff(ctx, y0, y1) {
  ctx.fillStyle = '#fbfbf7'; ctx.fillRect(-60, y0, 120, y1 - y0);
  ctx.fillStyle = 'rgba(190,200,215,.55)';
  for (let x = -54; x < 56; x += 9) for (let y = y0 + 4; y < y1; y += 7) { ctx.beginPath(); ctx.arc(x + ((y | 0) % 2) * 4, y, 2.4, 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.fillRect(-60, y1 - 1.5, 120, 1.5);
}

const SHAPES = [
  { id: 'heart', name: 'Heart', fill: '#d6203a', frame: '#ffffff', finish: 'painted', border: 2.5, top: [0, -32],
    d: 'M0 44 C-22 28 -50 8 -50 -16 C-50 -36 -32 -48 -18 -46 C-8 -45 -2 -38 0 -30 C2 -38 8 -45 18 -46 C32 -48 50 -36 50 -16 C50 8 22 28 0 44Z',
    details(ctx, path) {
      ctx.save(); ctx.translate(0, -1); ctx.scale(0.8, 0.8);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.stroke(path);
      ctx.restore();
    } },
  { id: 'star', name: 'Gold Star', fill: '#e8b730', frame: '#a8780e', finish: 'gold', border: 1.5, top: [0, -46],
    d: ngon(5, 52, -Math.PI / 2, 0, 4, 22),
    details(ctx) {
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 5, b = a + TAU / 10;
        ctx.fillStyle = 'rgba(255,255,255,.22)';
        ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(Math.cos(a) * 52, 4 + Math.sin(a) * 52); ctx.lineTo(Math.cos(b) * 22, 4 + Math.sin(b) * 22); ctx.fill();
      }
    } },
  { id: 'wood-slice', name: 'Wood Slice', fill: '#e2b77e', frame: '#7a4b25', finish: 'wood', border: 4, top: [0, -46],
    d: circle(0, 0, 46),
    details(ctx) {
      for (let r = 6; r < 46; r += 6 + (r % 4)) line(ctx, 'rgba(120,70,30,.28)', 1.4, () => ctx.ellipse(2, 1, r, r * 0.94, 0.3, 0, TAU));
      dots(ctx, [[2, 1, '#9a6334']], 2.5);
    } },
  { id: 'bell', name: 'Bell', fill: '#e2b13c', frame: '#8f6a14', finish: 'gold', border: 1.5, top: [0, -48],
    d: 'M0 -48 C-6 -48 -9 -44 -9 -40 C-26 -36 -32 -20 -32 -2 C-32 16 -36 26 -46 34 L46 34 C36 26 32 16 32 -2 C32 -20 26 -36 9 -40 C9 -44 6 -48 0 -48Z' + 'M10 40 A10 10 0 1 0 -10 40 A10 10 0 1 0 10 40Z',
    details(ctx) {
      line(ctx, 'rgba(120,80,10,.55)', 2.2, () => { ctx.moveTo(-36, 22); ctx.quadraticCurveTo(0, 28, 36, 22); });
      line(ctx, 'rgba(255,255,255,.5)', 3, () => { ctx.moveTo(-18, -26); ctx.quadraticCurveTo(-24, -6, -22, 14); });
      ctx.fillStyle = '#c42a2a'; ctx.beginPath(); ctx.ellipse(-10, -40, 9, 5, -0.4, 0, TAU); ctx.ellipse(10, -40, 9, 5, 0.4, 0, TAU); ctx.fill();
      dots(ctx, [[0, -40, '#8e1616']], 3.5);
    } },
  { id: 'stocking', name: 'Stocking', fill: '#c8202f', frame: '#ffffff', finish: 'painted', border: 2, top: [-2, -50],
    d: 'M-28 -50 H24 V-31 H18 V6 C18 13 23 17 31 19 C46 23 51 34 47 42 C43 50 30 50 18 46 L-8 36 C-26 30 -30 18 -26 4 L-22 -31 H-28Z',
    details(ctx) {
      cuff(ctx, -52, -31);
      ctx.fillStyle = '#1f7a3a';
      ctx.beginPath(); ctx.arc(38, 36, 15, 0, TAU); ctx.fill();
      for (let i = 0; i < 3; i++) dots(ctx, [[-14 + i * 12, -10 + i * 14, '#fff']], 2.4);
    } },
  { id: 'gingerbread', name: 'Gingerbread Man', fill: '#b86a32', frame: '#7a3f17', finish: 'painted', border: 1.5, top: [0, -48],
    d: 'M16 -32 A16 16 0 1 1 -16 -32 A16 16 0 1 1 16 -32Z' +
      'M-10 -19 L10 -19 C24 -19 40 -17 44 -11 C48 -3 40 1 32 -1 L16 -3 C16 9 18 15 22 25 L32 39 C36 47 26 51 20 45 L6 29 C2 25 -2 25 -6 29 L-20 45 C-26 51 -36 47 -32 39 L-22 25 C-18 15 -16 9 -16 -3 L-32 -1 C-40 1 -48 -3 -44 -11 C-40 -17 -24 -19 -10 -19Z',
    details(ctx) {
      const ice = '#fffaf2';
      dots(ctx, [[-6, -35, '#2b170a'], [6, -35, '#2b170a']], 2.6);
      line(ctx, ice, 2.2, () => ctx.arc(0, -31, 7, 0.3, Math.PI - 0.3));
      line(ctx, ice, 2.4, () => { squiggle(ctx, 36, 36.1, -10, 6, 1); squiggle(ctx, -36.1, -36, -10, 6, 1); });
      line(ctx, ice, 2.4, () => { ctx.moveTo(34, -15); ctx.quadraticCurveTo(29, -9, 34, -3); ctx.moveTo(-34, -15); ctx.quadraticCurveTo(-39, -9, -34, -3); });
      line(ctx, ice, 2.4, () => { ctx.moveTo(19, 37); ctx.quadraticCurveTo(26, 34, 30, 41); ctx.moveTo(-19, 37); ctx.quadraticCurveTo(-26, 34, -30, 41); });
      dots(ctx, [[0, -8, '#e0283a'], [0, 3, '#22a04a'], [0, 14, '#e0283a']], 3.4);
    } },
  { id: 'snowflake', name: 'Snowflake', fill: '#ffffff', frame: '#9fd3f5', finish: 'glitter', border: 2, top: [0, -48],
    d: snowflakePath(),
    details(ctx) { dots(ctx, [[0, 0, '#cfe9fb']], 7); } },
  { id: 'tree', name: 'Little Tree', fill: '#1e8a46', frame: '#0d4d25', finish: 'painted', border: 2, top: [0, -50],
    d: 'M0 -50 L18 -25 L9 -25 L28 1 L15 1 L36 27 L7 27 L7 42 L-7 42 L-7 27 L-36 27 L-15 1 L-28 1 L-9 -25 L-18 -25Z',
    details(ctx) {
      ctx.fillStyle = '#7a4a22'; ctx.fillRect(-7, 27, 14, 16);
      line(ctx, '#fff6d6', 2, () => { ctx.moveTo(-12, -16); ctx.quadraticCurveTo(0, -8, 12, -18); ctx.moveTo(-22, 10); ctx.quadraticCurveTo(0, 20, 22, 8); });
      dots(ctx, [[-6, -30, '#ffd23a'], [5, -14, '#e03040'], [-10, -2, '#46a8ff'], [12, 2, '#ffd23a'], [-18, 20, '#e03040'], [4, 18, '#46a8ff'], [22, 21, '#ff9a2e']], 3);
    } },
  { id: 'candy-cane', name: 'Candy Cane', fill: '#fbfbf7', frame: '#b8182a', finish: 'painted', border: 1.5, top: [0, -50],
    d: 'M11 43 L11 -25 A11 11 0 0 0 -11 -25 L-11 -9 A7 7 0 0 1 -25 -9 L-25 -25 A25 25 0 0 1 25 -25 L25 43 A7 7 0 0 1 11 43Z',
    details(ctx) {
      ctx.fillStyle = '#d61f33';
      for (let y = -90; y < 70; y += 16) { ctx.beginPath(); ctx.moveTo(-40, y); ctx.lineTo(40, y - 30); ctx.lineTo(40, y - 22); ctx.lineTo(-40, y + 8); ctx.fill(); }
      ctx.fillStyle = 'rgba(30,140,70,.9)';
      for (let y = -78; y < 80; y += 32) { ctx.beginPath(); ctx.moveTo(-40, y); ctx.lineTo(40, y - 30); ctx.lineTo(40, y - 28); ctx.lineTo(-40, y + 2); ctx.fill(); }
    } },
  { id: 'photo-frame', name: 'Photo Frame', fill: '#fdf6e6', frame: '#8a5a2b', finish: 'wood', border: 5, top: [0, -46],
    d: 'M-38 -46 H38 V46 H-38Z',
    details(ctx) {
      line(ctx, '#d9a441', 2, () => ctx.rect(-30, -38, 60, 76));
      ctx.fillStyle = '#d7ecf8'; ctx.fillRect(-26, -34, 52, 50);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-26, 16); ctx.lineTo(-8, -6); ctx.lineTo(4, 6); ctx.lineTo(12, -2); ctx.lineTo(26, 16); ctx.fill();
      dots(ctx, [[14, -20, '#ffd23a']], 5);
      ctx.fillStyle = '#8a5a2b'; ctx.font = 'italic bold 9px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('Noel', 0, 31);
    } },
  { id: 'rounded-square', name: 'Tile', fill: '#167a7a', frame: '#f4f1e8', finish: 'painted', border: 2.5, top: [0, -42],
    d: 'M-30 -42 H30 A12 12 0 0 1 42 -30 V30 A12 12 0 0 1 30 42 H-30 A12 12 0 0 1 -42 30 V-30 A12 12 0 0 1 -30 -42Z',
    details(ctx) {
      line(ctx, '#fff', 3, () => {
        for (let i = 0; i < 6; i++) {
          const a = (i * TAU) / 6, c = Math.cos(a), s = Math.sin(a);
          ctx.moveTo(0, 0); ctx.lineTo(c * 26, s * 26);
          ctx.moveTo(c * 15, s * 15); ctx.lineTo(c * 15 + Math.cos(a + 0.8) * 8, s * 15 + Math.sin(a + 0.8) * 8);
          ctx.moveTo(c * 15, s * 15); ctx.lineTo(c * 15 + Math.cos(a - 0.8) * 8, s * 15 + Math.sin(a - 0.8) * 8);
        }
      });
      dots(ctx, [[-32, -32, '#fff'], [32, -32, '#fff'], [-32, 32, '#fff'], [32, 32, '#fff']], 2.2);
    } },
  { id: 'medallion', name: 'Medallion', fill: '#fdf3df', frame: '#c99a2e', finish: 'gold', border: 4, top: [0, -48],
    d: 'M36 0 A36 48 0 1 1 -36 0 A36 48 0 1 1 36 0Z',
    details(ctx) {
      for (const [a, x] of [[-0.6, -8], [0.6, 8]]) {
        ctx.save(); ctx.translate(x, 0); ctx.rotate(a); ctx.fillStyle = '#2b8a3e';
        ctx.beginPath(); ctx.ellipse(0, -2, 7, 18, 0, 0, TAU); ctx.fill();
        line(ctx, 'rgba(255,255,255,.4)', 1, () => { ctx.moveTo(0, -18); ctx.lineTo(0, 14); });
        ctx.restore();
      }
      dots(ctx, [[-4, 12, '#d0202e'], [4, 12, '#d0202e'], [0, 6, '#d0202e']], 4.2);
    } },
  { id: 'mitten', name: 'Mitten', fill: '#2659b8', frame: '#ffffff', finish: 'painted', border: 2, top: [-4, -48],
    d: 'M-30 -48 H22 V-14 C27 -22 38 -21 40 -11 C42 -1 34 7 26 15 C26 36 12 48 -4 48 C-22 48 -33 36 -32 14 L-30 -14 V-48Z',
    details(ctx) {
      cuff(ctx, -50, -28);
      ctx.fillStyle = '#fff';
      for (const [x, y] of [[-14, -6], [4, -6], [-5, 10], [-14, 26], [4, 26]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-3.5, -3.5, 7, 7); ctx.restore(); }
    } },
  { id: 'house', name: 'Cosy House', fill: '#b5312c', frame: '#5a1a14', finish: 'painted', border: 1.5, top: [0, -48],
    d: 'M0 -48 L44 -8 L34 -8 L34 44 L-34 44 L-34 -8 L-44 -8Z' + 'M18 -42 H30 V-18 H18Z',
    details(ctx) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(0, -50); ctx.lineTo(46, -8); ctx.quadraticCurveTo(38, -1, 32, -8); ctx.quadraticCurveTo(24, -2, 18, -10); ctx.quadraticCurveTo(8, -2, 0, -10);
      ctx.quadraticCurveTo(-8, -2, -16, -10); ctx.quadraticCurveTo(-26, -2, -32, -8); ctx.quadraticCurveTo(-38, -1, -46, -8); ctx.fill();
      ctx.fillRect(16, -46, 16, 6);
      ctx.fillStyle = '#5a2e14'; ctx.beginPath(); ctx.roundRect(-8, 16, 16, 28, [8, 8, 0, 0]); ctx.fill();
      ctx.fillStyle = '#ffd56a'; ctx.fillRect(-26, 4, 14, 14); ctx.fillRect(12, 4, 14, 14);
      line(ctx, '#5a1a14', 1.5, () => { ctx.moveTo(-19, 4); ctx.lineTo(-19, 18); ctx.moveTo(-26, 11); ctx.lineTo(-12, 11); ctx.moveTo(19, 4); ctx.lineTo(19, 18); ctx.moveTo(12, 11); ctx.lineTo(26, 11); });
      line(ctx, '#2f8a3e', 3, () => ctx.arc(0, 3, 5, 0, TAU));
    } },
  { id: 'moon', name: 'Crescent Moon', fill: '#f6dc7a', frame: '#c9a43a', finish: 'glitter', border: 1.5, top: [12, -45],
    d: 'M28 -45 A46 46 0 1 0 28 45 A54 54 0 0 1 28 -45Z',
    details(ctx) {
      line(ctx, '#8a6a1c', 2, () => { ctx.moveTo(-26, -6); ctx.quadraticCurveTo(-20, 0, -14, -6); });
      dots(ctx, [[-24, 8, 'rgba(240,120,110,.5)']], 4);
    } },
  { id: 'bulb', name: 'Bauble Silhouette', fill: '#7a2fb0', frame: '#e8c45a', finish: 'acrylic', border: 1.5, top: [0, -48],
    d: circle(0, 8, 40) + 'M-10 -48 H10 V-30 H-10Z',
    details(ctx) {
      ctx.fillStyle = '#d8b04a'; ctx.fillRect(-12, -48, 24, 16);
      line(ctx, '#f2d36b', 3, () => { ctx.moveTo(-40, 8); for (let x = -40; x <= 40; x += 10) ctx.lineTo(x, 8 + ((x / 10) % 2 ? -6 : 6)); });
      dots(ctx, [[-24, -10, '#f2d36b'], [0, -18, '#f2d36b'], [24, -10, '#f2d36b'], [-20, 28, '#f2d36b'], [0, 36, '#f2d36b'], [20, 28, '#f2d36b']], 3);
    } },
  { id: 'hexagon', name: 'Ice Hexagon', fill: '#9ad8f2', frame: '#e8f7ff', finish: 'acrylic', border: 2, top: [0, -48],
    d: ngon(6, 48),
    details(ctx) {
      line(ctx, 'rgba(255,255,255,.85)', 2.2, () => { for (let i = 0; i < 3; i++) { const a = (i * TAU) / 6 + Math.PI / 6; ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 30); ctx.lineTo(-Math.cos(a) * 30, -Math.sin(a) * 30); } });
      line(ctx, 'rgba(255,255,255,.6)', 1.5, () => ctx.arc(0, 0, 12, 0, TAU));
    } },
  { id: 'diamond', name: 'Diamond', fill: '#1d6e46', frame: '#d9b44a', finish: 'gold', border: 3, top: [0, -50],
    d: 'M0 -50 L36 0 L0 50 L-36 0Z',
    details(ctx) {
      line(ctx, '#d9b44a', 1.5, () => { ctx.moveTo(0, -36); ctx.lineTo(26, 0); ctx.lineTo(0, 36); ctx.lineTo(-26, 0); ctx.closePath(); });
      dots(ctx, [[0, 0, '#c82434']], 6);
      dots(ctx, [[0, -20, '#f6e7b0'], [0, 20, '#f6e7b0'], [-14, 0, '#f6e7b0'], [14, 0, '#f6e7b0']], 2);
    } },
  { id: 'cloud', name: 'Snow Cloud', fill: '#f4f8ff', frame: '#b7c9e2', finish: 'glitter', border: 2, top: [4, -27],
    d: 'M-34 30 C-50 30 -54 8 -40 2 C-44 -14 -26 -24 -14 -16 C-10 -34 18 -36 22 -14 C36 -20 50 -6 42 6 C54 12 50 30 36 30Z',
    details(ctx) {
      dots(ctx, [[-14, 6, '#334'], [12, 6, '#334']], 2.6);
      line(ctx, '#334', 2, () => ctx.arc(-1, 9, 6, 0.4, Math.PI - 0.4));
      dots(ctx, [[-24, 14, 'rgba(255,140,150,.5)'], [22, 14, 'rgba(255,140,150,.5)']], 4);
    } },
];

// ---------- shared options ----------
const FINISHES = [
  { value: 'wood', label: 'Wood' }, { value: 'painted', label: 'Painted' }, { value: 'glitter', label: 'Glitter' },
  { value: 'gold', label: 'Gold foil' }, { value: 'acrylic', label: 'Acrylic / glass' },
];
const OPTIONS = [
  { key: 'image', label: 'Your photo / logo', type: 'image' },
  { key: 'fit', label: 'Image fit', type: 'select', choices: [{ value: 'cover', label: 'Cover' }, { value: 'contain', label: 'Contain' }, { value: 'stretch', label: 'Stretch' }] },
  { key: 'zoom', label: 'Zoom', type: 'range', min: 1, max: 4, step: 0.01 },
  { key: 'offsetX', label: 'Image X', type: 'range', min: -1, max: 1, step: 0.01 },
  { key: 'offsetY', label: 'Image Y', type: 'range', min: -1, max: 1, step: 0.01 },
  { key: 'fill', label: 'Background', type: 'color' },
  { key: 'frame', label: 'Border colour', type: 'color' },
  { key: 'border', label: 'Border width', type: 'range', min: 0, max: 8, step: 0.5 },
  { key: 'finish', label: 'Finish', type: 'select', choices: FINISHES },
  { key: 'text', label: 'Text', type: 'text' },
];

// ---------- rendering ----------
const rand = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const BOX = [-50, -50, 100, 100]; // image fit box (every shape is authored to fill it)

function drawImage(ctx, img, o) {
  const [bx, by, bw, bh] = BOX, z = o.zoom || 1;
  let w = bw, h = bh;
  if (o.fit !== 'stretch') {
    const k = (o.fit === 'contain' ? Math.min : Math.max)(bw / img.naturalWidth, bh / img.naturalHeight);
    w = img.naturalWidth * k; h = img.naturalHeight * k;
  }
  w *= z; h *= z;
  const x = bx + (bw - w) / 2 + (o.offsetX || 0) * bw / 2, y = by + (bh - h) / 2 + (o.offsetY || 0) * bh / 2;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x, y, w, h);
}

function goldGrad(ctx, t) {
  const s = (t * 0.25) % 1, g = ctx.createLinearGradient(-60 + s * 40, -60, 60 + s * 40, 60);
  [['#7a5512', 0], ['#f9e7a2', 0.22], ['#b8892a', 0.45], ['#fff4c4', 0.62], ['#9a7020', 0.82], ['#e8c860', 1]].forEach(([c, p]) => g.addColorStop(p, c));
  return g;
}

function sparkle(ctx, x, y, r, a) {
  ctx.globalAlpha = a; ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.25, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.25, y); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x, y + r * 0.25); ctx.lineTo(x + r, y); ctx.lineTo(x, y - r * 0.25); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawHanger(ctx, [hx, hy]) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#6e0c18'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(hx, hy - 15, 6.5, 14, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#d4243a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(hx, hy - 15, 6.5, 14, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(hx, hy - 15, 6.5, 14, 0, Math.PI * 1.05, Math.PI * 1.45); ctx.stroke();
  // little knot / eyelet where the ribbon meets the ornament
  const g = ctx.createRadialGradient(hx - 1, hy - 2, 0.5, hx, hy - 1, 4.5);
  g.addColorStop(0, '#fff3c0'); g.addColorStop(1, '#a07818');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hx, hy - 1, 4, 0, TAU); ctx.fill();
  ctx.restore();
}

// Face contents; caller has clipped to the shape path (unit space).
function drawSurface(ctx, shape, o, img, finish, t) {
  const path = shape.path ||= new Path2D(shape.d);
  ctx.globalAlpha = finish === 'acrylic' ? 0.82 : 1;
  ctx.fillStyle = o.fill || shape.fill; ctx.fillRect(-60, -60, 120, 120);
  if (img) drawImage(ctx, img, o);
  else shape.details?.(ctx, path);
  ctx.globalAlpha = 1;

  if (finish === 'wood' && !img) {
    for (let i = 0; i < 9; i++) line(ctx, 'rgba(110,60,20,.12)', 1.2, () => { const y = -48 + i * 12; ctx.moveTo(-55, y); ctx.bezierCurveTo(-20, y + 5, 10, y - 5, 55, y + 2); });
  } else if (finish === 'painted') {
    const g = ctx.createRadialGradient(-22, -26, 2, -10, -10, 75);
    g.addColorStop(0, 'rgba(255,255,255,.32)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.22)');
    ctx.fillStyle = g; ctx.fillRect(-60, -60, 120, 120);
  } else if (finish === 'gold') {
    ctx.globalCompositeOperation = img ? 'source-over' : 'overlay';
    ctx.globalAlpha = img ? 0.18 : 0.75;
    ctx.fillStyle = goldGrad(ctx, t); ctx.fillRect(-60, -60, 120, 120);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  } else if (finish === 'acrylic') {
    const s = ((t * 0.18) % 1.6) * 160 - 110; // highlight sweep crossing every ~9 s
    const g = ctx.createLinearGradient(s - 20, s - 60, s + 20, s - 20);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(-60, -60, 120, 120);
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.ellipse(-18, -26, 20, 9, -0.6, 0, TAU); ctx.fill();
  }
  if (finish === 'glitter') {
    for (let i = 0; i < (img ? 10 : 34); i++) {
      const tw = Math.sin(t * 3 + i * 1.7);
      if (tw > 0.2) sparkle(ctx, rand(i) * 100 - 50, rand(i + 99) * 100 - 50, 1.5 + rand(i + 7) * 3, (tw - 0.2) * 1.2);
    }
  }
}

function drawText(ctx, shape, o, px) {
  const text = (o.text || '').trim();
  if (text) {
    ctx.save();
    let fs = 22;
    ctx.font = `800 ${fs}px "Trebuchet MS", system-ui, sans-serif`;
    fs = Math.max(7, Math.min(fs, (fs * 78) / ctx.measureText(text).width));
    ctx.font = `800 ${fs}px "Trebuchet MS", system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = fs * 0.22 + px; ctx.strokeStyle = 'rgba(40,20,10,.85)';
    const y = shape.textY ?? 4;
    ctx.strokeText(text, 0, y);
    ctx.fillStyle = '#fff'; ctx.fillText(text, 0, y);
    ctx.restore();
  }
}

// 3D face texture: frame colour bleeds past the outline (bevel), border is painted INSIDE the outline.
function drawFace(ctx, shape, o, img) {
  const path = shape.path ||= new Path2D(shape.d);
  const finish = o.finish || shape.finish, frame = o.frame || shape.frame, b = Math.max(0, +o.border || 0) * 1.5;
  ctx.fillStyle = frame; ctx.fillRect(-50, -50, 100, 100);
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = frame; ctx.fillRect(-50, -50, 100, 100);
  drawSurface(ctx, shape, o, img, finish, 0);
  if (b) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = finish === 'gold' ? goldGrad(ctx, 0) : frame; ctx.lineWidth = b * 2; ctx.stroke(path);
    if (finish === 'wood') { ctx.strokeStyle = 'rgba(60,30,10,.35)'; ctx.lineWidth = 1.2; ctx.setLineDash([6, 3]); ctx.stroke(path); ctx.setLineDash([]); }
  }
  ctx.restore();
  drawText(ctx, shape, o, 0.5);
}

function drawOrnament(ctx, shape, size, o, env) {
  const path = shape.path ||= new Path2D(shape.d);
  const k = size / 50, px = 1 / k, t = env.t || 0, finish = o.finish || shape.finish;
  const border = Math.max(0, +o.border || 0) * px;
  const img = o.image ? env.getImage?.(o.image) : null;
  ctx.save();
  ctx.scale(k, k);
  drawHanger(ctx, shape.top);
  ctx.lineJoin = 'round';

  // 1. border + drop shadow: stroke at 2x width under the fill, so only the outside half shows (no inner seams on unions)
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2.5;
  ctx.fillStyle = o.fill || shape.fill; ctx.fill(path);
  if (border) {
    ctx.strokeStyle = finish === 'gold' ? goldGrad(ctx, t) : (o.frame || shape.frame);
    ctx.lineWidth = border * 2; ctx.stroke(path);
  }
  ctx.restore();
  if (border && finish === 'glitter') {
    // twinkling glitter dots running along the border
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.2 + i * 2.1));
      ctx.strokeStyle = ['#ffffff', '#fff1a8', '#cfeaff'][i];
      ctx.lineWidth = Math.max(border * 0.7, px * 1.2);
      ctx.setLineDash([0.01, 5 + i * 2.3]); ctx.lineDashOffset = i * 3.1;
      ctx.stroke(path);
    }
    ctx.restore();
  } else if (border && finish === 'acrylic') {
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = Math.min(border * 2, px * 1.5) + px; ctx.stroke(path); ctx.restore();
  } else if (border && finish === 'wood') {
    ctx.save(); ctx.strokeStyle = 'rgba(60,30,10,.35)'; ctx.lineWidth = border * 2 + px * 1.2; ctx.setLineDash([px * 6, px * 3]); ctx.stroke(path); ctx.restore();
    ctx.save(); ctx.strokeStyle = o.frame || shape.frame; ctx.lineWidth = border * 1.4; ctx.stroke(path); ctx.restore();
  }

  // 2. surface (clipped to the same path)
  ctx.save();
  ctx.clip(path);
  drawSurface(ctx, shape, o, img, finish, t);
  ctx.restore();
  drawText(ctx, shape, o, px);
  ctx.restore();
}

export const ORNAMENTS = SHAPES.map((s) => ({
  id: s.id, name: s.name, category: 'ornaments', kind: 'point', anchor: 'tree', snap: null,
  unique: false, layer: 'normal', glow: false, size: 0.07,
  opts: { image: null, fit: 'cover', zoom: 1, offsetX: 0, offsetY: 0, fill: s.fill, frame: s.frame, border: s.border, finish: s.finish, text: '' },
  options: OPTIONS,
  icon(ctx, size, t) {
    ctx.save(); ctx.translate(0, size * 0.09); // hanger sits above the shape; recentre
    drawOrnament(ctx, s, size * 0.36, { fill: s.fill, frame: s.frame, border: s.border, finish: s.finish }, { t });
    ctx.restore();
  },
  build3d(item, env) { const o = { ...item.opts }; return buildOrnament3d(s, item, env, (ctx, img) => drawFace(ctx, s, o, img)); }, // snapshot: the cached face may repaint later, after opts were edited in place
  update3d(obj, item, env) { updateOrnament3d(obj, item, env); },
}));
