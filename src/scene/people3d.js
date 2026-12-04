// Group-photo standees: up to 4 flat cardboard cut-outs with the players' faces, flanking the tree.
// Each standee is ONE camera-facing plane with a canvas texture (body drawn per pose, face clipped into the head),
// so a pose change is just a redraw. They follow the camera's side of the tree so every orbit angle is a group shot.
import * as THREE from 'three';

const U = 1.25 / 180;              // figure units -> metres (feet at y=172, head top ~y=12 => ~1.1 m: the tree stays the star)
const BOX = [-15, -20, 130, 200];  // drawn area in figure units: x, y, w, h (room for raised arms, kicks, jumps)
const PX = 2;                      // canvas px per unit
const SWEATERS = ['#8e2229', '#2f6b3a', '#2f4f8e', '#c9a271'];
const SKIN = ['#f2c7a5', '#c98d62', '#8a5a3c', '#f6d8bf']; // hands only; the face is the photo
const CREAM = '#fff4e3';
const KRAFT = '#b48a59';

// Pose = per-person arms [upper, fore] in degrees (0 = down, + = outward), legs, lift (units up), tilt (deg).
// fn(side, k, alone): side -1 left of tree / +1 right; k 0 = viewer-left of its pair, 1 = viewer-right.
const toTree = (s) => (s < 0 ? { l: [40, 20], r: [105, 120], tilt: 4 } : { l: [105, 120], r: [40, 20], tilt: -4 });
export const GROUP_POSES = [
  { id: 'tada', name: 'Ta-da!', fn: (s) => toTree(s) },
  { id: 'cheer', name: 'Big cheer', fn: (s, k, alone, i) => ({ l: [155, 170], r: [155, 170], lift: i % 2 ? 6 : 0 }) },
  { id: 'arm', name: 'Arm in arm', fn: (s, k, alone) => (alone ? toTree(s) : k === 0 ? { l: [20, 15], r: [85, 95], tilt: 6 } : { l: [85, 95], r: [20, 15], tilt: -6 }) },
  { id: 'kick', name: 'Kick line', fn: (s) => ({ l: [80, 95], r: [80, 95], [s < 0 ? 'rl' : 'll']: [75, 90] }) },
  { id: 'jump', name: 'Jump shot', fn: (s, k, alone, i) => ({ l: [140 - i * 10, 165], r: [150, 140 + i * 8], ll: [30, 5], rl: [10, 40], lift: [16, 26, 12, 22][i] }) },
];

// slot i: 0 inner-left, 1 inner-right, 2 outer-left, 3 outer-right
const slotOf = (i) => ({ side: i % 2 ? 1 : -1, outer: i >= 2 });
const ROW = [2, 0, 1, 3], ROW_GAP = 0.36; // compact row, viewer-left to right; spacing in metres
/** Half-width of the group in metres, for camera framing. */
export const groupHalfWidth = (n, compact, maxRadius) =>
  compact ? (ROW_GAP * (n - 1)) / 2 + 0.4 : maxRadius + 0.36 + (n > 2 ? 0.62 : 0) + 0.3;

/** Pose for person i of n (exported for the self-check). */
export function poseFor(poseIdx, i, n) {
  const { side, outer } = slotOf(i);
  const alone = !(n > (i % 2 ? 3 : 2)) && !outer; // nobody in the outer slot on my side
  const k = (side < 0) === outer ? 0 : 1;
  return GROUP_POSES[poseIdx].fn(side, k, alone, i);
}

const rad = (d) => (d * Math.PI) / 180;
function limbPts(x, y, [a, b], s, len) {
  const x1 = x + Math.sin(rad(a)) * len * s, y1 = y + Math.cos(rad(a)) * len;
  return [x, y, x1, y1, x1 + Math.sin(rad(b)) * len * s, y1 + Math.cos(rad(b)) * len];
}

// outline = a colour: draw only the fattened silhouette in it (the die-cut rim, or the card's plain back)
function drawFigure(ctx, p, i, face, outline) {
  const L = p.ll || [6, 6], R = p.rl || [6, 6], pad = outline ? 7 : 0, col = (c) => outline || c;
  const limb = (x, y, ang, s, len, w, c, end) => {
    const [x0, y0, x1, y1, x2, y2] = limbPts(x, y, ang, s, len);
    ctx.strokeStyle = col(c); ctx.lineWidth = w + pad; ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.fillStyle = col(end); ctx.beginPath(); ctx.arc(x2, y2, w * 0.55 + pad / 2, 0, Math.PI * 2); ctx.fill();
  };
  ctx.save();
  ctx.translate(0, -(p.lift || 0));
  ctx.translate(50, 120); ctx.rotate(rad(p.tilt || 0)); ctx.translate(-50, -120);
  limb(43, 118, L, -1, 21, 10, '#3a2a22', '#1a1210');
  limb(57, 118, R, 1, 21, 10, '#3a2a22', '#1a1210');
  limb(36, 68, p.l, -1, 20, 10, SWEATERS[i], SKIN[i]);
  limb(64, 68, p.r, 1, 20, 10, SWEATERS[i], SKIN[i]);
  ctx.fillStyle = col(SWEATERS[i]);
  ctx.beginPath(); ctx.roundRect(32 - pad / 2, 60 - pad / 2, 36 + pad, 62 + pad, 12); ctx.fill();
  ctx.translate(50, 36); ctx.rotate(rad((p.tilt || 0) * 0.5));
  ctx.fillStyle = col(CREAM); ctx.beginPath(); ctx.arc(0, 0, 24 + pad / 2, 0, Math.PI * 2); ctx.fill();
  if (!outline) {
    ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 3;
    ctx.save(); ctx.rotate(-rad((p.tilt || 0) * 0.5)); ctx.translate(-50, -36); // sweater stitch line (body space)
    ctx.beginPath(); ctx.moveTo(34, 92); ctx.lineTo(66, 92); ctx.stroke(); ctx.restore(); ctx.setLineDash([]);
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.clip();
    const s = Math.min(face.width, face.height); // the UI hands over a square face crop; centre-crop anything else
    ctx.drawImage(face, (face.width - s) / 2, (face.height - s) / 2, s, s, -21, -21, 42, 42);
    ctx.restore();
  }
  ctx.restore();
}

function paint(canvas, p, i, face, back) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(PX, 0, 0, PX, -BOX[0] * PX, -BOX[1] * PX);
  if (back) { drawFigure(ctx, p, i, face, KRAFT); return; } // plain cardboard silhouette
  drawFigure(ctx, p, i, face, CREAM);  // die-cut cream rim
  drawFigure(ctx, p, i, face, null);
}

function cardTexture(p, i, face, back) {
  const canvas = document.createElement('canvas');
  canvas.width = BOX[2] * PX; canvas.height = BOX[3] * PX;
  paint(canvas, p, i, face, back);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildPeople() {
  const group = new THREE.Group();
  const baseGeo = new THREE.BoxGeometry(0.34, 0.025, 0.16);
  const baseMat = new THREE.MeshStandardMaterial({ color: KRAFT, roughness: 0.9 });
  const planeGeo = new THREE.PlaneGeometry(BOX[2] * U, BOX[3] * U).translate((BOX[0] + BOX[2] / 2 - 50) * U, (172 - BOX[1] - BOX[3] / 2) * U, 0);
  const people = [];
  let faces = [], poseIdx = 0, lastA = null, lastCompact = null, lastR = null;

  function rebuild() {
    for (const m of people) { group.remove(m.root); for (const x of m.disposables) x.dispose(); }
    people.length = 0;
    faces.forEach((face, i) => {
      const p = poseFor(poseIdx, i, faces.length);
      const tex = cardTexture(p, i, face, false), backTex = cardTexture(p, i, face, true);
      const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.FrontSide, roughness: 0.85 });
      // same plane seen from behind: UVs mirror, which is exactly how a silhouette looks from the back
      const backMat = new THREE.MeshStandardMaterial({ map: backTex, alphaTest: 0.5, side: THREE.BackSide, roughness: 0.95 });
      const card = new THREE.Mesh(planeGeo, mat), back = new THREE.Mesh(planeGeo, backMat);
      card.position.y = back.position.y = 0.025;
      mat.shadowSide = THREE.DoubleSide; // FrontSide alone would draw only back faces into the shadow map
      card.castShadow = true; // the back's silhouette is the same, one shadow caster is enough
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.y = 0.0125; base.receiveShadow = true;
      const root = new THREE.Group();
      root.add(card, back, base);
      group.add(root);
      people.push({ root, tex, backTex, disposables: [tex, mat, backTex, backMat] });
    });
    lastA = null;
  }

  return {
    group,
    /** faces: up to 4 loaded images (HTMLImageElement / canvas); poseIdx into GROUP_POSES. */
    set(newFaces, newPose) {
      const next = newFaces.slice(0, 4);
      const same = next.length === faces.length && next.every((f, i) => f === faces[i]);
      faces = next; poseIdx = newPose;
      if (!same) { rebuild(); return; }
      people.forEach((m, i) => { // same faces, new pose: just repaint the cards
        const p = poseFor(poseIdx, i, faces.length);
        paint(m.tex.image, p, i, faces[i], false); m.tex.needsUpdate = true;
        paint(m.backTex.image, p, i, faces[i], true); m.backTex.needsUpdate = true;
      });
    },
    get count() { return people.length; },
    /** True on portrait screens: one row in front of the tree, since a side-by-side line won't fit in the room. */
    compact: (camera) => camera.aspect < 0.9,
    /** Place them beside the tree on the camera's side; returns true if they moved (shadows need a refresh). */
    update(camera, geom) {
      if (!people.length) return false;
      const a = Math.atan2(camera.position.x, camera.position.z), compact = this.compact(camera);
      if (lastA !== null && Math.abs(a - lastA) < 1e-4 && compact === lastCompact && geom.maxRadius === lastR) return false;
      lastA = a; lastCompact = compact; lastR = geom.maxRadius; // tree width sets the spacing
      const rx = Math.cos(a), rz = -Math.sin(a), fx = Math.sin(a), fz = Math.cos(a);
      // shortcut: fixed spacing, can clip into furniture on very wide trees; clamp to the room if that shows up
      const inner = geom.maxRadius + 0.36, gap = 0.62; // gap = linked-arms reach at this scale
      const fwd = compact ? geom.maxRadius + 0.35 : 0.5;
      people.forEach((m, i) => {
        const { side, outer } = slotOf(i);
        // compact: shoulder to shoulder, centred on however many there are (cards overlap, like a group squeezing in)
        const off = compact ? (ROW.filter((j) => j < people.length).indexOf(i) - (people.length - 1) / 2) * ROW_GAP
          : side * (inner + (outer ? gap : 0));
        const f = compact && ROW.indexOf(i) % 2 ? fwd - 0.1 : fwd; // stagger overlapping cards: no z-fighting
        m.root.position.set(rx * off + fx * f, 0, rz * off + fz * f);
        m.root.rotation.y = a;
      });
      return true;
    },
  };
}
