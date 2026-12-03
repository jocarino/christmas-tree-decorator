// Cosy storybook living room around the tree. Static furniture is merged per material (few draw calls);
// hiding spots are their own groups (cloned materials so they can glow) with animated doors/lids.
// The room owns the lighting: hemisphere + warm key (shadows) + moonlight (shadows) + fire and lamp point lights + env map.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TAU, clamp, rng, canvasTex } from './util3d.js';
import * as TX from './roomtex.js';

// hint = the elf's riddle (step 0), nudge = vaguer help (step 1), quip = the elf's grumble once that box is found.
export const ROOM_SPOTS = [
  { id: 'attic', label: 'up in the attic', category: 'lights',
    hint: 'Your twinkly lights went up, up, UP, where dusty boxes sleep. Look for a little square door that isn\'t on any wall.',
    nudge: 'Stop staring at the floor. Ever tried looking at the ceiling?', quip: 'WHAT?! Already? Beginner\'s luck…' },
  { id: 'dresser', label: 'the dresser', category: 'baubles',
    hint: 'I hid the shiny round things with some flat round friends. They stand in a row all year, waiting for Sunday dinner.',
    nudge: 'Plates, plates, plates… something round is hiding among the round things.', quip: 'Hmph. You didn\'t break a single plate. Boring.' },
  { id: 'sofa', label: 'behind the sofa', category: 'ornaments',
    hint: 'I had a nap on something soft and squishy with two tartan pillows. When I woke up I\'d \u2018accidentally\u2019 left a box behind it. Oops.',
    nudge: 'Comfy seat, plaid pillows… look BEHIND, not on top.', quip: 'Hey! That was my nap spot!' },
  { id: 'stairs', label: 'under the stairs', category: 'toppers',
    hint: 'The star sleeps in a little room with a slanted ceiling. People stomp over its roof all day and never knock. It has a brass knob and a creaky secret.',
    nudge: 'Step… step… step… what\'s underneath all those steps?', quip: 'Okay, okay, you\'re good at this. Grr.' },
  { id: 'fireplace', label: 'by the fireplace', category: 'extras',
    hint: 'Last one! Somewhere toasty, where three stockings hang and two candles glow. Find the treasure chest and warm your toes.',
    nudge: 'Follow the crackle and pop. Beside the fire, not in it!', quip: 'Fine, FINE. That was my best hiding spot.' },
];const CALL = { attic: 'Search the attic!', dresser: 'Search the dresser!', sofa: 'Look behind the sofa!', stairs: 'Look under the stairs!', fireplace: 'Peek by the fireplace!' };

// room dimensions (m)
const W = 4, BACK = -3.5, FRONT = 7.2, CEIL = 3, WAIN = 0.95;
const WIN = { x0: -0.8, x1: 0.8, y0: 1.0, y1: 2.45 };
const FIRE = { x0: 1.75, x1: 2.85, d: 0.45, ox0: 2.0, ox1: 2.6, oy: 0.8 };
const HATCH = { x: 1.6, z: -1.0, s: 0.8 };
const STAIR = { x0: -1.0, run: 0.25, rise: 0.2, n: 12, z0: BACK, z1: -2.6 };

// ---------- geometry helpers ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const M = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s));
const mul = (a, b) => (a ? a.clone().multiply(b) : b);

/** Planar UVs in metres (box projection on the dominant normal axis), so textures keep a constant scale. */
function worldUV(g, tile) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv.setXY(i, u / tile, v / tile);
  }
}

class Builder {
  constructor() { this.b = new Map(); }
  add(mat, geo, m4 = null, { cast = true, receive = false, uv = 0 } = {}) {
    if (m4) geo.applyMatrix4(m4);
    if (uv) worldUV(geo, uv);
    const key = mat.uuid + cast + receive;
    let e = this.b.get(key);
    if (!e) this.b.set(key, (e = { mat, geos: [], cast, receive }));
    e.geos.push(geo.index ? geo.toNonIndexed() : geo);
    if (geo.index) geo.dispose();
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
function pivot(parent, frame, x, y, z, ry = 0) {
  const o = new THREE.Object3D();
  mul(frame, M(x, y, z, ry)).decompose(o.position, o.quaternion, o.scale);
  parent.add(o);
  const inner = new THREE.Object3D(); // animate this one; the outer keeps the placement rotation
  o.add(inner);
  return inner;
}
function meshAt(parent, geo, mat, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const boxGeo = (x0, y0, z0, x1, y1, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const rect = (path, x0, y0, x1, y1) => path.moveTo(x0, y0).lineTo(x1, y0).lineTo(x1, y1).lineTo(x0, y1).lineTo(x0, y0);

// ---------- materials ----------
function makeMats() {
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

// ---------- room pieces ----------
function shell(B, BL, BR, BB, BC, mat) {
  // floor (stage-set: extends to the open +Z side)
  B.add(mat.floor, new THREE.PlaneGeometry(2 * W, FRONT - BACK).rotateX(-Math.PI / 2).translate(0, 0, (FRONT + BACK) / 2), null, { cast: false, receive: true, uv: 2 });
  // back wall: wainscot + papered part with the window hole
  const backPaper = new THREE.Shape(); rect(backPaper, -W, WAIN, W, CEIL);
  const hole = new THREE.Path(); rect(hole, WIN.x0, WIN.y0, WIN.x1, WIN.y1); backPaper.holes.push(hole);
  BB.add(mat.paper, new THREE.ShapeGeometry(backPaper).translate(0, 0, BACK), null, { uv: 0.5 });
  BB.add(mat.wain, new THREE.PlaneGeometry(2 * W, WAIN).translate(0, WAIN / 2, BACK), null, { uv: 1.2 });
  // side walls (inner faces), running out to the open front
  const side = (B2, sx) => {
    const len = FRONT - BACK, cz = (FRONT + BACK) / 2, ry = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
    B2.add(mat.paper, new THREE.PlaneGeometry(len, CEIL - WAIN), M(sx * W, (CEIL + WAIN) / 2, cz, ry), { uv: 0.5 });
    B2.add(mat.wain, new THREE.PlaneGeometry(len, WAIN), M(sx * W, WAIN / 2, cz, ry), { uv: 1.2 });
    const x = sx * W, d = -sx * 0.025;
    B2.box(mat.trim, null, Math.min(x, x + d), 0, BACK, Math.max(x, x + d), 0.13, FRONT, { cast: false });           // skirting
    B2.box(mat.trim, null, Math.min(x, x + d * 1.4), WAIN - 0.03, BACK, Math.max(x, x + d * 1.4), WAIN + 0.04, FRONT, { cast: false }); // chair rail
    B2.box(mat.paint, null, Math.min(x, x + d * 2), CEIL - 0.1, BACK, Math.max(x, x + d * 2), CEIL, FRONT, { cast: false });  // cornice
  };
  side(BL, -1); side(BR, 1);
  BB.box(mat.trim, null, -W, 0, BACK, W, 0.13, BACK + 0.025, { cast: false });
  BB.box(mat.trim, null, -W, WAIN - 0.03, BACK, W, WAIN + 0.04, BACK + 0.035, { cast: false });
  BB.box(mat.paint, null, -W, CEIL - 0.1, BACK, W, CEIL, BACK + 0.05, { cast: false });
  // ceiling with hatch hole and a stairwell notch
  const c = new THREE.Shape();
  c.moveTo(-W, -2.6).lineTo(-2.2, -2.6).lineTo(-2.2, BACK).lineTo(W, BACK).lineTo(W, FRONT).lineTo(-W, FRONT).lineTo(-W, -2.6);
  const h = new THREE.Path(), hs = HATCH.s / 2; rect(h, HATCH.x - hs, HATCH.z - hs, HATCH.x + hs, HATCH.z + hs); c.holes.push(h);
  BC.add(mat.ceil, new THREE.ShapeGeometry(c).rotateX(Math.PI / 2).translate(0, CEIL, 0), null, { cast: false, uv: 1.5 });
  for (const z of [-2.3, 1.4, 3.8, 6.2]) BC.box(mat.beam, null, -W, CEIL - 0.2, z - 0.09, W, CEIL, z + 0.09, { cast: false, uv: 1 });
  // hatch trim
  const t = 0.07;
  BC.box(mat.paint, null, HATCH.x - hs - t, CEIL - 0.03, HATCH.z - hs - t, HATCH.x + hs + t, CEIL - 0.005, HATCH.z - hs, { cast: false });
  BC.box(mat.paint, null, HATCH.x - hs - t, CEIL - 0.03, HATCH.z + hs, HATCH.x + hs + t, CEIL - 0.005, HATCH.z + hs + t, { cast: false });
  BC.box(mat.paint, null, HATCH.x - hs - t, CEIL - 0.03, HATCH.z - hs, HATCH.x - hs, CEIL - 0.005, HATCH.z + hs, { cast: false });
  BC.box(mat.paint, null, HATCH.x + hs, CEIL - 0.03, HATCH.z - hs, HATCH.x + hs + t, CEIL - 0.005, HATCH.z + hs, { cast: false });
  // dark spaces above the hatch and the stairwell
  BC.box(mat.dark, null, HATCH.x - hs, CEIL, HATCH.z - hs, HATCH.x + hs, CEIL + 0.9, HATCH.z + hs, { cast: false });
  BC.box(mat.dark, null, -W, CEIL - 0.01, BACK, -2.2, CEIL + 1.6, -2.6, { cast: false });
  // rug under the tree
  B.add(mat.rug, new THREE.CircleGeometry(1.75, 72).rotateX(-Math.PI / 2).translate(0, 0.006, 0), null, { cast: false, receive: true });
}

/** Front wall: beyond the camera's normal range, single-sided, so it only shows when looking back from behind the tree. */
function frontWall(BF, mat) {
  const z = FRONT, ry = Math.PI;
  BF.add(mat.paper, new THREE.PlaneGeometry(2 * W, CEIL - WAIN), M(0, (CEIL + WAIN) / 2, z, ry), { uv: 0.5 });
  BF.add(mat.wain, new THREE.PlaneGeometry(2 * W, WAIN), M(0, WAIN / 2, z, ry), { uv: 1.2 });
  BF.box(mat.trim, null, -W, 0, z - 0.025, W, 0.13, z, { cast: false });
  BF.box(mat.trim, null, -W, WAIN - 0.03, z - 0.035, W, WAIN + 0.04, z, { cast: false });
  BF.box(mat.paint, null, -W, CEIL - 0.1, z - 0.05, W, CEIL, z, { cast: false });
  // a panelled door into the hall
  BF.box(mat.trim, null, -2.95, 0, z - 0.05, -1.85, 2.2, z - 0.01, { cast: false });
  BF.box(mat.paint, null, -2.85, 0, z - 0.06, -1.95, 2.1, z - 0.04, { cast: false });
  for (const [y0, y1] of [[0.15, 0.95], [1.1, 1.95]]) BF.box(mat.paint, null, -2.75, y0, z - 0.075, -2.05, y1, z - 0.06, { cast: false });
  BF.add(mat.brass, new THREE.SphereGeometry(0.035, 12, 8), M(-2.08, 1.0, z - 0.09), { cast: false });
  frame(BF, mat, 1.4, 1.75, z - 0.01, Math.PI, 0.9, 0.66);
  // wreath
  BF.add(mat.garland, new THREE.TorusGeometry(0.28, 0.08, 10, 32), M(-0.6, 1.9, z - 0.08), { cast: false, uv: 0.2 });
  BF.add(mat.red, new THREE.TorusGeometry(0.06, 0.025, 8, 16).scale(1.4, 1, 0.6), M(-0.6, 1.64, z - 0.15), { cast: false });
}

function windowWall(BB, mat, back) {
  const { x0, x1, y0, y1 } = WIN, dz = 0.24;
  // reveal (wall thickness), sill and casing
  BB.box(mat.paint, null, x0 - 0.02, y0, BACK - dz, x0, y1, BACK, { cast: true });
  BB.box(mat.paint, null, x1, y0, BACK - dz, x1 + 0.02, y1, BACK, { cast: true });
  BB.box(mat.paint, null, x0, y1, BACK - dz, x1, y1 + 0.02, BACK, { cast: true });
  BB.box(mat.paint, null, x0 - 0.12, y0 - 0.05, BACK - dz, x1 + 0.12, y0, BACK + 0.12, { cast: true });
  for (const [a, b, c, d] of [[x0 - 0.1, y0, x0, y1 + 0.1], [x1, y0, x1 + 0.1, y1 + 0.1], [x0 - 0.1, y1, x1 + 0.1, y1 + 0.12]]) BB.box(mat.paint, null, a, b, BACK, c, d, BACK + 0.03, { cast: false });
  // sash bars
  const zf = BACK - dz + 0.06;
  BB.box(mat.paint, null, -0.02, y0, zf - 0.02, 0.02, y1, zf + 0.02);
  BB.box(mat.paint, null, x0, (y0 + y1) / 2 + 0.1 - 0.02, zf - 0.02, x1, (y0 + y1) / 2 + 0.1 + 0.02, zf + 0.02);
  for (const [a, b, c, d] of [[x0, y0, x0 + 0.05, y1], [x1 - 0.05, y0, x1, y1], [x0, y0, x1, y0 + 0.05], [x0, y1 - 0.05, x1, y1]]) BB.box(mat.paint, null, a, b, zf - 0.025, c, d, zf + 0.025);
  // frosted glass
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), mat.glass);
  glass.position.set(0, (y0 + y1) / 2, zf - 0.03); glass.renderOrder = 1;
  back.add(glass);
  // curtains + rod
  BB.add(mat.brass, new THREE.CylinderGeometry(0.018, 0.018, 2.3, 10).rotateZ(Math.PI / 2), M(0, y1 + 0.2, BACK + 0.12));
  for (const s of [-1, 1]) {
    BB.add(mat.brass, new THREE.SphereGeometry(0.035, 12, 8), M(s * 1.17, y1 + 0.2, BACK + 0.12));
    const g = new THREE.PlaneGeometry(0.42, 1.95, 16, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.035 * Math.sin((x / 0.42) * TAU * 3) * (1 + 0.6 * (0.5 - y / 1.95))); p.setX(i, x * (1 - 0.25 * (0.5 - y / 1.95) * 0.6)); }
    g.computeVertexNormals();
    BB.add(mat.curtain, g, M(s * 1.0, y1 + 0.2 - 0.975, BACK + 0.14), { cast: false, uv: 0.4 });
    BB.add(mat.curtain, new THREE.TorusGeometry(0.06, 0.018, 6, 16).scale(1.6, 0.6, 0.6), M(s * 1.0, 1.35, BACK + 0.2), { cast: false }); // tie-back
  }
  // outside: night backdrop
  const bd = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), mat.outside);
  bd.position.set(0.5, 1.8, BACK - 3);
  back.add(bd);
  // snowy sill outside
  BB.add(mat.snowOut, boxGeo(x0, y0 - 0.02, BACK - dz - 0.3, x1, y0 + 0.03, BACK - dz), null, { cast: false });
}

function fireplace(BB, mat, back) {
  const { x0, x1, d, ox0, ox1, oy } = FIRE, zf = BACK + d;
  // chimney breast (brick)
  BB.box(mat.brick, null, x0, 0, BACK, ox0, CEIL, zf, { uv: 1 });
  BB.box(mat.brick, null, ox1, 0, BACK, x1, CEIL, zf, { uv: 1 });
  BB.box(mat.brick, null, ox0, oy, BACK, ox1, CEIL, zf, { uv: 1 });
  BB.box(mat.soot, null, ox0, 0.06, BACK + 0.02, ox1, oy, zf, { cast: false });
  BB.box(mat.stone, null, x0 - 0.15, 0, zf - 0.05, x1 + 0.05, 0.07, zf + 0.42, { cast: false, uv: 0.8 });   // hearth
  BB.box(mat.stone, null, ox0 - 0.05, oy, zf, ox1 + 0.05, oy + 0.08, zf + 0.03, { uv: 0.8 });              // lintel stone
  // mantel shelf + corbels
  BB.box(mat.trim, null, x0 - 0.12, 1.12, BACK, x1 + 0.08, 1.19, zf + 0.16, { uv: 1 });
  BB.box(mat.trim, null, x0 - 0.04, 1.0, zf, x0 + 0.1, 1.12, zf + 0.12);
  BB.box(mat.trim, null, x1 - 0.1, 1.0, zf, x1 + 0.04, 1.12, zf + 0.12);
  // grate + logs
  for (const s of [-1, 1]) BB.box(mat.iron, null, (ox0 + ox1) / 2 + s * 0.2 - 0.015, 0.06, zf - 0.32, (ox0 + ox1) / 2 + s * 0.2 + 0.015, 0.2, zf - 0.08);
  BB.box(mat.iron, null, ox0 + 0.08, 0.13, zf - 0.12, ox1 - 0.08, 0.15, zf - 0.1);
  const cx = (ox0 + ox1) / 2;
  for (const [ry, y, z] of [[0.15, 0.17, -0.22], [-0.2, 0.17, -0.14], [1.2, 0.27, -0.2]]) BB.add(mat.chest, new THREE.CylinderGeometry(0.05, 0.055, 0.5, 9).rotateZ(Math.PI / 2), M(cx, y, zf + z, ry), { cast: false });
  // embers glow
  const embers = new THREE.Mesh(new THREE.CircleGeometry(0.28, 20).rotateX(-Math.PI / 2).scale(1.2, 1, 0.5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a14').multiplyScalar(2), toneMapped: false, transparent: true, opacity: 0.9, map: TX.glow() }));
  embers.position.set(cx, 0.08, zf - 0.2);
  back.add(embers);
  // flames (camera-facing sprites)
  const flames = [];
  for (let i = 0; i < 4; i++) {
    const sm = new THREE.SpriteMaterial({ map: TX.flame(), color: new THREE.Color('#ffb060').multiplyScalar(1.8), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true });
    const s = new THREE.Sprite(sm);
    s.center.set(0.5, 0.05);
    s.position.set(cx + (i - 1.5) * 0.12, 0.17, zf - 0.18 + (i % 2) * 0.04);
    back.add(s);
    flames.push(s);
  }
  // stockings
  const sock = new THREE.Shape();
  sock.moveTo(-0.075, 0).lineTo(0.075, 0).lineTo(0.075, -0.24).bezierCurveTo(0.08, -0.29, 0.2, -0.27, 0.2, -0.34)
    .bezierCurveTo(0.2, -0.41, 0.07, -0.42, 0.0, -0.4).bezierCurveTo(-0.09, -0.38, -0.08, -0.3, -0.075, -0.24).lineTo(-0.075, 0);
  const sockGeo = new THREE.ExtrudeGeometry(sock, { depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 8 });
  [[x0 + 0.2, mat.red], [(x0 + x1) / 2, mat.green], [x1 - 0.2, mat.red]].forEach(([x, m], i) => {
    BB.add(m, sockGeo.clone(), M(x, 1.08, zf + 0.12, 0, 0, i === 1 ? 0.05 : -0.05));
    BB.rbox(mat.cuff, M(x, 1.08, zf + 0.12, 0, 0, i === 1 ? 0.05 : -0.05), -0.1, -0.09, -0.02, 0.1, 0.01, 0.08, 0.03);
  });
  sockGeo.dispose();
  // mantel garland with berries, candles, round mirror
  const pts = [];
  for (let i = 0; i <= 24; i++) { const u = i / 24, x = x0 - 0.1 + (x1 - x0 + 0.2) * u; pts.push(new THREE.Vector3(x, 1.2 - 0.07 * Math.abs(Math.sin(u * Math.PI * 3)), zf + 0.15)); }
  BB.add(mat.garland, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.045, 7), null, { cast: false, uv: 0.2 });
  const r = rng(7);
  for (let i = 0; i < 18; i++) { const p = pts[(r() * 24) | 0]; BB.add(mat.berry, new THREE.SphereGeometry(0.018, 8, 6), M(p.x + (r() - 0.5) * 0.06, p.y + 0.02 + (r() - 0.5) * 0.05, p.z + 0.04), { cast: false }); }
  const candles = [];
  for (const x of [x0 + 0.15, x1 - 0.15]) {
    BB.add(mat.brass, new THREE.CylinderGeometry(0.05, 0.06, 0.03, 14), M(x, 1.205, BACK + 0.2));
    BB.add(mat.candle, new THREE.CylinderGeometry(0.03, 0.03, 0.22, 12), M(x, 1.33, BACK + 0.2));
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.flame(), color: new THREE.Color('#ffc070').multiplyScalar(2), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    f.center.set(0.5, 0.1); f.scale.set(0.05, 0.09, 1); f.position.set(x, 1.44, BACK + 0.2);
    back.add(f); candles.push(f);
  }
  BB.add(mat.brass, new THREE.TorusGeometry(0.32, 0.035, 10, 48), M((x0 + x1) / 2, 1.85, BACK + 0.05));
  BB.add(mat.mirror, new THREE.CircleGeometry(0.32, 40), M((x0 + x1) / 2, 1.85, BACK + 0.04), { cast: false });
  return { flames, candles, embers };
}

function stairs(BB, mat) {
  const { x0, run, rise, n, z0, z1 } = STAIR;
  for (let i = 0; i < n; i++) {
    const xr = x0 - run * i, xl = xr - run, y = rise * (i + 1);
    BB.box(mat.trim, null, xl - 0.02, y - 0.035, z0, xr + 0.02, y, z1 + 0.03, { uv: 1 });
    BB.box(mat.paint, null, xr - 0.02, y - rise, z0, xr, y - 0.035, z1);
  }
  // side panel under the stairs (with the cupboard door opening)
  const s = new THREE.Shape();
  s.moveTo(x0, 0).lineTo(x0, 0.12).lineTo(-W, rise * n - 0.06).lineTo(-W, 0).lineTo(x0, 0);
  const door = new THREE.Path(); rect(door, -3.55, 0.05, -2.85, 1.5); s.holes.push(door);
  BB.add(mat.wain, new THREE.ShapeGeometry(s).translate(0, 0, z1), null, { uv: 1.2 });
  // door frame
  BB.box(mat.trim, null, -3.62, 0, z1, -3.55, 1.57, z1 + 0.03);
  BB.box(mat.trim, null, -2.85, 0, z1, -2.78, 1.57, z1 + 0.03);
  BB.box(mat.trim, null, -3.62, 1.5, z1, -2.78, 1.57, z1 + 0.03);
  // stringer along the open side
  const len = Math.hypot(run * n, rise * n), ang = Math.atan2(rise * n, run * n);
  BB.add(mat.trim, new THREE.BoxGeometry(len + 0.1, 0.22, 0.04), M((x0 - W) / 2, (rise * n) / 2 + 0.06, z1 + 0.02, 0, 0, -ang));
  // banister: newel, rail, balusters
  BB.box(mat.trim, null, x0 - 0.12, 0, z1 + 0.0, x0 - 0.02, 1.1, z1 + 0.1);
  BB.add(mat.brass, new THREE.SphereGeometry(0.05, 12, 8), M(x0 - 0.07, 1.14, z1 + 0.05));
  const railY = (x) => 0.95 + (x0 - 0.07 - x) * (rise / run);
  const rx1 = -3.2;
  BB.add(mat.trim, new THREE.BoxGeometry(Math.hypot(x0 - 0.07 - rx1, railY(rx1) - railY(x0 - 0.07)), 0.06, 0.07),
    M((x0 - 0.07 + rx1) / 2, (railY(x0 - 0.07) + railY(rx1)) / 2, z1 + 0.05, 0, 0, -ang));
  for (let i = 1; i < n - 3; i++) {
    const x = x0 - run * i - run / 2, yb = rise * (i + 1), yt = railY(x);
    BB.add(mat.paint, new THREE.CylinderGeometry(0.014, 0.018, yt - yb, 8), M(x, (yb + yt) / 2, z1 + 0.05));
  }
}

function sofaPiece(B, mat, frame, width) {
  const hw = width / 2;
  for (const [x, z] of [[-hw + 0.08, -0.33], [hw - 0.08, -0.33], [-hw + 0.08, 0.33], [hw - 0.08, 0.33]]) B.add(mat.trim, new THREE.CylinderGeometry(0.025, 0.018, 0.1, 8), mul(frame, M(x, 0.05, z)));
  B.rbox(mat.velvet, frame, -hw, 0.1, -0.45, hw, 0.32, 0.42, 0.05);                    // base
  B.rbox(mat.velvet, frame, -hw, 0.1, -0.45, hw, 0.82, -0.25, 0.07);                   // back
  for (const s of [-1, 1]) B.rbox(mat.velvet, frame, s > 0 ? hw - 0.2 : -hw, 0.1, -0.45, s > 0 ? hw : -hw + 0.2, 0.62, 0.45, 0.07); // arms
  const inner = width - 0.4, nc = width > 1.3 ? 2 : 1, cw = inner / nc;
  for (let i = 0; i < nc; i++) {
    const a = -hw + 0.2 + i * cw;
    B.rbox(mat.velvet, frame, a + 0.01, 0.3, -0.27, a + cw - 0.01, 0.46, 0.42, 0.06);   // seat cushion
    B.rbox(mat.velvet, mul(frame, M(0, 0, 0, 0, -0.12)), a + 0.02, 0.38, -0.36, a + cw - 0.02, 0.85, -0.18, 0.08); // back cushion
  }
  return hw;
}

function lamp(BL, mat, x, z) {
  BL.add(mat.brass, new THREE.CylinderGeometry(0.16, 0.18, 0.03, 20), M(x, 0.015, z));
  BL.add(mat.brass, new THREE.CylinderGeometry(0.014, 0.014, 1.45, 8), M(x, 0.75, z));
  BL.add(mat.shade, new THREE.CylinderGeometry(0.16, 0.25, 0.3, 24, 1, true), M(x, 1.52, z), { cast: false });
}

function bookcase(BL, mat, z0, z1) {
  const x0 = -W, x1 = -W + 0.35, h = 2.1;
  BL.box(mat.trim, null, x0, 0, z0, x1, h, z0 + 0.03, { uv: 1 });
  BL.box(mat.trim, null, x0, 0, z1 - 0.03, x1, h, z1, { uv: 1 });
  BL.box(mat.trim, null, x0, h - 0.04, z0, x1 + 0.02, h, z1, { uv: 1 });
  for (let i = 0; i < 5; i++) {
    const y = 0.08 + i * 0.47;
    BL.box(mat.trim, null, x0, y - 0.03, z0, x1, y, z1, { uv: 1 });
    if (i < 4) BL.add(mat.books, new THREE.PlaneGeometry(z1 - z0 - 0.06, 0.34), M(x1 - 0.06, y + 0.17, (z0 + z1) / 2, Math.PI / 2), { cast: false });
  }
}

function frame(B, mat, x, y, z, ry, w, h) {
  const f = M(x, y, z, ry), t = 0.06;
  B.box(mat.brass, f, -w / 2 - t, -h / 2 - t, 0, w / 2 + t, h / 2 + t, 0.03, { cast: false });
  B.add(mat.painting, new THREE.PlaneGeometry(w, h), mul(f, M(0, 0, 0.031)), { cast: false });
}

// ---------- hiding spots ----------
function spotAttic(mat) {
  const g = new THREE.Group(), B = new Builder(), hs = HATCH.s / 2;
  const hinge = new THREE.Object3D(); hinge.position.set(HATCH.x, CEIL - 0.005, HATCH.z - hs); g.add(hinge);
  B.box(mat.paint, null, -hs + 0.01, -0.04, 0.01, hs - 0.01, 0, HATCH.s - 0.01);
  B.box(mat.trim, null, -0.12, -0.06, HATCH.s - 0.12, 0.12, -0.04, HATCH.s - 0.08);
  const doorMats = B.finish(hinge, true);
  // telescoping ladder, hidden until found
  // ladder lives outside the spot group so the spot's bbox/centre (engine.spotScreenPoint) stays on the hatch
  const lad = new THREE.Object3D(); lad.position.set(HATCH.x, CEIL, HATCH.z + hs - 0.05); lad.rotation.x = -0.33;
  const L = 3.2;
  for (const s of [-1, 1]) B.box(mat.ladder, null, s * 0.2 - 0.025, -L, -0.02, s * 0.2 + 0.025, 0, 0.04);
  for (let i = 1; i < 11; i++) B.add(mat.ladder, new THREE.CylinderGeometry(0.016, 0.016, 0.4, 8).rotateZ(Math.PI / 2), M(0, -i * 0.29, 0.01));
  B.finish(lad, true);
  lad.visible = false;
  // generous invisible hit area
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 1.3), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(HATCH.x, CEIL - 0.15, HATCH.z);
  g.add(hit);
  // ladder only while searching (it would stand in front of the camera while decorating)
  return { g, extra: lad, mats: doorMats, anim: (k, finding) => { hinge.rotation.x = k * 1.8; lad.userData.k = clamp((lad.userData.k ?? 0) + ((finding && k > 0.5 ? 1 : 0) - (lad.userData.k ?? 0)) * 0.08, 0, 1); lad.visible = lad.userData.k > 0.02; lad.scale.y = Math.max(0.02, lad.userData.k); } };
}

function spotDresser(mat) {
  const g = new THREE.Group(), B = new Builder();
  const F = M(3.47, 0, BACK + 0.25, 0); // against the back wall, right of the fireplace
  const hw = 0.5, d = 0.25, dw = hw - 0.03;
  // lower cabinet carcass
  B.box(mat.dresser, F, -hw, 0, -d, -hw + 0.03, 0.85, d, { uv: 1 });
  B.box(mat.dresser, F, hw - 0.03, 0, -d, hw, 0.85, d, { uv: 1 });
  B.box(mat.dresser, F, -hw, 0, -d, hw, 0.08, d - 0.02, { uv: 1 });
  B.box(mat.dresser, F, -hw, 0, -d, hw, 0.85, -d + 0.02, { uv: 1 });
  B.box(mat.dresser, F, -hw - 0.03, 0.85, -d - 0.01, hw + 0.03, 0.9, d + 0.04, { uv: 1 });
  B.box(mat.dresser, F, -hw, 0.42, -d, hw, 0.44, d - 0.03, { uv: 1 });
  // hutch with plate rack
  B.box(mat.dresser, F, -hw + 0.04, 0.9, -d, hw - 0.04, 2.05, -d + 0.03, { uv: 1 });
  for (const s of [-1, 1]) B.box(mat.dresser, F, s * (hw - 0.04) - 0.03, 0.9, -d, s * (hw - 0.04) + 0.03, 2.05, -d + 0.26, { uv: 1 });
  B.box(mat.dresser, F, -hw - 0.04, 2.05, -d - 0.01, hw + 0.04, 2.12, -d + 0.32, { uv: 1 });
  for (const y of [1.28, 1.66]) {
    B.box(mat.dresser, F, -hw + 0.04, y, -d, hw - 0.04, y + 0.025, -d + 0.24, { uv: 1 });
    B.box(mat.dresser, F, -hw + 0.04, y + 0.06, -d + 0.2, hw - 0.04, y + 0.075, -d + 0.22); // plate rail
  }
  for (const [y, n] of [[0.9, 3], [1.305, 3], [1.685, 3]]) for (let i = 0; i < n; i++) {
    const x = -hw + 0.2 + i * (hw - 0.2), r = 0.12 + (i % 2) * 0.02;
    B.add(mat.china, new THREE.CircleGeometry(r, 28), mul(F, M(x, y + r + 0.02, -d + 0.12, 0, -0.22)), { cast: false });
    B.add(mat.china, new THREE.CircleGeometry(r, 28).rotateY(Math.PI), mul(F, M(x, y + r + 0.02, -d + 0.115, 0, -0.22)), { cast: false });
  }
  for (const x of [-0.38, 0.38]) B.add(mat.porcelain, new THREE.CylinderGeometry(0.04, 0.03, 0.08, 14), mul(F, M(x, 1.345, -d + 0.2)));
  // interior shadow + (empty) box revealed when opened
  B.add(mat.dark, boxGeo(-hw + 0.03, 0.08, -d + 0.02, hw - 0.03, 0.85, d - 0.02), F, { cast: false });
  B.box(mat.card, F, -0.25, 0.44, -0.15, 0.2, 0.62, 0.15);
  B.finish(g, true);
  // doors (hinged at the outer edges)
  const doors = [];
  for (const s of [-1, 1]) {
    const p = pivot(g, F, s * (hw - 0.01), 0.1, d - 0.01);
    B.box(mat.dresser, null, s > 0 ? -dw : 0, 0, -0.02, s > 0 ? 0 : dw, 0.72, 0.01);
    B.box(mat.trim, null, s > 0 ? -dw + 0.07 : 0.07, 0.08, 0.005, s > 0 ? -0.07 : dw - 0.07, 0.64, 0.02);
    B.add(mat.brass, new THREE.SphereGeometry(0.02, 10, 8), M(s * -(dw - 0.05), 0.4, 0.03));
    B.finish(p, true);
    doors.push([p, s]);
  }
  const mats = [];
  g.traverse((o) => o.material?.emissive && mats.push(o.material));
  return { g, mats, anim: (k) => doors.forEach(([p, s]) => { p.rotation.y = s * k * 1.9; }) };
}

function spotSofa(mat) {
  const g = new THREE.Group(), B = new Builder();
  const F = M(-2.3, 0, -0.65, Math.PI / 2); // local +Z faces +X (towards the tree)
  sofaPiece(B, mat, F, 2.0);
  // tartan throw cushions
  B.rbox(mat.tartan, mul(F, M(-0.62, 0.62, -0.12, 0.35, -0.25, 0.15)), -0.2, -0.17, -0.06, 0.2, 0.17, 0.06, 0.05);
  B.rbox(mat.tartan, mul(F, M(0.66, 0.6, -0.12, -0.4, -0.25, -0.1)), -0.18, -0.16, -0.06, 0.18, 0.16, 0.06, 0.05);
  B.finish(g, true);
  // cardboard box peeking out behind the far end
  const bf = M(-3.12, 0, -1.78, 0.25), bw = 0.26, bh = 0.78, bd = 0.24;
  B.box(mat.card, bf, -bw, 0, -bd, bw, bh, bd);
  B.box(mat.dark, bf, -bw + 0.01, bh - 0.02, -bd + 0.01, bw - 0.01, bh + 0.002, bd - 0.01, { cast: false });
  B.finish(g, true);
  const flaps = [];
  for (const [x, z, ry, w] of [[0, bd, 0, bw * 2], [0, -bd, Math.PI, bw * 2], [bw, 0, Math.PI / 2, bd * 2], [-bw, 0, -Math.PI / 2, bd * 2]]) {
    const p = pivot(g, bf, x, bh, z, ry);
    B.box(mat.card, null, -w / 2, 0, -0.006, w / 2, 0.006, w * 0.48);
    B.finish(p, true);
    flaps.push(p);
  }
  const mats = [];
  g.traverse((o) => o.material?.emissive && mats.push(o.material));
  return { g, mats, anim: (k) => flaps.forEach((p, i) => { const shut = 2.75 - 0.12 * i; p.rotation.x = -shut + k * (shut - 0.45); }) };
}

function spotStairs(mat) {
  const g = new THREE.Group(), B = new Builder(), z1 = STAIR.z1;
  B.add(mat.dark, boxGeo(-3.55, 0, BACK + 0.01, -2.85, 1.5, z1), null, { cast: false });
  B.box(mat.card, null, -3.45, 0, -3.2, -3.05, 0.25, -2.85);
  B.finish(g, true);
  const p = pivot(g, null, -2.85, 0.05, z1);
  B.box(mat.paint, null, -0.69, 0, -0.03, 0, 1.44, 0.01);
  B.box(mat.paint, null, -0.6, 0.12, 0.0, -0.09, 0.62, 0.02);
  B.box(mat.paint, null, -0.6, 0.78, 0.0, -0.09, 1.32, 0.02);
  B.add(mat.brass, new THREE.SphereGeometry(0.025, 10, 8), M(-0.6, 0.75, 0.035));
  B.finish(p, true);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.65, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(-3.2, 0.8, z1 + 0.12);
  g.add(hit);
  const mats = [];
  g.traverse((o) => o.material?.emissive && mats.push(o.material));
  return { g, mats, anim: (k) => { p.rotation.y = k * 1.8; } };
}

function spotFireplace(mat) {
  const g = new THREE.Group(), B = new Builder();
  const F = M(1.5, 0, BACK + 0.32, 0.12), hw = 0.22, h = 0.28, d = 0.16;
  B.box(mat.chest, F, -hw, 0.03, -d, hw, h, d, { uv: 0.6 });
  for (const x of [-hw + 0.06, hw - 0.06]) B.box(mat.iron, F, x - 0.02, 0.03, -d - 0.005, x + 0.02, h, d + 0.005);
  B.box(mat.dark, F, -hw + 0.02, h - 0.02, -d + 0.02, hw - 0.02, h + 0.002, d - 0.02, { cast: false });
  for (const [x, z] of [[-hw + 0.04, -d + 0.04], [hw - 0.04, -d + 0.04], [-hw + 0.04, d - 0.04], [hw - 0.04, d - 0.04]]) B.add(mat.trim, new THREE.SphereGeometry(0.03, 8, 6), mul(F, M(x, 0.03, z)));
  B.finish(g, true);
  const lid = pivot(g, F, 0, h, -d);
  B.rbox(mat.chest, null, -hw - 0.01, -0.005, -0.01, hw + 0.01, 0.09, d * 2 + 0.01, 0.035);
  for (const x of [-hw + 0.06, hw - 0.06]) B.box(mat.iron, null, x - 0.02, -0.005, -0.015, x + 0.02, 0.095, d * 2 + 0.015);
  B.box(mat.brass, null, -0.035, -0.07, d * 2 + 0.005, 0.035, 0.02, d * 2 + 0.02);
  B.finish(lid, true);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(1.5, 0.3, BACK + 0.32);
  g.add(hit);
  const mats = [];
  g.traverse((o) => o.material?.emissive && mats.push(o.material));
  return { g, mats, anim: (k) => { lid.rotation.x = -k * 1.9; } };
}

/** World bbox of visible, rendered meshes (skips the folded ladder and invisible hit boxes). */
function visibleBox(obj) {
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
function makeEnvMap(renderer) {
  if (!renderer) return null;
  const s = new THREE.Scene();
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ map: TX.envPano(), side: THREE.BackSide }));
  s.add(sphere);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.02, 0.1, 100);
  pm.dispose(); sphere.geometry.dispose(); sphere.material.dispose();
  return rt.texture;
}

// ---------- build ----------
export function buildRoom(env = {}) {
  const mat = makeMats();
  const group = new THREE.Group(); group.name = 'room';
  const base = new THREE.Group(), back = new THREE.Group(), left = new THREE.Group(), right = new THREE.Group(), ceil = new THREE.Group(), front = new THREE.Group();
  group.add(base, back, left, right, ceil, front);
  const B = new Builder(), BB = new Builder(), BL = new Builder(), BR = new Builder(), BC = new Builder(), BF = new Builder();

  shell(B, BL, BR, BB, BC, mat);
  windowWall(BB, mat, back);
  frontWall(BF, mat);
  const fire = fireplace(BB, mat, back);
  stairs(BB, mat);
  lamp(BL, mat, -3.4, 0.75);
  bookcase(BL, mat, 1.7, 2.9);
  frame(BL, mat, -W + 0.01, 1.85, -0.65, Math.PI / 2, 0.8, 0.58);
  frame(BR, mat, W - 0.01, 1.75, 0.5, -Math.PI / 2, 0.6, 0.45);
  frame(BR, mat, W - 0.01, 1.85, 2.2, -Math.PI / 2, 0.5, 0.66);
  sofaPiece(BR, mat, M(2.85, 0, 1.55, -2.1), 1.0); // armchair
  BR.rbox(mat.tartan, M(2.85, 0, 1.55, -2.1, -0.3), -0.18, 0.5, -0.32, 0.18, 0.82, -0.2, 0.05);
  // little side table with cocoa by the armchair
  BR.add(mat.trim, new THREE.CylinderGeometry(0.22, 0.22, 0.03, 24), M(3.35, 0.55, 0.6));
  BR.add(mat.trim, new THREE.CylinderGeometry(0.03, 0.04, 0.55, 10), M(3.35, 0.275, 0.6));
  BR.add(mat.red, new THREE.CylinderGeometry(0.04, 0.035, 0.09, 14), M(3.3, 0.61, 0.62));
  // window wall for the right wall too, but just a painting rail look: keep simple
  B.finish(base); BB.finish(back); BL.finish(left); BR.finish(right); BC.finish(ceil); BF.finish(front);
  // walls receive but don't cast for the key light… except the back wall, which frames the moonbeam
  back.children.forEach((m) => { if (m.material === mat.paper || m.material === mat.wain) { m.castShadow = true; m.material.shadowSide = THREE.DoubleSide; } });

  // spots
  const spots = {}, info = {};
  const makers = { attic: spotAttic, dresser: spotDresser, sofa: spotSofa, stairs: spotStairs, fireplace: spotFireplace };
  const parentOf = { attic: ceil, dresser: back, sofa: left, stairs: back, fireplace: back };
  for (const s of ROOM_SPOTS) {
    const r = makers[s.id](mat);
    r.g.name = 'spot-' + s.id;
    parentOf[s.id].add(r.g);
    if (r.extra) parentOf[s.id].add(r.extra);
    spots[s.id] = r.g;
    r.anim(0);
    const box = visibleBox(r.g);
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    info[s.id] = { ...r, center: c, size, top: box.max.y, bottom: box.min.y, open: 0, glow: 0, hover: 0 };
  }

  // lights
  const hemi = new THREE.HemisphereLight('#ffe8cc', '#5c3a26', 0.9);
  // One shadow-casting light that is the warm key by day and swings round to moonlight through the window at night
  // (a single shadow map instead of two: shadow sampling is the costliest part of the room on an iGPU).
  const key = new THREE.DirectionalLight('#ffd9a8', 2.2);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2.8, right: 2.8, top: 3.4, bottom: -2.4, near: 1, far: 18 });
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.025;
  const SUN = { pos: new THREE.Vector3(2.8, 5.2, 4.2), at: new THREE.Vector3(0, 1, 0), col: new THREE.Color('#ffd9a8') };
  const MOON = { pos: new THREE.Vector3(-1.2, 4.3, -9), at: new THREE.Vector3(0.4, 0.5, 1.2), col: new THREE.Color('#9fb6ff') };
  const moonish = (k) => { key.position.lerpVectors(SUN.pos, MOON.pos, k); key.target.position.lerpVectors(SUN.at, MOON.at, k); key.color.lerpColors(SUN.col, MOON.col, k); };
  moonish(0);
  const fireLight = new THREE.PointLight('#ff8636', 6, 0, 2);
  fireLight.position.set((FIRE.ox0 + FIRE.ox1) / 2, 0.45, BACK + FIRE.d + 0.35);
  const lampLight = new THREE.PointLight('#ffc27a', 3.2, 0, 2);
  lampLight.position.set(-3.4, 1.45, 0.75);
  group.add(hemi, key, key.target, fireLight, lampLight);

  const envMap = makeEnvMap(env.renderer);
  if (envMap && env.scene) env.scene.environment = envMap;

  // falling snow outside the window
  const SN = 420, snowPos = new Float32Array(SN * 3), snowVel = new Float32Array(SN), sr = rng(99);
  for (let i = 0; i < SN; i++) { snowPos.set([-3 + sr() * 6.5, sr() * 4, BACK - 0.35 - sr() * 2.5], i * 3); snowVel[i] = 0.25 + sr() * 0.35; }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: TX.dot(), size: 0.045, transparent: true, depthWrite: false, color: '#f4f8ff' }));
  snow.frustumCulled = false;
  back.add(snow);

  // hints
  const hint = new THREE.Group(); hint.visible = false; group.add(hint);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow(), color: new THREE.Color('#ffc94a').multiplyScalar(1.4), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false, transparent: true }));
  halo.renderOrder = 998;
  const arrow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.arrow(), color: new THREE.Color(1.5, 1.35, 1.0), depthTest: false, depthWrite: false, toneMapped: false, transparent: true }));
  arrow.renderOrder = 1000; arrow.scale.set(0.42, 0.42, 1);
  const labelMats = Object.fromEntries(ROOM_SPOTS.map((s) => [s.id, new THREE.SpriteMaterial({ map: TX.label(CALL[s.id]), depthTest: false, depthWrite: false, transparent: true, color: new THREE.Color(0.92, 0.92, 0.92) })]));
  const label = new THREE.Sprite(labelMats.attic);
  label.renderOrder = 1001; label.scale.set(1.75, 0.4375, 1);
  hint.add(halo, arrow, label);
  const sparkles = {};
  for (const s of ROOM_SPOTS) {
    const I = info[s.id], n = 9, pos = new Float32Array(n * 3), r = rng(s.id.length * 31);
    for (let i = 0; i < n; i++) pos.set([I.center.x + (r() - 0.5) * Math.max(0.4, I.size.x), I.center.y + (r() - 0.5) * Math.max(0.4, I.size.y) * 0.8, I.center.z + (r() - 0.5) * Math.max(0.4, I.size.z)], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ map: TX.sparkle(), size: 0.24, color: new THREE.Color('#ffe08a').multiplyScalar(1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    p.renderOrder = 997;
    sparkles[s.id] = p; hint.add(p);
  }

  const gold = new THREE.Color('#ffb627'), hoverCol = new THREE.Color('#fff0c0'), tmp = new THREE.Color();
  const lerp = THREE.MathUtils.lerp;

  function update(e) {
    const t = e.t ?? 0, dt = e.dt ?? 0.016, dark = clamp(e.dark ?? 0), cam = e.camera;
    // stage-set: hide whatever stands between an outside camera and the tree
    if (cam) {
      ceil.visible = cam.position.y < CEIL - 0.02;
      back.visible = cam.position.z > BACK + 0.05;
      left.visible = cam.position.x > -W + 0.05;
      right.visible = cam.position.x < W - 0.05;
      front.visible = cam.position.z < FRONT - 0.05;
    }
    // lighting (night = room lights off; fire, lamp and moon remain)
    hemi.intensity = lerp(0.85, 0.15, dark);
    const km = THREE.MathUtils.smoothstep(dark, 0.25, 0.75);
    moonish(km);
    key.intensity = km < 0.5 ? lerp(2.3, 0.1, km * 2) : lerp(0.1, 0.9, km * 2 - 1);
    if (e.scene) e.scene.environmentIntensity = lerp(0.55, 0.15, dark);
    const fl = 0.82 + 0.1 * Math.sin(t * 11.3) + 0.07 * Math.sin(t * 17.9 + 1.3) + 0.05 * Math.sin(t * 29.1 + 0.4);
    fireLight.intensity = lerp(5, 7, dark) * fl;
    lampLight.intensity = lerp(2.4, 3.2, dark);
    mat.shade.emissiveIntensity = lerp(0.5, 1.4, dark);
    fire.flames.forEach((f, i) => {
      const k = 0.75 + 0.25 * Math.sin(t * (9 + i * 2.3) + i * 1.7) + 0.1 * Math.sin(t * 23 + i);
      f.scale.set(0.2 + 0.04 * Math.sin(t * 7 + i), (0.42 + (i % 3 === 1 ? 0.14 : 0)) * k, 1);
      f.material.opacity = 0.75 + 0.25 * k;
    });
    fire.candles.forEach((f, i) => { f.scale.y = 0.085 + 0.012 * Math.sin(t * 13 + i * 2); });
    fire.embers.material.opacity = 0.7 + 0.2 * fl;
    // snow
    if (back.visible) {
      const p = snowGeo.attributes.position.array;
      for (let i = 0; i < SN; i++) {
        p[i * 3 + 1] -= snowVel[i] * dt;
        p[i * 3] += Math.sin(t * 0.8 + i) * 0.08 * dt;
        if (p[i * 3 + 1] < 0) p[i * 3 + 1] += 4;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }
    // spots: opened when found; glow / sparkles / arrow / label in the find phase
    const finding = e.phase === 'find';
    hint.visible = finding;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    for (const s of ROOM_SPOTS) {
      const I = info[s.id], found = e.spots?.[s.id] === 'found';
      I.open += ((found ? 1 : 0) - I.open) * Math.min(1, dt * 3);
      if (Math.abs(I.open - (found ? 1 : 0)) < 0.001) I.open = found ? 1 : 0;
      I.anim(I.open, finding);
      const isNext = finding && e.pointAt && e.nextSpot === s.id, isHover = finding && !found && e.hoverSpot === s.id;
      const goal = isNext ? 0.18 + 0.4 * pulse : 0;
      I.glow += (goal - I.glow) * Math.min(1, dt * 8);
      I.hover += ((isHover ? 1 : 0) - I.hover) * Math.min(1, dt * 10);
      const amt = (I.glow + I.hover * 0.35) * (1 - 0.65 * dark); // the dark room needs much less to read as glowing
      tmp.copy(gold).lerp(hoverCol, I.hover);
      for (const m of I.mats) { m.emissive.copy(tmp); m.emissiveIntensity = amt; }
      const sp = sparkles[s.id];
      sp.visible = finding && e.pointAt && !found && !isNext; // no sparkles until the player asks: they'd give the riddles away
      if (sp.visible) sp.material.opacity = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 3 + s.id.length));
    }
    const next = finding && e.pointAt && e.nextSpot && info[e.nextSpot];
    halo.visible = arrow.visible = label.visible = !!next;
    if (next) {
      const I = next, up = e.nextSpot !== 'attic', bob = Math.sin(t * 3) * 0.07;
      const sz = Math.max(I.size.x, I.size.y, I.size.z);
      halo.position.copy(I.center);
      halo.scale.setScalar(Math.min(2.6, sz * 1.5 + 0.4) * (0.9 + 0.15 * pulse));
      halo.material.opacity = 0.35 + 0.25 * pulse;
      arrow.material.rotation = up ? 0 : Math.PI;
      arrow.position.set(I.center.x, up ? I.top + 0.32 + bob : I.bottom - 0.32 - bob, I.center.z);
      label.material = labelMats[e.nextSpot];
      label.position.set(I.center.x, up ? I.top + 0.78 : I.bottom - 0.78, I.center.z);
    }
  }

  return { group, spots, update };
}
