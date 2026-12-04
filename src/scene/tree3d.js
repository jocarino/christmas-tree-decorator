// Procedural 3D Christmas tree + pot.
// Foliage = instanced "sprig" cards (two or three crossed, bent quads with a generated needle alpha texture)
// laid out along whorls of branches, over a dark inner core so gaps read as depth, not holes.
// Types differ in shape (tiers, profile, branch pitch, droop, sprig length) and needle texture, not just colour.
import * as THREE from 'three';
import { TAU, clamp, rng, hashStr, canvasTex, shared } from './util3d.js';

// ---------- types ----------
// needle: texture style · tiers: whorl tiers · prof: <1 rounder, >1 narrower top · pitch: branch slope (+ = tips down)
// droop: sprig bend (+ down, - up) · sprig: sprig length (m) · planes: card roll angles · scallop: inner ring inset
// spread: branches per ring factor · shade: [inner, outer] brightness
const BASE = {
  style: 'needle', needle: 'fir', tiers: 7, tierPow: 0.82, prof: 0.95, pitch: 0.3, droop: 0.3, sprig: 0.3,
  planes: [0.5, -0.5], rings: 2, scallop: 0.16, spread: 1, shade: [0.42, 1], tip: 0.12,
};
export const TREE_TYPES = [
  { id: 'fir', name: 'Fir', defaults: { color: '#2f6b3a', snow: 0 }, p: BASE },
  { id: 'spruce', name: 'Blue Spruce', defaults: { color: '#3f6f72', snow: 0.15 },
    p: { ...BASE, needle: 'spruce', tiers: 11, tierPow: 0.9, prof: 1.1, pitch: -0.08, droop: -0.12, sprig: 0.22, planes: [0.65, -0.65, 1.57], scallop: 0.1, spread: 1.1, tip: 0.2 } },
  { id: 'pine', name: 'Pine', defaults: { color: '#3b6b35', snow: 0 },
    p: { ...BASE, needle: 'pine', tiers: 6, tierPow: 0.86, prof: 0.75, pitch: 0.1, droop: 0.12, sprig: 0.4, planes: [0.35, -0.35, 1.57], rings: 1, scallop: 0, spread: 0.72, shade: [0.5, 1], tip: 0.18 } },
  { id: 'flocked', name: 'Snowy Flocked', defaults: { color: '#2d5e3e', snow: 0.85 }, p: { ...BASE, spread: 1.1, frost: 0.35 } },
  { id: 'white', name: 'White', defaults: { color: '#eef1ec', snow: 0 }, p: { ...BASE, needle: 'fine', shade: [0.7, 1], tip: 0, bright: 1.35, tint: [0.93, 0.99, 1.1] } },
  { id: 'tinsel', name: 'Silver Tinsel', defaults: { color: '#c3ccd6', snow: 0 },
    p: { ...BASE, needle: 'tinsel', tiers: 8, pitch: 0.55, droop: 0.55, sprig: 0.32, planes: [0.7, -0.7, 0], scallop: 0.1, shade: [0.55, 1], metal: true, glints: '#f2f8ff', tip: 0, bright: 1.2, tint: [0.92, 0.98, 1.1] } },
  { id: 'gold', name: 'Gold Tinsel', defaults: { color: '#d4a93a', snow: 0 },
    p: { ...BASE, needle: 'tinsel', tiers: 8, pitch: 0.55, droop: 0.55, sprig: 0.32, planes: [0.7, -0.7, 0], scallop: 0.1, shade: [0.5, 1], metal: true, glints: '#fff1c4', tip: 0, bright: 1.1 } },
  { id: 'candy', name: 'Pink Candy', defaults: { color: '#ec8fbf', snow: 0 }, p: { ...BASE, style: 'puff', tiers: 6, tierPow: 0.85, prof: 1 } },
  { id: 'gothic', name: 'Black Gothic', defaults: { color: '#26222e', snow: 0 },
    p: { ...BASE, needle: 'gothic', tiers: 9, pitch: -0.32, droop: -0.35, sprig: 0.28, planes: [0.55, -0.55], scallop: 0.2, shade: [0.5, 1], sheen: '#7b4fd0', tip: 0.25, tipHue: '#9a72ff' } },
  { id: 'rainbow', name: 'Rainbow', defaults: { color: '#d8443c', snow: 0 }, p: { ...BASE, rainbow: true, tip: 0.06 } },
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
const POT_H = { terracotta: 0.34, basket: 0.32, bucket: 0.345, crate: 0.33, stand: 0.17, ceramic: 0.37, gift: 0.36 };

// ---------- textures (module cache) ----------
const NEEDLES = {
  fir: { len: 50, ang: 0.95, gap: 2.2, lw: 2.6, jit: 0.35, twig: 3 },
  fine: { len: 44, ang: 1.0, gap: 1.6, lw: 2.0, jit: 0.45, twig: 2.5 },
  spruce: { len: 31, ang: 1.15, gap: 1.5, lw: 2.3, jit: 1.1, twig: 2.5 },
  pine: { len: 58, ang: 0.5, gap: 13, lw: 1.8, jit: 0.25, twig: 3.5, clump: 7, curve: 0.18 },
  gothic: { len: 36, ang: 0.62, gap: 3.2, lw: 3.4, jit: 0.25, twig: 3, spike: true },
  tinsel: { len: 61, ang: 1.38, gap: 1.05, lw: 1.3, jit: 0.4, twig: 2, crinkle: true },
};
const texCache = {};
function needleTex(kind) {
  if (texCache[kind]) return texCache[kind];
  const S = NEEDLES[kind], r = rng(hashStr(kind));
  const tex = canvasTex(256, 128, (c, W, H) => {
    const cy = H / 2;
    c.lineCap = 'round';
    const needle = (x, side, a, len, g, lw) => {
      const ex = x + Math.cos(a) * len, ey = cy + side * Math.sin(a) * len;
      const mx = (x + ex) / 2, my = (cy + ey) / 2 + (S.curve ? S.curve * len : 0);
      if (S.crinkle) { // tinsel: zig-zag strand
        c.strokeStyle = `rgb(${g},${g},${g})`; c.lineWidth = lw; c.beginPath(); c.moveTo(x, cy);
        for (let k = 1; k <= 6; k++) { const q = k / 6; c.lineTo(x + (ex - x) * q + (k % 2 ? 1.6 : -1.6), cy + (ey - cy) * q); }
        c.stroke(); return;
      }
      if (S.spike) { // tapered triangle
        const nx = -Math.sin(a) * side, ny = Math.cos(a);
        c.fillStyle = `rgb(${g},${g},${g})`; c.beginPath();
        c.moveTo(x + nx * lw, cy + ny * lw * side); c.lineTo(ex, ey); c.lineTo(x - nx * lw, cy - ny * lw * side); c.fill(); return;
      }
      const gb = Math.round(g * 0.72);
      c.strokeStyle = `rgb(${gb},${gb},${gb})`; c.lineWidth = lw;
      c.beginPath(); c.moveTo(x, cy); c.quadraticCurveTo(mx, my, (mx + ex) / 2, (my + ey) / 2 + (S.curve ? S.curve * len * 0.4 : 0)); c.stroke();
      c.strokeStyle = `rgb(${g},${g},${g})`; c.lineWidth = lw * 0.75;
      c.beginPath(); c.moveTo((x + mx) / 2, (cy + my) / 2); c.quadraticCurveTo(mx, my + (S.curve ? S.curve * len * 0.5 : 0), ex, ey + (S.curve ? S.curve * len : 0)); c.stroke();
    };
    c.strokeStyle = '#4a3a2c'; c.lineWidth = S.twig;
    c.beginPath(); c.moveTo(2, cy); c.lineTo(W - 14, cy); c.stroke();
    for (let pass = 0; pass < 2; pass++) {
      for (let x = 4; x < W - 10; x += S.gap * (0.8 + r() * 0.4)) {
        const k = x / W, taper = 1 - 0.5 * Math.pow(k, 2.5);
        const n = S.clump ? S.clump : 1;
        for (let q = 0; q < n; q++) for (const side of [-1, 1]) {
          const a = (S.clump ? S.ang * (0.35 + 0.9 * (q / (n - 1))) : S.ang) + (r() - 0.5) * S.jit + (pass ? 0 : 0.18);
          const len = Math.min(60, S.len * taper * (0.75 + 0.35 * r()) * (pass ? 1 : 0.88));
          const g = pass ? 170 + r() * 85 : 90 + r() * 55;
          needle(x, side, a, len, g | 0, S.lw * (pass ? 1 : 1.2));
        }
      }
    }
    // tuft at the tip
    for (let q = 0; q < 9; q++) needle(W - 22, q % 2 ? 1 : -1, 0.15 + q * 0.06, S.len * 0.45, 200 + (r() * 55) | 0, S.lw);
  });
  return (texCache[kind] = tex);
}
const noiseTex = (key, base, amp, w = 128, extra) => texCache[key] || (texCache[key] = canvasTex(w, w, (c, W, H) => {
  const r = rng(hashStr(key));
  c.fillStyle = base; c.fillRect(0, 0, W, H);
  for (let i = 0; i < W * H / 6; i++) { const g = r() < 0.5 ? 0 : 255; c.fillStyle = `rgba(${g},${g},${g},${r() * amp})`; c.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
  extra?.(c, W, H, r);
}));
const barkTex = () => noiseTex('bark', '#c9b29a', 0.25, 128, (c, W, H, r) => {
  for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(40,25,15,${0.15 + r() * 0.35})`; c.fillRect(r() * W, 0, 1 + r() * 3, H); }
});
const weaveTex = () => texCache.weave || (texCache.weave = canvasTex(128, 128, (c, W) => {
  c.fillStyle = '#7a6a55'; c.fillRect(0, 0, W, W);
  const s = 16;
  for (let y = 0; y < W; y += s / 2) for (let x = 0; x < W; x += s) {
    const o = ((y / (s / 2)) % 2) * (s / 2), g = c.createLinearGradient(0, y, 0, y + s / 2);
    g.addColorStop(0, '#d8cbb4'); g.addColorStop(0.5, '#fff6e4'); g.addColorStop(1, '#a8977e');
    c.fillStyle = g; c.beginPath(); c.ellipse(x + o + s / 2, y + s / 4, s / 2 - 1, s / 4 - 0.5, 0, 0, TAU); c.fill();
  }
}, { repeat: [6, 2] }));
const woodTex = () => noiseTex('wood', '#d9c4a8', 0.12, 128, (c, W, H, r) => {
  for (let i = 0; i < 40; i++) { c.strokeStyle = `rgba(70,40,20,${0.1 + r() * 0.25})`; c.lineWidth = 0.6 + r() * 1.5; c.beginPath(); const y = r() * H; c.moveTo(0, y); c.bezierCurveTo(W / 3, y + (r() - 0.5) * 8, (2 * W) / 3, y + (r() - 0.5) * 8, W, y); c.stroke(); }
});
const dotsTex = () => texCache.dots || (texCache.dots = canvasTex(128, 128, (c, W) => {
  c.fillStyle = '#e6e6e6'; c.fillRect(0, 0, W, W);
  c.fillStyle = '#ffffff';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.beginPath(); c.arc(x * 32 + (y % 2) * 16 + 8, y * 32 + 16, 5, 0, TAU); c.fill(); }
}, { repeat: [3, 2] }));

// ---------- shared geometries / materials ----------
const geoCache = {};
/** Crossed bent quads along +X (0..1), width 0.5, double-faced with out/up-biased normals (no dark back faces). */
function cardGeo(p) {
  const key = 'card|' + p.planes.join(',') + '|' + p.droop;
  if (geoCache[key]) return geoCache[key];
  const segs = 4, hw = 0.25, pos = [], nor = [], uv = [], idx = [];
  const up = new THREE.Vector3(0.45, 1, 0).normalize(), n = new THREE.Vector3();
  for (const roll of p.planes) {
    const cr = Math.cos(roll), sr = Math.sin(roll);
    for (const face of [1, -1]) {
      const b0 = pos.length / 3;
      n.set(0, cr * face, sr * face).multiplyScalar(0.45).add(up).normalize();
      for (let i = 0; i <= segs; i++) {
        const x = i / segs, y = -p.droop * x * x;
        for (const s of [-1, 1]) { const z = s * hw * (1 - 0.25 * x * x); pos.push(x, y - z * sr, z * cr); nor.push(n.x, n.y, n.z); uv.push(x, s < 0 ? 0 : 1); }
      }
      for (let i = 0; i < segs; i++) {
        const a = b0 + i * 2, b = a + 1, c = a + 2, d = a + 3;
        if (face > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return (geoCache[key] = shared(g));
}
const sharedGeo = (key, make) => geoCache[key] || (geoCache[key] = shared(make()));
const matCache = {};
const sharedMat = (key, make) => matCache[key] || (matCache[key] = shared(make()));

function foliageMat(T) {
  const p = T.p;
  return sharedMat('fol|' + T.id, () => {
    // Lambert for needles: layered alpha-tested cards mean lots of overdraw, and PBR specular/env is wasted on them.
    if (p.metal) return new THREE.MeshStandardMaterial({ map: needleTex(p.needle), alphaTest: 0.45, metalness: 1, roughness: 0.28, envMapIntensity: 2.2 });
    return new THREE.MeshLambertMaterial({ map: needleTex(p.needle), alphaTest: 0.5, emissive: p.sheen || '#000000', emissiveIntensity: p.sheen ? 0.06 : 0 });
  });
}

// ---------- pots (geometry cached at nominal radius 0.3; group scaled in XZ) ----------
const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
function merge(geos) { // tiny merge for pot parts (all indexed, same attributes)
  let n = 0, m = 0;
  for (const g of geos) { n += g.attributes.position.count; m += g.index.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = new Uint32Array(m);
  let o = 0, oi = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < g.index.count; i++) idx[oi + i] = g.index.array[i] + o;
    o += g.attributes.position.count; oi += g.index.count; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
const POT_PARTS = {
  terracotta: () => ({
    main: lathe([[0, 0], [0.2, 0], [0.215, 0.012], [0.262, 0.262], [0.268, 0.27], [0.3, 0.272], [0.306, 0.29], [0.306, 0.335], [0.298, 0.342], [0.28, 0.342], [0.272, 0.31], [0.0, 0.31]]),
  }),
  basket: () => ({
    main: merge([new THREE.CylinderGeometry(0.29, 0.25, 0.3, 32, 1, true).translate(0, 0.15, 0), new THREE.CircleGeometry(0.27, 32).rotateX(-Math.PI / 2).translate(0, 0.3, 0)]),
    rim: merge([at(new THREE.TorusGeometry(0.29, 0.024, 8, 40), 0, 0.305, 0, Math.PI / 2), at(new THREE.TorusGeometry(0.252, 0.018, 6, 40), 0, 0.012, 0, Math.PI / 2)]),
  }),
  bucket: () => ({
    main: lathe([[0, 0], [0.22, 0], [0.226, 0.01], [0.285, 0.33], [0.296, 0.345], [0.286, 0.347], [0.276, 0.33], [0, 0.33]]),
    rim: merge([
      at(new THREE.TorusGeometry(0.237, 0.012, 6, 40), 0, 0.07, 0, Math.PI / 2), at(new THREE.TorusGeometry(0.276, 0.012, 6, 40), 0, 0.28, 0, Math.PI / 2),
      new THREE.TorusGeometry(0.3, 0.007, 6, 24, Math.PI).rotateX(-0.45).translate(0, 0.33, 0),
    ]),
  }),
  crate: () => {
    const parts = [];
    for (let s = 0; s < 4; s++) for (let k = 0; k < 3; k++) parts.push(new THREE.BoxGeometry(0.56, 0.095, 0.035).translate(0, 0.055 + k * 0.105, 0.265).rotateY((s * Math.PI) / 2));
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) parts.push(new THREE.BoxGeometry(0.06, 0.33, 0.06).translate(x * 0.262, 0.165, z * 0.262));
    parts.push(new THREE.BoxGeometry(0.52, 0.02, 0.52).translate(0, 0.3, 0));
    return { main: merge(parts) };
  },
  stand: () => {
    const legs = [];
    for (let i = 0; i < 4; i++) legs.push(new THREE.BoxGeometry(0.06, 0.05, 0.24).rotateX(-0.42).translate(0, 0.07, 0.28).rotateY((i * Math.PI) / 2 + Math.PI / 4));
    return {
      main: merge([lathe([[0, 0.05], [0.18, 0.05], [0.235, 0.07], [0.26, 0.15], [0.268, 0.17], [0.25, 0.172], [0.23, 0.12], [0, 0.12]]), ...legs]),
      metal: merge([0, 1, 2].map((i) => new THREE.CylinderGeometry(0.01, 0.01, 0.16, 8).rotateX(Math.PI / 2).translate(0, 0.15, 0.2).rotateY((i * TAU) / 3))
        .concat([0, 1, 2].map((i) => new THREE.SphereGeometry(0.022, 10, 8).translate(0, 0.15, 0.285).rotateY((i * TAU) / 3)))),
    };
  },
  ceramic: () => ({
    main: lathe([[0, 0], [0.17, 0], [0.2, 0.015], [0.26, 0.08], [0.3, 0.19], [0.293, 0.28], [0.255, 0.33], [0.262, 0.352], [0.275, 0.368], [0.262, 0.372], [0.245, 0.35], [0, 0.35]], 40),
    gold: at(new THREE.TorusGeometry(0.262, 0.009, 8, 48), 0, 0.338, 0, Math.PI / 2),
  }),
  gift: () => ({
    main: merge([new THREE.BoxGeometry(0.54, 0.3, 0.54).translate(0, 0.15, 0), new THREE.BoxGeometry(0.575, 0.07, 0.575).translate(0, 0.325, 0)]),
    gold: merge([
      new THREE.BoxGeometry(0.08, 0.364, 0.58).translate(0, 0.181, 0), new THREE.BoxGeometry(0.58, 0.364, 0.08).translate(0, 0.181, 0),
      new THREE.TorusGeometry(0.06, 0.018, 8, 20).scale(1, 1, 0.5).rotateZ(0.5).translate(-0.06, 0.29, 0.3),
      new THREE.TorusGeometry(0.06, 0.018, 8, 20).scale(1, 1, 0.5).rotateZ(-0.5).translate(0.06, 0.29, 0.3),
      new THREE.SphereGeometry(0.03, 10, 8).translate(0, 0.29, 0.3),
    ]),
  }),
};
function potMaterials(id, color) {
  const c = new THREE.Color(color);
  switch (id) {
    case 'terracotta': return { main: new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, map: noiseTex('clay', '#e0d4ca', 0.18), bumpMap: noiseTex('clay', '#e0d4ca', 0.18), bumpScale: 0.6 }) };
    case 'basket': return { main: new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, map: weaveTex(), bumpMap: weaveTex(), bumpScale: 2 }), rim: new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.8), roughness: 0.9 }) };
    case 'bucket': return { main: new THREE.MeshStandardMaterial({ color: c, roughness: 0.42, metalness: 0.7 }), rim: new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.85), roughness: 0.35, metalness: 0.8 }) };
    case 'crate': return { main: new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, map: woodTex() }) };
    case 'stand': return { main: new THREE.MeshStandardMaterial({ color: c, roughness: 0.38, metalness: 0.15 }) };
    case 'ceramic': return { main: new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }) };
    case 'gift': return { main: new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, map: dotsTex() }) };
  }
  return { main: new THREE.MeshStandardMaterial({ color: c }) };
}
const SHARED_POT_MAT = {
  metal: () => sharedMat('chrome', () => new THREE.MeshStandardMaterial({ color: '#d8dde2', metalness: 1, roughness: 0.2 })),
  gold: () => sharedMat('gold', () => new THREE.MeshStandardMaterial({ color: '#e0b040', metalness: 0.9, roughness: 0.28 })),
};

function buildPot(id, color, potR) {
  const parts = (geoCache['potparts|' + id] ||= (() => {
    const p = POT_PARTS[id]();
    for (const g of Object.values(p)) shared(g);
    return p;
  })());
  const mats = potMaterials(id, color), g = new THREE.Group();
  for (const [role, geo] of Object.entries(parts)) {
    const m = new THREE.Mesh(geo, mats[role] || SHARED_POT_MAT[role]?.() || mats.main);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }
  const soil = new THREE.Mesh(sharedGeo('soil', () => new THREE.CircleGeometry(0.27, 28).rotateX(-Math.PI / 2)),
    sharedMat('soil', () => new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 1, map: noiseTex('soilt', '#b8a898', 0.5) })));
  soil.position.y = POT_H[id] - (id === 'stand' ? 0.05 : 0.025);
  soil.receiveShadow = true;
  g.add(soil);
  g.scale.set(potR / 0.3, 1, potR / 0.3);
  return g;
}

// ---------- glints (tinsel) ----------
const glintMat = (color) => new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, color: { value: new THREE.Color(color) }, boost: { value: 1 } },
  vertexShader: `attribute float phase; uniform float time; varying float vA;
    void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
      float s = pow(max(0.0, sin(time * (1.3 + fract(phase * 7.0)) + phase * 6.2831)), 18.0); vA = s;
      gl_PointSize = (1.0 + 34.0 * s) * (2.2 / -mv.z) * 6.0; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 color; uniform float boost; varying float vA;
    void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d);
      float star = max(0.0, 1.0 - abs(d.x) * 16.0) * max(0.0, 1.0 - abs(d.y) * 2.1) + max(0.0, 1.0 - abs(d.y) * 16.0) * max(0.0, 1.0 - abs(d.x) * 2.1);
      float a = (star * 0.9 + smoothstep(0.22, 0.0, r)) * vA; if (a < 0.01) discard;
      gl_FragColor = vec4(color * a * 2.5 * boost, 1.0); }`,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
});

// ---------- build ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export function buildTree(tree, env) {
  const T = TREE_TYPES.find((t) => t.id === tree.type) || TREE_TYPES[0], p = T.p;
  const potId = POT_H[tree.pot] ? tree.pot : 'terracotta';
  const hS = clamp(tree.height ?? 0.75), wS = clamp(tree.width ?? 0.7), dens = clamp(tree.density ?? 0.7), snow = clamp(tree.snow ?? 0);
  const height = 1.2 + hS * 1.2, maxR = 0.45 + wS * 0.5;
  const potH = POT_H[potId], baseY = Math.max(0.4, potH + 0.16), topY = baseY + height;
  const radiusAt = (v) => maxR * (0.035 + 0.965 * Math.pow(clamp(v), p.prof)) * (1 + 0.14 * Math.sin(Math.PI * clamp(v)) * (1 - clamp(v)));
  const yOf = (v) => topY - v * height;
  // Each branch gets its own seeded streams (layout + snow) so changing snow / width / density only
  // touches what it must, instead of shifting one shared sequence and reshuffling the whole tree.
  const seed = hashStr(T.id) ^ 0x51ed27;
  const reseed = (...k) => { const h = k.reduce((a, x) => Math.imul(a ^ (x + 1), 0x9e3779b1), seed); rnd = rng(h); rs = rng(h ^ 0x5bd1e995); };
  let rnd, rs;
  reseed(-1);
  const wk = 0.8 / maxR; // counts come from a width-independent radius, so the width slider just stretches
  const base = new THREE.Color(tree.color);
  const group = new THREE.Group();
  group.name = 'tree';

  // --- lay out sprigs (or puffs) ---
  const items = []; // flat: x,y,z, yaw, pitch, roll, L, r,g,b
  const recipe = []; // per item: kind (0 sprig / 1 puff), tier, a, b, c — enough to recolour without a rebuild
  const keys = []; // draw order: outer sprigs first, so early-Z rejects the inner ones they hide
  const snowItems = [];
  const hooks = []; // points on real branches where hanging decorations can hook on
  const tierColor = (i) => p.rainbow ? _c.copy(base).offsetHSL((i / p.tiers) * 0.92, 0, 0) : _c.copy(base);
  const tipCol = new THREE.Color(), _frost = new THREE.Color();
  const sprigColor = (tier, outer, shade, frostK) => {
    const col = tierColor(tier);
    if (p.tipHue) tipCol.set(p.tipHue); else tipCol.copy(col).offsetHSL(0.035, 0.05, 0.1);
    col.lerp(tipCol, outer * p.tip * 4 > 1 ? 1 : outer * p.tip * 4).multiplyScalar(shade * (p.bright || 1));
    if (p.tint) { col.r *= p.tint[0]; col.g *= p.tint[1]; col.b *= p.tint[2]; }
    if (frostK >= 0) col.lerp(_frost.setRGB(0.85, 0.9, 0.95).multiplyScalar(Math.min(1, shade * 1.2)), 0.35 + 0.35 * frostK);
    return col;
  };
  const puffColor = (tier, dh, dl) => tierColor(tier).offsetHSL(dh, 0, dl);
  const pushSprig = (x, y, z, yaw, pitch, L, shade, tier, outer) => {
    const frost = (p.frost || 0) + snow * 0.35, fu = rs(), fk = rs(); // always drawn: fixed stream use per sprig
    const frostK = fu < frost * (0.5 + outer * 0.5) ? fk : -1;
    const col = sprigColor(tier, outer, shade, frostK);
    recipe.push(0, tier, outer, shade, frostK);
    items.push(x, y, z, yaw, pitch, (rnd() - 0.5) * 0.6, L, col.r, col.g, col.b);
    keys.push(outer);
    for (let k = 0; k < 3; k++) {
      const u = rs(), dd = rs(), sz = 0.55 + 0.5 * rs(), yj = rs();
      // thresholds grow with snow, so clumps appear one by one and grow in place (no reshuffle)
      if (outer <= 0.3 || u > snow * (1.4 - k * 0.35)) continue;
      // thin clump lying along the sprig's spine (reads as snow on the branch, not polka dots)
      const d = L * (0.2 + 0.6 * dd), q = d / L, g = 0.5 + 0.5 * Math.min(1, snow * 1.6);
      snowItems.push(x + Math.cos(yaw) * d * Math.cos(pitch), y - Math.sin(pitch) * d - p.droop * L * q * q + L * 0.03, z + Math.sin(yaw) * d * Math.cos(pitch),
        yaw + (yj - 0.5) * 0.4, L * 0.17 * sz * g, L * 0.028 * sz * g, L * 0.06 * sz * g, pitch + 2 * p.droop * q);
    }
  };

  const fill = 0.38 + 0.85 * dens;
  if (p.style === 'puff') {
    for (let i = 0; i < p.tiers; i++) {
      const v1 = Math.pow((i + 1) / p.tiers, p.tierPow), v0 = Math.pow(i / p.tiers, p.tierPow);
      for (const [vk, rk, nk] of [[0.15, 0.8, 1], [0.55, 0.55, 0.7], [0.4, 0.25, 0.35]]) {
        const v = v1 - (v1 - v0) * vk, rt0 = radiusAt(v) * rk, y0 = yOf(v);
        const k = Math.max(2, Math.round((4 + rt0 * wk * 34) * fill * nk));
        reseed(i, vk * 100); const off = rnd() * TAU;
        for (let b = 0; b < k; b++) {
          reseed(i, vk * 100, b);
          const th = off + (b / k) * TAU + (rnd() - 0.5) * 0.5;
          const rt = rt0 * (0.85 + 0.25 * rnd()), y = y0 + (rnd() - 0.5) * (v1 - v0) * height * 0.5;
          const pr = clamp(radiusAt(v) * 0.27, 0.055, 0.16) * (0.8 + 0.35 * rnd()) * (0.75 + 0.35 * dens);
          const dh = (rnd() - 0.5) * 0.04, dl = (rnd() - 0.4) * 0.12, col = puffColor(i, dh, dl);
          recipe.push(1, i, dh, dl, 0);
          items.push(Math.cos(th) * rt, y + pr * 0.2, Math.sin(th) * rt, th, 0, 0, pr, col.r, col.g, col.b);
          keys.push(rk);
          if (rk === 0.8) hooks.push(new THREE.Vector3(Math.cos(th) * (rt + pr * 0.4), y - pr * 0.2, Math.sin(th) * (rt + pr * 0.4)));
          if (rs() < snow * 1.2) snowItems.push(Math.cos(th) * rt, y + pr * 0.85, Math.sin(th) * rt, th, pr * 0.75, pr * 0.3, pr * 0.75, 0);
        }
      }
    }
    reseed(-2);
    const col = puffColor(0, 0, 0);
    recipe.push(1, 0, 0, 0, 0);
    items.push(0, topY - 0.06, 0, 0, 0, 0, 0.07, col.r, col.g, col.b);
    keys.push(1);
  } else {
    for (let i = 0; i < p.tiers; i++) {
      const tp = p.tierPow * 1.3; // tiers bunch up towards the tip, like real growth (no bare gap under the crown)
      const v0 = Math.pow(i / p.tiers, tp), v1 = Math.pow((i + 1) / p.tiers, tp);
      for (let j = 0; j < p.rings; j++) {
        const vt = v1 - (v1 - v0) * (j / p.rings) * 0.95;
        reseed(i, j);
        // lowest ring of each tier flares out, upper rings tuck in: a layered outline instead of a smooth cone
        const flare = (j === 0 ? 1.05 : 1) * (0.95 + 0.1 * rnd());
        const rt = radiusAt(vt) * (1 - p.scallop * (j / p.rings)) * flare, yt = yOf(vt);
        const k = Math.max(5, Math.round((4 + rt * wk * 30) * fill * p.spread));
        const off = rnd() * TAU;
        for (let b = 0; b < k; b++) {
          reseed(i, j, b);
          const th = off + ((b + (rnd() - 0.5) * 0.5) / k) * TAU;
          const pitch = p.pitch + (rnd() - 0.5) * 0.18;
          const len = rt * (0.8 + rnd() * 0.3);
          const ya = yt + len * Math.tan(pitch);
          hooks.push(new THREE.Vector3(Math.cos(th) * len * 0.75, ya + (yt - ya) * 0.75, Math.sin(th) * len * 0.75));
          const L0 = Math.min(p.sprig * (0.5 + 0.5 * Math.sqrt(rt / maxR)), len * 0.95 + 0.05);
          const L0r = Math.min(p.sprig * (0.5 + 0.5 * Math.sqrt(rt / maxR)), len * wk * 0.95 + 0.05);
          const m = Math.max(1, Math.round((len * wk / (L0r * 0.42)) * (0.4 + 0.7 * dens)));
          for (let s = 0; s < m; s++) {
            const tt = m === 1 ? 1 : 0.28 + 0.72 * (s / (m - 1));
            const side = s === m - 1 ? 0 : s % 2 ? 1 : -1;
            const L = L0 * (0.8 + 0.35 * rnd()) * (side ? 0.85 : 1);
            const d = side ? len * tt - L * 0.35 : Math.max(0, len - L * 0.85);
            const yaw = th + side * (0.55 + rnd() * 0.55);
            const y = ya + (yt - ya) * (d / len);
            const shade = (p.shade[0] + (p.shade[1] - p.shade[0]) * Math.pow(tt, 1.3)) * (0.85 + 0.3 * rnd());
            pushSprig(Math.cos(th) * d, y, Math.sin(th) * d, yaw, pitch + (rnd() - 0.5) * 0.35 + (side ? 0.1 : 0), L, shade, i, tt);
          }
        }
      }
    }
    // short leader with a full crown of side shoots, so the tip (and a topper on it) isn't a bare spike
    reseed(-2);
    const L = Math.min(0.16, p.sprig * 0.55) * (1 - Math.max(0, p.droop) * 0.5);
    pushSprig(0, topY - L * 0.98, 0, 0, -Math.PI / 2 + 0.02, L, 1, 0, 1);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + rnd() * 0.5; pushSprig(0, topY - L * (0.9 + 0.5 * (i % 2)), 0, a, -0.8 + rnd() * 0.4, L * (0.8 + 0.3 * (i % 2)), 0.95, 0, 1); }
  }

  // --- instanced meshes ---
  const count = items.length / 10;
  const puff = p.style === 'puff';
  const folGeo = puff ? sharedGeo('puff', () => new THREE.SphereGeometry(1, 14, 10)) : cardGeo(p);
  const folMat = puff
    ? sharedMat('puff', () => new THREE.MeshStandardMaterial({ roughness: 0.8, emissive: '#ffffff', emissiveIntensity: 0.04 }))
    : foliageMat(T);
  const fol = new THREE.InstancedMesh(folGeo, folMat, count);
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => keys[b] - keys[a]);
  for (let i = 0; i < count; i++) {
    const o = order[i] * 10;
    _p.set(items[o], items[o + 1], items[o + 2]);
    if (puff) { _q.setFromAxisAngle(_s.set(0, 1, 0), -items[o + 3]); _s.set(items[o + 6] * 1.08, items[o + 6] * 0.94, items[o + 6]); }
    else { _e.set(items[o + 5], -items[o + 3], -items[o + 4], 'YZX'); _q.setFromEuler(_e); _s.setScalar(items[o + 6]); }
    fol.setMatrixAt(i, _m.compose(_p, _q, _s));
    fol.setColorAt(i, _c.setRGB(items[o + 7], items[o + 8], items[o + 9]));
  }
  fol.castShadow = true; // no receiveShadow: shadow sampling on many overdrawn cards costs more than it shows
  fol.computeBoundingSphere();
  group.add(fol);

  if (snowItems.length) {
    const n = snowItems.length / 8;
    const sn = new THREE.InstancedMesh(sharedGeo('snow', () => new THREE.IcosahedronGeometry(1, 1)),
      sharedMat('snow', () => new THREE.MeshLambertMaterial({ color: '#f4f8ff', emissive: '#1c2430' })), n);
    for (let i = 0; i < n; i++) {
      const o = i * 8;
      _q.setFromEuler(_e.set(0, -snowItems[o + 3], -snowItems[o + 7], 'YZX'));
      sn.setMatrixAt(i, _m.compose(_p.set(snowItems[o], snowItems[o + 1], snowItems[o + 2]), _q, _s.set(snowItems[o + 4], snowItems[o + 5], snowItems[o + 6])));
    }
    sn.castShadow = true; sn.receiveShadow = true;
    sn.computeBoundingSphere();
    group.add(sn);
  }

  // dark inner core so gaps read as depth (smaller + fainter when sparse)
  const coreCol = base.clone().multiplyScalar(puff ? 0.55 : p.metal ? 0.18 : 0.22);
  const core = new THREE.Mesh(sharedGeo('core', () => new THREE.ConeGeometry(1, 1, 20, 1, true).translate(0, 0.5, 0)),
    new THREE.MeshLambertMaterial({ color: coreCol, side: THREE.DoubleSide }));
  core.renderOrder = -1; // opaque core first, so early-Z rejects the hidden inner cards
  const coreR = maxR * (puff ? 0.5 : p.needle === 'pine' ? 0.16 : 0.22 + 0.25 * dens);
  core.position.y = baseY + 0.04;
  core.scale.set(coreR, height * 0.72, coreR); // stops well below the tip: a smooth cone poking out of the top tiers reads as fake
  group.add(core);

  // trunk, down into the pot
  const tr = 0.03 + maxR * 0.035;
  const trunk = new THREE.Mesh(sharedGeo('trunk', () => new THREE.CylinderGeometry(0.35, 1, 1, 10, 1).translate(0, 0.5, 0)),
    sharedMat('bark', () => new THREE.MeshStandardMaterial({ color: '#6b4a32', roughness: 0.95, map: barkTex(), bumpMap: barkTex(), bumpScale: 1.5 })));
  trunk.position.y = 0.05;
  trunk.scale.set(tr, topY * 0.85, tr);
  trunk.castShadow = true;
  group.add(trunk);

  // pot
  const potColor = (t) => t.potColor || POTS.find((x) => x.id === potId).defaultColor;
  let potNow = potColor(tree), colorNow = tree.color, pot = buildPot(potId, potNow, 0.25 + 0.08 * wS);
  group.add(pot);

  // tinsel glints
  let glints = null;
  if (p.glints) {
    reseed(-3);
    const n = Math.round(120 + 160 * dens * hS), pos = new Float32Array(n * 3), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = 0.04 + 0.96 * Math.sqrt(rnd()), a = rnd() * TAU, r = radiusAt(v) * (0.85 + 0.15 * rnd());
      pos.set([Math.cos(a) * r, yOf(v) - 0.03, Math.sin(a) * r], i * 3); ph[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
    glints = new THREE.Points(g, glintMat(new THREE.Color(p.glints).lerp(base, 0.25)));
    glints.renderOrder = 2;
    group.add(glints);
  }

  // hit surface: closed lathe following radiusAt
  const prof = [new THREE.Vector2(0, baseY)];
  for (let i = 24; i >= 0; i--) { const v = i / 24; prof.push(new THREE.Vector2(radiusAt(v), yOf(v))); }
  prof.push(new THREE.Vector2(0, topY));
  const hitMesh = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), new THREE.MeshBasicMaterial({ visible: false }));
  hitMesh.visible = false;
  group.add(hitMesh);

  const disposeObj = (root) => root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.material && !o.material.userData.shared) o.material.dispose();
  });

  return {
    group,
    geom: { baseY, topY, height, maxRadius: maxR, radiusAt, hitMesh, hooks },
    /** New tree / pot colour without rebuilding the shape (colour pickers fire on every drag step). */
    recolor(t) {
      if (potColor(t) !== potNow) { // pot only: cheap rebuild of its few materials
        potNow = potColor(t);
        group.remove(pot); disposeObj(pot);
        pot = buildPot(potId, potNow, 0.25 + 0.08 * wS);
        group.add(pot);
      }
      if (t.color === colorNow) return; // pot colour drags mustn't repaint thousands of sprigs
      colorNow = t.color;
      base.set(t.color);
      for (let i = 0; i < count; i++) {
        const k = order[i] * 5;
        fol.setColorAt(i, recipe[k] ? puffColor(recipe[k + 1], recipe[k + 2], recipe[k + 3]) : sprigColor(recipe[k + 1], recipe[k + 2], recipe[k + 3], recipe[k + 4]));
      }
      fol.instanceColor.needsUpdate = true;
      core.material.color.copy(base).multiplyScalar(puff ? 0.55 : p.metal ? 0.18 : 0.22);
      if (glints) glints.material.uniforms.color.value.set(p.glints).lerp(base, 0.25);
    },
    update(env) {
      if (glints) { glints.material.uniforms.time.value = env.t; glints.material.uniforms.boost.value = 0.6 + 0.6 * (env.dark ?? 0); }
    },
    dispose() { disposeObj(group); },
  };
}
