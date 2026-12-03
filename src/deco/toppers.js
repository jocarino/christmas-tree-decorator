import { TAU, shade, rgba, mix, circle, ellipse, starPath, facetStar, softShadow, pointIcon } from './draw-utils.js';
import { glint } from './baubles.js';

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
    glow: !!cfg.glow, size: 54, opts, options,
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
