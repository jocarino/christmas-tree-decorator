// Shared building kit for the 3D locations: merged-geometry builder, transforms, materials and hiding-spot primitives.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TAU, clamp, rng } from './util3d.js';
import * as TX from './roomtex.js';

// ---------- geometry helpers ----------
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
export const M = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s));
export const mul = (a, b) => (a ? a.clone().multiply(b) : b);

/** Planar UVs in metres (box projection on the dominant normal axis), so textures keep a constant scale. */
export function worldUV(g, tile) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv.setXY(i, u / tile, v / tile);
  }
}

export class Builder {
  constructor() { this.b = new Map(); }
  add(mat, geo, m4 = null, { cast = true, receive = false, uv = 0 } = {}) {
    if (m4) geo.applyMatrix4(m4);
    if (uv) worldUV(geo, uv);
    const key = mat.uuid + cast + receive;
    let e = this.b.get(key);
    if (!e) this.b.set(key, (e = { mat, geos: [], cast, receive }));
    // mergeGeometries needs all-indexed or all-non-indexed parts: index the few that arrive without one (Extrude,
    // Shape) instead of un-indexing every sphere and cylinder, which multiplied their vertices
    e.geos.push(geo.index ? geo : mergeVertices(geo));
    if (!geo.index) geo.dispose();
  }
  box(mat, frame, x0, y0, z0, x1, y1, z1, opts) {
    this.add(mat, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), frame, opts);
  }
  rbox(mat, frame, x0, y0, z0, x1, y1, z1, r, opts) {
    this.add(mat, new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, r).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), frame, opts);
  }
  finish(parent, clone = false) {
    const mats = [];
    for (const e of this.b.values()) {
      const g = mergeGeometries(e.geos);
      e.geos.forEach((x) => x.dispose());
      const mat = clone ? e.mat.clone() : e.mat;
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = e.cast; mesh.receiveShadow = e.receive;
      parent.add(mesh);
      mats.push(mat);
    }
    this.b.clear();
    return mats;
  }
}

/** Object3D at frame * local(x,y,z, ry), for animated parts. */
export function pivot(parent, frame, x, y, z, ry = 0) {
  const o = new THREE.Object3D();
  mul(frame, M(x, y, z, ry)).decompose(o.position, o.quaternion, o.scale);
  parent.add(o);
  const inner = new THREE.Object3D(); // animate this one; the outer keeps the placement rotation
  o.add(inner);
  return inner;
}
export function meshAt(parent, geo, mat, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true;
  parent.add(m);
  return m;
}
export const boxGeo = (x0, y0, z0, x1, y1, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
export const rect = (path, x0, y0, x1, y1) => path.moveTo(x0, y0).lineTo(x1, y0).lineTo(x1, y1).lineTo(x0, y1).lineTo(x0, y0);

// ---------- materials ----------
export function makeMats() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const lam = (o) => { delete o.roughness; return new THREE.MeshLambertMaterial(o); }; // matte, cheaper (no specular/env)
  return {
    floor: lam({ map: TX.floor(), roughness: 0.5, color: '#ffffff' }), // no bump: it doubled the floor's cost on an iGPU
    paper: lam({ map: TX.wallpaper(), roughness: 0.92 }),
    wain: lam({ map: TX.wainscot(), roughness: 0.55 }),
    trim: lam({ color: '#6a3f24', map: TX.grain(), roughness: 0.5 }),
    paint: lam({ color: '#efe3cc', roughness: 0.65 }),
    ceil: lam({ color: '#f1e4cb', map: TX.plaster(), roughness: 1 }),
    beam: lam({ color: '#5c3720', map: TX.grain(), roughness: 0.75 }),
    brick: lam({ map: TX.brick(), bumpMap: TX.brick(), bumpScale: 2, roughness: 0.92 }),
    stone: lam({ color: '#a1958a', map: TX.plaster(), roughness: 0.8 }),
    soot: lam({ color: '#140d0a', roughness: 1, side: THREE.BackSide }),
    dark: lam({ color: '#2b1d14', roughness: 1, side: THREE.BackSide }),
    velvet: lam({ color: '#3f7559', map: TX.fabric(), roughness: 0.78 }),
    tartan: lam({ map: TX.tartan(), roughness: 0.9 }),
    dresser: lam({ color: '#6c8c80', map: TX.grain(), roughness: 0.6 }),
    china: std({ map: TX.plate(), roughness: 0.25 }),
    porcelain: std({ color: '#f4f1ea', roughness: 0.25 }),
    brass: std({ color: '#d4a84c', metalness: 1, roughness: 0.3 }),
    iron: std({ color: '#2a2622', metalness: 0.7, roughness: 0.5 }),
    card: lam({ color: '#c49360', map: TX.cardboard(), roughness: 0.92 }),
    chest: lam({ color: '#8a5530', map: TX.grain(), roughness: 0.6 }),
    red: lam({ color: '#b3202a', map: TX.fabric(), roughness: 0.9 }),
    green: lam({ color: '#2a6b3a', map: TX.fabric(), roughness: 0.9 }),
    cuff: lam({ color: '#f6f1e8', map: TX.fabric(), roughness: 1 }),
    garland: lam({ color: '#2a5a30', map: TX.fabric(), roughness: 0.95 }),
    berry: std({ color: '#c8102e', roughness: 0.35 }),
    candle: std({ color: '#f3e6c8', roughness: 0.5, emissive: '#3a2410', emissiveIntensity: 0.3 }),
    shade: lam({ color: '#f3dfb4', map: TX.fabric(), roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffb860', emissiveIntensity: 0.6 }),
    curtain: lam({ color: '#b9862f', map: TX.fabric(), roughness: 0.85, side: THREE.DoubleSide }),
    ladder: lam({ color: '#b98d5c', map: TX.grain(), roughness: 0.7 }),
    mirror: std({ color: '#d8dee4', metalness: 1, roughness: 0.06 }),
    painting: lam({ map: TX.painting(), roughness: 0.6 }),
    books: lam({ map: TX.books(), roughness: 0.8 }),
    rug: lam({ map: TX.rug(), roughness: 0.95 }),
    glass: new THREE.MeshBasicMaterial({ map: TX.frost(), transparent: true, depthWrite: false, opacity: 1 }),
    outside: new THREE.MeshBasicMaterial({ map: TX.night() }),
    snowOut: new THREE.MeshBasicMaterial({ color: '#8d9cc0' }),
  };
}

/** World bbox of visible, rendered meshes (skips the folded ladder and invisible hit boxes). */
export function visibleBox(obj) {
  obj.updateWorldMatrix(true, true);
  const box = new THREE.Box3(), b = new THREE.Box3();
  obj.traverseVisible((o) => {
    if (!o.isMesh || o.material.visible === false) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
  });
  return box;
}

// ---------- environment map (warm room reflections for metals) ----------
export function makeEnvMap(renderer) {
  if (!renderer) return null;
  const s = new THREE.Scene();
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ map: TX.envPano(), side: THREE.BackSide }));
  s.add(sphere);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.02, 0.1, 100);
  pm.dispose(); sphere.geometry.dispose(); sphere.material.dispose();
  return rt.texture;
}

/** Falling snow inside a box; returns tick(t, dt). */
export function snowfall(parent, [x0, x1], [y0, y1], [z0, z1], n = 420, seed = 99) {
  const pos = new Float32Array(n * 3), vel = new Float32Array(n), r = rng(seed), hgt = y1 - y0;
  for (let i = 0; i < n; i++) { pos.set([x0 + r() * (x1 - x0), y0 + r() * hgt, z0 + r() * (z1 - z0)], i * 3); vel[i] = 0.25 + r() * 0.35; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: TX.dot(), size: 0.045, transparent: true, depthWrite: false, color: '#f4f8ff' }));
  pts.frustumCulled = false;
  parent.add(pts);
  return (t, dt) => {
    for (let i = 0; i < n; i++) {
      pos[i * 3 + 1] -= vel[i] * dt;
      pos[i * 3] += Math.sin(t * 0.8 + i) * 0.08 * dt;
      if (pos[i * 3 + 1] < y0) pos[i * 3 + 1] += hgt;
    }
    geo.attributes.position.needsUpdate = true;
  };
}

/** Camera-facing flame sprites around (x, y, z); returns tick(t). */
export function flames(parent, x, y, z, n = 3, spread = 0.1, size = 0.18) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.flame(), color: new THREE.Color('#ffb060').multiplyScalar(1.8), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true }));
    s.center.set(0.5, 0.05);
    s.position.set(x + (i - (n - 1) / 2) * spread, y, z + (i % 2) * 0.03);
    parent.add(s); list.push(s);
  }
  return (t) => list.forEach((f, i) => {
    const k = 0.75 + 0.25 * Math.sin(t * (9 + i * 2.3) + i * 1.7) + 0.1 * Math.sin(t * 23 + i);
    f.scale.set(size + 0.04 * Math.sin(t * 7 + i), size * 2 * k, 1);
    f.material.opacity = 0.75 + 0.25 * k;
  });
}

// ---------- hiding-spot primitives ----------
// Each takes the shared materials and a frame F (Matrix4: position + facing; local +Z faces the room) and returns
// { g, mats, anim(k) } like the house spots. `dress(B)` adds extra static bits (in local space) that belong to the spot,
// so they glow and click with it.
const emissiveMats = (g) => { const mats = []; g.traverse((o) => o.material?.emissive && !mats.includes(o.material) && mats.push(o.material)); return mats; };
function hitBox(parent, sx, sy, sz, x, y, z) {
  const hit = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(x, y, z); parent.add(hit);
}
function spotRoot(F) { const g = new THREE.Group(), root = pivot(g, F, 0, 0, 0); return { g, root }; }

/** Chest/trunk with a lid hinged at the back. */
export function chestSpot(mat, F, { w = 0.44, h = 0.28, d = 0.32, body = mat.chest, band = mat.iron, dress, lidDress, open = 1.9 } = {}) {
  const { g, root } = spotRoot(F), B = new Builder(), hw = w / 2, hd = d / 2;
  B.box(body, null, -hw, 0.03, -hd, hw, h, hd, { uv: 0.6 });
  for (const x of [-hw + 0.06, hw - 0.06]) B.box(band, null, x - 0.02, 0.03, -hd - 0.005, x + 0.02, h, hd + 0.005);
  B.box(mat.dark, null, -hw + 0.02, h - 0.02, -hd + 0.02, hw - 0.02, h + 0.002, hd - 0.02, { cast: false });
  for (const [x, z] of [[-hw + 0.04, -hd + 0.04], [hw - 0.04, -hd + 0.04], [-hw + 0.04, hd - 0.04], [hw - 0.04, hd - 0.04]]) B.add(mat.trim, new THREE.SphereGeometry(0.03, 8, 6), M(x, 0.03, z));
  dress?.(B);
  B.finish(root, true);
  const lid = pivot(root, null, 0, h, -hd);
  B.rbox(body, null, -hw - 0.01, -0.005, -0.01, hw + 0.01, 0.09, d + 0.01, 0.035);
  for (const x of [-hw + 0.06, hw - 0.06]) B.box(band, null, x - 0.02, -0.005, -0.015, x + 0.02, 0.095, d + 0.015);
  B.box(mat.brass, null, -0.035, -0.07, d + 0.005, 0.035, 0.02, d + 0.02);
  lidDress?.(B);
  B.finish(lid, true);
  hitBox(root, w + 0.16, h + 0.3, d + 0.2, 0, (h + 0.3) / 2, 0);
  return { g, mats: emissiveMats(g), anim: (k) => { lid.rotation.x = -k * open; } }; // open < π/2 + a bit for chests against a wall
}

/** Low cabinet with two doors on the front (+Z) and a slab top (counter, workbench, sink unit…). */
export function cabinetSpot(mat, F, { w = 1, h = 0.85, d = 0.5, body = mat.dresser, top = body, dress } = {}) {
  const { g, root } = spotRoot(F), B = new Builder(), hw = w / 2, hd = d / 2, dw = hw - 0.03;
  B.box(body, null, -hw, 0, -hd, -hw + 0.03, h, hd, { uv: 1 });
  B.box(body, null, hw - 0.03, 0, -hd, hw, h, hd, { uv: 1 });
  B.box(body, null, -hw, 0, -hd, hw, 0.08, hd - 0.02, { uv: 1 });
  B.box(body, null, -hw, 0, -hd, hw, h, -hd + 0.02, { uv: 1 });
  B.box(top, null, -hw - 0.03, h, -hd - 0.01, hw + 0.03, h + 0.05, hd + 0.04, { uv: 1 });
  B.add(mat.dark, boxGeo(-hw + 0.03, 0.08, -hd + 0.02, hw - 0.03, h, hd - 0.02), null, { cast: false });
  B.box(mat.card, null, -0.2, 0.08, -0.12, 0.18, 0.3, 0.12);
  dress?.(B);
  B.finish(root, true);
  const doors = [];
  for (const s of [-1, 1]) {
    const p = pivot(root, null, s * (hw - 0.01), 0.1, hd - 0.01);
    B.box(body, null, s > 0 ? -dw : 0, 0, -0.02, s > 0 ? 0 : dw, h - 0.13, 0.01);
    B.box(mat.trim, null, s > 0 ? -dw + 0.06 : 0.06, 0.07, 0.005, s > 0 ? -0.06 : dw - 0.06, h - 0.2, 0.02);
    B.add(mat.brass, new THREE.SphereGeometry(0.02, 10, 8), M(s * -(dw - 0.05), (h - 0.13) / 2, 0.03));
    B.finish(p, true);
    doors.push([p, s]);
  }
  return { g, mats: emissiveMats(g), anim: (k) => doors.forEach(([p, s]) => { p.rotation.y = s * k * 1.9; }) };
}

/** Cupboard with one door: a box of depth `depth` behind an opening w × h whose bottom-centre sits at y0 on the frame.
 *  hinge 'side' swings it open sideways, 'bottom' drops it forward (an oven). */
export function doorSpot(mat, F, { w = 0.7, h = 1.4, y0 = 0, depth = 0.4, body = mat.trim, door = body, hinge = 'side', box = true, dress, doorDress } = {}) {
  const { g, root } = spotRoot(F), B = new Builder(), hw = w / 2, t = 0.04;
  if (box) {
    B.box(body, null, -hw - t, y0 - t, -depth, -hw, y0 + h + t, 0.02, { uv: 1 });
    B.box(body, null, hw, y0 - t, -depth, hw + t, y0 + h + t, 0.02, { uv: 1 });
    B.box(body, null, -hw - t, y0 + h, -depth, hw + t, y0 + h + t, 0.02, { uv: 1 });
    B.box(body, null, -hw - t, y0 - t, -depth, hw + t, y0, 0.02, { uv: 1 });
    B.box(body, null, -hw - t, y0 - t, -depth - t, hw + t, y0 + h + t, -depth, { uv: 1 });
  }
  B.add(mat.dark, boxGeo(-hw, y0, -depth, hw, y0 + h, 0), null, { cast: false });
  B.box(mat.card, null, -Math.min(0.2, hw - 0.05), y0, -depth + 0.04, Math.min(0.2, hw - 0.05), y0 + Math.min(0.25, h * 0.4), -depth + 0.04 + Math.min(0.3, depth - 0.08));
  dress?.(B);
  B.finish(root, true);
  const side = hinge === 'side';
  const p = side ? pivot(root, null, -hw, y0, 0.02) : pivot(root, null, 0, y0, 0.02);
  if (side) {
    B.box(door, null, 0, 0, -0.02, w, h, 0.01);
    B.box(mat.trim, null, 0.07, 0.07, 0.005, w - 0.07, h - 0.07, 0.02);
    B.add(mat.brass, new THREE.SphereGeometry(Math.min(0.03, w * 0.06), 10, 8), M(w - Math.min(0.08, w * 0.15), h / 2, 0.035));
  } else {
    B.box(door, null, -hw, 0, -0.02, hw, h, 0.01);
    B.box(mat.iron, null, -hw * 0.8, h * 0.85, 0.01, hw * 0.8, h * 0.85 + 0.03, 0.05); // handle bar
  }
  doorDress?.(B, w, h);
  B.finish(p, true);
  return { g, mats: emissiveMats(g), anim: (k) => { if (side) p.rotation.y = -k * 1.8; else p.rotation.x = k * 1.4; } };
}

/** Cardboard box with folding flaps, standing on the floor (behind / under something). */
export function boxSpot(mat, F, { w = 0.26, h = 0.5, d = 0.24, body = mat.card, dress } = {}) {
  const { g, root } = spotRoot(F), B = new Builder();
  B.box(body, null, -w, 0, -d, w, h, d);
  B.box(mat.dark, null, -w + 0.01, h - 0.02, -d + 0.01, w - 0.01, h + 0.002, d - 0.01, { cast: false });
  dress?.(B);
  B.finish(root, true);
  const flaps = [];
  for (const [x, z, ry, fw] of [[0, d, 0, w * 2], [0, -d, Math.PI, w * 2], [w, 0, Math.PI / 2, d * 2], [-w, 0, -Math.PI / 2, d * 2]]) {
    const p = pivot(root, null, x, h, z, ry);
    B.box(body, null, -fw / 2, 0, -0.006, fw / 2, 0.006, fw * 0.48);
    B.finish(p, true);
    flaps.push(p);
  }
  hitBox(root, w * 2 + 0.2, h + 0.2, d * 2 + 0.2, 0, h / 2, 0);
  return { g, mats: emissiveMats(g), anim: (k) => flaps.forEach((p, i) => { const shut = 2.75 - 0.12 * i; p.rotation.x = -shut + k * (shut - 0.45); }) };
}

/** Something with a lid that lifts off (a biscuit tin, a snowman's hat): base(B) and lid(B) draw it in local space,
 *  the lid around (0, lidY, 0). */
export function lidSpot(F, { lidY, base, lid, hit, lift = 0.3, tilt = 0.5 }) {
  const { g, root } = spotRoot(F), B = new Builder();
  base(B); B.finish(root, true);
  const p = pivot(root, null, 0, lidY, 0);
  lid(B); B.finish(p, true);
  hitBox(root, ...hit);
  return { g, mats: emissiveMats(g), anim: (k) => { p.position.y = k * lift; p.rotation.z = k * tilt; p.position.x = k * lift * 0.5; } };
}

/** Trapdoor in the floor (the floor needs a matching s × s hole at the frame): a dark pit and a ring-handled lid. */
export function hatchSpot(mat, F, { s = 0.8, body = mat.trim } = {}) {
  const { g, root } = spotRoot(F), B = new Builder(), hs = s / 2;
  B.add(mat.dark, boxGeo(-hs, -0.7, -hs, hs, 0, hs), null, { cast: false });
  B.box(mat.card, null, -0.18, -0.7, -0.15, 0.18, -0.45, 0.15);
  for (const [x0, z0, x1, z1] of [[-hs - 0.06, -hs - 0.06, hs + 0.06, -hs], [-hs - 0.06, hs, hs + 0.06, hs + 0.06], [-hs - 0.06, -hs, -hs, hs], [hs, -hs, hs + 0.06, hs]]) B.box(mat.iron, null, x0, 0, z0, x1, 0.012, z1, { cast: false });
  B.finish(root, true);
  const p = pivot(root, null, 0, 0.005, -hs);
  B.box(body, null, -hs + 0.01, 0, 0.01, hs - 0.01, 0.035, s - 0.01, { uv: 1 });
  for (const x of [-hs + 0.12, hs - 0.12]) B.box(mat.iron, null, x - 0.03, 0.035, 0.03, x + 0.03, 0.045, s - 0.03);
  B.add(mat.brass, new THREE.TorusGeometry(0.05, 0.01, 8, 20).rotateX(Math.PI / 2), M(0, 0.045, s - 0.12));
  B.finish(p, true);
  hitBox(root, s + 0.3, 0.25, s + 0.3, 0, 0.1, 0);
  return { g, mats: emissiveMats(g), anim: (k) => { p.rotation.x = -k * 1.85; } };
}

// ---------- simple rooms ----------
/** A box room: floor (with optional square holes), back/side/front walls (optional window hole in the back wall),
 *  ceiling with beams. m = { floor, wall, trim, ceil, beam } materials; dims like the house (x ±w, z back..front). */
export function boxRoom(G, mat, m, { w = 4, back = -3.5, front = 7.2, ceil = 3, win = null, holes = [], floorTile = 2, wallTile = 1, beams = true }) {
  const B = new Builder(), BB = new Builder(), BL = new Builder(), BR = new Builder(), BC = new Builder(), BF = new Builder();
  // floor shape drawn in (x, -z): rotateX(-90°) turns shape y into world -z and faces it up
  const fl = new THREE.Shape(); rect(fl, -w, -front, w, -back);
  for (const [x, z, s] of holes) { const h = new THREE.Path(); rect(h, x - s / 2, -z - s / 2, x + s / 2, -z + s / 2); fl.holes.push(h); }
  B.add(m.floor, new THREE.ShapeGeometry(fl).rotateX(-Math.PI / 2), null, { cast: false, receive: true, uv: floorTile });
  const bw = new THREE.Shape(); rect(bw, -w, 0, w, ceil);
  if (win) { const h = new THREE.Path(); rect(h, win.x0, win.y0, win.x1, win.y1); bw.holes.push(h); }
  BB.add(m.wall, new THREE.ShapeGeometry(bw).translate(0, 0, back), null, { uv: wallTile });
  const len = front - back, cz = (front + back) / 2;
  BL.add(m.wall, new THREE.PlaneGeometry(len, ceil), M(-w, ceil / 2, cz, Math.PI / 2), { uv: wallTile });
  BR.add(m.wall, new THREE.PlaneGeometry(len, ceil), M(w, ceil / 2, cz, -Math.PI / 2), { uv: wallTile });
  BF.add(m.wall, new THREE.PlaneGeometry(2 * w, ceil), M(0, ceil / 2, front, Math.PI), { uv: wallTile });
  BB.box(m.trim, null, -w, 0, back, w, 0.13, back + 0.025, { cast: false });
  BL.box(m.trim, null, -w, 0, back, -w + 0.025, 0.13, front, { cast: false });
  BR.box(m.trim, null, w - 0.025, 0, back, w, 0.13, front, { cast: false });
  BC.add(m.ceil, new THREE.PlaneGeometry(2 * w, len).rotateX(Math.PI / 2).translate(0, ceil, cz), null, { cast: false, uv: 1.5 });
  if (beams) for (const z of [-2.3, 0, 2.3, 4.6]) BC.box(m.beam, null, -w, ceil - 0.22, z - 0.1, w, ceil, z + 0.1, { cast: false, uv: 1 });
  if (win) {
    const { x0, x1, y0, y1 } = win, dz = 0.2;
    for (const [a, b, c, d] of [[x0 - 0.1, y0 - 0.06, x1 + 0.1, y0], [x0 - 0.1, y1, x1 + 0.1, y1 + 0.08], [x0 - 0.1, y0, x0, y1], [x1, y0, x1 + 0.1, y1]]) BB.box(m.trim, null, a, b, back - dz, c, d, back + 0.04);
    BB.box(m.trim, null, (x0 + x1) / 2 - 0.025, y0, back - 0.12, (x0 + x1) / 2 + 0.025, y1, back - 0.08);
    BB.box(m.trim, null, x0, (y0 + y1) / 2 - 0.025, back - 0.12, x1, (y0 + y1) / 2 + 0.025, back - 0.08);
    BB.add(mat.snowOut, boxGeo(x0, y0 - 0.02, back - dz - 0.3, x1, y0 + 0.03, back - dz), null, { cast: false });
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), mat.outside);
    bd.position.set((x0 + x1) / 2, 1.8, back - 3);
    G.back.add(bd);
  }
  B.finish(G.base); BB.finish(G.back); BL.finish(G.left); BR.finish(G.right); BC.finish(G.ceil); BF.finish(G.front);
}
