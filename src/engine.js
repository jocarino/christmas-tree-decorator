import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { state, checkpoint, dropCheckpoint } from './state.js';
import { catalog } from './catalog.js';
import { buildTree } from './scene/tree3d.js';
import { buildRoom, spotsFor } from './scene/room3d.js';
import { buildPeople, groupHalfWidth } from './scene/people3d.js';

/** Transient UI state (not saved / not undoable). */
export const ui = {
  phase: 'tree',        // tree | find | decorate
  selectedId: null,
  hoverSpot: null,
  drawPathFor: null,    // item id whose path is being (re)drawn
  hideUI: false,
  darkAmt: 0,
  listeners: new Set(),
};
export const emit = (reason) => ui.listeners.forEach((f) => f(reason));
export const typeOf = (item) => catalog.get(item.cat, item.type);

let renderer, scene, camera, controls, composer, bloom, canvas;
let room, roomLoc = null, people, treeObj = null, treeKey = '';
const itemRoot = new THREE.Group();
const cache = new Map(); // item id -> { key, wrapper, obj, hit }
const raycaster = new THREE.Raycaster();
const clock = new THREE.Clock();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let selBox = null;
let shadowDirty = true, frameNo = 0;
let env = null;

// ---------- tree geometry ----------
let treeColorKey = '';
export const getGeom = () => {
  const t = state.tree, key = JSON.stringify({ ...t, color: 0, potColor: 0 }), colorKey = t.color + '|' + t.potColor;
  if (key !== treeKey) {
    treeObj?.dispose?.();
    if (treeObj) scene.remove(treeObj.group);
    treeObj = buildTree(t, env);
    scene.add(treeObj.group);
    treeKey = key;
    treeColorKey = colorKey;
    shadowDirty = true;
  } else if (colorKey !== treeColorKey) { // colour only: repaint in place instead of rebuilding thousands of sprigs
    treeObj.recolor(t);
    treeColorKey = colorKey;
  }
  return treeObj.geom;
};

// Strands follow the tree's shape only: recolouring the tree mustn't rebuild every strand.
const shapeKey = () => { const t = state.tree; return t.type + '|' + t.height + '|' + t.width + '|' + t.density + '|' + t.pot; };

const vOfY = (g, y) => (g.topY - y) / (g.topY - g.baseY);
const yOfV = (g, v) => g.topY - v * (g.topY - g.baseY);

// Hanging decorations hook onto the nearest real branch (geom.hooks) instead of the smooth hit surface, and get a short
// wire up into it, so they never float between branch tiers.
const hangs = (type) => type?.category === 'baubles' || type?.category === 'ornaments';
const HOOK_DROP = 0.03, HOOK_REACH = 0.18; // wire length; how far a branch may be from where the item was put
let hookMesh = null;
function hook() {
  if (!hookMesh) {
    const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0, HOOK_DROP * 0.6, 0.002], [0, HOOK_DROP + 0.01, -0.008]].map((p) => new THREE.Vector3(...p)));
    const g = new THREE.TubeGeometry(curve, 8, 0.0016, 5), m = new THREE.MeshStandardMaterial({ color: 0x9a8350, metalness: 0.8, roughness: 0.35 });
    g.userData.shared = m.userData.shared = true;
    hookMesh = new THREE.Mesh(g, m);
  }
  return hookMesh.clone();
}
function nearestHook(g, p) {
  let best = null, bd = HOOK_REACH * HOOK_REACH;
  for (const h of g.hooks ?? []) { const d = h.distanceToSquared(p); if (d < bd) { bd = d; best = h; } }
  return best;
}

/** World position + outward angle for a tree item. */
export function itemPos(item) {
  const g = getGeom(), type = typeOf(item);
  if (type?.snap === 'top') return new THREE.Vector3(0, g.topY, 0);
  if (type?.snap === 'base') return new THREE.Vector3(0, 0, 0);
  if (item.anchor === 'floor') return new THREE.Vector3(item.x, 0, item.z);
  const r = g.radiusAt(item.v) * (item.r ?? 1);
  const p = new THREE.Vector3(Math.sin(item.a) * r, yOfV(g, item.v), Math.cos(item.a) * r);
  const h = hangs(type) && nearestHook(g, p);
  return h ? p.copy(h).setY(h.y - HOOK_DROP) : p;
}

function setFromWorld(item, p) {
  const g = getGeom();
  if (item.anchor === 'floor') {
    // keep presents in the room and out of the trunk
    const d = Math.hypot(p.x, p.z), min = 0.25;
    const k = d < min ? min / Math.max(d, 1e-3) : 1;
    item.x = THREE.MathUtils.clamp(p.x * k, -3.6, 3.6); item.z = THREE.MathUtils.clamp(p.z * k, -3, 3.4);
  } else {
    item.v = THREE.MathUtils.clamp(vOfY(g, p.y), 0.02, 1);
    item.a = Math.atan2(p.x, p.z);
    item.r = THREE.MathUtils.clamp(Math.hypot(p.x, p.z) / Math.max(0.01, g.radiusAt(item.v)), 0.4, 1.15);
  }
}

// ---------- strands ----------
const pathCache = new WeakMap();
export function strandPath(item) {
  const g = getGeom();
  const key = shapeKey() + '|' + item.mode + '|' + item.opts.turns + '|' + item.opts.from + '|' + item.opts.to + '|' + (item.points?.length ?? 0) + '|' + (item.pathRev ?? 0);
  const hit = pathCache.get(item);
  if (hit && hit.key === key) return hit.path;
  const pts = [];
  const push = (v, a) => {
    const r = g.radiusAt(v) * 1.02 + 0.015, p = new THREE.Vector3(Math.sin(a) * r, yOfV(g, v), Math.cos(a) * r);
    p.n = new THREE.Vector3(Math.sin(a), 0.25, Math.cos(a)).normalize();
    pts.push(p);
  };
  if (item.mode === 'path' && item.points?.length > 1) for (const q of item.points) push(q.v, q.a);
  else {
    const turns = item.opts.turns ?? 5, from = item.opts.from ?? 0.08, to = item.opts.to ?? 0.95;
    const n = Math.max(80, Math.round(turns * 90));
    for (let i = 0; i <= n; i++) { const s = i / n; push(from + (to - from) * s, s * turns * Math.PI * 2); }
  }
  let s = 0;
  pts.forEach((p, i) => { if (i) s += p.distanceTo(pts[i - 1]); p.s = s; });
  pathCache.set(item, { key, path: pts });
  return pts;
}

const resampleCache = new WeakMap();
export function resample(path, spacing) {
  let m = resampleCache.get(path);
  if (!m) resampleCache.set(path, (m = new Map()));
  let out = m.get(spacing);
  if (out) return out;
  out = [];
  if (path.length > 1 && spacing > 0) {
    const total = path[path.length - 1].s;
    let j = 1;
    for (let d = 0; d <= total; d += spacing) {
      while (j < path.length - 1 && path[j].s < d) j++;
      const a = path[j - 1], b = path[j], k = b.s === a.s ? 0 : (d - a.s) / (b.s - a.s);
      const p = a.clone().lerp(b, k);
      p.s = d; p.n = a.n.clone().lerp(b.n, k).normalize();
      out.push(p);
    }
  }
  if (m.size > 8) m.clear();
  m.set(spacing, out);
  return out;
}

// ---------- images ----------
const imgCache = new Map();
export function getImage(url) {
  if (!url) return null;
  let img = imgCache.get(url);
  if (img) imgCache.delete(url); // re-insert below: Map order = least recently used first
  else { img = new Image(); img.src = url; }
  imgCache.set(url, img);
  // shortcut: plain LRU by count; only build3d reads images, so evicting one only costs a re-decode on a later rebuild
  if (imgCache.size > 24) imgCache.delete(imgCache.keys().next().value);
  return img.complete && img.naturalWidth ? img : null;
}

// ---------- item objects ----------
// Fallback for types without build3d: a camera-facing sprite of the 2D tray icon.
const iconTex = new Map();
function iconSprite(type, size) {
  let tex = iconTex.get(type);
  if (!tex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    ctx.translate(64, 64);
    try { type.icon?.(ctx, 110, 0); } catch (e) { console.error(e); }
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.shared = true;
    iconTex.set(type, tex);
  }
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(size * 2.4);
  s.position.y = type.anchor === 'floor' || type.snap ? size * 1.2 : -size * 1.0;
  return s;
}
function fallbackStrand(item) {
  const path = strandPath(item);
  const curve = new THREE.CatmullRomCurve3(path.length > 1 ? path : [new THREE.Vector3(), new THREE.Vector3(0, 0.01, 0)]);
  const col = new THREE.Color(item.opts.color || '#e8c050');
  return new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(800, path.length * 2), 0.012, 6), new THREE.MeshStandardMaterial({ color: col, metalness: 0.6, roughness: 0.3 }));
}

// Real transmission makes three.js render the whole scene (thousands of needles) a second time: ~10 fps per frame
// on integrated GPUs. Plain alpha-blended glass with clearcoat + env reflections looks nearly the same here.
function cheapGlass(obj) {
  obj.traverse((o) => {
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      if (!(m.transmission > 0) || m.userData.cheapGlass) continue;
      m.userData.cheapGlass = true;
      m.opacity = Math.min(m.opacity ?? 1, 0.25 + 0.6 * (1 - m.transmission) + 0.2 * (m.roughness ?? 0));
      m.transmission = 0;
      m.transparent = true;
      m.depthWrite = false;
      m.needsUpdate = true;
    }
  });
}

function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.isInstancedMesh) o.dispose(); // frees per-instance GPU buffers
    if (o.geometry && !o.geometry.userData?.shared && !o.isSprite) o.geometry.dispose(); // sprites share three's one geometry
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.userData?.shared) continue;
      for (const v of Object.values(m)) if (v?.isTexture && !v.userData?.shared) v.dispose();
      m.dispose();
    }
  });
}

// type.liveOpts are read every frame by update3d, so changing them needs no rebuild.
const optsKey = (item, type) => {
  let k = item.size + '|' + item.mode + '|';
  for (const [key, v] of Object.entries(item.opts)) {
    if (type.liveOpts?.includes(key)) continue;
    k += key + '=' + (typeof v === 'string' && v.length > 80 ? v.length + v.slice(-40) : v) + ';';
  }
  return k;
};

function buildItem(item, type) {
  const wrapper = new THREE.Group();
  wrapper.userData.itemId = item.id;
  let obj;
  try { obj = type.build3d ? type.build3d(item, env) : item.kind === 'strand' ? fallbackStrand(item) : iconSprite(type, item.size); }
  catch (e) { console.error(e); obj = new THREE.Group(); }
  wrapper.add(obj);
  if (hangs(type)) wrapper.add(hook());
  cheapGlass(obj);
  let hit = null, mark = null;
  if (item.kind === 'strand') { // fat invisible tube so thin strands are easy to click
    const path = strandPath(item);
    if (path.length > 1) {
      const curve = new THREE.CatmullRomCurve3(path);
      hit = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(600, path.length), 0.035, 5),
        new THREE.MeshBasicMaterial({ visible: false }));
      wrapper.add(hit);
      mark = selDots(curve);
      wrapper.add(mark);
    }
  }
  return { wrapper, obj, hit, mark };
}

const UP = new THREE.Vector3(0, 1, 0);
function placeWrapper(item, w) {
  const type = typeOf(item);
  w.scale.setScalar(item.kind === 'strand' ? 1 : item.scale);
  if (item.kind === 'strand') { w.position.set(0, 0, 0); w.rotation.set(0, 0, 0); return; }
  w.position.copy(itemPos(item));
  if (item.anchor === 'tree' && !type.snap) {
    w.rotation.set(0, Math.atan2(w.position.x, w.position.z), 0, 'YXZ'); // local +Z faces outward from the trunk
    w.rotateZ(item.rot);
  } else w.rotation.set(0, item.rot + (item.anchor === 'floor' ? Math.atan2(item.x, item.z) : 0), 0);
}

function syncItems() {
  const seen = new Set();
  for (const item of state.items) {
    const type = typeOf(item);
    if (!type) continue;
    seen.add(item.id);
    const key = optsKey(item, type) + (item.kind === 'strand' ? '|' + shapeKey() + '|' + item.mode + '|' + (item.points?.length ?? 0) + '|' + (item.pathRev ?? 0) : '');
    let c = cache.get(item.id);
    if (!c || c.key !== key || c.type !== type) {
      if (c) { itemRoot.remove(c.wrapper); disposeTree(c.wrapper); }
      c = { key, type, ...buildItem(item, type) };
      shadowDirty = true;
      cache.set(item.id, c);
      itemRoot.add(c.wrapper);
    }
    c.item = item;
    placeWrapper(item, c.wrapper);
    if (type.update3d) { try { type.update3d(c.obj, item, env); } catch (e) { console.error(e); } }
  }
  for (const [id, c] of cache) if (!seen.has(id)) { itemRoot.remove(c.wrapper); disposeTree(c.wrapper); cache.delete(id); shadowDirty = true; }
}

// ---------- item operations ----------
export function selected() { return state.items.find((i) => i.id === ui.selectedId) || null; }
export function select(id) { ui.selectedId = id; ui.drawPathFor = null; emit('select'); }

/**
 * Place a type. `at` is either { clientX, clientY } (dropped on the canvas) or { point: Vector3 } (already resolved).
 * Returns the item, or an error string.
 */
export function placeItem(type, at) {
  const item = {
    id: state.nextId, cat: type.category, type: type.id, kind: type.kind || 'point',
    anchor: type.anchor || 'tree', rot: 0, scale: 1, size: type.size || 0.07,
    opts: structuredClone(type.opts || {}),
  };
  let point = at.point;
  if (!point && item.kind !== 'strand' && !type.snap) {
    point = item.anchor === 'floor' ? hitFloor(at.clientX, at.clientY) : hitTree(at.clientX, at.clientY)?.point;
    if (!point) return item.anchor === 'floor' ? 'Put that on the floor!' : 'Drop it onto the tree branches!';
  }
  checkpoint();
  state.nextId++;
  if (item.kind === 'strand') { item.mode = 'spiral'; item.points = []; }
  if (type.unique) state.items = state.items.filter((i) => !(i.cat === type.category && typeOf(i)?.unique && typeOf(i)?.snap === type.snap));
  if (point) setFromWorld(item, point);
  state.items.push(item);
  select(item.id);
  emit('items');
  return item;
}

/** Random sensible spot, for click-to-place: on the side of the tree facing the camera, or on the floor in front. */
export function randomPoint(type) {
  const g = getGeom();
  const facing = Math.atan2(camera.position.x, camera.position.z);
  if (type?.anchor === 'floor') {
    const a = facing + (Math.random() - 0.5) * 2.2, d = g.maxRadius + 0.15 + Math.random() * 0.45;
    return { point: new THREE.Vector3(Math.sin(a) * d, 0, Math.cos(a) * d) };
  }
  const v = 0.15 + Math.random() * 0.8, a = facing + (Math.random() - 0.5) * 2.4, r = g.radiusAt(v);
  return { point: new THREE.Vector3(Math.sin(a) * r, yOfV(g, v), Math.cos(a) * r) };
}

export function deleteSelected() {
  const it = selected();
  if (!it) return;
  checkpoint();
  state.items = state.items.filter((i) => i !== it);
  select(null);
  emit('items');
}

export function duplicateSelected() {
  const it = selected();
  if (!it) return;
  if (typeOf(it)?.unique) { toast('There can only be one of those.'); return; }
  checkpoint();
  const copy = structuredClone(it);
  copy.id = state.nextId++;
  if (copy.anchor === 'tree' && copy.kind === 'point') { copy.a += 0.35; copy.v = Math.min(1, copy.v + 0.04); }
  else if (copy.anchor === 'floor') { copy.x += 0.3; }
  state.items.push(copy);
  select(copy.id);
  emit('items');
}

// ---------- raycasting ----------
const ndc = new THREE.Vector2();
function setRay(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
}
function hitTree(cx, cy) {
  setRay(cx, cy);
  const g = getGeom();
  return raycaster.intersectObject(g.hitMesh, true)[0] || null;
}
function hitFloor(cx, cy) {
  setRay(cx, cy);
  const p = new THREE.Vector3();
  return raycaster.ray.intersectPlane(floorPlane, p) ? p : null;
}
function hitItem(cx, cy) {
  setRay(cx, cy);
  let strand = null;
  for (const h of raycaster.intersectObject(itemRoot, true)) {
    if (h.object.isSprite && h.object.material.opacity === 0) continue;
    let o = h.object;
    while (o && o.userData.itemId == null) o = o.parent;
    const it = o && state.items.find((i) => i.id === o.userData.itemId);
    if (!it) continue;
    if (it.kind !== 'strand') return it; // baubles etc. win over the fat strand hit-tubes wrapped around them
    strand ??= it;
  }
  return strand;
}
function hitSpot(cx, cy) {
  if (!room) return null;
  setRay(cx, cy);
  let best = null;
  for (const s of spotsFor(state.location)) {
    const obj = room.spots[s.id];
    if (!obj) continue;
    const h = raycaster.intersectObject(obj, true)[0];
    if (h && (!best || h.distance < best.d)) best = { s, d: h.distance };
  }
  return best?.s ?? null;
}

// ---------- coordinate helpers ----------
export function toClient(v3) {
  const p = v3.clone().project(camera), r = canvas.getBoundingClientRect();
  return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
}

// ---------- camera ----------
// Per-phase framing. Positions are relative to the tree's mid-height / size so it always fits.
const FOV = 42;
let camGoal = null;
function phaseCamera() {
  const g = getGeom(), mid = (g.topY - 0.1) / 2, h = g.topY + 0.9; // topper above the tip + floor round the pot (presents)
  if (ui.phase === 'find') return { pos: new THREE.Vector3(0.4, 2.2, 6.2), target: new THREE.Vector3(0, 1.25, -0.6) };
  const fullH = canvas.clientHeight, freeH = Math.max(fullH - 64 - viewBottom(), fullH * 0.3); // very short windows: never flip behind the tree
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  let d = Math.max(h, g.maxRadius * 2.2) / (2 * tanV) * 1.08 * (fullH / freeH);
  const n = people.count;
  if (n) { // group photo: fit everyone across, not just the tree (still capped by the room below)
    const halfW = groupHalfWidth(n, people.compact(camera), g.maxRadius);
    d = Math.max(d, (halfW / (tanV * camera.aspect)) * 1.05);
  }
  const dir = camera.position.clone().sub(controls.target).setY(0);
  if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
  dir.normalize();
  const dd = Math.min(d, 5.4);
  return { pos: new THREE.Vector3(dir.x * dd, mid + 0.25, dir.z * dd), target: new THREE.Vector3(0, mid, 0) };
}
export function focusCamera() {
  controls.maxDistance = ui.phase === 'find' ? 7.5 : 5.5; // the find view stands back by the open front of the room
  camGoal = { ...phaseCamera(), until: clock.elapsedTime + 4 };
}

/** Screen height kept free at the bottom: the decorate tray, or the group-photo strip (it wraps on phones). */
const viewBottom = () => (people.count ? (canvas.clientWidth <= 720 ? 130 : 80) : ui.phase === 'decorate' ? 175 : 0);

/** Shift the projection so the scene centres in the screen area not covered by the side panel / tray. */
function applyViewOffset() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const photo = people.count > 0; // photo mode hides the side panel and tray; only the strip remains
  const side = photo ? 0 : w > 900 ? 310 : 250, top = 64, bottom = viewBottom();
  const cx = side + (w - side) / 2, cy = top + (h - top - bottom) / 2;
  camera.setViewOffset(w, h, -(cx - w / 2), -(cy - h / 2), w, h);
  // The find view is framed for a 1440x900 window and the camera can't step back (the room's front wall),
  // so on narrower windows widen the lens until the same width of room fits beside the side panel.
  const ref = (1440 - 310) / (900 - 64), aspect = (w - side) / Math.max(1, h - top);
  const k = ui.phase === 'find' ? THREE.MathUtils.clamp(ref / aspect, 1, 1.8) : 1;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * k));
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  camera.aspect = w / h;
  applyViewOffset();
  camera.updateProjectionMatrix();
  if (people?.count) focusCamera(); // the group layout depends on the screen shape
}

// ---------- render ----------
let lastPhase = null;
export function render() {
  const dt = Math.min(0.1, clock.getDelta()), t = clock.elapsedTime;
  ui.darkAmt += ((state.dark ? 1 : 0) - ui.darkAmt) * Math.min(1, dt * 4);
  Object.assign(env, {
    t, dt, dark: ui.darkAmt, tree: state.tree, phase: ui.phase, selected: ui.selectedId,
    spots: state.spots, hoverSpot: ui.hoverSpot, nextSpot: spotsFor(state.location).find((s) => !state.spots[s.id])?.id ?? null, pointAt: !!ui.pointAt,
  });
  env.geom = getGeom();
  if (state.location !== roomLoc) setRoom();
  if (ui.phase !== lastPhase) { lastPhase = ui.phase; applyViewOffset(); camera.updateProjectionMatrix(); focusCamera(); }
  if (camGoal) {
    const k = Math.min(1, dt * 3.5);
    camera.position.lerp(camGoal.pos, k);
    controls.target.lerp(camGoal.target, k);
    if (camera.position.distanceTo(camGoal.pos) < 0.01 || clock.elapsedTime > camGoal.until) camGoal = null;
  }
  controls.update();
  // never let the camera leave the room (front wall z≈7.2, side walls x=±4, ceiling ≈3 m)
  camera.position.set(THREE.MathUtils.clamp(camera.position.x, -3.7, 3.7), THREE.MathUtils.clamp(camera.position.y, 0.3, 2.8), THREE.MathUtils.clamp(camera.position.z, -3.2, 6.9));
  // shadows only re-render when something moved (or now and then for animated bits) — they're a big chunk of the frame
  renderer.shadowMap.needsUpdate = shadowDirty || (++frameNo % 20 === 0);
  shadowDirty = false;
  try { if (room?.update(env)) shadowDirty = true; } catch (e) { console.error(e); } // true while its lights/doors move
  try { treeObj?.update?.(env); } catch (e) { console.error(e); }
  if (people.update(camera, env.geom)) shadowDirty = true;
  syncItems();
  if (hoverAt) { canvas.style.cursor = ui.drawPathFor ? 'crosshair' : hitItem(hoverAt.x, hoverAt.y) ? 'pointer' : 'grab'; hoverAt = null; }
  updateSelection();
  bloom.strength = 0.25 + 0.85 * ui.darkAmt;
  composer.render(dt);
}

const selBounds = new THREE.Box3(), selSphere = new THREE.Sphere();
function updateSelection() {
  for (const c of cache.values()) if (c.mark) {
    c.mark.visible = !ui.hideUI && c.item?.id === ui.selectedId;
    if (c.mark.visible) c.mark.material.opacity = 0.65 + 0.35 * Math.sin(clock.elapsedTime * 4);
  }
  const it = selected();
  const c = it && cache.get(it.id);
  if (!c || it.kind === 'strand' || ui.hideUI) { if (selBox) selBox.visible = false; return; }
  if (!selBox) { selBox = selRing(); scene.add(selBox); }
  selBox.visible = true;
  const box = selBounds.makeEmpty(); // meshes only: glow sprites would make the ring far too big
  c.wrapper.traverse((o) => { if (o.isMesh && !o.isSprite) box.expandByObject(o, false); });
  if (box.isEmpty()) box.setFromObject(c.wrapper);
  const s = box.getBoundingSphere(selSphere);
  selBox.position.copy(s.center);
  selBox.material.rotation = clock.elapsedTime * 0.4;
  selBox.scale.setScalar(s.radius * 2.6 * (1 + 0.04 * Math.sin(clock.elapsedTime * 4)));
}
/** Sparse twinkling dots along a strand — marks it as selected without a sleeve hiding the strand itself. */
let dotTex = null;
function selDots(curve) {
  if (!dotTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const x = cv.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,248,220,1)'); g.addColorStop(0.35, 'rgba(255,211,107,0.9)'); g.addColorStop(1, 'rgba(255,211,107,0)');
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    dotTex = new THREE.CanvasTexture(cv); dotTex.colorSpace = THREE.SRGBColorSpace; dotTex.userData = { shared: true };
  }
  const n = Math.max(2, Math.round(curve.getLength() / 0.14));
  const pts = new THREE.Points(new THREE.BufferGeometry().setFromPoints(curve.getSpacedPoints(n)),
    new THREE.PointsMaterial({ map: dotTex, size: 0.06, transparent: true, depthTest: false, depthWrite: false }));
  pts.renderOrder = 999; pts.visible = false;
  pts.raycast = () => {}; // Points' default 1-unit pick threshold would swallow clicks meant for empty space
  return pts;
}
/** Soft glowing ring that always faces the camera — marks the selected item without a hard box. */
function selRing() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d');
  x.shadowColor = '#ffd36b'; x.shadowBlur = 10; x.strokeStyle = 'rgba(255,236,170,0.9)'; x.lineWidth = 3;
  x.setLineDash([10, 7]); x.beginPath(); x.arc(64, 64, 50, 0, Math.PI * 2); x.stroke();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.renderOrder = 999;
  return sp;
}

// ---------- canvas input ----------
let drag = null, hoverAt = null;
let onSpotClick = () => {};
let onMiss = () => {};
let toast = () => {};
let wheelBurst = 0, wheelItem = null;

function pointerDown(e) {
  if (drag) { drag.multi = true; return; } // a second finger belongs to OrbitControls (pinch); the release is no click
  if (e.button !== 0) return;
  if (ui.drawPathFor) {
    const h = hitTree(e.clientX, e.clientY);
    drag = { id: e.pointerId, mode: 'path', points: h ? [h.point] : [] };
    controls.enabled = false;
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (ui.phase === 'find') { // a spot is "clicked" on release without movement, so drags still orbit
    drag = { id: e.pointerId, mode: 'orbit', x: e.clientX, y: e.clientY, spot: hitSpot(e.clientX, e.clientY) };
    return;
  }
  const hit = hitItem(e.clientX, e.clientY);
  if (hit) {
    select(hit.id);
    controls.enabled = false; // the press belongs to the item, not to orbiting
    canvas.setPointerCapture(e.pointerId);
    drag = hit.kind !== 'strand' && !typeOf(hit)?.snap ? { id: e.pointerId, mode: 'move', item: hit, moved: false } : { id: e.pointerId, mode: 'none' };
    return;
  }
  drag = { id: e.pointerId, mode: 'orbit', x: e.clientX, y: e.clientY };
}

function pointerMove(e) {
  if (drag && e.pointerType === 'mouse' && e.buttons === 0) { pointerUp(e, true); return; } // released outside the window
  if (drag && e.pointerId !== drag.id) return;
  if (!drag || drag.mode === 'orbit') {
    if (ui.phase === 'find') {
      const spot = hitSpot(e.clientX, e.clientY);
      ui.hoverSpot = spot?.id ?? null;
      canvas.style.cursor = spot ? 'pointer' : 'grab';
    } else if (!drag) {
      hoverAt = { x: e.clientX, y: e.clientY }; // raycast once per frame in render(), not per pointer event
    }
    return;
  }
  if (drag.mode === 'path') {
    const h = hitTree(e.clientX, e.clientY);
    const last = drag.points[drag.points.length - 1];
    if (h && (!last || last.distanceTo(h.point) > 0.03)) drag.points.push(h.point);
  } else if (drag.mode === 'move') {
    const it = state.items.find((i) => i.id === drag.item.id); // undo mid-drag swaps item objects
    if (!it) return;
    const p = it.anchor === 'floor' ? hitFloor(e.clientX, e.clientY) : hitTree(e.clientX, e.clientY)?.point;
    if (!p) return;
    if (!drag.moved) { checkpoint(); drag.moved = true; }
    setFromWorld(it, p);
    shadowDirty = true;
    canvas.style.cursor = 'grabbing';
  }
}

function pointerUp(e, cancel = e.type === 'pointercancel') {
  if (drag && e.pointerId !== drag.id) return;
  controls.enabled = true;
  const d = drag;
  drag = null;
  if (!d) return;
  if (d.mode === 'orbit') {
    const click = !cancel && !d.multi && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5;
    if (click && d.spot) onSpotClick(d.spot);
    else if (click && ui.phase === 'find') onMiss();
    else if (click && ui.phase !== 'find') select(null); // plain click on empty space
    return;
  }
  let changed = false;
  if (d.mode === 'path') {
    const it = selected();
    if (it && d.points.length > 2) {
      checkpoint();
      const g = getGeom();
      it.mode = 'path';
      it.points = d.points.map((p) => ({ v: vOfY(g, p.y), a: Math.atan2(p.x, p.z) }));
      it.pathRev = (it.pathRev ?? 0) + 1; // rebuild key: same point count can't be told apart otherwise
      toast('Strand redrawn along your path ✨');
      changed = true;
    }
    ui.drawPathFor = null;
  }
  if (changed || d.moved) emit('items'); // a plain click already emitted 'select'
}

function wheel(e) {
  const it = selected();
  if (!it || it.kind === 'strand' || hitItem(e.clientX, e.clientY) !== it) return; // otherwise orbit-zoom
  e.preventDefault();
  e.stopImmediatePropagation();
  const scale = Math.max(0.3, Math.min(4, it.scale * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
  if (scale === it.scale) return; // already at the limit: no empty undo step
  if (!wheelBurst || wheelItem !== it) checkpoint(); // one undo step per burst of wheel ticks (undo swaps item objects)
  wheelItem = it;
  clearTimeout(wheelBurst);
  wheelBurst = setTimeout(() => (wheelBurst = 0), 400);
  it.scale = scale;
  emit('transform');
}

/** (Re)build the location the tree stands in. */
function setRoom() {
  const old = room;
  roomLoc = state.location;
  room = buildRoom(env, roomLoc);
  scene.add(room.group);
  // compile the new room while the old one still holds the shared shader programs, so they aren't deleted and rebuilt
  // (old group detached first: compile() uses every visible light, and both rooms' lights together are never drawn)
  if (old) { scene.remove(old.group); renderer.compile(scene, camera); old.dispose(); }
  ui.hoverSpot = null;
  shadowDirty = true;
}

export function initEngine(el, hooks) {
  canvas = el;
  onSpotClick = hooks.onSpotClick;
  onMiss = hooks.onMiss ?? onMiss;
  toast = hooks.toast;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a0f0a');
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);
  camera.position.set(0, 1.4, 4.4);
  // our listeners first, so a press on a decoration can switch orbiting off before OrbitControls sees it
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('wheel', wheel, { passive: false });
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 0.8;
  controls.maxDistance = 5.5;
  controls.maxPolarAngle = Math.PI * 0.52;
  controls.minPolarAngle = Math.PI * 0.15;
  controls.target.set(0, 1.1, 0);
  controls.addEventListener('start', () => { camGoal = null; });
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })); // MSAA: canvas antialias doesn't reach the composer
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.38, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  ui.listeners.add(() => { shadowDirty = true; }); // inspector transforms, undo and loads move items without a rebuild
  env = { three: THREE, camera, scene, renderer, getImage, strandPath, resample, t: 0, dt: 0, dark: 0 };
  setRoom();
  scene.add(itemRoot);
  people = buildPeople();
  scene.add(people.group);
  resize();
  window.addEventListener('resize', resize);
  let lastErr = 0;
  const loop = () => {
    requestAnimationFrame(loop); // schedule first so one bad frame can't stop the game
    try { render(); } catch (err) { if (performance.now() - lastErr > 5000) { lastErr = performance.now(); console.error(err); } }
  };
  loop();
}

/** Group-photo standees: faces = loaded images (0..4), pose = index into GROUP_POSES. */
export function setPeople(faces, pose) {
  const before = people.count;
  people.set(faces, pose);
  shadowDirty = true;
  if (people.count !== before) { applyViewOffset(); camera.updateProjectionMatrix(); focusCamera(); } // reframe for the group
}
export const peopleCount = () => people.count;

export function screenshot() {
  ui.hideUI = true;
  updateSelection();
  composer.render(0);
  const url = canvas.toDataURL('image/png');
  ui.hideUI = false;
  return url;
}

/** Test/debug helper: screen position of a point on the tree surface (v 0 tip..1 base, angle offset from the camera side). */
export function treeScreenPoint(v, da = 0, r = 0.9) {
  const g = getGeom(), a = Math.atan2(camera.position.x, camera.position.z) + da, rad = g.radiusAt(v) * r;
  return toClient(new THREE.Vector3(Math.sin(a) * rad, yOfV(g, v), Math.cos(a) * rad));
}
export function spotScreenPoint(id) {
  const obj = room.spots[id], box = new THREE.Box3().setFromObject(obj);
  return toClient(box.getCenter(new THREE.Vector3()));
}
export const floorScreenPoint = (x, z) => toClient(new THREE.Vector3(x, 0, z));
export const isCameraSettled = () => !camGoal && lastPhase === ui.phase;
/** Test/debug helpers: built 3D object of an item — its screen centre and its world-space size. */
const boxOf = (id) => { const c = cache.get(id); return c ? new THREE.Box3().setFromObject(c.obj) : null; }; // obj, not wrapper: the hook alone mustn't pass as a built item
export const itemScreenPoint = (id) => { const b = boxOf(id); return b && toClient(b.getCenter(new THREE.Vector3())); };
export const itemSize = (id) => { const b = boxOf(id); return b && !b.isEmpty() ? b.getSize(new THREE.Vector3()).toArray() : [0, 0, 0]; };
export const itemAt = (clientX, clientY) => hitItem(clientX, clientY)?.id ?? null;
/** Screen position of a floor point beside the tree, relative to the camera: da = angle offset (rad), dist from the trunk (m). */
export function floorScreenPointRel(da, dist) {
  const a = Math.atan2(camera.position.x, camera.position.z) + da;
  return toClient(new THREE.Vector3(Math.sin(a) * dist, 0, Math.cos(a) * dist));
}
