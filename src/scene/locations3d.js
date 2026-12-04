// The other places the tree can stand: log cabin, Santa's workshop, Grandma's kitchen, lighthouse, village square.
// Each one = { id, name, spots (same shape as the house's: one per category, in riddle order), build({ mat, G }) }.
// build() fills the stage-set groups in G and returns { makers, parentOf, lights, update(e, dark, t, dt) }.
// All spots must stay visible from the Find camera (≈ (0.4, 2.2, 6.2) looking at the back wall) and off the back wall's
// middle, where the tree hides them.
import * as THREE from 'three';
import { TAU, rng } from './util3d.js';
import * as TX from './roomtex.js';
import { Builder, M, mul, boxRoom, snowfall, flames, chestSpot, cabinetSpot, doorSpot, boxSpot, lidSpot, hatchSpot } from './roomkit.js';

const lam = (o) => new THREE.MeshLambertMaterial(o);
const std = (o) => new THREE.MeshStandardMaterial(o);
const lerp = THREE.MathUtils.lerp;
const flicker = (t) => 0.82 + 0.1 * Math.sin(t * 11.3) + 0.07 * Math.sin(t * 17.9 + 1.3) + 0.05 * Math.sin(t * 29.1 + 0.4);
const facing = (x, z) => Math.atan2(-x, -z); // ry that turns a spot's +Z towards the tree
const light = (col, i, x, y, z) => { const l = new THREE.PointLight(col, i, 0, 2); l.position.set(x, y, z); return l; };

/** Little lantern / lamp glow sprite. */
function glowSprite(parent, x, y, z, s = 0.4, col = '#ffc070') {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow(), color: new THREE.Color(col).multiplyScalar(1.5), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true }));
  sp.position.set(x, y, z); sp.scale.setScalar(s); parent.add(sp);
  return sp;
}

/** Simple cone fir (static scenery). */
function fir(B, m, snowM, x, z, h) {
  B.add(m, new THREE.CylinderGeometry(0.06, 0.08, h * 0.2, 6), M(x, h * 0.1, z));
  for (let i = 0; i < 3; i++) {
    const r = h * (0.32 - i * 0.08), y = h * (0.25 + i * 0.22);
    B.add(m, new THREE.ConeGeometry(r, h * 0.38, 10), M(x, y + h * 0.19, z));
    B.add(snowM, new THREE.ConeGeometry(r * 0.45, h * 0.16, 10), M(x, y + h * 0.31, z), { cast: false });
  }
}

// ======================================================================================= log cabin
const CABIN = {
  id: 'cabin', name: 'Log cabin',
  spots: [
    { id: 'cabin-woodbox', label: 'the wood box', category: 'lights', call: 'Check the wood box!',
      hint: 'Your twinkly lights wanted to stay warm, so they snuggled up to the hot iron belly with the long black chimney pipe. They\'re in the box where its dinner is kept. (It eats logs. Yum!)',
      nudge: 'Follow the black pipe down to the stove… what\'s that box beside it?', quip: 'WHAT?! Already? Beginner\'s luck…' },
    { id: 'cabin-bunk', label: 'under the bunk bed', category: 'baubles', call: 'Look under the bunk bed!',
      hint: 'Two beds stacked like pancakes! The shiny round things are having a sleepover — underneath the bottom one.',
      nudge: 'Beds go up… but look DOWN, under the lowest one.', quip: 'Hmph. I was going to sleep on the top bunk tonight.' },
    { id: 'cabin-cupboard', label: 'the coat cupboard', category: 'ornaments', call: 'Open the coat cupboard!',
      hint: 'Two giant tennis rackets for walking on snow hang on the wall. Right next to them is a tall wooden door. Knock knock!',
      nudge: 'Snowshoes… snowshoes… the tall cupboard beside them!', quip: 'Hey! My scarf is in there too. Don\'t touch it.' },
    { id: 'cabin-shelf', label: 'the high shelf', category: 'toppers', call: 'Up on the shelf!',
      hint: 'The star wanted to watch the snow fall, so it climbed up high — ABOVE the frosty window — and sat on the shelf with the jam jars.',
      nudge: 'Look at the window… now look up a little bit more.', quip: 'Okay, okay, you\'re good at this. Grr.' },
    { id: 'cabin-trunk', label: 'the old trunk', category: 'extras', call: 'Open the old trunk!',
      hint: 'Last one! Under the window sits a big old trunk with leather straps and a cosy checked blanket folded on top. Lift the lid — if you dare!',
      nudge: 'Something big and wooden with straps round its tummy… right under the window.', quip: 'Fine, FINE. That was my best hiding spot.' },
  ],
  build({ mat, G }) {
    const X = {
      floor: lam({ map: TX.planks(), color: '#a8784a' }), wall: lam({ map: TX.logs() }), trim: lam({ color: '#4a2c18', map: TX.grain() }),
      ceil: lam({ map: TX.planks(), color: '#8a6040' }), beam: lam({ color: '#3e2414', map: TX.grain() }),
      stove: std({ color: '#1e1c1b', metalness: 0.6, roughness: 0.55 }), strap: lam({ color: '#3a2214', map: TX.fabric() }),
      wood: lam({ color: '#9a6a3e', map: TX.grain() }), bark: lam({ color: '#5a3a22', map: TX.grain() }), shoe: lam({ color: '#c79a5c', map: TX.grain() }),
      jar: std({ color: '#c8402e', roughness: 0.2 }), jar2: std({ color: '#e0a030', roughness: 0.2 }), glass: lam({ color: '#ff9a40', emissive: '#ff7020', emissiveIntensity: 1.2 }),
    };
    const WIN = { x0: -2.6, x1: -1.4, y0: 1.0, y1: 2.0 };
    boxRoom(G, mat, X, { win: WIN, floorTile: 1, wallTile: 1 });
    const B = new Builder(), BB = new Builder(), BR = new Builder();
    B.add(mat.rug, new THREE.CircleGeometry(1.7, 64).rotateX(-Math.PI / 2).translate(0, 0.006, 0), null, { cast: false, receive: true });
    // wood stove + pipe (back right)
    const sx = 2.0, sz = -3.0;
    BB.box(X.stove, null, sx - 0.32, 0.18, sz - 0.25, sx + 0.32, 0.8, sz + 0.25);
    for (const [x, z] of [[-0.26, -0.2], [0.26, -0.2], [-0.26, 0.2], [0.26, 0.2]]) BB.box(X.stove, null, sx + x - 0.03, 0, sz + z - 0.03, sx + x + 0.03, 0.18, sz + z + 0.03);
    BB.box(X.stove, null, sx - 0.36, 0.8, sz - 0.29, sx + 0.36, 0.85, sz + 0.29);
    BB.add(X.glass, new THREE.PlaneGeometry(0.34, 0.24), M(sx, 0.48, sz + 0.252), { cast: false });
    BB.add(X.stove, new THREE.CylinderGeometry(0.08, 0.08, 2.2, 16), M(sx, 1.95, sz - 0.05));
    const fire = flames(G.back, sx, 0.36, sz + 0.2, 3, 0.09, 0.1);
    // bunk bed (left wall, z -1.9..0.1)
    const bx0 = -4, bx1 = -3.05, bz0 = -1.9, bz1 = 0.1;
    for (const [x, z] of [[bx1 - 0.04, bz0], [bx1 - 0.04, bz1 - 0.08], [bx0 + 0.02, bz0], [bx0 + 0.02, bz1 - 0.08]]) B.box(X.wood, null, x, 0, z, x + 0.08, 2.1, z + 0.08, { uv: 1 });
    for (const y of [0.32, 1.45]) {
      B.box(X.wood, null, bx0, y, bz0, bx1, y + 0.12, bz1, { uv: 1 });
      B.rbox(mat.cuff, null, bx0 + 0.04, y + 0.12, bz0 + 0.06, bx1 - 0.06, y + 0.26, bz1 - 0.06, 0.05);
      B.rbox(y < 1 ? mat.red : mat.green, null, bx0 + 0.03, y + 0.2, bz0 + 0.5, bx1 - 0.04, y + 0.3, bz1 - 0.04, 0.04);
      B.rbox(mat.cuff, null, bx0 + 0.1, y + 0.26, bz0 + 0.1, bx1 - 0.15, y + 0.38, bz0 + 0.45, 0.06);
    }
    B.box(X.wood, null, bx1 - 0.04, 1.75, bz0, bx1 + 0.02, 1.83, bz1, { uv: 1 }); // guard rail
    for (let i = 0; i < 5; i++) B.box(X.wood, null, bx1 - 0.02, 0.5 + i * 0.25, bz1 - 0.06, bx1 + 0.02, 0.53 + i * 0.25, bz1 + 0.06); // ladder rungs
    // shelf above the window (its box is a spot)
    BB.box(X.trim, null, WIN.x0 - 0.3, 2.2, -3.5, WIN.x1 + 0.3, 2.24, -3.18, { uv: 1 });
    for (const x of [WIN.x0 - 0.2, WIN.x1 + 0.2]) BB.box(X.trim, null, x - 0.02, 2.0, -3.5, x + 0.02, 2.2, -3.25);
    for (const [x, m] of [[WIN.x0 - 0.1, X.jar], [WIN.x0 + 0.08, X.jar2], [WIN.x1 + 0.05, X.jar]]) {
      BB.add(m, new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12), M(x, 2.31, -3.32));
      BB.add(mat.cuff, new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12), M(x, 2.39, -3.32));
    }
    // table + lantern (front right)
    BR.add(X.wood, new THREE.CylinderGeometry(0.4, 0.4, 0.05, 20), M(2.9, 0.72, 1.6));
    BR.add(X.wood, new THREE.CylinderGeometry(0.05, 0.08, 0.72, 10), M(2.9, 0.36, 1.6));
    BR.add(mat.iron, new THREE.CylinderGeometry(0.07, 0.08, 0.04, 12), M(2.9, 0.77, 1.6));
    BR.add(mat.candle, new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12), M(2.9, 0.86, 1.6));
    BR.add(mat.iron, new THREE.ConeGeometry(0.08, 0.08, 12), M(2.9, 0.98, 1.6));
    B.finish(G.base); BB.finish(G.back); BR.finish(G.right);
    const lanternGlow = glowSprite(G.right, 2.9, 0.88, 1.6, 0.5);
    const snow = snowfall(G.back, [-3.6, -0.4], [0, 4], [-6.3, -3.85], 200, 7);

    const stoveLight = light('#ff8636', 4, sx, 0.5, sz + 0.6), lanternLight = light('#ffc27a', 2, 2.9, 1.0, 1.6);
    const snowshoe = (B2, x) => {
      const z = -0.52; // the wall plane beside the cupboard (its back is at local z -0.5, the wall at -0.55)
      B2.add(X.shoe, new THREE.TorusGeometry(0.14, 0.014, 6, 24).scale(1, 1.9, 1), M(x, 1.45, z), { cast: false });
      for (let i = -2; i <= 2; i++) B2.box(X.strap, null, x - 0.12, 1.45 + i * 0.08, z - 0.005, x + 0.12, 1.46 + i * 0.08, z + 0.005, { cast: false });
      B2.box(X.shoe, null, x - 0.012, 1.18, z - 0.01, x + 0.012, 1.72, z + 0.01, { cast: false });
    };
    return {
      makers: {
        'cabin-woodbox': () => chestSpot(mat, M(2.92, 0, -2.95, -0.2), { // x: logs clear the stove
          w: 0.6, h: 0.4, d: 0.4, body: X.wood, band: X.bark, open: 1.6, // back wall at z -3.5
          dress: (B2) => { for (const [x, y, z, ry] of [[-0.48, 0.07, 0.05, 0.2], [-0.5, 0.07, -0.12, -0.1], [-0.49, 0.2, -0.03, 0.05]]) B2.add(X.bark, new THREE.CylinderGeometry(0.065, 0.07, 0.45, 9).rotateX(Math.PI / 2), M(x, y, z, ry)); },
          lidDress: (B2) => B2.add(X.bark, new THREE.CylinderGeometry(0.06, 0.065, 0.42, 9).rotateZ(Math.PI / 2), M(0, 0.15, 0.2)),
        }),
        'cabin-bunk': () => boxSpot(mat, M(-2.85, 0, -1.0, 0.25), { w: 0.24, h: 0.22, d: 0.2 }),
        'cabin-cupboard': () => doorSpot(mat, M(4 - 0.55, 0, -2.1, -Math.PI / 2), {
          w: 0.8, h: 1.9, depth: 0.5, body: X.trim, door: X.wood, dress: (B2) => { snowshoe(B2, -0.85); snowshoe(B2, -1.18); },
        }),
        'cabin-shelf': () => boxSpot(mat, M(-1.95, 2.24, -3.34, 0.1), { w: 0.16, h: 0.24, d: 0.12 }),
        'cabin-trunk': () => chestSpot(mat, M(-2.0, 0, -3.05, 0.05), {
          w: 0.85, h: 0.42, d: 0.42, body: mat.chest, band: X.strap, open: 1.6, // back wall at z -3.5
          lidDress: (B2) => B2.rbox(mat.tartan, null, -0.3, 0.09, 0.06, 0.3, 0.16, 0.36, 0.03),
        }),
      },
      parentOf: { 'cabin-woodbox': G.back, 'cabin-bunk': G.left, 'cabin-cupboard': G.right, 'cabin-shelf': G.back, 'cabin-trunk': G.back },
      lights: [stoveLight, lanternLight],
      update(e, dark, t, dt) {
        const fl = flicker(t);
        stoveLight.intensity = lerp(3.5, 6, dark) * fl;
        lanternLight.intensity = lerp(1.6, 2.6, dark) * (0.95 + 0.05 * fl);
        lanternGlow.material.opacity = 0.4 + 0.5 * dark;
        fire(t);
        if (G.back.visible) snow(t, dt);
      },
    };
  },
};

// ======================================================================================= Santa's workshop
const WORKSHOP = {
  id: 'workshop', name: 'Santa\'s workshop',
  spots: [
    { id: 'shop-cubby', label: 'the cubbyhole wall', category: 'lights', call: 'Ring the bell door!',
      hint: 'Welcome to MY house! See all those little square holes with presents peeking out? One of them has a door with a golden bell on it. Ding-a-ling — your lights are behind it!',
      nudge: 'The wall of little cubbyholes! Find the only one with a door.', quip: 'Who told you about the bell?! Was it Tinsel? It was Tinsel.' },
    { id: 'shop-belt', label: 'the conveyor belt', category: 'baubles', call: 'End of the line!',
      hint: 'Your baubles hopped on the moving belt with the toys and rode all the way to the very end. They\'re in the box that got off there.',
      nudge: 'Rollers, a belt, toys going for a ride… check the box at the end of the line.', quip: 'Hmph. That belt is for TOYS, not for winning.' },
    { id: 'shop-bench', label: 'the workbench', category: 'ornaments', call: 'Under the workbench!',
      hint: 'Bang, bang, bang! The ornaments are under the bench where a hammer lies next to a toy train that\'s still waiting for its wheels.',
      nudge: 'Where do the elves hammer all day? Look underneath it.', quip: 'Careful, that train isn\'t finished. Neither am I!' },
    { id: 'shop-hatch', label: 'the trapdoor', category: 'toppers', call: 'Look down here!',
      hint: 'The star took the elves\' secret way in and out. Look DOWN — there\'s a little square door in the floor with a ring for a handle.',
      nudge: 'Stop looking at the walls. What\'s under your feet?', quip: 'Nobody is supposed to know about that tunnel. NOBODY.' },
    { id: 'shop-toychest', label: 'the big toy chest', category: 'extras', call: 'Open the toy chest!',
      hint: 'Last one! The biggest toy box in the workshop — bright red with gold stripes — and a tower of teddy bears standing guard beside it.',
      nudge: 'Teddy bears never tell secrets. Look in the red box next to them.', quip: 'Fine, FINE. You win. Don\'t tell Santa I hid anything.' },
  ],
  build({ mat, G }) {
    const X = {
      floor: mat.floor, wall: lam({ map: TX.planks(), color: '#b8564a' }), trim: lam({ color: '#2f5a36', map: TX.grain() }),
      ceil: lam({ map: TX.planks(), color: '#a07850' }), beam: lam({ color: '#5c3720', map: TX.grain() }),
      bench: lam({ color: '#b98d5c', map: TX.grain() }), green: lam({ color: '#2f6a3a', map: TX.grain() }),
      belt: lam({ color: '#2b2622', map: TX.fabric() }), red: lam({ color: '#c0262e', map: TX.grain() }),
      bear: lam({ color: '#a0703f', map: TX.fabric() }), shade: lam({ color: '#2f6a3a', side: THREE.DoubleSide, emissive: '#ffb860', emissiveIntensity: 0.2 }),
      gifts: ['#c0262e', '#2f6a3a', '#e8b54a', '#3a6fd8', '#f4f1ea', '#8e5bd6'].map((c) => lam({ color: c, map: TX.fabric() })),
    };
    const HATCH = [2.0, -0.2, 0.8];
    boxRoom(G, mat, X, { win: { x0: -2.9, x1: -1.9, y0: 1.45, y1: 2.35 }, holes: [HATCH], floorTile: 2, wallTile: 1 });
    const B = new Builder(), BB = new Builder(), BL = new Builder(), BC = new Builder(), r = rng(31);
    // cubbyhole wall (back right): 4 × 4 holes 0.5 m, one of them has the bell door (a spot)
    const cx0 = 1.6, cy0 = 0.15, cs = 0.5, cd = 0.4, BACK = -3.5, BELL = [2, 2];
    for (let i = 0; i <= 4; i++) {
      BB.box(X.green, null, cx0 + i * cs - 0.02, cy0, BACK, cx0 + i * cs + 0.02, cy0 + 4 * cs, BACK + cd, { uv: 1 });
      BB.box(X.green, null, cx0, cy0 + i * cs - 0.02, BACK, cx0 + 4 * cs, cy0 + i * cs + 0.02, BACK + cd, { uv: 1 });
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      if (i === BELL[0] && j === BELL[1]) continue;
      const x = cx0 + (i + 0.5) * cs, y = cy0 + j * cs + 0.02, gw = 0.12 + r() * 0.08, gh = 0.12 + r() * 0.16, m = X.gifts[(r() * X.gifts.length) | 0];
      BB.box(m, null, x - gw, y, BACK + 0.08, x + gw, y + gh, BACK + 0.3);
      BB.box(mat.cuff, null, x - 0.015, y, BACK + 0.08, x + 0.015, y + gh + 0.005, BACK + 0.305, { cast: false });
    }
    // conveyor belt (left, along z)
    const kx = -2.7, kz0 = -2.3, kz1 = -0.55, ky = 0.75;
    BL.box(X.belt, null, kx - 0.28, ky - 0.04, kz0, kx + 0.28, ky, kz1, { uv: 0.5 });
    for (const s of [-1, 1]) BL.box(mat.iron, null, kx + s * 0.3 - 0.02, ky - 0.12, kz0, kx + s * 0.3 + 0.02, ky + 0.03, kz1);
    for (let z = kz0 + 0.1; z < kz1; z += 0.2) BL.add(mat.iron, new THREE.CylinderGeometry(0.04, 0.04, 0.56, 10).rotateZ(Math.PI / 2), M(kx, ky - 0.07, z), { cast: false });
    for (const z of [kz0 + 0.15, (kz0 + kz1) / 2, kz1 - 0.15]) for (const s of [-1, 1]) BL.box(mat.iron, null, kx + s * 0.25 - 0.03, 0, z - 0.03, kx + s * 0.25 + 0.03, ky - 0.1, z + 0.03);
    // toys riding the belt
    BL.add(X.red, new THREE.SphereGeometry(0.09, 14, 10), M(kx, ky + 0.09, -2.05));
    BL.box(X.gifts[3], null, kx - 0.1, ky, -1.7, kx + 0.1, ky + 0.16, -1.5);
    BL.add(X.bear, new THREE.SphereGeometry(0.1, 12, 10), M(kx, ky + 0.1, -1.2));
    BL.add(X.bear, new THREE.SphereGeometry(0.07, 12, 10), M(kx, ky + 0.25, -1.2));
    // hanging lamps
    const lamps = [[-1.6, 0.6], [1.8, -1.2]];
    for (const [x, z] of lamps) {
      BC.add(mat.iron, new THREE.CylinderGeometry(0.008, 0.008, 0.7, 6), M(x, 2.65, z), { cast: false });
      BC.add(X.shade, new THREE.ConeGeometry(0.22, 0.2, 20, 1, true), M(x, 2.2, z), { cast: false });
    }
    // wrapping-paper rolls in a barrel (front right)
    B.add(X.bench, new THREE.CylinderGeometry(0.25, 0.22, 0.55, 18, 1, true), M(3.3, 0.275, 2.0));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; B.add(X.gifts[i], new THREE.CylinderGeometry(0.04, 0.04, 1.0, 10), M(3.3 + Math.cos(a) * 0.12, 0.6, 2.0 + Math.sin(a) * 0.12, 0, Math.sin(a) * 0.12, Math.cos(a) * 0.12)); }
    B.finish(G.base); BB.finish(G.back); BL.finish(G.left); BC.finish(G.ceil);
    const glows = lamps.map(([x, z]) => glowSprite(G.ceil, x, 2.1, z, 0.5));
    const snow = snowfall(G.back, [-3.6, -1.2], [0, 4], [-6.3, -3.85], 160, 11);
    const lampLights = lamps.map(([x, z]) => light('#ffc27a', 2.4, x, 2.0, z));
    return {
      makers: {
        'shop-cubby': () => doorSpot(mat, M(cx0 + (BELL[0] + 0.5) * cs, cy0 + BELL[1] * cs + 0.03, BACK + cd), {
          w: cs - 0.08, h: cs - 0.08, depth: cd - 0.02, box: false, door: X.red,
          doorDress: (B2, w, h) => { B2.add(mat.brass, new THREE.SphereGeometry(0.05, 14, 10), M(w / 2, h / 2, 0.06)); B2.add(mat.brass, new THREE.CylinderGeometry(0.01, 0.01, 0.06, 6), M(w / 2, h / 2 + 0.07, 0.06)); },
        }),
        'shop-belt': () => boxSpot(mat, M(kx, ky, kz1 - 0.22, 0.1), { w: 0.2, h: 0.28, d: 0.17 }),
        'shop-bench': () => cabinetSpot(mat, M(-2.2, 0, -3.15), {
          w: 1.4, h: 0.88, d: 0.62, body: X.green, top: X.bench,
          dress: (B2) => {
            B2.box(mat.iron, null, -0.5, 0.93, 0.05, -0.2, 0.96, 0.09); B2.box(X.bench, null, -0.22, 0.92, 0.0, -0.14, 0.98, 0.14); // hammer
            B2.box(X.red, null, 0.1, 0.93, -0.08, 0.42, 1.08, 0.08); B2.box(X.red, null, 0.3, 1.08, -0.07, 0.42, 1.22, 0.07); // train engine, no wheels
            B2.add(mat.iron, new THREE.CylinderGeometry(0.035, 0.035, 0.1, 10), M(0.16, 1.13, 0));
            for (const x of [0.55, 0.62]) B2.add(mat.iron, new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14).rotateX(Math.PI / 2), M(x, 0.96, 0.15)); // the loose wheels
          },
        }),
        'shop-hatch': () => hatchSpot(mat, M(HATCH[0], 0, HATCH[1]), { s: HATCH[2], body: X.bench }),
        'shop-toychest': () => chestSpot(mat, M(3.0, 0, -2.2, facing(3.0, -2.2)), {
          w: 0.8, h: 0.45, d: 0.5, body: X.red, band: mat.brass,
          dress: (B2) => { for (let i = 0; i < 3; i++) { const y = 0.12 + i * 0.3; B2.add(X.bear, new THREE.SphereGeometry(0.13 - i * 0.015, 12, 10), M(0.62, y, 0)); B2.add(X.bear, new THREE.SphereGeometry(0.08 - i * 0.008, 12, 10), M(0.62, y + 0.17 - i * 0.02, 0)); } },
        }),
      },
      parentOf: { 'shop-cubby': G.back, 'shop-belt': G.left, 'shop-bench': G.back, 'shop-hatch': G.base, 'shop-toychest': G.right },
      lights: lampLights,
      update(e, dark, t, dt) {
        lampLights.forEach((l) => { l.intensity = lerp(2.2, 3.0, dark); });
        X.shade.emissiveIntensity = lerp(0.2, 1.0, dark);
        glows.forEach((g) => { g.material.opacity = 0.3 + 0.6 * dark; });
        if (G.back.visible) snow(t, dt);
      },
    };
  },
};

// ======================================================================================= Grandma's kitchen
const KITCHEN = {
  id: 'kitchen', name: 'Grandma\'s kitchen',
  spots: [
    { id: 'kitchen-oven', label: 'the oven', category: 'lights', call: 'Peek in the oven!',
      hint: 'Your lights are somewhere that gets toasty hot when cookies bake — don\'t worry, it\'s switched off! Look behind the little glass door under the cookie tray.',
      nudge: 'Where do Grandma\'s cookies get baked? Open it up (oven mitts optional).', quip: 'WHAT?! I thought you\'d never look in there!' },
    { id: 'kitchen-tin', label: 'the biscuit tin', category: 'baubles', call: 'Open the blue tin!',
      hint: 'Round shiny things in a round shiny tin! It\'s the big BLUE one on the shelf, the one that should be full of Grandma\'s biscuits. Where did the biscuits go? Hee hee… crunch.',
      nudge: 'Tins, tins, tins on a shelf. Which one is blue?', quip: 'Okay, I ate the biscuits. ALL of them. Worth it.' },
    { id: 'kitchen-pantry', label: 'the pantry', category: 'ornaments', call: 'Open the pantry!',
      hint: 'The ornaments are behind the tall narrow door where the jam jars and the flour live. Ooh, is that strawberry?',
      nudge: 'Where does Grandma keep her jam? A tall cupboard against the wall…', quip: 'Hey! I was saving that jam for later.' },
    { id: 'kitchen-clock', label: 'the cuckoo clock', category: 'toppers', call: 'Open the cuckoo clock!',
      hint: 'The star is hiding with a little wooden bird who shouts "CUCKOO!" every hour. Tick, tock… open its tiny door!',
      nudge: 'Tick… tock… tick… tock… look up high on the wall.', quip: 'CUCKOO! …Sorry, that bird drives me bananas too.' },
    { id: 'kitchen-sink', label: 'under the sink', category: 'extras', call: 'Look under the sink!',
      hint: 'Last one! It\'s under the place where Grandma washes the dishes. Drip… drip… drip…',
      nudge: 'Tap, bubbles, dirty plates… look in the cupboard underneath.', quip: 'Fine, FINE. Don\'t tell Grandma about the biscuits.' },
  ],
  build({ mat, G }) {
    const X = {
      floor: lam({ map: TX.checker() }), wall: lam({ color: '#f1dfbf', map: TX.plaster() }), trim: lam({ color: '#7a5634', map: TX.grain() }),
      ceil: mat.ceil, beam: mat.beam, tile: lam({ map: TX.tiles() }),
      enamel: std({ color: '#efe6d2', roughness: 0.3 }), mint: lam({ color: '#8fb39b', map: TX.grain() }), counter: lam({ color: '#b98d5c', map: TX.grain() }),
      blue: std({ color: '#2f6fb8', metalness: 0.5, roughness: 0.35 }), tinR: std({ color: '#b3202a', metalness: 0.5, roughness: 0.35 }), tinG: std({ color: '#2a6b3a', metalness: 0.5, roughness: 0.35 }),
      steel: std({ color: '#c8ccd0', metalness: 0.9, roughness: 0.3 }), oven: std({ color: '#1c1410', roughness: 0.2 }), cookie: lam({ color: '#c88a4a' }),
      jam: std({ color: '#b3122a', roughness: 0.2 }), flour: lam({ color: '#efe8d8', map: TX.fabric() }), clock: lam({ color: '#6a3f24', map: TX.grain() }), face: lam({ color: '#f6eedc' }),
      shade: lam({ color: '#f3dfb4', side: THREE.DoubleSide, emissive: '#ffb860', emissiveIntensity: 0.4 }),
    };
    const BACK = -3.5, WIN = { x0: -2.8, x1: -1.6, y0: 1.35, y1: 2.25 };
    boxRoom(G, mat, X, { win: WIN, floorTile: 1.2, wallTile: 1 });
    const B = new Builder(), BB = new Builder(), BC = new Builder();
    // tiled splashback along the back wall behind the counters
    BB.add(X.tile, new THREE.PlaneGeometry(7.9, 0.5), M(0, 1.15, BACK + 0.005), { cast: false, uv: 0.5 });
    // counter run right of the oven
    BB.box(X.mint, null, 2.42, 0, BACK, 3.98, 0.85, BACK + 0.55, { uv: 1 });
    BB.box(X.counter, null, 2.4, 0.85, BACK, 4, 0.9, BACK + 0.58, { uv: 1 });
    // little shelf of tins above the counter (the blue one is a spot), more tins on the counter
    BB.box(X.trim, null, 3.3, 1.3, BACK, 3.98, 1.33, BACK + 0.3, { uv: 1 });
    for (const x of [3.36, 3.92]) BB.box(X.trim, null, x - 0.02, 1.12, BACK, x + 0.02, 1.3, BACK + 0.25);
    BB.add(X.tinR, new THREE.CylinderGeometry(0.09, 0.09, 0.22, 18), M(3.45, 1.44, BACK + 0.16));
    BB.add(X.tinG, new THREE.CylinderGeometry(0.08, 0.08, 0.14, 18), M(3.1, 0.97, BACK + 0.3));
    BB.add(mat.tartan, new THREE.CylinderGeometry(0.09, 0.09, 0.18, 18), M(2.8, 0.99, BACK + 0.28));
    // kitchen table with a pie (front left)
    const tx = -2.7, tz = 1.6;
    B.box(X.counter, null, tx - 0.6, 0.72, tz - 0.45, tx + 0.6, 0.77, tz + 0.45, { uv: 1 });
    for (const [x, z] of [[-0.52, -0.38], [0.52, -0.38], [-0.52, 0.38], [0.52, 0.38]]) B.box(X.counter, null, tx + x - 0.03, 0, tz + z - 0.03, tx + x + 0.03, 0.72, tz + z + 0.03);
    B.add(mat.cuff, new THREE.PlaneGeometry(1.0, 0.7).rotateX(-Math.PI / 2), M(tx, 0.775, tz), { cast: false });
    B.add(X.cookie, new THREE.CylinderGeometry(0.16, 0.13, 0.06, 20), M(tx + 0.1, 0.8, tz));
    // pendant lamp over the table
    BC.add(mat.iron, new THREE.CylinderGeometry(0.008, 0.008, 0.9, 6), M(tx, 2.55, tz), { cast: false });
    BC.add(X.shade, new THREE.ConeGeometry(0.25, 0.22, 20, 1, true), M(tx, 2.0, tz), { cast: false });
    B.finish(G.base); BB.finish(G.back); BC.finish(G.ceil);
    const lampGlow = glowSprite(G.ceil, tx, 1.9, tz, 0.5);
    const snow = snowfall(G.back, [-3.4, -1.0], [0, 4], [-6.3, -3.85], 160, 13);
    const lampLight = light('#ffc27a', 2.6, tx, 1.8, tz), ovenLight = light('#ffb070', 0.8, 2.0, 1.4, BACK + 1.2);
    return {
      makers: {
        // range: the spot's door is the oven door; the rest of the cooker is dressing round the opening
        'kitchen-oven': () => doorSpot(mat, M(2.0, 0, BACK + 0.6), {
          w: 0.56, h: 0.4, y0: 0.22, depth: 0.52, box: false, door: X.enamel, hinge: 'bottom',
          dress: (B2) => {
            B2.box(X.enamel, null, -0.4, 0, -0.6, -0.28, 0.9, 0.02); B2.box(X.enamel, null, 0.28, 0, -0.6, 0.4, 0.9, 0.02);
            B2.box(X.enamel, null, -0.4, 0, -0.6, 0.4, 0.22, 0.02); B2.box(X.enamel, null, -0.4, 0.62, -0.6, 0.4, 0.9, 0.02);
            B2.box(X.steel, null, -0.42, 0.9, -0.62, 0.42, 0.93, 0.04);
            for (const x of [-0.28, -0.1, 0.1, 0.28]) B2.add(X.oven, new THREE.CylinderGeometry(0.02, 0.02, 0.03, 10).rotateX(Math.PI / 2), M(x, 0.77, 0.03)); // knobs
            B2.box(mat.iron, null, -0.3, 0.93, -0.4, 0.3, 0.95, -0.05); // cookie tray
            for (let i = 0; i < 6; i++) B2.add(X.cookie, new THREE.CylinderGeometry(0.04, 0.04, 0.015, 12), M(-0.2 + (i % 3) * 0.2, 0.96, -0.32 + Math.floor(i / 3) * 0.17));
          },
          doorDress: (B2, w, h) => B2.box(X.oven, null, -w * 0.35, h * 0.2, 0.01, w * 0.35, h * 0.7, 0.015, { cast: false }),
        }),
        'kitchen-tin': () => lidSpot(M(3.75, 1.33, BACK + 0.16), {
          lidY: 0.2,
          base: (B2) => { B2.add(X.blue, new THREE.CylinderGeometry(0.15, 0.15, 0.2, 24), M(0, 0.1, 0)); B2.add(mat.brass, new THREE.TorusGeometry(0.15, 0.006, 6, 24).rotateX(Math.PI / 2), M(0, 0.05, 0), { cast: false }); },
          lid: (B2) => { B2.add(X.blue, new THREE.CylinderGeometry(0.157, 0.157, 0.04, 24), M(0, 0.02, 0)); B2.add(mat.brass, new THREE.SphereGeometry(0.025, 10, 8), M(0, 0.05, 0)); },
          hit: [0.4, 0.4, 0.4, 0, 0.12, 0], lift: 0.18, tilt: 0.6,
        }),
        'kitchen-pantry': () => doorSpot(mat, M(-4 + 0.5, 0, -2.55, Math.PI / 2), {
          w: 0.75, h: 2.0, depth: 0.48, body: X.trim, door: X.mint,
          dress: (B2) => {
            for (const y of [0.9, 1.4]) B2.box(X.trim, null, -0.37, y, -0.46, 0.37, y + 0.02, -0.05);
            for (const x of [-0.25, -0.1, 0.05]) B2.add(X.jam, new THREE.CylinderGeometry(0.045, 0.045, 0.12, 12), M(x, 0.98, -0.25));
            B2.rbox(X.flour, null, 0.05, 1.42, -0.4, 0.3, 1.72, -0.15, 0.05);
          },
        }),
        'kitchen-clock': () => doorSpot(mat, M(2.85, 1.75, BACK + 0.2), {
          w: 0.16, h: 0.16, y0: 0.32, depth: 0.16, body: X.clock, door: X.clock,
          dress: (B2) => {
            B2.box(X.clock, null, -0.18, 0, -0.18, 0.18, 0.32, 0.0, { uv: 0.5 });
            for (const s of [-1, 1]) B2.box(X.clock, M(s * 0.1, 0.58, -0.08, 0, 0, -s * 0.7), -0.15, -0.015, -0.13, 0.15, 0.015, 0.11); // roof
            B2.add(X.face, new THREE.CircleGeometry(0.1, 24), M(0, 0.16, 0.005), { cast: false });
            B2.box(X.oven, null, -0.004, 0.16, 0.008, 0.004, 0.24, 0.012, { cast: false });
            B2.box(X.oven, null, -0.004, 0.156, 0.008, 0.06, 0.164, 0.012, { cast: false });
            B2.box(mat.brass, null, -0.006, -0.35, -0.08, 0.006, 0, -0.07); // pendulum rod
            B2.add(mat.brass, new THREE.CylinderGeometry(0.04, 0.04, 0.01, 16).rotateX(Math.PI / 2), M(0, -0.36, -0.07));
            for (const x of [-0.08, 0.08]) { B2.box(mat.iron, null, x - 0.003, -0.5, -0.1, x + 0.003, 0, -0.095); B2.add(X.trim, new THREE.ConeGeometry(0.03, 0.12, 8).rotateX(Math.PI), M(x, -0.56, -0.1)); }
          },
        }),
        'kitchen-sink': () => cabinetSpot(mat, M(-2.2, 0, BACK + 0.3), {
          w: 1.2, h: 0.85, d: 0.58, body: X.mint, top: X.counter,
          dress: (B2) => {
            B2.box(X.steel, null, -0.35, 0.86, -0.22, 0.35, 0.91, 0.2, { cast: false });
            B2.box(X.oven, null, -0.3, 0.905, -0.18, 0.3, 0.912, 0.16, { cast: false });
            B2.add(X.steel, new THREE.CylinderGeometry(0.015, 0.015, 0.28, 8), M(0, 1.04, -0.25));
            B2.add(X.steel, new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8).rotateX(Math.PI / 2), M(0, 1.17, -0.18));
            for (let i = 0; i < 3; i++) B2.add(mat.china, new THREE.CircleGeometry(0.1, 20), M(0.42 + i * 0.04, 1.0, -0.05, Math.PI / 2 - 0.2), { cast: false });
          },
        }),
      },
      parentOf: { 'kitchen-oven': G.back, 'kitchen-tin': G.back, 'kitchen-pantry': G.left, 'kitchen-clock': G.back, 'kitchen-sink': G.back },
      lights: [lampLight, ovenLight],
      update(e, dark) {
        lampLight.intensity = lerp(2.4, 3.2, dark);
        X.shade.emissiveIntensity = lerp(0.4, 1.4, dark);
        lampGlow.material.opacity = 0.3 + 0.6 * dark;
        if (G.back.visible) snow(e.t ?? 0, e.dt ?? 0.016);
      },
    };
  },
};

// ======================================================================================= lighthouse lantern room
const LR = 3.9; // round room radius
const LIGHTHOUSE = {
  id: 'lighthouse', name: 'Lighthouse',
  hemi: ['#dfe8ff', '#3a3f4a', 0.9],
  dims: { w: 99, back: -99, front: 99, ceil: 3.25 }, // round walls cull themselves (back faces only) instead
  spots: [
    { id: 'light-lamp', label: 'the great lamp', category: 'lights', call: 'Open the lamp stand!',
      hint: 'Lights belong with the BIGGEST light of all — the great lamp whose beam sweeps across the sea all night. Its stand has a little door.',
      nudge: 'Follow the spinning beam back to where it starts. Now look at the bottom!', quip: 'WHAT?! Already? That lamp was supposed to dazzle you.' },
    { id: 'light-chest', label: 'the sea chest', category: 'baubles', call: 'Open the sea chest!',
      hint: 'Round shiny things in a sailor\'s chest, painted as blue as the sea, with rope handles on its sides. Smells of salt and seaweed!',
      nudge: 'Ahoy! Find the chest with rope handles, matey.', quip: 'Arrr. You found me treasure. Hmph.' },
    { id: 'light-locker', label: 'the locker', category: 'ornaments', call: 'Open the locker!',
      hint: 'The ornaments are behind a tall locker door with a red-and-white swim ring hanging on it. Splash!',
      nudge: 'Which tall door has a giant rubber doughnut on it?', quip: 'That ring is for emergencies. This is NOT an emergency.' },
    { id: 'light-chart', label: 'the chart table', category: 'toppers', call: 'Under the chart table!',
      hint: 'The star is with the maps — under the table where the keeper plans voyages, right beside the brass telescope.',
      nudge: 'Telescope, rolled-up maps… look underneath the table.', quip: 'Okay, okay, you\'re a better navigator than me. Grr.' },
    { id: 'light-crate', label: 'the fishing crate', category: 'extras', call: 'Check the fishing crate!',
      hint: 'Last one! A wooden crate all tangled up in a fishing net with bright orange floats. Something\'s been caught… and it isn\'t a fish!',
      nudge: 'Look for the net and the orange floats.', quip: 'Fine, FINE. Throw me back in the sea, then.' },
  ],
  build({ mat, G }) {
    const X = {
      floor: lam({ color: '#6f7780', map: TX.plaster() }), wall: lam({ color: '#ece6da', map: TX.plaster(), side: THREE.BackSide }),
      frame: std({ color: '#1f3b2c', metalness: 0.6, roughness: 0.5 }), deck: lam({ color: '#3a4048', map: TX.plaster() }),
      roof: lam({ color: '#253a2e', side: THREE.BackSide }), sea: new THREE.MeshBasicMaterial({ map: TX.sea(), side: THREE.BackSide }),
      plinth: lam({ color: '#2a4a3a', map: TX.grain() }), lens: std({ color: '#fff3c8', emissive: '#ffd27a', emissiveIntensity: 0.6, roughness: 0.1, metalness: 0.2 }),
      blue: lam({ color: '#2d5f8a', map: TX.grain() }), rope: lam({ color: '#c9a66b', map: TX.fabric() }), red: lam({ color: '#b02a2a', map: TX.grain() }),
      ring: lam({ map: TX.stripes() }), paper: lam({ color: '#efe2c0' }), crate: lam({ color: '#a8875e', map: TX.grain() }),
      net: lam({ color: '#4a6a5a', wireframe: true }), float: lam({ color: '#ff7a1a' }),
    };
    X.sea.map.repeat.set(2, 1);
    const B = new Builder(), BC = new Builder();
    // floor disc with the stairwell hole, and the gallery deck outside
    const SW = { x: 2.5, z: 1.9, s: 0.9 };
    const fl = new THREE.Shape(); fl.absarc(0, 0, LR, 0, TAU, false);
    const hole = new THREE.Path(); hole.moveTo(SW.x - SW.s / 2, -SW.z - SW.s / 2).lineTo(SW.x + SW.s / 2, -SW.z - SW.s / 2).lineTo(SW.x + SW.s / 2, -SW.z + SW.s / 2).lineTo(SW.x - SW.s / 2, -SW.z + SW.s / 2).lineTo(SW.x - SW.s / 2, -SW.z - SW.s / 2);
    fl.holes.push(hole);
    B.add(X.floor, new THREE.ShapeGeometry(fl, 48).rotateX(-Math.PI / 2), null, { cast: false, receive: true, uv: 1.5 });
    B.add(X.deck, new THREE.RingGeometry(LR, 8, 48).rotateX(-Math.PI / 2).translate(0, -0.6, 0), null, { cast: false, receive: true, uv: 2 });
    B.add(mat.rug, new THREE.CircleGeometry(1.6, 64).rotateX(-Math.PI / 2).translate(0, 0.006, 0), null, { cast: false, receive: true });
    // stairwell: dark shaft, a few spiral steps, railing
    B.add(mat.dark, new THREE.BoxGeometry(SW.s, 2, SW.s).translate(SW.x, -1, SW.z), null, { cast: false });
    for (let i = 0; i < 5; i++) B.box(X.deck, M(SW.x, -0.2 - i * 0.2, SW.z, i * 0.9), 0, -0.03, -0.08, 0.42, 0, 0.08);
    for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [-1, -1, -1, 1]]) {
      const h = SW.s / 2 + 0.04;
      B.box(X.frame, null, SW.x + Math.min(x0, x1) * h - 0.02, 0.95, SW.z + Math.min(z0, z1) * h - 0.02, SW.x + Math.max(x0, x1) * h + 0.02, 0.99, SW.z + Math.max(z0, z1) * h + 0.02);
      B.box(X.frame, null, SW.x + x0 * h - 0.02, 0, SW.z + z0 * h - 0.02, SW.x + x0 * h + 0.02, 0.97, SW.z + z0 * h + 0.02);
    }
    // round wall: solid below 1 m, windows to 2.7 m, ring above; roof cone
    B.add(X.wall, new THREE.CylinderGeometry(LR, LR, 1.0, 64, 1, true), M(0, 0.5, 0), { cast: false });
    B.add(X.frame, new THREE.RingGeometry(LR - 0.12, LR, 64).rotateX(-Math.PI / 2), M(0, 1.0, 0), { cast: false });
    BC.add(X.roof, new THREE.CylinderGeometry(LR, LR, 0.5, 64, 1, true), M(0, 2.95, 0), { cast: false });
    BC.add(X.roof, new THREE.ConeGeometry(LR, 1.3, 64, 1, true), M(0, 3.85, 0), { cast: false });
    B.finish(G.base); BC.finish(G.ceil);
    const sea = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 9, 48, 1, true), X.sea);
    sea.position.y = 1.5; G.base.add(sea);
    // window mullions: separate meshes so the ones between an outside camera and the tree can hide
    const mullions = [];
    const mullionGeo = new THREE.BoxGeometry(0.07, 1.7, 0.07);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU, m = new THREE.Mesh(mullionGeo, X.frame);
      m.position.set(Math.sin(a) * (LR - 0.03), 1.85, Math.cos(a) * (LR - 0.03)); m.rotation.y = a; m.userData.a = a;
      G.base.add(m); mullions.push(m);
    }
    // the great lamp's beam (rotating) and glow
    const LAMP = { x: -1.7, z: -2.6 };
    const lampAng = facing(LAMP.x, LAMP.z), lampC = new THREE.Vector3(LAMP.x, 1.3, LAMP.z).add(new THREE.Vector3(Math.sin(lampAng), 0, Math.cos(lampAng)).multiplyScalar(-0.32));
    const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2c0'), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.9, 7, 24, 1, true).translate(0, -3.5, 0).rotateZ(Math.PI / 2), beamMat);
    const beamPivot = new THREE.Object3D(); beamPivot.position.copy(lampC); beamPivot.add(beam); G.base.add(beamPivot);
    const lampGlow = glowSprite(G.base, lampC.x, lampC.y, lampC.z, 1.2, '#ffe0a0');
    const snow = snowfall(G.base, [-8, 8], [-1, 5], [-9.5, -4.4], 500, 17);
    const lampLight = light('#ffe0a0', 3, lampC.x, lampC.y, lampC.z), keeperLight = light('#ffc27a', 1.5, 1.5, 2.2, 1.5);
    const CHEST = [3.1, -1.3], LOCKER = [1.85, -2.75], CHART = [-2.6, -1.6], CRATE = [2.55, -2.15]; // locker, net and opened crate flap clear the 3.9 m wall
    return {
      makers: {
        // the lamp: a square plinth whose front has the door, and the lens on top (all part of the spot)
        'light-lamp': () => doorSpot(mat, M(LAMP.x, 0, LAMP.z, lampAng), {
          w: 0.3, h: 0.42, y0: 0.25, depth: 0.3, box: false, door: X.plinth,
          dress: (B2) => {
            B2.box(X.plinth, null, -0.32, 0, -0.64, -0.15, 1.0, 0); B2.box(X.plinth, null, 0.15, 0, -0.64, 0.32, 1.0, 0);
            B2.box(X.plinth, null, -0.15, 0, -0.64, 0.15, 0.25, 0); B2.box(X.plinth, null, -0.15, 0.67, -0.64, 0.15, 1.0, 0);
            B2.box(X.plinth, null, -0.15, 0.25, -0.64, 0.15, 0.67, -0.3);
            B2.add(mat.brass, new THREE.CylinderGeometry(0.36, 0.36, 0.05, 24), M(0, 1.02, -0.32));
            B2.add(X.lens, new THREE.CylinderGeometry(0.3, 0.3, 0.55, 16), M(0, 1.32, -0.32));
            for (const y of [1.12, 1.32, 1.52]) B2.add(mat.brass, new THREE.TorusGeometry(0.305, 0.012, 6, 24).rotateX(Math.PI / 2), M(0, y, -0.32), { cast: false });
            B2.add(mat.brass, new THREE.ConeGeometry(0.34, 0.2, 24), M(0, 1.7, -0.32));
          },
        }),
        'light-chest': () => chestSpot(mat, M(CHEST[0], 0, CHEST[1], facing(...CHEST)), {
          w: 0.7, h: 0.4, d: 0.42, body: X.blue, band: X.rope,
          dress: (B2) => { for (const s of [-1, 1]) B2.add(X.rope, new THREE.TorusGeometry(0.07, 0.014, 6, 16, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI), M(s * 0.36, 0.3, 0), { cast: false }); },
        }),
        'light-locker': () => doorSpot(mat, M(LOCKER[0], 0, LOCKER[1], facing(...LOCKER)), {
          w: 0.6, h: 1.8, depth: 0.45, body: X.red, door: X.red,
          doorDress: (B2, w) => B2.add(X.ring, new THREE.TorusGeometry(0.17, 0.06, 10, 24), M(w / 2, 1.2, 0.08), { uv: 0.2 }),
        }),
        'light-chart': () => cabinetSpot(mat, M(CHART[0], 0, CHART[1], facing(...CHART)), {
          w: 1.0, h: 0.85, d: 0.55, body: X.plinth, top: mat.trim,
          dress: (B2) => {
            B2.add(X.paper, new THREE.PlaneGeometry(0.6, 0.4).rotateX(-Math.PI / 2), M(-0.1, 0.905, 0.02, 0.15), { cast: false });
            B2.add(X.paper, new THREE.CylinderGeometry(0.035, 0.035, 0.5, 12).rotateZ(Math.PI / 2), M(0.15, 0.94, -0.15, 0.3));
            B2.add(mat.brass, new THREE.CylinderGeometry(0.03, 0.045, 0.5, 14).rotateZ(Math.PI / 2 - 0.5), M(0.32, 1.05, 0.05, 0.8));
            B2.add(mat.brass, new THREE.CylinderGeometry(0.01, 0.01, 0.16, 6), M(0.32, 0.97, 0.05));
          },
        }),
        'light-crate': () => boxSpot(mat, M(CRATE[0], 0, CRATE[1], facing(...CRATE)), {
          w: 0.3, h: 0.42, d: 0.24, body: X.crate,
          dress: (B2) => {
            B2.add(X.net, new THREE.SphereGeometry(0.42, 12, 8, 0, TAU, 0, Math.PI / 2).scale(1.1, 1.2, 0.9), M(0, -0.02, 0), { cast: false });
            for (const [x, y, z] of [[0.33, 0.32, 0.12], [-0.3, 0.22, 0.2], [0.1, 0.46, -0.22], [0.36, 0.05, -0.1]]) B2.add(X.float, new THREE.SphereGeometry(0.05, 12, 8), M(x, y, z));
          },
        }),
      },
      parentOf: { 'light-lamp': G.base, 'light-chest': G.base, 'light-locker': G.base, 'light-chart': G.base, 'light-crate': G.base },
      lights: [lampLight, keeperLight],
      update(e, dark, t, dt) {
        beamPivot.rotation.y = t * 0.6;
        beamMat.opacity = lerp(0.015, 0.2, dark);
        lampLight.intensity = lerp(2, 5, dark);
        keeperLight.intensity = lerp(1.2, 1.8, dark);
        X.lens.emissiveIntensity = lerp(0.6, 2.2, dark);
        lampGlow.material.opacity = 0.35 + 0.6 * dark;
        // hide the mullions between an outside camera and the middle of the room
        const c = e.camera?.position;
        if (c) {
          const out = Math.hypot(c.x, c.z) > LR - 0.3, ca = Math.atan2(c.x, c.z);
          for (const m of mullions) { const d = Math.abs(((m.userData.a - ca + Math.PI * 3) % TAU) - Math.PI); m.visible = !out || d > 1.25; }
        }
        snow(t, dt);
      },
    };
  },
};

// ======================================================================================= village square
// The snowy-night picture tiled three times round the square. Same texture as the windows (not a clone, which would
// upload it twice): repeat wrapping doesn't change it inside 0..1, and the tiling lives in the sky cylinder's UVs.
const skyTex = () => { const t = TX.night(); if (t.wrapS !== THREE.RepeatWrapping) { t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; } return t; };
const VILLAGE = {
  id: 'village', name: 'Village square',
  hemi: ['#cfd9ff', '#7a8098', 0.95],
  dims: { w: 99, back: -99, front: 99, ceil: 99 }, // outdoors: nothing to hide
  spots: [
    { id: 'square-stall', label: 'the market stall', category: 'lights', call: 'Under the stall counter!',
      hint: 'Your lights are under the counter of the little market stall with the stripy roof, where they sell hot roasted chestnuts.',
      nudge: 'Red and white stripes on top, chestnuts on the counter… look underneath.', quip: 'WHAT?! Already? I didn\'t even get a chestnut.' },
    { id: 'square-snowman', label: 'the snowman', category: 'baubles', call: 'Lift his hat!',
      hint: 'The round shiny things are keeping a round, chilly friend company. He\'s made of three snowballs and has a carrot for a nose. Look under his hat!',
      nudge: 'Brrr! Who\'s standing in the snow wearing a top hat?', quip: 'Hmph. He promised not to tell. Snowmen are terrible at secrets.' },
    { id: 'square-postbox', label: 'the post box', category: 'ornaments', call: 'Open the post box!',
      hint: 'Posted! I popped your ornaments into the red box where the letters to Santa go. Did I pay for a stamp? …No.',
      nudge: 'It\'s red, it stands on its own, and it has a slot for letters…', quip: 'Return to sender, eh? Grr.' },
    { id: 'square-hut', label: 'the skating hut', category: 'toppers', call: 'Peek in the skating hut!',
      hint: 'The star went ice-skating and got tired. It\'s resting in the little wooden hut by the frozen pond — the one with skates hanging beside the door.',
      nudge: 'Where would you keep your skates? Right next to the ice!', quip: 'Okay, okay, you\'re good at this. Grr.' },
    { id: 'square-sleigh', label: 'the sleigh', category: 'extras', call: 'Look in the sleigh!',
      hint: 'Last one! Somebody parked their sleigh in the square. Look in the box on the back — I would NEVER take a sleigh ride without asking. Ahem.',
      nudge: 'It has runners instead of wheels, and a cosy blanket…', quip: 'Fine, FINE. That was my best hiding spot. Merry Christmas.' },
  ],
  build({ mat, G }) {
    const X = {
      snow: lam({ color: '#eef3fb', map: TX.plaster() }), cobble: lam({ color: '#8a8580', map: TX.plaster() }),
      ice: std({ color: '#bcd8ec', roughness: 0.08, metalness: 0.3 }), sky: new THREE.MeshBasicMaterial({ map: TX.night(), side: THREE.BackSide }),
      skyTop: new THREE.MeshBasicMaterial({ color: '#0b1533', side: THREE.BackSide }),
      wall: lam({ color: '#c9b08a', map: TX.plaster() }), wall2: lam({ color: '#a8514a', map: TX.plaster() }), roof: lam({ color: '#5a3a2a' }),
      win: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc86a').multiplyScalar(1.2), toneMapped: false }),
      pine: lam({ color: '#244a30' }), wood: lam({ color: '#8a5a34', map: TX.grain() }), awning: lam({ map: TX.stripes(), side: THREE.DoubleSide }),
      red: lam({ color: '#c0202a', map: TX.grain() }), black: lam({ color: '#1a1a1e' }), carrot: lam({ color: '#f07a1a' }),
      boot: lam({ color: '#f4f1ea' }), lampGlass: lam({ color: '#fff2c8', emissive: '#ffc070', emissiveIntensity: 0.6 }),
    };
    X.sky.map = skyTex();
    const B = new Builder(), r = rng(53);
    B.add(X.snow, new THREE.CircleGeometry(15, 48).rotateX(-Math.PI / 2), null, { cast: false, receive: true, uv: 2 });
    B.add(X.cobble, new THREE.CircleGeometry(2.0, 48).rotateX(-Math.PI / 2).translate(0, 0.004, 0), null, { cast: false, receive: true, uv: 1 });
    B.add(X.ice, new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2).scale(1.1, 1, 0.75).translate(-2.3, 0.008, 0.5), null, { cast: false, receive: true });
    // cottages round the back of the square
    for (const [x, z, w, d, m] of [[-4.2, -5.2, 1.8, 1.4, X.wall], [-1.8, -6.0, 1.6, 1.4, X.wall2], [1.0, -6.2, 2.0, 1.4, X.wall], [3.8, -5.4, 1.7, 1.4, X.wall2], [6.2, -3.4, 1.6, 1.6, X.wall]]) {
      const h = 1.8 + r() * 0.8;
      B.box(m, null, x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, { uv: 1 });
      for (const s of [-1, 1]) {
        B.box(X.roof, mul(M(x, h, z), M(s * w / 4, w / 4 * 0.75, 0, 0, 0, -s * 0.64)), -w * 0.33, -0.04, -d / 2 - 0.1, w * 0.33, 0.04, d / 2 + 0.1);
        B.box(mat.cuff, mul(M(x, h, z), M(s * w / 4, w / 4 * 0.75 + 0.05, 0, 0, 0, -s * 0.64)), -w * 0.3, -0.02, -d / 2 - 0.1, w * 0.3, 0.03, d / 2 + 0.1, { cast: false });
      }
      for (const wx of [-w / 4, w / 4]) B.add(X.win, new THREE.PlaneGeometry(0.28, 0.32), M(x + wx, h * 0.55, z + d / 2 + 0.005), { cast: false });
    }
    for (const [x, z, h] of [[-5.5, -3.0, 2.6], [-6.5, 0.5, 3.0], [5.6, -0.5, 2.8], [6.4, 2.4, 2.4], [-5.2, 3.5, 2.2], [-3.0, -4.2, 2.0], [2.8, -4.4, 2.2]]) fir(B, X.pine, mat.cuff, x, z, h);
    // lamp post
    const LP = [3.4, -3.4];
    B.add(mat.iron, new THREE.CylinderGeometry(0.05, 0.08, 2.4, 10), M(LP[0], 1.2, LP[1]));
    B.add(mat.iron, new THREE.CylinderGeometry(0.15, 0.12, 0.06, 4), M(LP[0], 2.43, LP[1]));
    B.add(X.lampGlass, new THREE.CylinderGeometry(0.1, 0.07, 0.25, 4, 1, true), M(LP[0], 2.6, LP[1]), { cast: false });
    B.add(mat.iron, new THREE.ConeGeometry(0.16, 0.14, 4), M(LP[0], 2.79, LP[1]));
    B.add(mat.garland, new THREE.TorusGeometry(0.14, 0.04, 8, 20), M(LP[0], 2.0, LP[1] + 0.06), { cast: false });
    B.finish(G.base);
    const skyGeo = new THREE.CylinderGeometry(15, 15, 9, 48, 1, true), skyUV = skyGeo.attributes.uv;
    for (let i = 0; i < skyUV.count; i++) skyUV.setX(i, skyUV.getX(i) * 3);
    const sky = new THREE.Mesh(skyGeo, X.sky); sky.position.y = 3.3; G.base.add(sky);
    const top = new THREE.Mesh(new THREE.SphereGeometry(15, 24, 8, 0, TAU, 0, Math.PI / 2), X.skyTop); top.position.y = 7.7; G.base.add(top);
    const lampGlow = glowSprite(G.base, LP[0], 2.6, LP[1], 0.8);
    const snow = snowfall(G.base, [-6, 6], [0, 5], [-5, 4.5], 800, 19);
    const lampLight = light('#ffc27a', 3, LP[0], 2.5, LP[1]);
    // every location has 2 point lights: the count is part of each lit material's shader, so a mismatch recompiles them all
    const fillLight = light('#9fb0ff', 0.4, 0, 3.5, 3);
    const STALL = [-2.2, -3.4], SNOWMAN = [1.7, -2.3], POST = [3.0, -2.9], HUT = [-2.7, -1.2], SLEIGH = [1.8, 1.2];
    return {
      makers: {
        'square-stall': () => cabinetSpot(mat, M(STALL[0], 0, STALL[1], facing(...STALL)), {
          w: 1.4, h: 0.95, d: 0.6, body: X.wood, top: X.wood,
          dress: (B2) => {
            for (const x of [-0.68, 0.68]) for (const z of [-0.28, 0.28]) B2.box(X.wood, null, x - 0.03, 0.95, z - 0.03, x + 0.03, 2.05, z + 0.03);
            B2.box(X.wood, null, -0.68, 0.95, -0.31, 0.68, 2.0, -0.27, { uv: 1 }); // back board
            B2.add(X.awning, new THREE.PlaneGeometry(1.6, 0.9).rotateX(-Math.PI / 2 + 0.35), M(0, 2.1, 0.08), { cast: false, uv: 0.4 });
            B2.add(mat.iron, new THREE.CylinderGeometry(0.2, 0.16, 0.06, 18), M(-0.3, 1.03, 0));
            for (let i = 0; i < 8; i++) B2.add(mat.chest, new THREE.SphereGeometry(0.03, 8, 6), M(-0.3 + (r() - 0.5) * 0.24, 1.07, (r() - 0.5) * 0.2));
          },
        }),
        'square-snowman': () => lidSpot(M(SNOWMAN[0], 0, SNOWMAN[1], facing(...SNOWMAN)), {
          lidY: 1.58,
          base: (B2) => {
            for (const [y, rr] of [[0.38, 0.42], [0.98, 0.3], [1.42, 0.21]]) B2.add(X.snow, new THREE.SphereGeometry(rr, 20, 14), M(0, y, 0));
            for (const s of [-1, 1]) B2.add(X.black, new THREE.SphereGeometry(0.025, 8, 6), M(s * 0.07, 1.48, 0.19));
            for (const y of [0.92, 1.04]) B2.add(X.black, new THREE.SphereGeometry(0.03, 8, 6), M(0, y, 0.29));
            B2.add(X.carrot, new THREE.ConeGeometry(0.03, 0.18, 10).rotateX(Math.PI / 2), M(0, 1.42, 0.28));
            B2.add(X.red, new THREE.TorusGeometry(0.2, 0.05, 8, 20).rotateX(Math.PI / 2), M(0, 1.24, 0));
            for (const s of [-1, 1]) B2.add(X.wood, new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6).rotateZ(s * 1.0), M(s * 0.45, 1.1, 0));
            B2.box(mat.card, null, -0.08, 1.58, -0.08, 0.08, 1.7, 0.08);
          },
          lid: (B2) => { B2.add(X.black, new THREE.CylinderGeometry(0.24, 0.24, 0.02, 20), M(0, 0.01, 0)); B2.add(X.black, new THREE.CylinderGeometry(0.15, 0.15, 0.3, 20), M(0, 0.16, 0)); B2.add(X.red, new THREE.CylinderGeometry(0.152, 0.152, 0.05, 20), M(0, 0.05, 0)); },
          hit: [1.0, 1.95, 1.0, 0, 0.95, 0], lift: 0.35, tilt: 0.7,
        }),
        'square-postbox': () => doorSpot(mat, M(POST[0], 0, POST[1], facing(...POST)), {
          w: 0.3, h: 0.42, y0: 0.55, depth: 0.32, body: X.red, door: X.red,
          dress: (B2) => { B2.box(X.red, null, -0.13, 0, -0.29, 0.13, 0.55, -0.05); B2.rbox(X.red, null, -0.21, 1.0, -0.37, 0.21, 1.12, 0.05, 0.05); B2.box(X.black, null, -0.18, 0, -0.33, 0.18, 0.05, 0.0); },
          doorDress: (B2, w, h) => B2.box(X.black, null, w * 0.2, h * 0.78, 0.01, w * 0.8, h * 0.84, 0.03, { cast: false }),
        }),
        'square-hut': () => doorSpot(mat, M(HUT[0], 0, HUT[1], facing(...HUT)), {
          w: 0.6, h: 1.3, depth: 0.9, body: X.wood, door: X.wood,
          dress: (B2) => {
            B2.box(X.wood, null, -0.62, 0, -0.95, -0.34, 1.5, 0.0, { uv: 1 }); B2.box(X.wood, null, 0.34, 0, -0.95, 0.62, 1.5, 0.0, { uv: 1 });
            B2.box(X.wood, null, -0.62, 1.34, -0.95, 0.62, 1.5, 0.0, { uv: 1 });
            for (const s of [-1, 1]) {
              B2.box(X.roof, M(s * 0.33, 1.72, -0.47, 0, 0, -s * 0.65), -0.42, -0.03, -0.62, 0.42, 0.03, 0.62);
              B2.box(mat.cuff, M(s * 0.33, 1.76, -0.47, 0, 0, -s * 0.65), -0.38, -0.02, -0.62, 0.38, 0.03, 0.62, { cast: false });
            }
            for (const x of [0.43, 0.53]) { B2.box(X.boot, null, x - 0.035, 0.85, 0.02, x + 0.035, 1.0, 0.1); B2.box(X.boot, null, x - 0.035, 0.85, 0.1, x + 0.035, 0.9, 0.16); B2.box(mat.iron, null, x - 0.006, 0.81, 0.02, x + 0.006, 0.84, 0.17); }
          },
        }),
        'square-sleigh': () => chestSpot(mat, M(SLEIGH[0], 0, SLEIGH[1], facing(...SLEIGH)), {
          w: 0.9, h: 0.5, d: 0.5, body: X.red, band: mat.brass,
          dress: (B2) => {
            for (const z of [-0.2, 0.2]) {
              B2.box(mat.brass, null, -0.6, 0.0, z - 0.015, 0.45, 0.03, z + 0.015);
              B2.add(mat.brass, new THREE.TorusGeometry(0.15, 0.015, 6, 16, Math.PI).rotateZ(-Math.PI / 2), M(0.45, 0.15, z), { cast: false });
            }
            B2.rbox(X.red, null, -0.55, 0.03, -0.27, -0.42, 0.85, 0.27, 0.05); // seat back
            B2.rbox(mat.tartan, null, -0.42, 0.5, -0.24, -0.38, 0.75, 0.24, 0.02);
          },
          lidDress: (B2) => B2.rbox(mat.tartan, null, -0.35, 0.09, 0.05, 0.35, 0.14, 0.45, 0.03),
        }),
      },
      parentOf: { 'square-stall': G.base, 'square-snowman': G.base, 'square-postbox': G.base, 'square-hut': G.base, 'square-sleigh': G.base },
      lights: [lampLight, fillLight],
      update(e, dark, t, dt) {
        lampLight.intensity = lerp(1.5, 4.5, dark);
        X.lampGlass.emissiveIntensity = lerp(0.6, 2, dark);
        lampGlow.material.opacity = 0.3 + 0.6 * dark;
        snow(t, dt);
      },
    };
  },
};

export const MORE_LOCATIONS = [CABIN, WORKSHOP, KITCHEN, LIGHTHOUSE, VILLAGE];
