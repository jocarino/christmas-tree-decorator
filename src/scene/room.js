// Cosy living room backdrop. Scene is 1600x1000, but walls/floor extend to x -800..2400, y -600..1600
// because the camera can zoom out. The tree stands at x=800 on the rug; x 520..1080 is kept calm.

export const ROOM_SPOTS = [
  { id: 'attic', label: 'up in the attic', category: 'lights', x: 1100, y: 66, w: 220, h: 76,
    hint: 'Grandpa always said the lights live up where the ladder goes… look up!' },
  { id: 'dresser', label: 'the dresser', category: 'baubles', x: 1092, y: 470, w: 146, h: 330,
    hint: 'Grandma keeps the shiny baubles tucked away with her best china.' },
  { id: 'sofa', label: 'behind the sofa', category: 'ornaments', x: 200, y: 812, w: 330, h: 128,
    hint: 'Something rustled behind the comfy old sofa… go and have a look!' },
  { id: 'stairs', label: 'under the stairs', category: 'toppers', x: 332, y: 498, w: 146, h: 302,
    hint: 'The star always sleeps in the little cupboard under the stairs.' },
  { id: 'fireplace', label: 'by the fireplace', category: 'extras', x: 1250, y: 640, w: 232, h: 170,
    hint: 'Warm your toes — then peek beside the crackling fire.' },
];

const X0 = -800, X1 = 2400, Y0 = -600, Y1 = 1600;
const CEIL = 140, RAIL = 592, FLOOR = 800;
const TAU = Math.PI * 2;

// ---------- small helpers ----------
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function lin(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(Array.isArray(s) ? s[0] : i / (stops.length - 1), Array.isArray(s) ? s[1] : s));
  return g;
}
function rad(c, x, y, r0, r1, stops) {
  const g = c.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach((s, i) => g.addColorStop(Array.isArray(s) ? s[0] : i / (stops.length - 1), Array.isArray(s) ? s[1] : s));
  return g;
}
const fillRect = (c, style, x, y, w, h) => { c.fillStyle = style; c.fillRect(x, y, w, h); };
const rnd = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------- cached patterns ----------
let wallPat = null;
function wallpaper(c) {
  if (wallPat) return wallPat;
  const t = document.createElement('canvas'); t.width = 64; t.height = 84;
  const x = t.getContext('2d');
  x.fillStyle = '#8e3b2e'; x.fillRect(0, 0, 64, 84);
  x.fillStyle = 'rgba(120,40,30,0.55)'; x.fillRect(0, 0, 22, 84);
  x.fillStyle = 'rgba(255,214,160,0.10)'; x.fillRect(21, 0, 2, 84); x.fillRect(62, 0, 2, 84);
  // tiny cream sprig motif
  x.fillStyle = 'rgba(255,224,170,0.22)';
  for (const [cx, cy] of [[43, 20], [11, 62]]) {
    x.beginPath(); x.ellipse(cx, cy, 3, 7, 0, 0, TAU); x.fill();
    x.beginPath(); x.ellipse(cx - 5, cy + 5, 2.4, 5, -0.9, 0, TAU); x.fill();
    x.beginPath(); x.ellipse(cx + 5, cy + 5, 2.4, 5, 0.9, 0, TAU); x.fill();
    x.beginPath(); x.arc(cx, cy - 9, 1.8, 0, TAU); x.fill();
  }
  wallPat = c.createPattern(t, 'repeat');
  return wallPat;
}

// ---------- room parts ----------
function ceiling(c) {
  fillRect(c, lin(c, 0, Y0, 0, CEIL, ['#c9b08a', '#e8d4b0']), X0, Y0, X1 - X0, CEIL - Y0);
  // beams in perspective
  c.strokeStyle = 'rgba(110,70,40,0.35)'; c.lineWidth = 3;
  for (let k = -12; k <= 12; k++) { c.beginPath(); c.moveTo(800 + k * 160, CEIL); c.lineTo(800 + k * 260, Y0); c.stroke(); }
  // crown moulding
  fillRect(c, lin(c, 0, CEIL - 8, 0, CEIL + 14, ['#f4e6c8', '#cdb28a', '#8a6646']), X0, CEIL - 8, X1 - X0, 22);
}

function walls(c) {
  c.fillStyle = wallpaper(c); c.fillRect(X0, CEIL + 14, X1 - X0, RAIL - CEIL - 14);
  // soft vignette on the wallpaper, warmer near the fire
  fillRect(c, lin(c, 0, CEIL, 0, RAIL, ['rgba(40,10,5,0.35)', 'rgba(40,10,5,0)', 'rgba(40,10,5,0.15)']), X0, CEIL, X1 - X0, RAIL - CEIL);
  // wainscoting
  fillRect(c, lin(c, 0, RAIL, 0, FLOOR, ['#6b4128', '#5a3420']), X0, RAIL, X1 - X0, FLOOR - RAIL);
  for (let x = X0 + 20; x < X1; x += 120) {
    c.fillStyle = 'rgba(0,0,0,0.18)'; rr(c, x, RAIL + 34, 96, FLOOR - RAIL - 68, 4); c.fill();
    c.fillStyle = lin(c, 0, RAIL + 36, 0, FLOOR - 36, ['#7a4c30', '#62391f']); rr(c, x + 3, RAIL + 37, 90, FLOOR - RAIL - 74, 3); c.fill();
    c.fillStyle = 'rgba(255,220,170,0.12)'; c.fillRect(x + 3, RAIL + 37, 90, 2);
  }
  fillRect(c, lin(c, 0, RAIL - 6, 0, RAIL + 14, ['#a87a52', '#7a5032', '#4a2c18']), X0, RAIL - 6, X1 - X0, 20);
  fillRect(c, lin(c, 0, FLOOR - 26, 0, FLOOR, ['#7d5234', '#4a2c18']), X0, FLOOR - 26, X1 - X0, 26);
}

function floor(c) {
  fillRect(c, lin(c, 0, FLOOR, 0, 1100, ['#8a5a36', '#9c6a42', '#6e4428']), X0, FLOOR, X1 - X0, Y1 - FLOOR);
  // boards converge toward a vanishing point behind the tree
  c.save();
  c.beginPath(); c.rect(X0, FLOOR, X1 - X0, Y1 - FLOOR); c.clip();
  for (let k = -40; k <= 40; k++) {
    const xb = 800 + k * 70;
    c.strokeStyle = 'rgba(50,25,10,0.35)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(xb, FLOOR); c.lineTo(800 + (xb - 800) * 3.2, Y1); c.stroke();
    c.strokeStyle = 'rgba(255,215,160,0.08)'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(xb + 2, FLOOR); c.lineTo(800 + (xb + 2 - 800) * 3.2 + 4, Y1); c.stroke();
    // staggered board ends
    for (let r = 0; r < 4; r++) {
      const f = ((rnd(k * 7 + r) * 0.8 + r) / 4), y = FLOOR + f * f * (Y1 - FLOOR);
      const x = 800 + (xb - 800) * (1 + 2.2 * (y - FLOOR) / (Y1 - FLOOR)), w = 70 * (1 + 2.2 * (y - FLOOR) / (Y1 - FLOOR));
      c.strokeStyle = 'rgba(50,25,10,0.3)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke();
    }
  }
  c.restore();
  // warm sheen
  fillRect(c, rad(c, 800, 900, 50, 900, ['rgba(255,200,120,0.12)', 'rgba(255,200,120,0)']), X0, FLOOR, X1 - X0, 800);
}

function rug(c) {
  const cx = 800, cy = 878;
  c.fillStyle = 'rgba(40,15,5,0.35)'; c.beginPath(); c.ellipse(cx, cy + 8, 450, 82, 0, 0, TAU); c.fill();
  // fringe
  c.strokeStyle = '#e9d6ae'; c.lineWidth = 2;
  for (let a = 0; a < TAU; a += 0.035) {
    const x = cx + Math.cos(a) * 440, y = cy + Math.sin(a) * 78;
    c.beginPath(); c.moveTo(x, y); c.lineTo(cx + Math.cos(a) * 452, cy + Math.sin(a) * 86); c.stroke();
  }
  c.fillStyle = lin(c, 0, cy - 78, 0, cy + 78, ['#8a2420', '#a8322a']); c.beginPath(); c.ellipse(cx, cy, 440, 78, 0, 0, TAU); c.fill();
  c.strokeStyle = '#e2b860'; c.lineWidth = 5; c.beginPath(); c.ellipse(cx, cy, 412, 68, 0, 0, TAU); c.stroke();
  c.fillStyle = '#2e5a3a'; c.beginPath(); c.ellipse(cx, cy, 395, 62, 0, 0, TAU); c.fill();
  c.fillStyle = '#9c2c26'; c.beginPath(); c.ellipse(cx, cy, 360, 52, 0, 0, TAU); c.fill();
  c.fillStyle = '#e2b860';
  for (let a = 0; a < TAU; a += TAU / 28) {
    const x = cx + Math.cos(a) * 378, y = cy + Math.sin(a) * 57;
    c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x + 6, y); c.lineTo(x, y + 4); c.lineTo(x - 6, y); c.fill();
  }
  c.strokeStyle = 'rgba(226,184,96,0.6)'; c.lineWidth = 2; c.beginPath(); c.ellipse(cx, cy, 300, 40, 0, 0, TAU); c.stroke();
}

function windowView(c, t) {
  const x = 640, y = 188, w = 320, h = 330;
  // outside: night sky, moon, snowy hills, pines
  c.save();
  rr(c, x, y, w, h, 6); c.clip();
  fillRect(c, lin(c, 0, y, 0, y + h, ['#0d1838', '#23366a', '#4a5f96']), x, y, w, h);
  c.fillStyle = '#fff';
  for (let i = 0; i < 40; i++) { c.globalAlpha = 0.3 + 0.5 * rnd(i + 3) * (0.6 + 0.4 * Math.sin(t * 2 + i)); c.fillRect(x + rnd(i) * w, y + rnd(i + 50) * h * 0.55, 1.6, 1.6); }
  c.globalAlpha = 1;
  c.fillStyle = rad(c, x + 236, y + 70, 10, 70, ['rgba(255,250,220,0.5)', 'rgba(255,250,220,0)']); c.fillRect(x, y, w, h);
  c.fillStyle = '#fbf5dc'; c.beginPath(); c.arc(x + 236, y + 70, 24, 0, TAU); c.fill();
  c.fillStyle = 'rgba(200,190,160,0.4)'; c.beginPath(); c.arc(x + 228, y + 64, 5, 0, TAU); c.arc(x + 244, y + 78, 4, 0, TAU); c.fill();
  c.fillStyle = '#b8c6e4'; c.beginPath(); c.moveTo(x, y + 250);
  c.quadraticCurveTo(x + 90, y + 205, x + 190, y + 245); c.quadraticCurveTo(x + 260, y + 220, x + w, y + 235); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.fill();
  for (let i = 0; i < 9; i++) {
    const px = x + 15 + i * 37 + rnd(i) * 15, ph = 40 + rnd(i + 9) * 50, py = y + 262 - rnd(i + 4) * 20;
    c.fillStyle = '#1c2d4a';
    c.beginPath(); c.moveTo(px, py - ph); c.lineTo(px + ph * 0.32, py); c.lineTo(px - ph * 0.32, py); c.fill();
    c.fillStyle = '#e8eefa';
    c.beginPath(); c.moveTo(px, py - ph); c.lineTo(px + ph * 0.12, py - ph * 0.62); c.lineTo(px - ph * 0.12, py - ph * 0.62); c.fill();
  }
  c.fillStyle = '#e4ebf8'; c.beginPath(); c.moveTo(x, y + 285); c.quadraticCurveTo(x + 160, y + 262, x + w, y + 282); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.fill();
  // falling snow
  c.fillStyle = '#fff';
  for (let i = 0; i < 70; i++) {
    const sp = 18 + rnd(i) * 30, r = 0.8 + rnd(i + 7) * 1.8;
    const fy = y + ((rnd(i + 13) * h + t * sp) % h), fx = x + ((rnd(i + 21) * w + Math.sin(t * 0.8 + i) * 8 + t * 6) % w);
    c.globalAlpha = 0.55 + 0.45 * rnd(i + 2); c.beginPath(); c.arc(fx, fy, r, 0, TAU); c.fill();
  }
  c.globalAlpha = 1;
  // glass sheen
  c.fillStyle = 'rgba(255,255,255,0.06)'; c.beginPath(); c.moveTo(x, y + 40); c.lineTo(x + 120, y); c.lineTo(x + 170, y); c.lineTo(x, y + 110); c.fill();
  c.restore();
  // frame + mullions
  c.strokeStyle = '#efe2c4'; c.lineWidth = 16; rr(c, x, y, w, h, 6); c.stroke();
  c.strokeStyle = 'rgba(80,50,30,0.5)'; c.lineWidth = 2; rr(c, x - 8, y - 8, w + 16, h + 16, 8); c.stroke();
  c.fillStyle = '#e6d6b4'; c.fillRect(x + w / 2 - 5, y, 10, h); c.fillRect(x, y + h * 0.45 - 4, w, 8);
  // snow on the sill outside pane bottoms
  c.fillStyle = '#f4f7ff';
  for (const px of [x + 8, x + w / 2 + 5]) { c.beginPath(); c.ellipse(px + 74, y + h - 8, 74, 7, 0, Math.PI, TAU); c.fill(); }
  // sill
  fillRect(c, lin(c, 0, y + h + 6, 0, y + h + 24, ['#f6ead0', '#b89a72']), x - 26, y + h + 6, w + 52, 18);
  // curtain rod + curtains
  fillRect(c, lin(c, 0, y - 46, 0, y - 36, ['#e8c06a', '#8f6a2a']), x - 90, y - 46, w + 180, 10);
  for (const s of [-1, 1]) { c.fillStyle = '#d4a845'; c.beginPath(); c.arc(s < 0 ? x - 94 : x + w + 94, y - 41, 9, 0, TAU); c.fill(); }
  for (const s of [-1, 1]) {
    const ex = s < 0 ? x - 80 : x + w + 80, inner = s < 0 ? x + 20 : x + w - 20;
    c.fillStyle = lin(c, ex, 0, inner, 0, ['#5c1418', '#9a2a2a', '#6e1a1c', '#a8352f', '#7a1e20']);
    c.beginPath(); c.moveTo(ex, y - 40); c.lineTo(inner, y - 40);
    c.quadraticCurveTo(inner - s * 30, y + 160, ex + s * 22, y + 230);
    c.quadraticCurveTo(ex + s * 6, y + 420, ex + s * 28, y + 560); c.lineTo(ex - s * 12, y + 560); c.closePath(); c.fill();
    // tie-back
    c.fillStyle = '#e2b860'; rr(c, Math.min(ex, ex + s * 26) - 4, y + 222, 34, 9, 4); c.fill();
  }
}

function stairs(c, env) {
  const bx = -60, by = FLOOR, tx = 440, ty = 250, n = 13;
  const run = (tx - bx) / n, rise = (by - ty) / n;
  const under = (x) => by - ((x - bx) / (tx - bx)) * (by - ty) + 62;
  // panelled wall under the stairs
  c.fillStyle = lin(c, 0, ty, 0, FLOOR, ['#7a4e30', '#5e3a22']);
  c.beginPath(); c.moveTo(bx, FLOOR); c.lineTo(bx, under(bx)); c.lineTo(tx, under(tx)); c.lineTo(515, under(tx)); c.lineTo(515, FLOOR); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(30,15,5,0.35)'; c.lineWidth = 2;
  for (let x = bx + 70; x < 515; x += 70) { c.beginPath(); c.moveTo(x, Math.min(FLOOR, under(Math.min(x, tx)) + 8)); c.lineTo(x, FLOOR - 4); c.stroke(); }
  // under-stairs cupboard door
  const open = env.spots?.stairs === 'found';
  const d = { x: 345, y: 512, w: 122, h: 288 };
  c.fillStyle = '#3a2416'; rr(c, d.x - 8, d.y - 8, d.w + 16, d.h + 8, 6); c.fill();
  if (open) {
    fillRect(c, lin(c, d.x, 0, d.x + d.w, 0, ['#0e0805', '#24160c']), d.x, d.y, d.w, d.h);
    c.fillStyle = 'rgba(255,220,150,0.08)'; c.fillRect(d.x + 10, d.y + 120, d.w - 20, 6); // empty shelf
    c.fillStyle = lin(c, d.x, 0, d.x - 46, 0, ['#8a5a36', '#a06c42']);
    c.beginPath(); c.moveTo(d.x, d.y); c.lineTo(d.x - 46, d.y - 16); c.lineTo(d.x - 46, d.y + d.h + 12); c.lineTo(d.x, d.y + d.h); c.fill();
    c.fillStyle = '#e2b860'; c.beginPath(); c.arc(d.x - 38, d.y + 150, 4, 0, TAU); c.fill();
  } else {
    c.fillStyle = lin(c, d.x, 0, d.x + d.w, 0, ['#9a6640', '#86552f']); c.fillRect(d.x, d.y, d.w, d.h);
    c.strokeStyle = 'rgba(40,20,8,0.4)'; c.lineWidth = 3;
    rr(c, d.x + 14, d.y + 16, d.w - 28, 110, 4); c.stroke(); rr(c, d.x + 14, d.y + 146, d.w - 28, 124, 4); c.stroke();
    c.fillStyle = '#e2b860'; c.beginPath(); c.arc(d.x + d.w - 16, d.y + 150, 5, 0, TAU); c.fill();
    c.fillStyle = '#fff3d0'; c.font = '600 13px Fredoka, sans-serif'; c.textAlign = 'center';
  }
  // stringer
  c.fillStyle = lin(c, bx, by, tx, ty, ['#5a361f', '#7a4c2c']);
  c.beginPath(); c.moveTo(bx, by - 8); c.lineTo(tx, ty - 8); c.lineTo(tx, under(tx)); c.lineTo(bx, under(bx)); c.closePath(); c.fill();
  // steps (sawtooth profile)
  for (let i = 0; i < n; i++) {
    const x = bx + i * run, y = by - (i + 1) * rise;
    c.fillStyle = '#4a2c18'; c.fillRect(x, y, run + 1, rise + 1);
    c.fillStyle = lin(c, 0, y - 4, 0, y + 6, ['#c58a58', '#8a5634']); rr(c, x - 4, y - 4, run + 8, 10, 3); c.fill();
    c.fillStyle = '#a03030'; c.fillRect(x + 4, y + 6, run - 8, rise - 6); // stair runner
    c.fillStyle = 'rgba(255,210,140,0.15)'; c.fillRect(x + 4, y + 6, run - 8, 3);
  }
  // landing
  fillRect(c, lin(c, 0, ty - 6, 0, ty + 30, ['#c58a58', '#6a4024']), tx - 4, ty - 6, 520 - tx, 30);
  // banister: rail parallel to the nosing line
  const railY = (x) => by - ((x - bx) / (tx - bx)) * (by - ty) - 92;
  c.strokeStyle = '#efe2c4'; c.lineWidth = 5;
  for (let i = 0; i <= n; i++) { const x = bx + i * run + run * 0.5, y = by - (i + 1) * rise; c.beginPath(); c.moveTo(x, y - 2); c.lineTo(x, railY(x)); c.stroke(); }
  for (let x = tx + 14; x < 512; x += 22) { c.beginPath(); c.moveTo(x, ty - 6); c.lineTo(x, ty - 92); c.stroke(); }
  c.strokeStyle = '#5a321c'; c.lineWidth = 11; c.lineCap = 'round';
  c.beginPath(); c.moveTo(bx - 20, railY(bx - 20)); c.lineTo(tx, railY(tx)); c.lineTo(512, railY(tx)); c.stroke();
  c.strokeStyle = 'rgba(255,210,150,0.35)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(bx - 20, railY(bx - 20) - 3); c.lineTo(tx, railY(tx) - 3); c.lineTo(512, railY(tx) - 3); c.stroke();
  c.lineCap = 'butt';
  // newel post at the landing end
  fillRect(c, lin(c, 504, 0, 522, 0, ['#7a4a2a', '#4a2a16']), 504, ty - 110, 18, 110 + 30);
  c.fillStyle = '#7a4a2a'; c.beginPath(); c.arc(513, ty - 114, 11, 0, TAU); c.fill();
  // garland along the rail
  c.strokeStyle = '#2c5a34'; c.lineWidth = 9;
  c.beginPath();
  for (let x = 0; x <= tx; x += 10) { const s = Math.sin((x / 95) * Math.PI); c.lineTo(x, railY(x) + 6 + Math.abs(s) * 20); }
  c.stroke();
  for (let x = 95; x < tx; x += 95) { c.fillStyle = '#c8302c'; c.beginPath(); c.arc(x, railY(x) + 8, 6, 0, TAU); c.fill(); }
  wreath(c, 250, 300);
}

function wreath(c, x, y) {
  c.fillStyle = 'rgba(30,10,5,0.3)'; c.beginPath(); c.arc(x + 4, y + 6, 46, 0, TAU); c.arc(x + 4, y + 6, 22, 0, TAU, true); c.fill();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU, r = 34 + (i % 3) * 3;
    c.fillStyle = ['#1f4a2a', '#2e6a3a', '#3f8a4a'][i % 3];
    c.beginPath(); c.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, 13, 6, a + 0.9, 0, TAU); c.fill();
  }
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.3; c.fillStyle = '#d13a32'; c.beginPath(); c.arc(x + Math.cos(a) * 36, y + Math.sin(a) * 36, 4.5, 0, TAU); c.fill(); }
  c.fillStyle = '#c8302c';
  c.beginPath(); c.moveTo(x, y + 40); c.lineTo(x - 22, y + 28); c.lineTo(x - 22, y + 52); c.closePath(); c.moveTo(x, y + 40); c.lineTo(x + 22, y + 28); c.lineTo(x + 22, y + 52); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(x - 3, y + 42); c.lineTo(x - 12, y + 72); c.lineTo(x - 4, y + 68); c.moveTo(x + 3, y + 42); c.lineTo(x + 12, y + 72); c.lineTo(x + 4, y + 68); c.fill();
  c.beginPath(); c.arc(x, y + 40, 6, 0, TAU); c.fill();
}

function dresser(c, env, t) {
  const x = 1092, y = 470, w = 146, h = 330, open = env.spots?.dresser === 'found';
  c.fillStyle = 'rgba(30,12,5,0.35)'; c.fillRect(x + 6, y + 6, w, h);
  fillRect(c, lin(c, x, 0, x + w, 0, ['#5e3a22', '#7e5232', '#5a3620']), x, y + 20, w, h - 20);
  // top cornice
  fillRect(c, lin(c, 0, y, 0, y + 22, ['#a87650', '#5e3a22']), x - 8, y, w + 16, 22);
  // upper open shelves with plates
  fillRect(c, '#3e2414', x + 10, y + 30, w - 20, 120);
  for (const sy of [y + 88, y + 148]) fillRect(c, '#a87650', x + 8, sy, w - 16, 6);
  const plates = ['#f2ecdc', '#c8ddea', '#f2ecdc', '#e8c9a8'];
  plates.forEach((pc, i) => {
    const px = x + 30 + i * 29, py = y + 60;
    c.fillStyle = pc; c.beginPath(); c.arc(px, py, 14, 0, TAU); c.fill();
    c.strokeStyle = '#3c6fa8'; c.lineWidth = 2; c.beginPath(); c.arc(px, py, 10, 0, TAU); c.stroke();
  });
  for (let i = 0; i < 4; i++) { const px = x + 28 + i * 30; c.fillStyle = ['#c8302c', '#2f6b3a', '#e2b860', '#3c6fa8'][i]; rr(c, px - 9, y + 112, 18, 36, 6); c.fill(); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(px - 5, y + 118, 3, 22); }
  // drawer + doors
  for (let k = 0; k < 2; k++) { c.fillStyle = '#6e4428'; rr(c, x + 10 + k * 66, y + 162, 60, 34, 3); c.fill(); c.fillStyle = '#e2b860'; c.beginPath(); c.arc(x + 40 + k * 66, y + 179, 4, 0, TAU); c.fill(); }
  const dy = y + 206, dh = h - 222;
  if (open) {
    fillRect(c, '#170d07', x + 10, dy, w - 20, dh);
    fillRect(c, 'rgba(255,220,150,0.1)', x + 14, dy + dh * 0.5, w - 28, 5);
    // left door ajar
    c.fillStyle = lin(c, x + 10, 0, x - 34, 0, ['#7e5232', '#a06c44']);
    c.beginPath(); c.moveTo(x + 10, dy); c.lineTo(x - 34, dy - 10); c.lineTo(x - 34, dy + dh + 10); c.lineTo(x + 10, dy + dh); c.fill();
    c.fillStyle = '#7a4c2c'; rr(c, x + 76, dy, 60, dh, 3); c.fill();
  } else {
    for (let k = 0; k < 2; k++) {
      c.fillStyle = lin(c, 0, dy, 0, dy + dh, ['#86583a', '#6a4226']); rr(c, x + 10 + k * 66, dy, 60, dh, 3); c.fill();
      c.strokeStyle = 'rgba(30,15,5,0.4)'; c.lineWidth = 2; rr(c, x + 18 + k * 66, dy + 10, 44, dh - 20, 3); c.stroke();
      c.fillStyle = '#e2b860'; c.beginPath(); c.arc(x + (k ? 82 : 64), dy + dh / 2, 4, 0, TAU); c.fill();
    }
  }
  // table lamp on top
  const lx = x + w / 2;
  fillRect(c, lin(c, lx - 8, 0, lx + 8, 0, ['#8a6a2a', '#e8c06a', '#8a6a2a']), lx - 6, y - 50, 12, 50);
  c.fillStyle = '#c99a3a'; c.beginPath(); c.ellipse(lx, y - 2, 20, 5, 0, 0, TAU); c.fill();
  c.fillStyle = lin(c, lx - 40, 0, lx + 40, 0, ['#d9a860', '#ffe2a8', '#d29a50']);
  c.beginPath(); c.moveTo(lx - 24, y - 100); c.lineTo(lx + 24, y - 100); c.lineTo(lx + 42, y - 46); c.lineTo(lx - 42, y - 46); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,240,200,0.5)'; c.beginPath(); c.ellipse(lx, y - 46, 42, 5, 0, 0, TAU); c.fill();
}

function fireplace(c, env, t) {
  const x = 1250, w = 236, top = 470, fb = { x: 1302, y: 610, w: 132, h: 180 };
  // brick surround
  c.fillStyle = '#7a3a28'; c.fillRect(x, top, w, FLOOR - top);
  for (let r = 0, y = top + 24; y < FLOOR; y += 18, r++) {
    for (let bx = x + (r % 2) * 18 - 18; bx < x + w; bx += 36) {
      c.fillStyle = `rgb(${130 + rnd(r * 31 + bx) * 40 | 0},${58 + rnd(bx + r) * 20 | 0},${40 + rnd(r + bx * 3) * 14 | 0})`;
      c.fillRect(Math.max(x, bx + 1.5), y + 1.5, Math.min(33, x + w - bx - 1.5), 15);
    }
  }
  // firebox
  c.fillStyle = '#1a0c06'; c.beginPath(); c.moveTo(fb.x, fb.y + fb.h); c.lineTo(fb.x, fb.y + 40); c.quadraticCurveTo(fb.x + fb.w / 2, fb.y - 26, fb.x + fb.w, fb.y + 40); c.lineTo(fb.x + fb.w, fb.y + fb.h); c.fill();
  c.fillStyle = rad(c, fb.x + fb.w / 2, fb.y + fb.h, 10, 120, ['rgba(255,140,40,0.55)', 'rgba(255,90,20,0)']); c.fillRect(fb.x, fb.y - 20, fb.w, fb.h + 20);
  // logs
  c.fillStyle = '#4a2a16'; rr(c, fb.x + 16, fb.y + fb.h - 26, 100, 18, 9); c.fill();
  c.save(); c.translate(fb.x + 66, fb.y + fb.h - 30); c.rotate(-0.25); c.fillStyle = '#5c3820'; rr(c, -50, -8, 96, 16, 8); c.fill(); c.restore();
  c.fillStyle = '#e8a050'; c.beginPath(); c.ellipse(fb.x + 112, fb.y + fb.h - 17, 5, 8, 0, 0, TAU); c.fill();
  // flames
  c.save();
  c.globalCompositeOperation = 'lighter';
  const fx = fb.x + fb.w / 2, fy = fb.y + fb.h - 26;
  for (const [col, s] of [['rgba(255,80,20,0.75)', 1], ['rgba(255,150,40,0.8)', 0.75], ['rgba(255,230,140,0.85)', 0.45]]) {
    c.fillStyle = col;
    for (let i = -3; i <= 3; i++) {
      const hgt = (62 + 26 * Math.sin(t * 7 + i * 1.7) + 14 * Math.sin(t * 11.3 + i)) * s * (1 - Math.abs(i) * 0.12);
      const bx = fx + i * 13 * (0.6 + s * 0.4), sw = 15 * s + 6;
      const sway = Math.sin(t * 5 + i * 2) * 6;
      c.beginPath(); c.moveTo(bx - sw, fy);
      c.quadraticCurveTo(bx - sw, fy - hgt * 0.5, bx + sway, fy - hgt);
      c.quadraticCurveTo(bx + sw, fy - hgt * 0.5, bx + sw, fy); c.fill();
    }
  }
  c.restore();
  // grate
  c.strokeStyle = '#1e1e22'; c.lineWidth = 4;
  for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(fb.x + 14 + i * 17, fb.y + fb.h - 2); c.lineTo(fb.x + 14 + i * 17, fb.y + fb.h - 30); c.stroke(); }
  c.beginPath(); c.moveTo(fb.x + 8, fb.y + fb.h - 30); c.lineTo(fb.x + fb.w - 8, fb.y + fb.h - 30); c.stroke();
  // stone arch trim
  c.strokeStyle = '#d8c4a0'; c.lineWidth = 10;
  c.beginPath(); c.moveTo(fb.x - 5, fb.y + fb.h); c.lineTo(fb.x - 5, fb.y + 40); c.quadraticCurveTo(fb.x + fb.w / 2, fb.y - 34, fb.x + fb.w + 5, fb.y + 40); c.lineTo(fb.x + fb.w + 5, fb.y + fb.h); c.stroke();
  // hearth
  fillRect(c, lin(c, 0, FLOOR - 4, 0, FLOOR + 22, ['#e2d2b2', '#9a8a6a']), x - 16, FLOOR - 4, w + 32, 24);
  // mantel
  fillRect(c, lin(c, 0, top - 22, 0, top + 6, ['#f2e2c2', '#c8ac80', '#7a5a3a']), x - 18, top - 22, w + 36, 28);
  fillRect(c, 'rgba(40,20,8,0.3)', x, top + 6, w, 8);
  // mantel garland + stockings
  c.strokeStyle = '#2c5a34'; c.lineWidth = 10; c.beginPath();
  for (let gx = x - 14; gx <= x + w + 14; gx += 6) c.lineTo(gx, top + 4 + Math.abs(Math.sin(((gx - x) / 64) * Math.PI)) * 16);
  c.stroke();
  for (let gx = x + 20; gx < x + w; gx += 64) { c.fillStyle = '#d13a32'; c.beginPath(); c.arc(gx + 12, top + 18, 5, 0, TAU); c.fill(); }
  ['#c8302c', '#2f6b3a', '#c8302c'].forEach((sc, i) => {
    const sx = x + 44 + i * 74, sy = top + 14, sway = Math.sin(t * 1.3 + i) * 1.5;
    c.save(); c.translate(sx, sy); c.rotate(sway * 0.01);
    c.fillStyle = sc; c.beginPath(); c.moveTo(-12, 12); c.lineTo(12, 12); c.lineTo(12, 66); c.quadraticCurveTo(14, 84, -6, 86); c.lineTo(-22, 86); c.quadraticCurveTo(-34, 80, -26, 70); c.lineTo(-12, 64); c.closePath(); c.fill();
    c.fillStyle = '#f6f0e4'; rr(c, -15, 4, 30, 14, 5); c.fill();
    c.restore();
  });
  // candles + clock on mantel
  for (const [cx, hgt] of [[x + 10, 36], [x + 26, 26], [x + w - 12, 34]]) {
    fillRect(c, lin(c, cx - 5, 0, cx + 5, 0, ['#e8dcc0', '#fff8e8', '#d8c8a0']), cx - 5, top - 22 - hgt, 10, hgt);
    const fl = 1 + Math.sin(t * 9 + cx) * 0.15;
    c.fillStyle = '#ffcf6a'; c.beginPath(); c.ellipse(cx, top - 28 - hgt, 3, 6 * fl, 0, 0, TAU); c.fill();
  }
  c.fillStyle = '#6a4024'; rr(c, x + w / 2 - 26, top - 76, 52, 54, 22); c.fill();
  c.fillStyle = '#f6ecd4'; c.beginPath(); c.arc(x + w / 2, top - 52, 17, 0, TAU); c.fill();
  c.strokeStyle = '#3a2416'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + w / 2, top - 52); c.lineTo(x + w / 2, top - 64); c.moveTo(x + w / 2, top - 52); c.lineTo(x + w / 2 + 9, top - 50); c.stroke();
  // log basket on the hearth (the hiding place)
  const found = env.spots?.fireplace === 'found';
  if (!found) peekBox(c, 1456, 778, 0.72, -0.08);
  else emptyBox(c, 1456, 782, 0.7);
}

function framedPicture(c) {
  const x = 1298, y = 226, w = 140, h = 112;
  c.fillStyle = 'rgba(30,10,5,0.35)'; c.fillRect(x + 6, y + 8, w, h);
  c.fillStyle = lin(c, x, y, x + w, y + h, ['#e8c06a', '#8f6a2a', '#e8c06a']); c.fillRect(x - 12, y - 12, w + 24, h + 24);
  c.fillStyle = '#f4ead4'; c.fillRect(x - 3, y - 3, w + 6, h + 6);
  // little winter landscape
  fillRect(c, lin(c, 0, y, 0, y + h, ['#9cc0dc', '#e8f0f6']), x, y, w, h);
  c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(x, y + 80); c.quadraticCurveTo(x + 60, y + 58, x + w, y + 76); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.fill();
  c.fillStyle = '#8a3a2a'; c.fillRect(x + 82, y + 50, 34, 26); c.fillStyle = '#5a2a1a'; c.beginPath(); c.moveTo(x + 76, y + 52); c.lineTo(x + 99, y + 32); c.lineTo(x + 122, y + 52); c.fill();
  c.fillStyle = '#ffd77a'; c.fillRect(x + 92, y + 58, 9, 9);
  for (const [px, ph] of [[x + 22, 40], [x + 44, 30], [x + 60, 46]]) { c.fillStyle = '#2e5a3a'; c.beginPath(); c.moveTo(px, y + 88 - ph); c.lineTo(px + 11, y + 88); c.lineTo(px - 11, y + 88); c.fill(); }
}

function atticHatch(c, env) {
  const open = env.spots?.attic === 'found';
  // perspective trapezoid on the ceiling
  const q = [[1132, 78], [1288, 78], [1306, 124], [1114, 124]];
  const path = (pts) => { c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); };
  path([[1122, 72], [1298, 72], [1318, 130], [1102, 130]]); c.fillStyle = '#9a7650'; c.fill();
  if (open) {
    path(q); c.fillStyle = '#120a06'; c.fill();
    // hatch hanging down + ladder
    c.fillStyle = lin(c, 0, 124, 0, 206, ['#c8a880', '#9a7650']);
    c.beginPath(); c.moveTo(1114, 124); c.lineTo(1306, 124); c.lineTo(1296, 206); c.lineTo(1124, 206); c.fill();
    c.strokeStyle = '#7a5a3a'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(1180, 124); c.lineTo(1170, 300); c.moveTo(1240, 124); c.lineTo(1250, 300); c.stroke();
    c.lineWidth = 4; for (let y = 210; y < 300; y += 28) { c.beginPath(); c.moveTo(1172, y); c.lineTo(1248, y); c.stroke(); }
  } else {
    path(q); c.fillStyle = lin(c, 0, 78, 0, 124, ['#e6d0aa', '#d2b88e']); c.fill();
    c.strokeStyle = 'rgba(90,60,30,0.45)'; c.lineWidth = 2; path([[1146, 86], [1274, 86], [1288, 116], [1132, 116]]); c.stroke();
    c.fillStyle = '#6a5a4a'; c.beginPath(); c.arc(1210, 110, 4, 0, TAU); c.fill();
    c.strokeStyle = '#6a5a4a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(1210, 114); c.lineTo(1210, 146); c.stroke();
    c.beginPath(); c.arc(1210, 150, 4, 0, TAU); c.stroke();
  }
}

function sofa(c, env) {
  // seen from behind, in the foreground
  const x = 210, y = 828, w = 290, hh = 120, found = env.spots?.sofa === 'found';
  c.fillStyle = 'rgba(30,12,5,0.4)'; c.beginPath(); c.ellipse(x + w / 2, y + hh + 4, w * 0.6, 20, 0, 0, TAU); c.fill();
  if (!found) peekBox(c, x + w - 4, y + 68, 0.8, 0.12);
  else emptyBox(c, x + w + 30, y + 96, 0.75);
  c.fillStyle = lin(c, 0, y, 0, y + hh, ['#4f7a5a', '#355a40', '#24402c']);
  rr(c, x, y + 10, w, hh, 22); c.fill();
  // back cushion humps
  for (let k = 0; k < 3; k++) {
    c.fillStyle = lin(c, 0, y, 0, y + 50, ['#6a9a74', '#46704f']);
    rr(c, x + 30 + k * ((w - 60) / 3), y - 4, (w - 60) / 3 - 4, 56, 20); c.fill();
  }
  // rolled arms
  for (const ax of [x - 8, x + w - 38]) { c.fillStyle = lin(c, ax, 0, ax + 46, 0, ['#2e4f36', '#5a8a64', '#2e4f36']); rr(c, ax, y + 16, 46, hh - 4, 22); c.fill(); }
  c.strokeStyle = 'rgba(255,240,200,0.12)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 40, y + 72); c.lineTo(x + w - 40, y + 72); c.stroke();
  // tartan throw draped over the back
  c.save();
  c.beginPath(); c.moveTo(x + 64, y); c.quadraticCurveTo(x + 110, y - 8, x + 150, y + 2); c.lineTo(x + 158, y + 92); c.quadraticCurveTo(x + 110, y + 100, x + 60, y + 88); c.closePath();
  c.fillStyle = '#a8302c'; c.fill(); c.clip();
  c.fillStyle = 'rgba(30,60,40,0.55)'; for (let k = 0; k < 5; k++) { c.fillRect(x + 60 + k * 22, y - 10, 8, 120); c.fillRect(x + 50, y + 6 + k * 20, 120, 8); }
  c.fillStyle = 'rgba(240,210,120,0.6)'; for (let k = 0; k < 5; k++) { c.fillRect(x + 70 + k * 22, y - 10, 2, 120); c.fillRect(x + 50, y + 16 + k * 20, 120, 2); }
  c.restore();
  c.strokeStyle = '#a8302c'; c.lineWidth = 2; for (let fx = x + 64; fx < x + 156; fx += 5) { c.beginPath(); c.moveTo(fx, y + 90 + (fx - x - 60) * 0.04); c.lineTo(fx, y + 98 + (fx - x - 60) * 0.04); c.stroke(); }
  if (found) { c.fillStyle = '#c8302c'; c.save(); c.translate(x + w + 72, y + 46); c.rotate(0.4); rr(c, -24, -20, 48, 40, 13); c.fill(); c.restore(); }
}

// Corner of a cardboard box peeking out from a hiding place.
function peekBox(c, x, y, s, rot) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
  c.fillStyle = '#c69a5e'; c.fillRect(-30, -24, 60, 48);
  c.fillStyle = '#a87c44'; c.beginPath(); c.moveTo(-30, -24); c.lineTo(-18, -36); c.lineTo(42, -36); c.lineTo(30, -24); c.fill();
  c.fillStyle = '#8a6434'; c.beginPath(); c.moveTo(30, -24); c.lineTo(42, -36); c.lineTo(42, 12); c.lineTo(30, 24); c.fill();
  c.fillStyle = '#d13a32'; c.fillRect(-4, -24, 8, 48);
  c.restore();
}
function emptyBox(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = '#5a3c1e'; c.beginPath(); c.moveTo(-30, -20); c.lineTo(30, -20); c.lineTo(40, -30); c.lineTo(-20, -30); c.fill();
  c.fillStyle = '#c69a5e'; c.fillRect(-30, -20, 60, 40);
  c.fillStyle = '#d8ae72'; c.beginPath(); c.moveTo(-30, -20); c.lineTo(-46, -38); c.lineTo(-16, -40); c.lineTo(-20, -30); c.fill();
  c.beginPath(); c.moveTo(30, -20); c.lineTo(52, -30); c.lineTo(40, -30); c.fill();
  c.fillStyle = '#8a6434'; c.beginPath(); c.moveTo(30, -20); c.lineTo(40, -30); c.lineTo(40, 10); c.lineTo(30, 20); c.fill();
  c.restore();
}

function farRight(c) {
  // a doorway to the hall, beyond the usual view
  c.fillStyle = '#efe2c4'; c.fillRect(1600, 300, 190, 500);
  fillRect(c, lin(c, 1620, 0, 1770, 0, ['#2a1a12', '#3a2416']), 1616, 316, 158, 484);
  // and a bookshelf on the far left
  fillRect(c, '#4a2c18', -560, 300, 300, 500);
  for (let s = 0; s < 4; s++) {
    fillRect(c, '#6a4024', -560, 300 + s * 125, 300, 10);
    for (let b = 0; b < 12; b++) {
      const bh = 70 + rnd(s * 13 + b) * 40;
      c.fillStyle = ['#8a2a2a', '#2e5a3a', '#c8a050', '#3a4a7a', '#7a4a2a'][(b + s) % 5];
      c.fillRect(-550 + b * 23, 300 + s * 125 + 125 - bh, 20, bh);
    }
  }
}

export function drawRoom(ctx, env) {
  const t = env.t || 0;
  ceiling(ctx);
  walls(ctx);
  floor(ctx);
  farRight(ctx);
  windowView(ctx, t);
  framedPicture(ctx);
  atticHatch(ctx, env);
  stairs(ctx, env);
  dresser(ctx, env, t);
  fireplace(ctx, env, t);
  rug(ctx);
  sofa(ctx, env);
}

export function drawRoomGlow(ctx, env) {
  const d = env.dark || 0, t = env.t || 0;
  if (d < 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const flick = 0.85 + 0.1 * Math.sin(t * 8) + 0.05 * Math.sin(t * 13.7);
  const glow = (x, y, r, rgb, a) => {
    ctx.fillStyle = rad(ctx, x, y, 0, r, [`rgba(${rgb},${a * d})`, [0.4, `rgba(${rgb},${a * d * 0.35})`], `rgba(${rgb},0)`]);
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  glow(1368, 740, 520 * flick, '255,120,40', 0.5);           // fire
  glow(1368, 760, 140, '255,190,90', 0.6 * flick);
  glow(1165, 395, 300, '255,190,110', 0.42);                // dresser lamp
  glow(1165, 420, 70, '255,230,170', 0.7);
  for (const cx of [1260, 1276, 1474]) glow(cx, 412 + (cx === 1276 ? 10 : 0), 40 * flick, '255,200,110', 0.55); // candles
  glow(1210, 360, 30, '255,200,110', 0);
  // moonlight: a soft cool pool on the floor in front of the window, and a halo round the moon
  ctx.fillStyle = lin(ctx, 0, 836, 0, 990, [`rgba(140,170,255,${0.1 * d})`, 'rgba(140,170,255,0)']);
  ctx.beginPath(); ctx.moveTo(590, 836); ctx.lineTo(1010, 836); ctx.lineTo(1120, 990); ctx.lineTo(480, 990); ctx.closePath(); ctx.fill();
  glow(876, 258, 60, '220,230,255', 0.25);
  ctx.restore();
}

export function drawSpots(ctx, env) {
  const t = env.t || 0;
  if (env.phase !== 'find') return;
  for (const s of ROOM_SPOTS) {
    const found = env.spots?.[s.id] === 'found', cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    const isNext = s.id === env.nextSpot, hover = s.id === env.hoverSpot;
    if (found) {
      if (hover) { ctx.strokeStyle = 'rgba(160,230,170,0.7)'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); rr(ctx, s.x, s.y, s.w, s.h, 14); ctx.stroke(); ctx.setLineDash([]); }
      continue;
    }
    if (isNext) {
      const p = 0.5 + 0.5 * Math.sin(t * 3.2);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rad(ctx, cx, cy, 0, Math.max(s.w, s.h) * 0.75, [`rgba(255,200,90,${0.28 + 0.2 * p})`, `rgba(255,170,60,0)`]);
      ctx.fillRect(s.x - s.w, s.y - s.h, s.w * 3, s.h * 3);
      ctx.restore();
      ctx.strokeStyle = `rgba(255,214,120,${0.55 + 0.4 * p})`; ctx.lineWidth = 3 + p * 2;
      ctx.shadowColor = 'rgba(255,200,80,0.9)'; ctx.shadowBlur = 14;
      rr(ctx, s.x, s.y, s.w, s.h, 14); ctx.stroke();
      ctx.shadowBlur = 0;
      // bobbing arrow + label (above the spot, or below if near the top)
      const below = s.y < 200, bob = Math.sin(t * 4) * 8;
      const ay = below ? s.y + s.h + 26 + bob : s.y - 26 - bob;
      ctx.save(); ctx.translate(cx, ay); if (below) ctx.rotate(Math.PI);
      ctx.fillStyle = '#ffd66b'; ctx.strokeStyle = '#5a3412'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(-18, -2); ctx.lineTo(-7, -2); ctx.lineTo(-7, -22); ctx.lineTo(7, -22); ctx.lineTo(7, -2); ctx.lineTo(18, -2); ctx.closePath();
      ctx.stroke(); ctx.fill();
      ctx.restore();
      const label = 'Search ' + s.label + '!';
      ctx.font = '600 20px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lw = ctx.measureText(label).width + 24, ly = below ? ay + 42 : ay - 42;
      const lx = Math.max(60 + lw / 2, Math.min(1540 - lw / 2, cx));
      ctx.fillStyle = 'rgba(43,24,16,0.88)'; rr(ctx, lx - lw / 2, ly - 16, lw, 32, 16); ctx.fill();
      ctx.strokeStyle = 'rgba(232,176,74,0.9)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#fff4e3'; ctx.fillText(label, lx, ly + 1);
    } else {
      // faint sparkles on other unfound spots
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#fff2c0';
      for (let i = 0; i < 4; i++) {
        const a = Math.pow(Math.max(0, Math.sin(t * 2 + i * 1.9 + s.x)), 8) * 0.8, r = 3 + a * 5;
        if (a < 0.05) continue;
        const x = s.x + rnd(i + s.y) * s.w, y = s.y + rnd(i * 3 + s.x) * s.h;
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.25, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.25, y); ctx.closePath();
        ctx.moveTo(x - r, y); ctx.lineTo(x, y - r * 0.25); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 0.25); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    if (hover) { ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5; ctx.setLineDash([8, 6]); rr(ctx, s.x - 4, s.y - 4, s.w + 8, s.h + 8, 16); ctx.stroke(); ctx.setLineDash([]); }
  }
}
