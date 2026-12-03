import { TAU, shade, rgba, mix, circle, ellipse, starPath, facetStar, softShadow, pointIcon } from './draw-utils.js';
import { glint } from './baubles.js';
import { THREE, geo, mat, tick, glowSprite, raysTexture, facetStarGeo, makeBow, snowflakeGeo, glitterNormal } from './three-utils.js';

const col = (key = 'color', label = 'Colour') => ({ key, label, type: 'color' });
const glowOpt = { key: 'glowAmt', label: 'Glow', type: 'range', min: 0, max: 2, step: 0.05 };

/** Additive halo for the glow pass. */
function halo(ctx, x, y, rad, color, a) {
  if (a <= 0.01) return;
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, rgba(color, Math.min(1, 0.8 * a))); g.addColorStop(0.25, rgba(color, 0.35 * a)); g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g; circle(ctx, x, y, rad); ctx.fill();
}
/** Little brass socket / spike that sits over the tip (0,0) down to y≈+10. */
function socket(ctx, r, metal = '#c9a24e') {
  const w = r * 0.12;
  const g = ctx.createLinearGradient(-w, 0, w, 0);
  g.addColorStop(0, shade(metal, -0.5)); g.addColorStop(0.35, shade(metal, 0.5)); g.addColorStop(1, shade(metal, -0.55));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-w, -r * 0.2); ctx.lineTo(w, -r * 0.2); ctx.lineTo(w * 0.7, r * 0.25); ctx.lineTo(-w * 0.7, r * 0.25); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(metal, -0.35);
  for (const y of [-r * 0.08, r * 0.08]) { ctx.fillRect(-w * 1.05, y, w * 2.1, Math.max(0.8, r * 0.035)); }
}

function topper(id, name, opts, options, draw, cfg = {}) {
  const t = {
    id, name, category: 'toppers', kind: 'point', anchor: 'tree', snap: 'top', unique: true, layer: 'normal',
    glow: !!cfg.glow, size: 0.2, opts, options,
    build3d: (it, env) => build3d(id, it, env),
    update3d,
    draw(ctx, it, env) {
      const r = it.size, o = it.opts;
      if (env.pass === 'glow') {
        // re-light the topper itself over the night overlay, then add the halo
        ctx.save(); ctx.globalAlpha = Math.min(1, env.dark * 0.85); draw(ctx, r, o, env.t || 0, env); ctx.restore();
        ctx.save(); cfg.glow?.(ctx, r, o, env); ctx.restore(); return;
      }
      draw(ctx, r, o, env.t || 0, env);
    },
  };
  t.icon = pointIcon(cfg.ext ?? 0.95, cfg.dy ?? -0.55);
  return t;
}

function starTopper(id, name, n, ri, color, extra = {}) {
  return topper(id, name, { color, glowAmt: 1 }, [col(), glowOpt],
    (ctx, r, o) => {
      socket(ctx, r);
      ctx.save(); ctx.translate(0, -r * 0.62);
      softShadow(ctx, r * 0.06, r * 0.1, r * 0.75, r * 0.7, 0.3);
      facetStar(ctx, n, r * 0.6, r * 0.6 * ri, o.color);
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ellipse(ctx, -r * 0.08, -r * 0.12, r * 0.07, r * 0.035, -0.6); ctx.fill();
      ctx.restore();
    },
    { glow: (ctx, r, o, env) => halo(ctx, 0, -r * 0.62, r * 1.5, mix(o.color, '#ffffff', 0.4), env.dark * (o.glowAmt ?? 1)), ...extra });
}

function wing(ctx, r, side) {
  ctx.save(); ctx.scale(side, 1);
  const g = ctx.createLinearGradient(0, -r, r, 0);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d9dfee');
  ctx.fillStyle = g; ctx.strokeStyle = 'rgba(150,160,190,0.7)'; ctx.lineWidth = Math.max(0.5, r * 0.015);
  for (let i = 4; i >= 0; i--) {
    const a = -0.35 - i * 0.22, len = r * (0.75 - i * 0.07);
    ctx.beginPath(); ctx.moveTo(r * 0.05, -r * 0.6);
    ctx.quadraticCurveTo(Math.cos(a) * len * 0.6 + r * 0.2, -r * 0.6 + Math.sin(a) * len * 0.9, Math.cos(a) * len + r * 0.1, -r * 0.6 + Math.sin(a) * len * 0.7);
    ctx.quadraticCurveTo(Math.cos(a) * len * 0.5 + r * 0.1, -r * 0.55 + Math.sin(a) * len * 0.3, r * 0.05, -r * 0.4);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function bowLoop(ctx, r, side, color) {
  ctx.save(); ctx.scale(side, 1);
  const g = ctx.createLinearGradient(0, -r * 0.5, r * 0.6, r * 0.2);
  g.addColorStop(0, shade(color, 0.3)); g.addColorStop(0.5, color); g.addColorStop(1, shade(color, -0.5));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.bezierCurveTo(r * 0.2, -r * 0.55, r * 0.75, -r * 0.55, r * 0.68, -r * 0.1);
  ctx.bezierCurveTo(r * 0.62, r * 0.25, r * 0.25, r * 0.15, 0, 0); ctx.fill();
  ctx.fillStyle = shade(color, -0.55, 0.7);
  ctx.beginPath(); ctx.moveTo(r * 0.05, -r * 0.02); ctx.bezierCurveTo(r * 0.25, -r * 0.3, r * 0.5, -r * 0.3, r * 0.5, -r * 0.1); ctx.bezierCurveTo(r * 0.35, -r * 0.05, r * 0.2, 0, r * 0.05, -r * 0.02); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(0.6, r * 0.025);
  ctx.beginPath(); ctx.moveTo(r * 0.12, -r * 0.2); ctx.bezierCurveTo(r * 0.3, -r * 0.45, r * 0.6, -r * 0.42, r * 0.63, -r * 0.18); ctx.stroke();
  ctx.restore();
}
export function drawBow(ctx, r, color, tails = 1) {
  for (const s of [-1, 1]) {
    ctx.save(); ctx.scale(s, 1);
    const g = ctx.createLinearGradient(0, 0, r * 0.4, r * tails);
    g.addColorStop(0, shade(color, -0.2)); g.addColorStop(1, shade(color, -0.45));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-r * 0.02, r * 0.02); ctx.bezierCurveTo(r * 0.2, r * 0.3 * tails, r * 0.1, r * 0.6 * tails, r * 0.35, r * 0.9 * tails);
    ctx.lineTo(r * 0.27, r * 0.8 * tails); ctx.lineTo(r * 0.2, r * 0.95 * tails); ctx.bezierCurveTo(r * 0.0, r * 0.6 * tails, r * 0.05, r * 0.3 * tails, -r * 0.08, r * 0.08); ctx.fill();
    ctx.restore();
  }
  bowLoop(ctx, r, -1, color); bowLoop(ctx, r, 1, color);
  const g = ctx.createRadialGradient(-r * 0.04, -r * 0.05, 0, 0, 0, r * 0.15);
  g.addColorStop(0, shade(color, 0.35)); g.addColorStop(1, shade(color, -0.35));
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-r * 0.12, -r * 0.13, r * 0.24, r * 0.24, r * 0.07); ctx.fill();
}

export function snowflakeArm(ctx, s, w) {
  ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-w * 0.6, -s); ctx.lineTo(0, -s * 1.08); ctx.lineTo(w * 0.6, -s); ctx.lineTo(w, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  for (const [k, l] of [[0.45, 0.32], [0.72, 0.22]]) for (const sd of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(0, -s * k); ctx.lineTo(sd * s * l * 0.85, -s * (k + l * 0.6)); ctx.lineTo(sd * s * l * 0.85 + sd * w * 0.5, -s * (k + l * 0.6) + w); ctx.lineTo(sd * w * 0.3, -s * k + w * 1.6); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

// 26-point Moravian star: pyramids on the 18 square + 8 triangular faces of a rhombicuboctahedron,
// rotated slowly in 3D, back faces culled, flat-shaded and lit from within.
const MOR_DIRS = (() => {
  const d = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    const n = Math.abs(x) + Math.abs(y) + Math.abs(z);
    if (n) { const m = Math.hypot(x, y, z); d.push({ v: [x / m, y / m, z / m], sides: n === 3 ? 3 : 4 }); }
  }
  return d;
})();
const MOR_LIGHT = (() => { const l = [-0.45, -0.65, 0.62], m = Math.hypot(...l); return l.map((v) => v / m); })();
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const m = Math.hypot(...a) || 1; return a.map((v) => v / m); };
function moravian(ctx, r, color, t) {
  const yaw = 0.35 + t * 0.18, pitch = 0.32, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const rot = ([x, y, z]) => { const x1 = x * cy + z * sy, z1 = -x * sy + z * cy; return [x1, y * cp - z1 * sp, y * sp + z1 * cp]; };
  const core = r * 0.17, spikes = [];
  for (const { v, sides } of MOR_DIRS) {
    const d = rot(v), len = r * (sides === 3 ? 0.5 : 0.62), bw = r * (sides === 3 ? 0.11 : 0.135);
    const u = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = cross(d, u);
    const base = [];
    for (let k = 0; k < sides; k++) { const a = (k / sides) * TAU + 0.4; base.push(d.map((dv, i) => dv * core + (u[i] * Math.cos(a) + w[i] * Math.sin(a)) * bw)); }
    spikes.push({ tip: d.map((dv) => dv * len), base, z: d[2] });
  }
  spikes.sort((a, b) => a.z - b.z);
  // the faceted core shows between the spikes
  const cg = ctx.createRadialGradient(-core * 0.3, -core * 0.3, 0, 0, 0, core * 1.2);
  cg.addColorStop(0, shade(color, 0.3)); cg.addColorStop(1, shade(color, -0.35));
  ctx.fillStyle = cg; circle(ctx, 0, 0, core * 1.05); ctx.fill();
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(0.4, r * 0.008); ctx.strokeStyle = shade(color, -0.55, 0.45);
  for (const S of spikes) {
    const T = S.tip;
    for (let k = 0; k < S.base.length; k++) {
      const A = S.base[k], B = S.base[(k + 1) % S.base.length];
      let n = norm(cross(A.map((v, i) => v - T[i]), B.map((v, i) => v - T[i])));
      if (n[0] * T[0] + n[1] * T[1] + n[2] * T[2] < 0) n = n.map((v) => -v);
      if (n[2] < -0.02) continue; // back face
      const lit = Math.max(0, n[0] * MOR_LIGHT[0] + n[1] * MOR_LIGHT[1] + n[2] * MOR_LIGHT[2]);
      ctx.fillStyle = shade(mix(color, '#ff9f3a', 0.15 * (1 - lit)), -0.55 + 0.8 * lit); // shadowed facets glow warmer
      ctx.beginPath(); ctx.moveTo(T[0], T[1]); ctx.lineTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  // inner glow: the lamp inside lights the spike roots through the paper
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.34);
  g.addColorStop(0, 'rgba(255,214,140,0.55)'); g.addColorStop(0.5, 'rgba(255,190,100,0.18)'); g.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = g; circle(ctx, 0, 0, r * 0.34); ctx.fill();
  ctx.restore();
}

export const TOPPERS = [
  starTopper('star5', 'Golden Star', 5, 0.45, '#f0c33c'),
  starTopper('star8', 'Silver 8-Point Star', 8, 0.5, '#d7dce6'),

  topper('bethlehem', 'Star of Bethlehem', { color: '#ffd76a', glowAmt: 1 }, [col(), glowOpt],
    (ctx, r, o, t) => {
      ctx.save(); ctx.translate(0, -r * 0.55);
      // long tail ray downward + three shorter rays
      const rays = [[Math.PI / 2, r * 1.5, r * 0.11], [-Math.PI / 2, r * 0.6, r * 0.09], [0, r * 0.55, r * 0.09], [Math.PI, r * 0.55, r * 0.09]];
      for (const [a, len, w] of rays) {
        ctx.save(); ctx.rotate(a - Math.PI / 2);
        const g = ctx.createLinearGradient(0, 0, 0, len);
        g.addColorStop(0, shade(o.color, 0.6)); g.addColorStop(0.6, o.color); g.addColorStop(1, rgba(o.color, a === Math.PI / 2 ? 0.15 : 1));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(0, len); ctx.lineTo(w, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = shade(o.color, -0.35, 0.5); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, len); ctx.lineTo(w, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      facetStar(ctx, 4, r * 0.32, r * 0.08, o.color, -Math.PI / 4);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.25);
      g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = g; circle(ctx, 0, 0, r * 0.25); ctx.fill();
      ctx.restore();
    },
    {
      dy: -0.1, ext: 1.15,
      glow: (ctx, r, o, env) => {
        const a = env.dark * (o.glowAmt ?? 1);
        halo(ctx, 0, -r * 0.55, r * 1.6, o.color, a);
        ctx.save(); ctx.translate(0, -r * 0.55); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(0, 0, 0, r * 2.2);
        g.addColorStop(0, rgba(o.color, 0.5 * a)); g.addColorStop(1, rgba(o.color, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-r * 0.25, 0); ctx.lineTo(0, r * 2.2); ctx.lineTo(r * 0.25, 0); ctx.fill();
        ctx.restore();
      },
    }),

  topper('angel', 'Angel', { color: '#f6efe2', color2: '#e8c35a', glowAmt: 1 }, [col('color', 'Robe'), col('color2', 'Halo & hair'), glowOpt],
    (ctx, r, o) => {
      wing(ctx, r, -1); wing(ctx, r, 1);
      // robe
      const g = ctx.createLinearGradient(-r * 0.4, 0, r * 0.4, 0);
      g.addColorStop(0, shade(o.color, -0.3)); g.addColorStop(0.4, shade(o.color, 0.4)); g.addColorStop(1, shade(o.color, -0.35));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.72); ctx.lineTo(r * 0.1, -r * 0.72);
      ctx.quadraticCurveTo(r * 0.2, -r * 0.2, r * 0.38, r * 0.25); ctx.quadraticCurveTo(0, r * 0.35, -r * 0.38, r * 0.25);
      ctx.quadraticCurveTo(-r * 0.2, -r * 0.2, -r * 0.1, -r * 0.72); ctx.fill();
      ctx.strokeStyle = shade(o.color, -0.3, 0.5); ctx.lineWidth = Math.max(0.5, r * 0.015);
      for (const x of [-0.12, 0.05, 0.18]) { ctx.beginPath(); ctx.moveTo(x * r * 0.4, -r * 0.4); ctx.quadraticCurveTo(x * r, 0, x * r * 1.6, r * 0.28); ctx.stroke(); }
      ctx.strokeStyle = o.color2; ctx.lineWidth = Math.max(0.8, r * 0.04);
      ctx.beginPath(); ctx.moveTo(-r * 0.36, r * 0.24); ctx.quadraticCurveTo(0, r * 0.34, r * 0.36, r * 0.24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.13, -r * 0.5); ctx.lineTo(r * 0.13, -r * 0.5); ctx.stroke();
      // arms / hands holding a little star
      ctx.fillStyle = shade(o.color, -0.08);
      ctx.beginPath(); ctx.ellipse(0, -r * 0.42, r * 0.17, r * 0.08, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f2c9a8'; circle(ctx, 0, -r * 0.45, r * 0.05); ctx.fill();
      // hair + head
      ctx.fillStyle = o.color2; ellipse(ctx, 0, -r * 0.84, r * 0.15, r * 0.17); ctx.fill();
      const hg = ctx.createRadialGradient(-r * 0.03, -r * 0.88, 0, 0, -r * 0.85, r * 0.12);
      hg.addColorStop(0, '#ffe2cc'); hg.addColorStop(1, '#e8b18e');
      ctx.fillStyle = hg; circle(ctx, 0, -r * 0.85, r * 0.11); ctx.fill();
      ctx.fillStyle = shade(o.color2, 0.2); ctx.beginPath(); ctx.ellipse(0, -r * 0.94, r * 0.12, r * 0.05, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(220,110,110,0.45)'; circle(ctx, -r * 0.055, -r * 0.82, r * 0.025); ctx.fill(); circle(ctx, r * 0.055, -r * 0.82, r * 0.025); ctx.fill();
      ctx.strokeStyle = '#6a4630'; ctx.lineWidth = Math.max(0.5, r * 0.012);
      for (const x of [-0.04, 0.04]) { ctx.beginPath(); ctx.arc(x * r, -r * 0.86, r * 0.018, 0.2, Math.PI - 0.2); ctx.stroke(); }
      // halo
      ctx.strokeStyle = shade(o.color2, 0.25); ctx.lineWidth = Math.max(1, r * 0.035);
      ellipse(ctx, 0, -r * 1.05, r * 0.16, r * 0.05); ctx.stroke();
    },
    { dy: -0.38, ext: 0.88, glow: (ctx, r, o, env) => { const a = env.dark * (o.glowAmt ?? 1); halo(ctx, 0, -r * 1.05, r * 0.45, o.color2, a); halo(ctx, 0, -r * 0.4, r * 1.2, '#fff4d8', a * 0.5); } }),

  topper('big-bow', 'Big Red Bow', { color: '#c4162b' }, [col()],
    (ctx, r, o) => { ctx.save(); ctx.translate(0, -r * 0.35); softShadow(ctx, 0, r * 0.25, r * 0.8, r * 0.3, 0.3); drawBow(ctx, r * 1.05, o.color, 1.2); ctx.restore(); },
    { dy: -0.05, ext: 1.0 }),

  topper('snowflake', 'Ice Snowflake', { color: '#bfe6ff', glowAmt: 0.8 }, [col(), glowOpt],
    (ctx, r, o, t) => {
      socket(ctx, r, '#b9c4d2');
      ctx.save(); ctx.translate(0, -r * 0.65); ctx.rotate(Math.sin(t * 0.5) * 0.08);
      const g = ctx.createLinearGradient(-r * 0.6, -r * 0.6, r * 0.6, r * 0.6);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, o.color); g.addColorStop(1, shade(o.color, -0.35));
      ctx.fillStyle = g; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(0.5, r * 0.015); ctx.lineJoin = 'round';
      for (let i = 0; i < 6; i++) { ctx.save(); ctx.rotate((i * TAU) / 6); snowflakeArm(ctx, r * 0.58, r * 0.055); ctx.restore(); }
      ctx.fillStyle = '#fff'; starPath(ctx, 6, r * 0.14, r * 0.07, 0); ctx.fill();
      glint(ctx, -r * 0.2, -r * 0.3, r * 0.1 * (0.5 + 0.5 * Math.sin(t * 2)), 0.9);
      ctx.restore();
    },
    { glow: (ctx, r, o, env) => halo(ctx, 0, -r * 0.65, r * 1.3, o.color, env.dark * (o.glowAmt ?? 1)) }),

  topper('radiant-star', 'Radiant Glowing Star', { color: '#ffcf4a', glowAmt: 1.2 }, [col(), glowOpt],
    (ctx, r, o, t) => {
      socket(ctx, r);
      ctx.save(); ctx.translate(0, -r * 0.62);
      const pulse = 0.85 + 0.15 * Math.sin(t * 2.4);
      ctx.save(); ctx.rotate(t * 0.3);
      for (let i = 0; i < 16; i++) {
        const len = r * (i % 2 ? 0.75 : 0.95) * pulse;
        ctx.rotate(TAU / 16);
        const g = ctx.createLinearGradient(0, 0, 0, -len);
        g.addColorStop(0, rgba(o.color, 0.8)); g.addColorStop(1, rgba(o.color, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-r * 0.04, 0); ctx.lineTo(0, -len); ctx.lineTo(r * 0.04, 0); ctx.fill();
      }
      ctx.restore();
      facetStar(ctx, 5, r * 0.5, r * 0.22, o.color);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.22);
      g.addColorStop(0, 'rgba(255,255,245,0.95)'); g.addColorStop(1, 'rgba(255,255,220,0)');
      ctx.fillStyle = g; circle(ctx, 0, 0, r * 0.22); ctx.fill();
      ctx.restore();
    },
    {
      ext: 1.05,
      glow: (ctx, r, o, env) => {
        const a = env.dark * (o.glowAmt ?? 1), t = env.t, pulse = 0.8 + 0.2 * Math.sin(t * 2.4);
        halo(ctx, 0, -r * 0.62, r * 2 * pulse, o.color, a);
        ctx.save(); ctx.translate(0, -r * 0.62); ctx.rotate(-t * 0.6); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 4; i++) { // thin rotating sparkle rays
          ctx.rotate(TAU / 4); const len = r * 1.3 * pulse * (i % 2 ? 0.6 : 1), g = ctx.createLinearGradient(0, 0, 0, -len);
          g.addColorStop(0, `rgba(255,250,225,${0.7 * a})`); g.addColorStop(1, 'rgba(255,250,225,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-r * 0.03, 0); ctx.lineTo(0, -len); ctx.lineTo(r * 0.03, 0); ctx.fill();
        }
        ctx.restore();
      },
    }),

  topper('moravian', 'Moravian Star', { color: '#f6e7c4', glowAmt: 1 }, [col(), glowOpt],
    (ctx, r, o, t) => { socket(ctx, r); ctx.save(); ctx.translate(0, -r * 0.62); moravian(ctx, r, o.color, t); ctx.restore(); },
    { glow: (ctx, r, o, env) => halo(ctx, 0, -r * 0.62, r * 1.6, '#ffe2a0', env.dark * (o.glowAmt ?? 1)) }),

  topper('finial', 'Glass Finial Spire', { color: '#b8172d', color2: '#e3bd5a' }, [col('color', 'Glass'), col('color2', 'Trim')],
    (ctx, r, o) => {
      const glassBall = (y, rx, ry) => {
        const g = ctx.createRadialGradient(-rx * 0.4, y - ry * 0.4, 0, 0, y, Math.max(rx, ry));
        g.addColorStop(0, shade(o.color, 0.55)); g.addColorStop(0.5, o.color); g.addColorStop(1, shade(o.color, -0.6));
        ctx.fillStyle = g; ellipse(ctx, 0, y, rx, ry); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; ellipse(ctx, -rx * 0.45, y - ry * 0.4, rx * 0.15, ry * 0.12, -0.5); ctx.fill();
      };
      const neck = (y, w, h) => {
        const g = ctx.createLinearGradient(-w, 0, w, 0);
        g.addColorStop(0, shade(o.color2, -0.5)); g.addColorStop(0.4, shade(o.color2, 0.5)); g.addColorStop(1, shade(o.color2, -0.5));
        ctx.fillStyle = g; ctx.fillRect(-w, y - h / 2, w * 2, h);
      };
      // spike down onto the tip
      const sg = ctx.createLinearGradient(-r * 0.1, 0, r * 0.1, 0);
      sg.addColorStop(0, shade(o.color, -0.5)); sg.addColorStop(0.4, shade(o.color, 0.3)); sg.addColorStop(1, shade(o.color, -0.6));
      ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.15); ctx.lineTo(r * 0.1, -r * 0.15); ctx.lineTo(r * 0.06, r * 0.25); ctx.lineTo(-r * 0.06, r * 0.25); ctx.fill();
      glassBall(-r * 0.3, r * 0.26, r * 0.2);
      neck(-r * 0.53, r * 0.08, r * 0.1);
      glassBall(-r * 0.72, r * 0.17, r * 0.15);
      neck(-r * 0.89, r * 0.06, r * 0.07);
      const g = ctx.createLinearGradient(-r * 0.07, 0, r * 0.07, 0);
      g.addColorStop(0, shade(o.color, -0.5)); g.addColorStop(0.35, shade(o.color, 0.45)); g.addColorStop(1, shade(o.color, -0.6));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-r * 0.07, -r * 0.92); ctx.quadraticCurveTo(-r * 0.03, -r * 1.2, 0, -r * 1.45); ctx.quadraticCurveTo(r * 0.03, -r * 1.2, r * 0.07, -r * 0.92); ctx.fill();
      ctx.strokeStyle = o.color2; ctx.lineWidth = Math.max(0.6, r * 0.025);
      ctx.beginPath(); ctx.ellipse(0, -r * 0.3, r * 0.26, r * 0.05, 0, 0, Math.PI); ctx.stroke();
    },
    { dy: -0.6, ext: 0.95 }),

  topper('santa-hat', 'Santa Hat', { color: '#c3172b' }, [col()],
    (ctx, r, o, t) => {
      const sway = Math.sin(t * 1.2) * 0.04;
      ctx.save(); ctx.translate(0, r * 0.05);
      const g = ctx.createLinearGradient(-r * 0.5, 0, r * 0.5, 0);
      g.addColorStop(0, shade(o.color, -0.4)); g.addColorStop(0.4, shade(o.color, 0.15)); g.addColorStop(1, shade(o.color, -0.45));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-r * 0.45, -r * 0.1);
      ctx.bezierCurveTo(-r * 0.4, -r * 0.7, -r * 0.05, -r * 1.05, r * 0.45, -r * (0.75 + sway * 3));
      ctx.bezierCurveTo(r * 0.2, -r * 0.75, r * 0.3, -r * 0.4, r * 0.45, -r * 0.1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(o.color, -0.5, 0.5);
      ctx.beginPath(); ctx.moveTo(r * 0.1, -r * 0.8); ctx.bezierCurveTo(r * 0.25, -r * 0.6, r * 0.2, -r * 0.35, r * 0.35, -r * 0.12); ctx.lineTo(r * 0.45, -r * 0.1); ctx.bezierCurveTo(r * 0.3, -r * 0.4, r * 0.25, -r * 0.7, r * 0.1, -r * 0.8); ctx.fill();
      const fur = (x, y, rx, ry) => {
        const fg = ctx.createRadialGradient(x - rx * 0.3, y - ry * 0.4, 0, x, y, Math.max(rx, ry));
        fg.addColorStop(0, '#ffffff'); fg.addColorStop(1, '#d6d9e2');
        ctx.fillStyle = fg;
        for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; ellipse(ctx, x + Math.cos(a) * rx * 0.75, y + Math.sin(a) * ry * 0.6, rx * 0.35, ry * 0.55); ctx.fill(); }
        ellipse(ctx, x, y, rx * 0.85, ry * 0.8); ctx.fill();
      };
      ctx.fillStyle = '#e4e6ec'; ctx.beginPath(); ctx.roundRect(-r * 0.55, -r * 0.2, r * 1.1, r * 0.25, r * 0.12); ctx.fill();
      for (let i = 0; i < 7; i++) fur(-r * 0.48 + i * r * 0.16, -r * 0.08, r * 0.12, r * 0.13);
      fur(r * 0.47, -r * (0.76 + sway * 3), r * 0.15, r * 0.15);
      ctx.restore();
    },
    { dy: -0.4, ext: 0.85 }),
];

// ======================= 3D =======================
// Unit layout (scaled by item.size): origin = tree tip, a socket reaches ~0.3 down over the tip, the topper rises up (+Y).
const socketGeo = () => geo('t-socket', () => new THREE.CylinderGeometry(0.075, 0.05, 0.44, 16, 1, true).translate(0, -0.1, 0));
const socket3 = (root, env, metal = '#c9a24e') => new THREE.Mesh(socketGeo(), mat(root, env, { color: metal, metalness: 1, roughness: 0.3, side: THREE.DoubleSide }, THREE.MeshStandardMaterial));
const g1 = (o) => o.glowAmt ?? 1;
const whiten = (c, k) => new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k);
/** Polished metal that also glows (bloom) at night. */
const glowMetal = (root, env, o, glow, extra = {}) => mat(root, env, { color: o.color, metalness: 1, roughness: 0.2, emissive: o.color, glow, flatShading: true, ...extra });

function star(root, env, o, n, ri, y = 0.62) {
  const m = new THREE.Mesh(geo(`t-star${n}`, () => facetStarGeo(Array(n).fill(0.6), 0.6 * ri, 0.14)), glowMetal(root, env, o, 0.55 * g1(o)));
  m.position.y = y;
  const halo = glowSprite(root, whiten(o.color, 0.4), 2.6, 0.7 * g1(o));
  halo.position.set(0, y, 0.05);
  root.add(socket3(root, env), m, halo);
}

const MOR_GEO = () => geo('t-moravian', () => {
  const parts = [new THREE.IcosahedronGeometry(0.19, 1)];
  const up = new THREE.Vector3(0, 1, 0);
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    const n = Math.abs(x) + Math.abs(y) + Math.abs(z);
    if (!n) continue;
    const tri = n === 3, len = tri ? 0.5 : 0.62, d = new THREE.Vector3(x, y, z).normalize();
    const c = new THREE.ConeGeometry(tri ? 0.1 : 0.12, len, tri ? 3 : 4).translate(0, len / 2 + 0.12, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d));
    parts.push(c);
  }
  const flat = parts.map((g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; });
  const pos = [];
  for (const g of flat) pos.push(...g.attributes.position.array);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.computeVertexNormals(); // non-indexed → flat facets
  return out;
});

/** Lathe from (radius, y) pairs listed bottom → top. */
const lathe = (key, pts, seg = 40) => geo(key, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg));
const finialProfile = () => {
  const p = [[0.001, -0.34], [0.05, -0.3], [0.07, 0.04]];
  const ball = (cy, rx, ry, from, to) => { for (let i = 0; i <= 14; i++) { const a = from + (to - from) * (i / 14); p.push([Math.max(0.045, Math.cos(a) * rx), cy + Math.sin(a) * ry]); } };
  ball(0.3, 0.27, 0.23, -1.25, 1.3);
  p.push([0.055, 0.58]);
  ball(0.75, 0.16, 0.15, -1.2, 1.25);
  p.push([0.045, 0.93], [0.035, 1.05], [0.02, 1.3], [0.001, 1.55]);
  return p;
};
const hatGeo = () => geo('t-hat', () => {
  const g = new THREE.LatheGeometry([[0.47, -0.12], [0.4, 0.15], [0.3, 0.45], [0.18, 0.75], [0.07, 1.0], [0.001, 1.12]].map(([x, y]) => new THREE.Vector2(x, y)), 40, 0, Math.PI * 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // bend the tip over to the side and let it droop
    const h = Math.max(0, p.getY(i)) / 1.12;
    p.setX(i, p.getX(i) + 0.55 * h ** 2.2);
    p.setY(i, p.getY(i) - 0.3 * h ** 3);
  }
  g.computeVertexNormals();
  return g;
});
const wingGeo = () => geo('t-wing', () => {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.15, 0.35, 0.45, 0.5, 0.62, 0.42);
  for (let i = 0; i < 5; i++) { const k = i / 5, x = 0.62 - k * 0.5, y = 0.42 - k * 0.75; s.quadraticCurveTo(x - 0.02, y - 0.12, x - 0.1, y - 0.15); }
  s.quadraticCurveTo(0.08, -0.25, 0, 0);
  return new THREE.ShapeGeometry(s, 8);
});

const BUILD = {
  star5: (root, env, o) => star(root, env, o, 5, 0.45),
  star8: (root, env, o) => star(root, env, o, 8, 0.5),
  bethlehem(root, env, o) {
    const y = 0.85, m = glowMetal(root, env, o, 1.1 * g1(o), { roughness: 0.15 });
    const s = new THREE.Mesh(geo('t-beth', () => facetStarGeo([0.42, 0.46, 1.15, 0.46], 0.1, 0.11)), m);
    const s2 = new THREE.Mesh(geo('t-beth2', () => facetStarGeo([0.3, 0.3, 0.3, 0.3], 0.07, 0.08).rotateZ(Math.PI / 4)), m);
    s.position.set(0, y, 0.12); s2.position.set(0, y, 0.11);
    const halo = glowSprite(root, whiten(o.color, 0.3), 2.2, g1(o)); halo.position.set(0, y, 0.15);
    const tail = glowSprite(root, o.color, 1, 0.6 * g1(o)); tail.scale.set(0.3, 1.8, 1); tail.position.set(0, y - 0.6, 0.14);
    root.add(socket3(root, env), s, s2, halo, tail);
  },
  angel(root, env, o) {
    const robeM = mat(root, env, { color: o.color, roughness: 0.6, sheen: 1, sheenColor: '#ffffff', side: THREE.DoubleSide, emissive: '#fff2d6', glow: 0.12 * g1(o) });
    const gold = mat(root, env, { color: o.color2, metalness: 1, roughness: 0.25, emissive: o.color2, glow: 0.9 * g1(o) }, THREE.MeshStandardMaterial);
    const hairM = mat(root, env, { color: o.color2, roughness: 0.5, sheen: 1, sheenColor: whiten(o.color2, 0.5) });
    const skin = mat(root, env, { color: '#f2c9a8', roughness: 0.6 }, THREE.MeshStandardMaterial);
    const wingM = mat(root, env, { color: '#ffffff', roughness: 0.55, sheen: 1, sheenColor: '#dfe6ff', side: THREE.DoubleSide, emissive: '#ffffff', glow: 0.1 * g1(o) });
    const robe = new THREE.Mesh(lathe('t-robe', [[0.44, -0.3], [0.4, -0.2], [0.26, 0.1], [0.16, 0.4], [0.12, 0.6], [0.001, 0.64]]), robeM);
    const hem = new THREE.Mesh(geo('t-hem', () => new THREE.TorusGeometry(0.43, 0.022, 8, 40).rotateX(Math.PI / 2).translate(0, -0.29, 0)), gold);
    const belt = new THREE.Mesh(geo('t-belt', () => new THREE.TorusGeometry(0.2, 0.018, 8, 32).rotateX(Math.PI / 2).translate(0, 0.25, 0)), gold);
    const sph = geo('t-sph', () => new THREE.SphereGeometry(1, 24, 16));
    const head = new THREE.Mesh(sph, skin); head.scale.setScalar(0.13); head.position.y = 0.76;
    const hair = new THREE.Mesh(sph, hairM); hair.scale.set(0.145, 0.15, 0.14); hair.position.set(0, 0.79, -0.03);
    const hands = new THREE.Mesh(sph, robeM); hands.scale.set(0.16, 0.07, 0.08); hands.position.set(0, 0.42, 0.13);
    const halo = new THREE.Mesh(geo('t-halo', () => new THREE.TorusGeometry(0.15, 0.02, 8, 32).rotateX(Math.PI / 2)), gold); halo.position.set(0, 0.97, -0.02);
    const hs = glowSprite(root, o.color2, 0.8, g1(o)); hs.position.set(0, 0.97, 0);
    const body = glowSprite(root, '#fff4d8', 2.2, 0.35 * g1(o)); body.position.set(0, 0.35, -0.1);
    for (const sd of [-1, 1]) {
      const w = new THREE.Mesh(wingGeo(), wingM);
      w.scale.set(sd, 1, 1); w.position.set(sd * 0.06, 0.45, -0.1); w.rotation.y = sd * 0.55;
      root.add(w);
    }
    root.add(robe, hem, belt, head, hair, hands, halo, hs, body);
  },
  'big-bow'(root, env, o) {
    const b = makeBow(root, env, o.color, 1.3);
    b.scale.setScalar(0.62); b.position.set(0, 0.3, 0.12);
    root.add(b);
  },
  snowflake(root, env, o) {
    const m = mat(root, env, { color: o.color, metalness: 0.25, roughness: 0.12, clearcoat: 1, iridescence: 0.7, emissive: o.color, glow: 0.5 * g1(o), env: 1.2 });
    const f = new THREE.Mesh(snowflakeGeo(), m);
    f.scale.setScalar(0.62); f.position.y = 0.68;
    const halo = glowSprite(root, o.color, 2.2, 0.7 * g1(o)); halo.position.set(0, 0.68, 0.05);
    root.userData.anim = (t) => { f.rotation.z = Math.sin(t * 0.5) * 0.08; f.rotation.y = Math.sin(t * 0.3) * 0.25; };
    root.add(socket3(root, env, '#b9c4d2'), f, halo);
  },
  'radiant-star'(root, env, o) {
    const y = 0.62, s = new THREE.Mesh(geo('t-star5', () => facetStarGeo(Array(5).fill(0.6), 0.27, 0.14)), glowMetal(root, env, o, 1.4 * g1(o), { roughness: 0.25 }));
    s.position.y = y; s.scale.setScalar(0.85);
    const rays = glowSprite(root, o.color, 2.3, 2 * g1(o), raysTexture()); rays.position.set(0, y, -0.02);
    const halo = glowSprite(root, whiten(o.color, 0.3), 2.8, g1(o)); halo.position.set(0, y, 0.05);
    root.userData.anim = (t) => { const p = 0.85 + 0.15 * Math.sin(t * 2.4); rays.material.rotation = t * 0.3; rays.scale.setScalar(2.3 * p); s.rotation.y = Math.sin(t * 0.7) * 0.3; };
    root.add(socket3(root, env), s, rays, halo);
  },
  moravian(root, env, o) {
    const m = mat(root, env, { color: o.color, roughness: 0.55, sheen: 0.5, sheenColor: '#fff3d0', emissive: '#ffb45a', glow: 0.75 * g1(o), flatShading: true });
    const s = new THREE.Mesh(MOR_GEO(), m);
    s.position.y = 0.66; s.rotation.set(0.32, 0.35, 0);
    const inner = glowSprite(root, '#ffd27a', 1.8, g1(o)); inner.position.set(0, 0.66, 0.1);
    root.userData.anim = (t) => { s.rotation.y = 0.35 + t * 0.18; };
    root.add(socket3(root, env), s, inner);
  },
  finial(root, env, o) {
    const glass = mat(root, env, { color: o.color, metalness: 0.7, transmission: 0.3, thickness: 0.6, attenuationColor: o.color, attenuationDistance: 0.4, roughness: 0.08, ior: 1.5, clearcoat: 1, iridescence: 0.3, env: 1.2 });
    const trim = mat(root, env, { color: o.color2, metalness: 1, roughness: 0.22 }, THREE.MeshStandardMaterial);
    const body = new THREE.Mesh(lathe('t-finial', finialProfile()), glass);
    root.add(body);
    for (const [y, r] of [[0.3, 0.27], [0.565, 0.065], [0.93, 0.05], [0.06, 0.08]]) {
      const ring = new THREE.Mesh(geo('t-ring', () => new THREE.TorusGeometry(1, 0.1, 8, 32).rotateX(Math.PI / 2)), trim);
      ring.scale.set(r, r * 0.25, r); ring.position.y = y;
      root.add(ring);
    }
  },
  'santa-hat'(root, env, o) {
    const hat = new THREE.Group();
    const velvet = mat(root, env, { color: o.color, roughness: 0.75, sheen: 1, sheenColor: whiten(o.color, 0.6), sheenRoughness: 0.4, side: THREE.DoubleSide });
    const fur = mat(root, env, { color: '#f4f4f6', roughness: 1, normalMap: glitterNormal(), normalScale: new THREE.Vector2(1.5, 1.5), sheen: 1, sheenColor: '#ffffff' });
    const cone = new THREE.Mesh(hatGeo(), velvet);
    const brim = new THREE.Mesh(geo('t-brim', () => new THREE.TorusGeometry(0.46, 0.1, 14, 40).rotateX(Math.PI / 2).translate(0, -0.1, 0)), fur);
    const pom = new THREE.Mesh(geo('t-sph', () => new THREE.SphereGeometry(1, 24, 16)), fur);
    pom.scale.setScalar(0.13); pom.position.set(0.55, 0.82, 0);
    hat.add(cone, brim, pom);
    root.userData.anim = (t) => { hat.rotation.z = Math.sin(t * 1.2) * 0.03; };
    root.add(hat);
  },
};

function build3d(id, it, env) {
  const root = new THREE.Group();
  BUILD[id](root, env, it.opts);
  root.scale.setScalar(it.size);
  root.position.y = -0.22 * it.size; // sink the socket over the leader so the topper sits on the tree, not above it
  return root;
}
function update3d(obj, it, env) {
  tick(obj, env);
  obj.userData.anim?.(env.t || 0);
}
