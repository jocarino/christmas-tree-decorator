// Procedural Christmas tree + pot. The static render is cached on an offscreen canvas keyed on the params;
// only the tinsel/gold sparkle is animated on top.

// style: needle | pine | tinsel | puff. Shape params differ per type, not just colour.
const FIR = { style: 'needle', tiers: 7, needle: 15, step: 2.6, angle: 0.8, droop: 0.4, arch: 8, branches: 26, overlap: 0.5, prof: 0.95, upturn: 0 };
export const TREE_TYPES = [
  { id: 'fir', name: 'Fir', defaults: { color: '#2f6b3a', snow: 0 }, p: FIR },
  { id: 'spruce', name: 'Blue Spruce', defaults: { color: '#3f6f72', snow: 0.15 },
    p: { ...FIR, tiers: 11, needle: 8.5, step: 2.2, angle: 1.05, droop: 0.12, arch: 3, branches: 24, overlap: 0.3, prof: 1.05, upturn: 1, tierPow: 0.9 } },
  { id: 'pine', name: 'Pine', defaults: { color: '#3b6b35', snow: 0 },
    p: { ...FIR, style: 'pine', tiers: 7, needle: 22, step: 6, angle: 1.15, droop: 0.25, arch: 14, branches: 22, overlap: 0.35, prof: 0.75, tierPow: 0.85 } },
  { id: 'flocked', name: 'Snowy Flocked', defaults: { color: '#2d5e3e', snow: 0.85 }, p: { ...FIR, branches: 28 } },
  { id: 'white', name: 'White', defaults: { color: '#eef1ec', snow: 0 },
    p: { ...FIR, needle: 9, angle: 0.85, levels: [-0.42, -0.32, -0.23, -0.15, -0.08, -0.02, 0.04, 0.1], shadow: [150, 160, 175], mass: [0.25, 0.45] } },
  { id: 'tinsel', name: 'Silver Tinsel', defaults: { color: '#c3ccd6', snow: 0 },
    p: { ...FIR, style: 'tinsel', tiers: 8, needle: 15, step: 3, angle: 0.5, droop: 0.75, arch: 4, branches: 28, overlap: 0.4,
      light: [236, 246, 255], shadow: [22, 34, 58], levels: [-0.92, -0.72, -0.5, -0.25, 0.05, 0.4, 0.75, 1], glints: 0.07, glintColor: '#f2f8ff', metalBias: 0.58 } },
  { id: 'gold', name: 'Gold Tinsel', defaults: { color: '#d4a93a', snow: 0 },
    p: { ...FIR, style: 'tinsel', tiers: 8, needle: 15, step: 3, angle: 0.5, droop: 0.75, arch: 4, branches: 28, overlap: 0.4 } },
  { id: 'candy', name: 'Pink Candy', defaults: { color: '#ec8fbf', snow: 0 },
    p: { ...FIR, style: 'puff', tiers: 6, branches: 10, overlap: 0.25, prof: 1 } },
  { id: 'gothic', name: 'Black Gothic', defaults: { color: '#26222e', snow: 0 },
    p: { ...FIR, tiers: 9, needle: 9, step: 3.4, angle: 1.35, droop: -0.15, arch: 16, branches: 24, overlap: 0.35, upturn: 2.2, light: [190, 150, 255], rim: 'rgba(205,180,255,0.45)' } },
  { id: 'rainbow', name: 'Rainbow', defaults: { color: '#d8443c', snow: 0 }, p: { ...FIR, tiers: 7, rainbow: true } },
];
export const POTS = [
  { id: 'terracotta', name: 'Terracotta pot', defaultColor: '#b5532f' },
  { id: 'basket', name: 'Wicker basket', defaultColor: '#b98a4e' },
  { id: 'bucket', name: 'Metal bucket', defaultColor: '#9aa6ad' },
  { id: 'crate', name: 'Wooden crate', defaultColor: '#9c6b3f' },
  { id: 'stand', name: 'Classic red stand', defaultColor: '#b8262c' },
  { id: 'ceramic', name: 'Glazed ceramic pot', defaultColor: '#2f6f8f' },
  { id: 'gift', name: 'Gift box', defaultColor: '#c23b3b' },
];

const typeOf = (id) => TREE_TYPES.find((t) => t.id === id) || TREE_TYPES[0];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export function getTreeGeom(tree) {
  const p = typeOf(tree.type).p;
  const height = 300 + clamp(tree.height) * 320, width = 240 + clamp(tree.width) * 320;
  const floorY = 830, baseY = floorY - 120, topY = baseY - height, cx = 800;
  // Cone-ish profile; `prof` < 1 = rounder (pine), > 1 = narrower top (spruce).
  const halfWidthAt = (v) => (width / 2) * (0.035 + 0.965 * Math.pow(clamp(v), p.prof));
  const contains = (x, y) => {
    const v = (y - topY) / height;
    return v >= -0.01 && v <= 1.01 && Math.abs(x - cx) <= halfWidthAt(v) * 1.02 + 4;
  };
  return { cx, topY, baseY, floorY, height, width, halfWidthAt, contains };
}

// ---------- colour helpers ----------
const rgbOf = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0x2f6b3a;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
function hueRotate([r, g, b], deg) {
  // Rotate hue in YIQ space — cheap and good enough for a rainbow of tiers.
  const a = (deg * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a);
  const y = 0.299 * r + 0.587 * g + 0.114 * b, i = 0.596 * r - 0.274 * g - 0.322 * b, q = 0.211 * r - 0.523 * g + 0.312 * b;
  const i2 = i * cs - q * sn, q2 = i * sn + q * cs;
  return [y + 0.956 * i2 + 0.621 * q2, y - 0.272 * i2 - 0.647 * q2, y - 1.106 * i2 + 1.703 * q2].map((v) => clamp(v, 0, 255));
}
const LEVELS = [-0.72, -0.52, -0.34, -0.17, 0, 0.16, 0.32, 0.5];
function palette(base, light = [255, 246, 214], levels = LEVELS, shadow = [6, 14, 18]) {
  const dark = mix(base, shadow, 0.85);
  return levels.map((k) => css(k < 0 ? mix(base, dark, -k) : mix(base, light, k)));
}
const bucketOf = (s, n) => Math.round(clamp((s + 0.72) / 1.22) * (n - 1));

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s) => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261);

// ---------- foliage ----------
function strokeBuckets(c, buckets, pal, width) {
  // Low-res pass: 1 device px lines hit the fast hairline path (several times cheaper than wide strokes).
  c.lineWidth = c.lo ? 1 / c.res : width * 1.15;
  buckets.forEach((b, i) => {
    if (!b.length) return;
    c.strokeStyle = pal[i];
    c.beginPath();
    for (let k = 0; k < b.length; k += 4) { c.moveTo(b[k], b[k + 1]); c.lineTo(b[k + 2], b[k + 3]); }
    c.stroke();
    b.length = 0;
  });
}

function drawSnowBlobs(c, blobs) {
  if (!blobs.length) return;
  c.fillStyle = 'rgba(120,145,175,0.45)';
  c.beginPath();
  for (const [x, y, rx, ry] of blobs) { c.moveTo(x + rx, y + 1.6); c.ellipse(x, y + 1.6, rx, ry, 0, 0, Math.PI * 2); }
  c.fill();
  c.fillStyle = '#f4f8fc';
  c.beginPath();
  for (const [x, y, rx, ry] of blobs) { c.moveTo(x + rx, y); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  for (const [x, y, rx, ry] of blobs) { c.moveTo(x + rx * 0.5, y - ry * 0.35); c.ellipse(x - rx * 0.15, y - ry * 0.35, rx * 0.55, ry * 0.45, 0, 0, Math.PI * 2); }
  c.fill();
  blobs.length = 0;
}

function foliage(c, tree, g, T, sparkles) {
  const rnd = rng(hash(tree.type));
  const dens = clamp(tree.density), snow = clamp(tree.snow), H = g.height, cx = g.cx, W2 = g.width / 2;
  const base = rgbOf(tree.color);
  const metal = T.style === 'tinsel';
  const levels = T.levels || (metal ? [-0.8, -0.55, -0.3, -0.08, 0.15, 0.4, 0.65, 0.92] : LEVELS);
  const shadow = T.shadow || [6, 14, 18];
  const n = T.tiers;
  const bounds = Array.from({ length: n + 1 }, (_, i) => Math.pow(i / n, T.tierPow ?? 0.8));
  const blobs = [];

  for (let i = n - 1; i >= 0; i--) {
    const tierBase = T.rainbow ? hueRotate(base, (i / n) * 330) : base;
    const pal = palette(tierBase, T.light ? mix(T.light, [255, 255, 255], 0.2) : undefined, levels, shadow);
    const vBot = bounds[i + 1], vTop = Math.max(0, bounds[i] - (bounds[i + 1] - bounds[i]) * T.overlap);
    const yF = g.topY + vBot * H, yA = g.topY + vTop * H, hw = g.halfWidthAt(vBot), dip = hw * 0.16;
    const sizeK = Math.sqrt(hw / W2);
    const tierLight = 0.12 * (1 - vBot);

    // Inner shadow mass: fills gaps with deep shade rather than wallpaper (smaller + fainter when sparse).
    // Bottom edge is jagged like hanging frond tips so it never reads as a flat plate.
    const massK = T.style === 'puff' ? 0.8 : 0.5 + 0.42 * dens;
    // Pine backing is opaque so its open tiers still give baubles something solid to sit on.
    const alpha = T.style === 'puff' ? 1 : T.style === 'pine' ? 0.9 + 0.1 * dens : 0.3 + 0.7 * dens;
    const mg = c.createLinearGradient(cx - hw, yA, cx + hw, yF);
    const puff = T.style === 'puff', mk = T.mass || (puff ? [0.18, 0.4] : T.style === 'pine' ? [0.62, 0.88] : [0.5, 0.82]);
    mg.addColorStop(0, css(mix(tierBase, shadow, mk[0]), alpha));
    mg.addColorStop(1, css(mix(tierBase, shadow, mk[1]), alpha));
    c.fillStyle = mg;
    c.beginPath();
    c.moveTo(cx, yA);
    const nz = 2 * Math.round(6 + hw / 14);
    for (let k = 0; k <= nz; k++) {
      const th = -Math.PI / 2 + (Math.PI * k) / nz, out = k % 2 ? 0.86 : 1;
      c.lineTo(cx + Math.sin(th) * hw * massK * out, yF - dip * (1 - Math.cos(th)) - (1 - massK) * (yF - yA) * 0.3 - (1 - out) * (yF - yA) * 0.9);
    }
    c.closePath();
    c.fill();

    if (T.style === 'puff') { puffTier(c, rnd, cx, yA, yF, hw, dip, dens, snow, tierBase, i, n); continue; }

    const nb = Math.max(3, Math.round(T.branches * (0.2 + 0.8 * dens) * (0.35 + 0.65 * sizeK) * (T.style === 'pine' ? 1 : 1.25)));
    const off = rnd() * Math.PI * 2;
    const br = [];
    for (let b = 0; b < nb; b++) {
      const th = off + ((b + (rnd() - 0.5) * 0.7) / nb) * Math.PI * 2;
      const inner = b % 3 === 1; // inner fronds cover the cone surface, rim fronds make the silhouette
      br.push({ th, z: Math.cos(th), s: Math.sin(th), r: inner ? 0.45 + rnd() * 0.35 : 0.88 + rnd() * 0.16, j: rnd() });
    }
    br.sort((a, b) => a.z - b.z);
    const buckets = levels.map(() => []), rim = [];
    let group = -1;
    for (const B of br) {
      if (B.z < -0.75 && dens > 0.3) continue; // fully hidden behind the front branches
      const gr = B.z < -0.25 ? 0 : B.z < 0.45 ? 1 : 2;
      if (gr !== group) { strokeBuckets(c, buckets, pal, metal ? 1.1 : T.style === 'pine' ? 1.3 : 1.9); group = gr; }
      const Sx = cx + B.s * hw * 0.06, Sy = yA + (yF - yA) * (0.12 + 0.22 * B.j);
      const Ex = cx + B.s * hw * B.r, Ey = yA + (yF - dip * (1 - B.z) - yA) * (0.25 + 0.75 * B.r) - T.upturn * hw * 0.05 * Math.abs(B.s) + (rnd() - 0.5) * 6;
      const Cx = Sx + (Ex - Sx) * 0.55, Cy = Sy + (Ey - Sy) * 0.3 - T.arch * Math.abs(B.s) * sizeK;
      const len = Math.hypot(Ex - Sx, Ey - Sy);
      const steps = Math.max(3, Math.round(len / T.step));
      const sb = -0.42 + 0.32 * B.z + 0.12 * B.s + tierLight;
      if (dens < 0.5 || T.style === 'pine') { // visible woody branch when sparse
        c.strokeStyle = 'rgba(70,45,28,0.85)'; c.lineWidth = 2.2 * sizeK + 0.8;
        c.beginPath(); c.moveTo(Sx, Sy); c.quadraticCurveTo(Cx, Cy, Ex, Ey); c.stroke();
      }
      for (let k = 1; k <= steps; k++) {
        const t = k / steps, u = 1 - t;
        const px = u * u * Sx + 2 * u * t * Cx + t * t * Ex, py = u * u * Sy + 2 * u * t * Cy + t * t * Ey;
        const dx = 2 * u * (Cx - Sx) + 2 * t * (Ex - Cx), dy = 2 * u * (Cy - Sy) + 2 * t * (Ey - Cy);
        const a0 = Math.atan2(dy, dx);
        if (T.style === 'pine') {
          if (k % 2) continue;
          for (let f = -2; f <= 2; f++) {
            let a = a0 + f * T.angle * 0.45 + (rnd() - 0.5) * 0.3;
            const L = T.needle * (0.7 + 0.5 * rnd()) * (0.75 + 0.25 * sizeK);
            let ex = Math.cos(a), ey = Math.sin(a) + T.droop;
            const m = Math.hypot(ex, ey); ex /= m; ey /= m;
            const sh = sb + 0.3 * t + (rnd() - 0.5) * 0.35 - 0.1 * Math.abs(f);
            buckets[bucketOf(sh, levels.length)].push(px, py, px + ex * L, py + ey * L);
          }
        } else {
          const per = metal ? 3 : c.lo ? 2 : 3;
          for (let f = 0; f < per; f++) {
            const side = f % 2 ? 1 : -1;
            const a = a0 + side * T.angle * (0.75 + 0.5 * rnd());
            const L = T.needle * (0.7 + 0.6 * rnd()) * (1 - 0.25 * t) * (0.7 + 0.3 * sizeK);
            let ex = Math.cos(a), ey = Math.sin(a) + T.droop;
            const m = Math.hypot(ex, ey); ex /= m; ey /= m;
            const sh = metal ? sb * 0.5 + (rnd() - (T.metalBias ?? 0.45)) * 1.3 : sb + 0.4 * t * t + (rnd() - 0.5) * 0.32;
            buckets[bucketOf(sh, levels.length)].push(px, py, px + ex * L, py + ey * L);
            if (metal && B.z > 0 && rnd() < (T.glints ?? 0.02)) sparkles.push([px + ex * L, py + ey * L, rnd() * 6.28, 0.6 + rnd()]);
            // rim light: upper needle tips catch a faint highlight so dark baubles stay readable
            if (T.rim && B.z > -0.3 && ey < 0.35 && rnd() < 0.4) rim.push(px + ex * L * 0.45, py + ey * L * 0.45 - 0.6, px + ex * L, py + ey * L - 0.6);
          }
        }
        if (snow > 0 && B.z > -0.4 && t > 0.15 && rnd() < snow * (T.style === 'pine' ? 0.35 : 0.55)) {
          const r = (2.2 + rnd() * 3) * (0.6 + snow * 0.6) * (0.7 + 0.3 * sizeK);
          blobs.push([px + (rnd() - 0.5) * 4, py - 2.5, r * 1.4, r * 0.75]);
        }
      }
    }
    strokeBuckets(c, buckets, pal, metal ? 1.1 : T.style === 'pine' ? 1.3 : 1.9);
    if (rim.length) strokeBuckets(c, [rim], [T.rim], 1);
    // Snow resting on the tier's front rim.
    if (snow > 0.2) for (let k = 0; k < 12 * snow * (0.4 + sizeK); k++) {
      const th = (rnd() - 0.5) * Math.PI * 0.9;
      blobs.push([cx + Math.sin(th) * hw * 0.8, yF - dip * (1 - Math.cos(th)) - (yF - yA) * 0.25, 4 + 4 * snow, 2.2 + 1.5 * snow]);
    }
    drawSnowBlobs(c, blobs);
  }
}

function puffTier(c, rnd, cx, yA, yF, hw, dip, dens, snow, base, i, n) {
  const dark = css(mix(base, [60, 10, 40], 0.3)), mid = css(base), lite = css(mix(base, [255, 250, 245], 0.28));
  const count = Math.round((8 + hw / 3.5) * (0.3 + 0.7 * dens));
  const puffs = [];
  for (let k = 0; k < count; k++) {
    const th = (rnd() - 0.5) * Math.PI, rr = k < count * 0.4 ? 0.85 + 0.15 * rnd() : rnd();
    const x = cx + Math.sin(th) * hw * (0.25 + 0.7 * rr), y = yA + (yF - dip * (1 - Math.cos(th)) - yA) * (0.2 + 0.8 * rr);
    puffs.push([x, y, (9 + hw * 0.08) * (0.75 + 0.45 * rnd()) * (0.8 + 0.2 * dens)]);
  }
  if (i === 0) puffs.push([cx, yA + 10, 14 + hw * 0.1]);
  puffs.sort((a, b) => a[1] - b[1]);
  // Each puff is a little cloud of 4 lumps: soft matte candy-floss, not glossy balls.
  const lumps = [[-0.42, 0.12, 0.62], [0.42, 0.12, 0.62], [0, 0.2, 0.7], [0, -0.22, 0.66]];
  for (const [x, y, r] of puffs) {
    c.fillStyle = dark; c.beginPath();
    for (const [dx, dy, k] of lumps) { c.moveTo(x + dx * r + k * r, y + dy * r + r * 0.1); c.arc(x + dx * r, y + dy * r + r * 0.1, k * r, 0, Math.PI * 2); }
    c.fill();
    c.fillStyle = mid; c.beginPath();
    for (const [dx, dy, k] of lumps) { c.moveTo(x + dx * r + k * r * 0.85, y + dy * r - r * 0.04); c.arc(x + dx * r - r * 0.04, y + dy * r - r * 0.04, k * r * 0.85, 0, Math.PI * 2); }
    c.fill();
    c.fillStyle = lite; c.beginPath(); c.ellipse(x - r * 0.15, y - r * 0.32, r * 0.42, r * 0.26, -0.3, 0, Math.PI * 2); c.fill();
    if (snow > 0.05) {
      c.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * snow})`;
      c.beginPath(); c.ellipse(x, y - r * 0.6, r * (0.35 + 0.4 * snow), r * (0.15 + 0.2 * snow), 0, 0, Math.PI * 2); c.fill();
    }
  }
}

// ---------- pots ----------
function cylGrad(c, x0, x1, col, k = 1) {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, css(mix(col, [20, 10, 5], 0.55 * k)));
  g.addColorStop(0.32, css(mix(col, [255, 245, 225], 0.22 * k)));
  g.addColorStop(0.6, css(col));
  g.addColorStop(1, css(mix(col, [20, 10, 5], 0.6 * k)));
  return g;
}
const trap = (c, cx, top, bot, wt, wb) => { c.beginPath(); c.moveTo(cx - wt, top); c.lineTo(cx + wt, top); c.lineTo(cx + wb, bot); c.lineTo(cx - wb, bot); c.closePath(); };

function drawPot(c, tree, g) {
  const col = rgbOf(tree.potColor), cx = g.cx, bot = g.floorY, top = bot - 92, w = 62 + clamp(tree.width) * 22;
  const dk = (k) => css(mix(col, [20, 10, 5], k)), lt = (k) => css(mix(col, [255, 245, 225], k));
  const soil = () => { c.fillStyle = '#3a2618'; c.beginPath(); c.ellipse(cx, top + 4, w * 0.92, 7, 0, 0, Math.PI * 2); c.fill(); };
  c.lineJoin = 'round';
  switch (tree.pot) {
    case 'basket': {
      trap(c, cx, top, bot, w, w * 0.8); c.fillStyle = cylGrad(c, cx - w, cx + w, col); c.fill();
      c.save(); c.clip();
      for (let r = 0, y = top + 10; y < bot; y += 11, r++) for (let x = cx - w - 10 + (r % 2) * 9; x < cx + w + 10; x += 18) {
        c.fillStyle = dk(0.35); c.beginPath(); c.ellipse(x, y, 8, 4.6, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = lt(0.18); c.beginPath(); c.ellipse(x - 1, y - 1, 6, 3, 0, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(cx - w, top, w * 0.25, bot - top);
      c.restore();
      soil();
      c.strokeStyle = dk(0.25); c.lineWidth = 9; c.beginPath(); c.moveTo(cx - w - 2, top + 2); c.lineTo(cx + w + 2, top + 2); c.stroke();
      c.strokeStyle = lt(0.25); c.lineWidth = 3; c.setLineDash([7, 5]); c.stroke(); c.setLineDash([]);
      break;
    }
    case 'bucket': {
      trap(c, cx, top + 6, bot, w, w * 0.82); c.fillStyle = cylGrad(c, cx - w, cx + w, col, 1.2); c.fill();
      for (const f of [0.3, 0.65]) {
        const y = top + 6 + (bot - top - 6) * f, ww = w - (w * 0.18) * f;
        c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(cx - ww, y, ww * 2, 3);
        c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(cx - ww, y + 3, ww * 2, 2);
      }
      soil();
      c.fillStyle = lt(0.3); c.beginPath(); c.ellipse(cx, top + 6, w + 3, 6, 0, 0, Math.PI); c.lineTo(cx - w - 3, top + 2); c.fill();
      c.strokeStyle = dk(0.3); c.lineWidth = 3; c.beginPath(); c.arc(cx, top + 30, w * 0.98, Math.PI * 1.05, Math.PI * 1.95, false); c.stroke();
      c.fillStyle = dk(0.4); for (const s of [-1, 1]) { c.beginPath(); c.arc(cx + s * w * 0.96, top + 20, 5, 0, Math.PI * 2); c.fill(); }
      break;
    }
    case 'crate': {
      const x0 = cx - w - 6, x1 = cx + w + 6, t2 = top + 6;
      c.fillStyle = dk(0.35); c.fillRect(x0, t2, x1 - x0, bot - t2);
      const pw = (x1 - x0) / 5;
      for (let k = 0; k < 5; k++) {
        const gr = c.createLinearGradient(0, t2, 0, bot); gr.addColorStop(0, lt(0.12 + (k % 2) * 0.06)); gr.addColorStop(1, dk(0.1 + (k % 2) * 0.08));
        c.fillStyle = gr; c.fillRect(x0 + k * pw + 1.5, t2, pw - 3, bot - t2);
        c.strokeStyle = dk(0.3); c.lineWidth = 1; c.beginPath(); c.moveTo(x0 + k * pw + pw * 0.5, t2 + 20); c.quadraticCurveTo(x0 + k * pw + pw * 0.3, t2 + 45, x0 + k * pw + pw * 0.55, bot - 10); c.stroke();
      }
      for (const y of [t2, bot - 16]) { c.fillStyle = lt(0.05); c.fillRect(x0 - 3, y, x1 - x0 + 6, 16); c.fillStyle = dk(0.25); c.fillRect(x0 - 3, y + 13, x1 - x0 + 6, 3); }
      c.fillStyle = '#2b2b2b'; for (const x of [x0 + 6, x1 - 6]) for (const y of [t2 + 8, bot - 8]) { c.beginPath(); c.arc(x, y, 2, 0, Math.PI * 2); c.fill(); }
      break;
    }
    case 'stand': {
      // tripod legs + bowl
      c.strokeStyle = dk(0.3); c.lineWidth = 9; c.lineCap = 'round';
      for (const [dx, by] of [[-1, bot - 2], [1, bot - 2], [0, bot + 4]]) { c.beginPath(); c.moveTo(cx + dx * w * 0.35, top + 50); c.lineTo(cx + dx * (w + 20), by); c.stroke(); }
      c.strokeStyle = css(col); c.lineWidth = 6;
      for (const [dx, by] of [[-1, bot - 2], [1, bot - 2], [0, bot + 4]]) { c.beginPath(); c.moveTo(cx + dx * w * 0.35, top + 50); c.lineTo(cx + dx * (w + 20), by); c.stroke(); }
      trap(c, cx, top + 18, top + 62, w * 0.75, w * 0.6); c.fillStyle = cylGrad(c, cx - w * 0.75, cx + w * 0.75, col, 1.1); c.fill();
      c.fillStyle = lt(0.25); c.beginPath(); c.ellipse(cx, top + 18, w * 0.78, 7, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2a1a10'; c.beginPath(); c.ellipse(cx, top + 18, w * 0.65, 4.5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#d8d8d0'; for (const s of [-1, 1]) { c.beginPath(); c.arc(cx + s * w * 0.62, top + 36, 4, 0, Math.PI * 2); c.fill(); }
      break;
    }
    case 'ceramic': {
      c.beginPath(); c.moveTo(cx - w * 0.85, top + 8);
      c.bezierCurveTo(cx - w * 1.35, top + 40, cx - w * 1.05, bot, cx - w * 0.55, bot);
      c.lineTo(cx + w * 0.55, bot); c.bezierCurveTo(cx + w * 1.05, bot, cx + w * 1.35, top + 40, cx + w * 0.85, top + 8); c.closePath();
      c.fillStyle = cylGrad(c, cx - w * 1.2, cx + w * 1.2, col, 1.2); c.fill();
      c.save(); c.clip();
      c.strokeStyle = 'rgba(255,250,235,0.65)'; c.lineWidth = 3;
      c.beginPath(); for (let x = cx - w * 1.3; x <= cx + w * 1.3; x += 4) c.lineTo(x, top + 48 + Math.sin(x * 0.12) * 6); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(cx - w * 0.55, top + 40, 7, 24, -0.2, 0, Math.PI * 2); c.fill();
      c.restore();
      c.fillStyle = lt(0.15); c.beginPath(); c.ellipse(cx, top + 8, w * 0.9, 8, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3a2618'; c.beginPath(); c.ellipse(cx, top + 8, w * 0.78, 5, 0, 0, Math.PI * 2); c.fill();
      break;
    }
    case 'gift': {
      const x0 = cx - w - 4, x1 = cx + w + 4, t2 = top + 4;
      const gr = c.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, dk(0.3)); gr.addColorStop(0.35, lt(0.12)); gr.addColorStop(1, dk(0.35));
      c.fillStyle = gr; c.fillRect(x0, t2 + 14, x1 - x0, bot - t2 - 14);
      c.fillStyle = lt(0.08); c.fillRect(x0 - 6, t2, x1 - x0 + 12, 18);
      c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(x0, t2 + 18, x1 - x0, 4);
      c.fillStyle = '#f2c94c'; c.fillRect(cx - 9, t2, 18, bot - t2); c.fillStyle = '#c99a24'; c.fillRect(cx + 4, t2, 5, bot - t2);
      c.fillStyle = '#f2c94c'; c.fillRect(x0, t2 + 50, x1 - x0, 12);
      c.fillStyle = 'rgba(255,255,255,0.12)'; for (let x = x0 + 8; x < x1; x += 22) for (let y = t2 + 30; y < bot - 6; y += 22) { c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2); c.fill(); }
      break;
    }
    default: { // terracotta
      trap(c, cx, top + 18, bot, w * 0.92, w * 0.72); c.fillStyle = cylGrad(c, cx - w, cx + w, col); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(cx - w * 0.92, top + 18, w * 1.84, 5);
      c.fillStyle = cylGrad(c, cx - w - 6, cx + w + 6, mix(col, [255, 240, 220], 0.08)); c.fillRect(cx - w - 6, top, (w + 6) * 2, 20);
      soil();
    }
  }
}

// ---------- cache + draw ----------
// While a slider is being dragged we re-render at low resolution (fast), then sharpen once it settles.
const HI = 1.5, LO = 0.7, SETTLE_MS = 180;
let cache = { key: '', canvas: null, x: 0, y: 0, res: HI, sparkles: [], changed: 0 };

function render(tree, RES) {
  const g = getTreeGeom(tree), T = typeOf(tree.type).p;
  const x0 = Math.floor(g.cx - g.width / 2 - 40), y0 = Math.floor(g.topY - 30), x1 = Math.ceil(g.cx + g.width / 2 + 40), y1 = g.floorY + 30;
  const cv = cache.canvas || document.createElement('canvas');
  cv.width = Math.ceil((x1 - x0) * RES); cv.height = Math.ceil((y1 - y0) * RES);
  const c = cv.getContext('2d');
  c.setTransform(RES, 0, 0, RES, -x0 * RES, -y0 * RES);
  c.lineCap = 'butt';
  c.res = RES; c.lo = RES < HI;
  // floor shadow
  const sh = c.createRadialGradient(g.cx, g.floorY, 10, g.cx, g.floorY, g.width * 0.5);
  sh.addColorStop(0, 'rgba(30,15,5,0.45)'); sh.addColorStop(1, 'rgba(30,15,5,0)');
  c.fillStyle = sh; c.beginPath(); c.ellipse(g.cx, g.floorY, g.width * 0.5, 26, 0, 0, Math.PI * 2); c.fill();
  // trunk
  const tw = 11 + clamp(tree.width) * 6;
  const tg = c.createLinearGradient(g.cx - tw, 0, g.cx + tw, 0);
  tg.addColorStop(0, '#3b2414'); tg.addColorStop(0.4, '#7a5030'); tg.addColorStop(1, '#2e1b0e');
  c.fillStyle = tg; c.beginPath(); c.moveTo(g.cx - tw * 0.35, g.topY + g.height * 0.15); c.lineTo(g.cx + tw * 0.35, g.topY + g.height * 0.15);
  c.lineTo(g.cx + tw, g.floorY - 70); c.lineTo(g.cx - tw, g.floorY - 70); c.fill();
  drawPot(c, tree, g);
  const sparkles = [];
  foliage(c, tree, g, T, sparkles);
  Object.assign(cache, { canvas: cv, x: x0, y: y0, res: RES, sparkles, glintColor: T.glintColor || '#fffbe8' });
}

export function drawTree(ctx, tree, env = {}) {
  const key = JSON.stringify([tree.type, tree.height, tree.width, tree.density, tree.color, tree.snow, tree.pot, tree.potColor]);
  const now = performance.now();
  if (key !== cache.key) {
    // Changes render low-res immediately (cheap while dragging), full res once params settle.
    render(tree, cache.key ? LO : HI);
    cache.key = key; cache.changed = now;
  } else if (cache.res < HI && now - cache.changed > SETTLE_MS) render(tree, HI);
  const cv = cache.canvas;
  ctx.drawImage(cv, cache.x, cache.y, cv.width / cache.res, cv.height / cache.res);
  if (cache.sparkles.length) {
    const t = env.t || 0;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = cache.glintColor;
    for (const [x, y, ph, sp] of cache.sparkles) {
      const a = Math.pow(Math.max(0, Math.sin(t * 2.2 * sp + ph)), 6);
      if (a < 0.03) continue;
      const r = 2 + a * 5;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.22, y - r * 0.22); ctx.lineTo(x + r, y); ctx.lineTo(x + r * 0.22, y + r * 0.22);
      ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.22, y + r * 0.22); ctx.lineTo(x - r, y); ctx.lineTo(x - r * 0.22, y - r * 0.22);
      ctx.fill();
    }
    ctx.restore();
  }
}
