// 3D builder for the flat cut-out ornaments: an extruded, bevelled slab whose caps carry a canvas
// texture painted by the 2D code (ornaments.js), frame-coloured sides whose material follows the
// finish, and a ribbon loop + metal eyelet from the hook (origin) down to the ornament's top.
// Everything is built in "unit" space (1 unit = 50 SVG units = item.size) and the root is scaled by item.size.
import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { envMap as getEnvMap, lru } from './three-utils.js';

// faces get their own small cache: colour drags make a new 512² face per step and mustn't flush the shared one
const cachedTex = lru(16);

const DEPTH = 0.13, BEVEL = 0.025;  // ~9 mm slab + bevel at size 0.07 m
const HANG = 0.42, OUT = 0.45;      // ornament top sits this far below / in front of the hook

const shared = (x) => { x.userData.shared = true; return x; };
const rnd = (i) => { const x = Math.sin(i * 91.7 + 17.3) * 43758.5453; return x - Math.floor(x); };

// ---------- shared geometry ----------
const geoCache = new Map();
function slabGeometry(id, d) {
  let g = geoCache.get(id);
  if (g) return g;
  // flip Y (SVG is y-down) and scale -50..50 -> -1..1; ExtrudeGeometry normalises the winding itself
  const svg = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path transform="scale(0.02,-0.02)" d="${d}"/></svg>`);
  const shapes = svg.paths.flatMap((p) => SVGLoader.createShapes(p));
  g = new THREE.ExtrudeGeometry(shapes, { depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: 0.02, bevelSegments: 2, curveSegments: 20 });
  // caps (group 0): UVs over the -1..1 box so the canvas covers the shape's -50..50 box; back is mirrored so it reads right from behind
  const pos = g.attributes.position, uv = g.attributes.uv, caps = g.groups[0];
  for (let i = caps.start; i < caps.start + caps.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), front = pos.getZ(i) > DEPTH / 2;
    uv.setXY(i, front ? (x + 1) / 2 : (1 - x) / 2, (y + 1) / 2);
  }
  g.translate(0, 0, -DEPTH / 2);
  g.computeBoundingSphere();
  geoCache.set(id, shared(g));
  return g;
}

let hangerGeo = null;
function hangerGeometry() {
  if (hangerGeo) return hangerGeo;
  const eye = new THREE.Vector3(0, -HANG + 0.09, OUT);
  const loop = new THREE.CatmullRomCurve3([
    eye, new THREE.Vector3(-0.09, -HANG * 0.45, OUT * 0.7), new THREE.Vector3(-0.04, 0.03, 0.02),
    new THREE.Vector3(0.04, 0.03, -0.02), new THREE.Vector3(0.09, -HANG * 0.45, OUT * 0.7),
  ], true, 'centripetal');
  const ring = new THREE.TorusGeometry(0.055, 0.016, 8, 20);
  ring.rotateY(Math.PI / 2); // ring plane across the slab, like a screw eye
  ring.translate(0, -HANG + 0.06, OUT);
  const stem = new THREE.CylinderGeometry(0.018, 0.018, 0.08, 8);
  stem.translate(0, -HANG + 0.005, OUT);
  hangerGeo = { ribbon: shared(new THREE.TubeGeometry(loop, 48, 0.018, 6, true)), ring: shared(ring), stem: shared(stem) };
  return hangerGeo;
}

// ---------- shared textures ----------
function canvasTex(n, paint, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  paint(c.getContext('2d'), n);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return shared(t);
}
const tex = {};
const grainTex = () => (tex.grain ||= Object.assign(canvasTex(128, (ctx, n) => {
  ctx.fillStyle = '#e6e6e6'; ctx.fillRect(0, 0, n, n);
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgba(60,40,20,${0.08 + rnd(i) * 0.2})`; ctx.lineWidth = 0.5 + rnd(i + 3) * 2;
    const y = rnd(i + 9) * n; ctx.beginPath(); ctx.moveTo(0, y);
    ctx.bezierCurveTo(n * 0.3, y + 6 * (rnd(i + 1) - 0.5), n * 0.6, y - 6 * (rnd(i + 2) - 0.5), n, y); ctx.stroke();
  }
}, 3), { colorSpace: THREE.SRGBColorSpace }));
const noiseTex = () => (tex.noise ||= canvasTex(128, (ctx, n) => {
  const d = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = 40 + rnd(i) * 215; d.data.set([v, v, v, 255], i * 4); }
  ctx.putImageData(d, 0, 0);
}, 4));
const sparkleTex = (k) => (tex['sp' + k] ||= canvasTex(256, (ctx, n) => {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, n, n);
  for (let i = 0; i < 70; i++) {
    const x = rnd(i * 3 + k * 500) * n, y = rnd(i * 3 + 1 + k * 500) * n, r = 0.8 + rnd(i * 3 + 2 + k * 500) * 1.8;
    ctx.fillStyle = ['#ffffff', '#fff1a8', '#cfeaff'][i % 3]; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
}, k ? 3 : 1));

// ---------- materials ----------
function faceMaterial(finish, map, env) {
  const e = getEnvMap(env);
  switch (finish) {
    case 'wood': return new THREE.MeshStandardMaterial({ map, roughness: 0.85 });
    case 'glitter': return new THREE.MeshStandardMaterial({ map, roughness: 0.5, metalness: 0.15, envMap: e, roughnessMap: noiseTex(), emissive: 0xffffff, emissiveMap: sparkleTex(0), emissiveIntensity: 0.15, envMapIntensity: 0.25 });
    case 'gold': return new THREE.MeshStandardMaterial({ map, roughness: 0.4, metalness: 0.2, envMap: e, envMapIntensity: 0.3 });
    case 'acrylic': return new THREE.MeshPhysicalMaterial({ map, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, envMap: e, envMapIntensity: 0.35, transparent: true, opacity: 0.92 });
    default: return new THREE.MeshStandardMaterial({ map, roughness: 0.42, envMap: e, envMapIntensity: 0.15 });
  }
}
function sideMaterial(finish, color, env) {
  const e = getEnvMap(env);
  switch (finish) {
    case 'wood': return new THREE.MeshStandardMaterial({ color, map: grainTex(), roughness: 0.9 });
    case 'glitter': return new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.7, envMap: e, roughnessMap: noiseTex(), bumpMap: noiseTex(), bumpScale: 0.6, emissive: 0xffffff, emissiveMap: sparkleTex(1), emissiveIntensity: 0.5 });
    case 'gold': return new THREE.MeshStandardMaterial({ color: '#d9a93a', roughness: 0.22, metalness: 1, envMap: e });
    case 'acrylic': return new THREE.MeshPhysicalMaterial({ color: color.clone().lerp(new THREE.Color('#ffffff'), 0.5), roughness: 0.05, transmission: 0.85, thickness: 0.4, ior: 1.45, clearcoat: 1, envMap: e });
    default: return new THREE.MeshStandardMaterial({ color, roughness: 0.4, envMap: e, envMapIntensity: 0.4 });
  }
}
const ribbonMat = shared(new THREE.MeshStandardMaterial({ color: '#c41e30', roughness: 0.55 }));
const metalMat = shared(new THREE.MeshStandardMaterial({ color: '#e0b850', roughness: 0.28, metalness: 1 }));

// ---------- build / update ----------
/**
 * shape: { id, d, top:[x,y] (SVG units, hook point on the outline) }
 * paint(ctx, img): draws the face in SVG unit space (-50..50, y down) onto a cleared canvas.
 */
export function buildOrnament3d(shape, item, env, paint) {
  const o = item.opts, finish = o.finish || shape.finish;
  const url = o.image || null, img = url ? env?.getImage?.(url) : null;
  const n = url || o.text ? 512 : 256;
  // the face depends only on shape + options + image, so identical ornaments share one texture (cached, shared)
  const key = `orn|${shape.id}|${n}|` + JSON.stringify(o, (k, v) => (k === 'image' && v ? v.length + v.slice(-40) : v));
  const map = cachedTex(key, () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = n;
    const ctx = canvas.getContext('2d');
    const repaint = (im) => { ctx.setTransform(n / 100, 0, 0, n / 100, n / 2, n / 2); ctx.clearRect(-50, -50, 100, 100); paint(ctx, im); };
    repaint(img);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.userData.repaint = repaint;
    t.userData.pending = url && !img ? url : null;
    return t;
  });

  const face = faceMaterial(finish, map, env), side = sideMaterial(finish, new THREE.Color(o.frame || shape.frame), env);
  const slab = new THREE.Mesh(slabGeometry(shape.id, shape.d), [face, side]);
  slab.position.set(-shape.top[0] / 50, -HANG + shape.top[1] / 50, OUT); // SVG top (y down) -> hook sits on the eyelet
  slab.castShadow = true;

  // hanger is shared for all shapes; the slab is offset so its top meets the eyelet
  const h = hangerGeometry();
  const root = new THREE.Group();
  root.add(slab, new THREE.Mesh(h.ribbon, ribbonMat), new THREE.Mesh(h.ring, metalMat), new THREE.Mesh(h.stem, metalMat));
  root.scale.setScalar(item.size || 0.07);
  root.userData.orn = { face, side, map, finish, phase: rnd(item.id || 1) * 10 };
  return root;
}

const ENV_FACE = { wood: 0, painted: 0.12, glitter: 0.25, gold: 0.3, acrylic: 0.3 };
const ENV_SIDE = { wood: 0, painted: 0.25, glitter: 0.6, gold: 0.7, acrylic: 0.5 };
export function updateOrnament3d(obj, item, env) {
  const u = obj.userData.orn;
  if (!u) return;
  const m = u.map.userData;
  if (m.pending) {
    const img = env.getImage?.(m.pending);
    if (img) { m.repaint(img); u.map.needsUpdate = true; m.pending = null; }
  }
  // lean out along the foliage slope (like a real ornament resting on the branches) so the bottom doesn't sink in
  const G = env.geom;
  if (G?.radiusAt && item.v != null) {
    const dv = 0.04, slope = (G.radiusAt(Math.min(1, item.v + dv)) - G.radiusAt(Math.max(0, item.v - dv))) / (2 * dv * (G.topY - G.baseY));
    obj.rotation.x = -THREE.MathUtils.clamp(Math.atan(slope) * 0.9, 0, 0.6);
  }
  const dark = env.dark || 0;
  if (u.finish === 'glitter') {
    const t = env.t || 0, k = 0.12 + 1.0 * dark;
    u.face.emissiveIntensity = k * (0.35 + 0.65 * Math.abs(Math.sin(t * 2.3 + u.phase)));
    u.side.emissiveIntensity = k * (0.35 + 0.65 * Math.abs(Math.sin(t * 3.1 + u.phase * 1.7)));
  }
  // the env map ignores the room lights, so dim reflections at night
  const ei = 1 - 0.88 * dark;
  u.face.envMapIntensity = (ENV_FACE[u.finish] ?? 0.15) * ei;
  u.side.envMapIntensity = (ENV_SIDE[u.finish] ?? 0.3) * ei;
}
