// Shared three.js helpers for baubles / toppers / extras: caches, env map, glow, ribbons, bows, snowflakes.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, twinkle, TAU } from './draw-utils.js';

export { THREE };
export const whiten = (c, k) => new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k);
export const share = (o) => { o.userData.shared = true; return o; };

// LRU caches. An evicted entry that nothing in the scene uses is disposed. One still in use stops being shared, so
// the item that owns it frees it on its own disposal (disposing it now would only re-upload it and then leak it).
let liveScene = null; // set from env by mat()/envMap()
function inUse(res) {
  let used = false;
  liveScene?.traverse((o) => {
    if (used) return;
    if (o.geometry === res) used = true;
    for (const mt of [].concat(o.material ?? [])) for (const v of Object.values(mt)) if (v === res) used = true;
  });
  return used;
}
// Keys without '|' are fixed resources (glow, spark, bow…): kept forever, so option-keyed churn can't evict them.
export function lru(max) {
  const m = new Map(), forever = new Map();
  return (key, make) => {
    if (!key.includes('|')) return forever.get(key) ?? forever.set(key, share(make())).get(key);
    let v = m.get(key);
    if (v) { m.delete(key); m.set(key, v); return v; }
    v = share(make());
    m.set(key, v);
    if (m.size > max) {
      const [k, old] = m.entries().next().value;
      m.delete(k);
      if (inUse(old)) old.userData.shared = false; else old.dispose?.();
    }
    return v;
  };
}
export const geo = lru(300);
export const tex = lru(120);

/** Cached CanvasTexture painted once per key (key should include every option the painting uses). */
export function canvasTex(key, w, h, paint, srgb = true, rx = 1, ry = 1) {
  return tex(key, () => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    t.repeat.set(rx, ry);
    return t;
  });
}

/** One shared PMREM env map (three's procedural room) for reflections. */
let envTex = null;
export function envMap(env) {
  if (env?.scene) liveScene = env.scene;
  if (!envTex && env?.renderer) {
    const pm = new THREE.PMREMGenerator(env.renderer), room = new RoomEnvironment();
    envTex = share(pm.fromScene(room, 0.04).texture);
    pm.dispose();
    room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  return envTex;
}

/**
 * Material registered on `root` so tick() can dim reflections at night and scale glow.
 * p.glow = emissive intensity at full night (day keeps ~12% of it).
 */
export function mat(root, env, p = {}, Ctor = THREE.MeshPhysicalMaterial) {
  if (env?.scene) liveScene = env.scene;
  const { glow = 0, env: envI = p.metalness || p.transmission ? 1 : 0.45, ...rest } = p;
  const m = new Ctor(rest);
  if ('envMap' in m) { m.envMap = envMap(env); m.envMapIntensity = envI; }
  (root.userData.mats ||= []).push({ m, e: envI, glow });
  if (glow) m.emissiveIntensity = glow * (0.12 + 0.88 * (env?.dark || 0));
  return m;
}

/** Like mat(), but one material per key for every item (shared: item disposal skips it). Keys must be a small fixed set. */
const matCache = new Map();
export function sharedMat(key, root, env, p, Ctor) {
  let e = matCache.get(key);
  if (!e) { const tmp = { userData: {} }; share(mat(tmp, env, p, Ctor)); e = tmp.userData.mats[0]; matCache.set(key, e); }
  (root.userData.mats ||= []).push(e);
  return e.m;
}

const glowTexture = () => canvasTex('glow', 128, 128, (c, w) => {
  const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.45)'); g.addColorStop(0.5, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, w);
});
const sparkTexture = () => canvasTex('spark', 64, 64, (c, w) => {
  c.translate(w / 2, w / 2);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,255,240,0.6)'); g.addColorStop(1, 'rgba(255,255,240,0)');
  c.fillStyle = g;
  for (const [sx, sy] of [[0.07, 1], [1, 0.07]]) { c.save(); c.scale(sx, sy); c.beginPath(); c.arc(0, 0, w / 2, 0, TAU); c.fill(); c.restore(); }
  c.beginPath(); c.arc(0, 0, w * 0.12, 0, TAU); c.fill();
});

/** Additive halo sprite; opacity = amt at night, ~15% by day. */
export function glowSprite(root, color, scale, amt = 1, map = glowTexture()) {
  const m = new THREE.SpriteMaterial({ map, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(scale);
  (root.userData.sprites ||= []).push({ s, amt, scale });
  return s;
}
export const raysTexture = () => canvasTex('rays', 256, 256, (c, w) => {
  c.translate(w / 2, w / 2);
  for (let i = 0; i < 16; i++) {
    c.rotate(TAU / 16);
    const len = w / 2 * (i % 2 ? 0.7 : 1), g = c.createLinearGradient(0, 0, 0, -len);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(-w * 0.02, 0); c.lineTo(0, -len); c.lineTo(w * 0.02, 0); c.fill();
  }
});

/** n twinkling star glints scattered over a sphere of radius r centred at c (local coords). */
let glintMtl = null;
export function addGlints(root, n, seed, r, c = new THREE.Vector3(), size = 0.9, filter = null) {
  const R = rng(seed);
  glintMtl ??= share(new THREE.SpriteMaterial({ map: sparkTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6) }));
  const mtl = glintMtl; // never changes per item: one material for every glint
  const list = (root.userData.glints ||= []);
  for (let i = 0, added = 0; i < n * 4 && added < n; i++) {
    const y = R() * 2 - 1, a = R() * TAU, rr = Math.sqrt(1 - y * y), p = new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr);
    if (filter && !filter(p)) continue;
    const s = new THREE.Sprite(mtl);
    s.position.copy(p).multiplyScalar(r * 1.02).add(c);
    root.add(s);
    s.visible = false; // until tick() sizes it
    list.push({ s, ph: R() * 40, size: r * size * (0.6 + R() * 0.6) });
    added++;
  }
}

/** Per-frame: night dimming of reflections, glow scaling, glint twinkle. */
export function tick(root, env, glowK = 1) { // glowK: live glow multiplier (topper Glow slider)
  const d = env.dark || 0, t = env.t || 0;
  for (const x of root.userData.mats || []) {
    if (x.m.envMap) x.m.envMapIntensity = x.e * (1 - 0.85 * d);
    if (x.glow) x.m.emissiveIntensity = x.glow * glowK * (0.12 + 0.88 * d);
  }
  for (const x of root.userData.sprites || []) x.s.material.opacity = Math.min(1, x.amt * glowK * (0.15 + 0.85 * d));
  // glints may hang on any child (baubles add them to the body): gather them once
  if (!root.userData.allGlints) { root.userData.allGlints = []; root.traverse((o) => { if (o.userData.glints) root.userData.allGlints.push(...o.userData.glints); }); }
  for (const g of root.userData.allGlints) { const k = twinkle(t, g.ph, 1.6, 8); g.s.visible = k > 0.03; g.s.scale.setScalar(g.size * k); }
}

// ---------- geometry builders ----------

/** Faceted (pyramidal) star in the XY plane, points from the top clockwise; radii per point. */
export function facetStarGeo(radii, inner, depth) {
  const n = radii.length, pos = [], F = [0, 0, depth], B = [0, 0, -depth];
  const rim = [];
  for (let i = 0; i < n * 2; i++) {
    const a = Math.PI / 2 - (i * Math.PI) / n, r = i % 2 ? inner : radii[i / 2];
    rim.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
  }
  for (let i = 0; i < n * 2; i++) {
    const p = rim[i], q = rim[(i + 1) % (n * 2)];
    pos.push(...F, ...q, ...p, ...B, ...p, ...q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Flat band through `pts` (Vector3[]), extending ±w/2 (number or per-point array) along dirs[i]; uv.x = distance / uvLen. */
export function bandGeo(pts, dirs, width, uvLen = 1) {
  const pos = [], uv = [], idx = [];
  let s = 0;
  pts.forEach((p, i) => {
    if (i) s += p.distanceTo(pts[i - 1]);
    const d = dirs[i], w = Array.isArray(width) ? width[i] : width;
    pos.push(p.x - d.x * w / 2, p.y - d.y * w / 2, p.z - d.z * w / 2, p.x + d.x * w / 2, p.y + d.y * w / 2, p.z + d.z * w / 2);
    uv.push(s / uvLen, 0, s / uvLen, 1);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Unit ribbon bow facing +Z: two loops (span ≈ ±1 in x), knot at origin, two tails hanging down to y ≈ -tails. */
export function bowGeos(tails = 1) {
  return geo('bow' + tails, () => {
    // loop: out to +x and back, bulging front/back (z); the band's width runs up (y) so its face shows from the front
    const loop = [], dirs = [], ws = [], N = 40;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * TAU, x = 0.5 * (1 - Math.cos(a));
      loop.push(new THREE.Vector3(x, x * 0.3, Math.sin(a) * 0.26 * (0.4 + x)));
      dirs.push(new THREE.Vector3(-0.15, 1, 0.25 * Math.sin(a)).normalize());
      ws.push(0.18 + 0.32 * Math.sin(Math.PI * x));
    }
    const L = bandGeo(loop, dirs, ws);
    const R = L.clone().scale(-1, 1, 1);
    const tail = [], td = [];
    for (let i = 0; i <= 12; i++) { const k = i / 12; tail.push(new THREE.Vector3(0.05 + k * 0.42, -k * tails, 0.08 + Math.sin(k * 3) * 0.06)); td.push(new THREE.Vector3(1, 0.15, 0.25).normalize()); }
    const T1 = bandGeo(tail, td, 0.26), T2 = T1.clone().scale(-1, 1, 1);
    const knot = new THREE.SphereGeometry(0.17, 16, 12).scale(1, 1, 0.8).toNonIndexed();
    knot.deleteAttribute('uv');
    for (const g of [L, R, T1, T2]) g.deleteAttribute('uv');
    const merged = mergeGeometries([L.toNonIndexed(), R.toNonIndexed(), T1.toNonIndexed(), T2.toNonIndexed(), knot]);
    merged.computeVertexNormals();
    return merged;
  });
}
export function makeBow(root, env, color, tails = 1) {
  const m = mat(root, env, { color, roughness: 0.38, sheen: 1, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5), sheenRoughness: 0.35, clearcoat: 0.3, side: THREE.DoubleSide, env: 0.6 });
  return new THREE.Mesh(bowGeos(tails), m);
}

/** Extruded 6-arm snowflake in the XY plane, radius ≈ 1, thickness ≈ 0.1. */
export function snowflakeGeo() {
  return geo('snowflake', () => {
    const arm = (s, w) => {
      const sh = [];
      const main = new THREE.Shape([[-w, 0], [-w * 0.6, s], [0, s * 1.08], [w * 0.6, s], [w, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
      sh.push(main);
      for (const [k, l] of [[0.45, 0.32], [0.72, 0.22]]) for (const sd of [-1, 1]) {
        sh.push(new THREE.Shape([[0, s * k], [sd * s * l * 0.85, s * (k + l * 0.6)], [sd * (s * l * 0.85 + w * 0.5), s * (k + l * 0.6) - w], [sd * w * 0.3, s * k - w * 1.6]].map(([x, y]) => new THREE.Vector2(x, y))));
      }
      return sh;
    };
    const one = new THREE.ExtrudeGeometry(arm(0.9, 0.09), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 1 });
    one.translate(0, 0, -0.025);
    const parts = [];
    for (let i = 0; i < 6; i++) parts.push(one.clone().rotateZ((i * TAU) / 6));
    const hub = new THREE.CylinderGeometry(0.16, 0.16, 0.1, 6).rotateX(Math.PI / 2).toNonIndexed();
    const g = mergeGeometries([...parts, hub].map((p) => { if (p.index) p = p.toNonIndexed(); p.deleteAttribute('uv'); return p; }));
    g.computeVertexNormals();
    return g;
  });
}

/** Small wire hanging loop at the origin (unit radius 1 ≈ 0.1 wide). */
export const loopGeo = () => geo('loop', () => new THREE.TorusGeometry(0.1, 0.018, 6, 20));

/** Instance matrix: position p, x axis along tangent, z axis along normal n, scale (sx, sy, sz). */
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _s = new THREE.Vector3();
export function frame(m4, p, tangent, n, sx, sy = sx, sz = sx) {
  _x.copy(tangent).normalize();
  _z.copy(n).addScaledVector(_x, -n.dot(_x)).normalize();
  _y.crossVectors(_z, _x);
  m4.makeBasis(_x, _y, _z).scale(_s.set(sx, sy, sz)).setPosition(p);
  return m4;
}
/** Tangent at index i of a point list. */
export function tangentAt(pts, i, out = new THREE.Vector3()) {
  const a = pts[Math.min(i + 1, pts.length - 1)], b = pts[Math.max(i - 1, 0)];
  out.subVectors(a, b);
  if (out.lengthSq() < 1e-10) out.set(1, 0, 0);
  return out.normalize();
}

/** Random-normal "glitter" normal map (shared). */
export const glitterNormal = () => canvasTex('glitterN', 256, 256, (c, w) => {
  const img = c.createImageData(w, w), R = rng(17);
  for (let y = 0; y < w; y += 2) for (let x = 0; x < w; x += 2) {
    const a = R() * TAU, k = Math.sqrt(R()) * 0.8, nx = Math.cos(a) * k, ny = Math.sin(a) * k, nz = Math.sqrt(1 - k * k);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const i = ((y + dy) * w + x + dx) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = (ny * 0.5 + 0.5) * 255; img.data[i + 2] = (nz * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
}, false, 4, 2);
