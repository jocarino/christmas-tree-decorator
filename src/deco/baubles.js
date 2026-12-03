import { TAU, shade, rgba, rng, twinkle, circle, ellipse, softShadow, sphereShade, capAndLoop, pointIcon } from './draw-utils.js';
import { THREE, geo, canvasTex, mat, tick, addGlints, loopGeo, glitterNormal } from './three-utils.js';

const CAPS = { gold: '#d6b25e', silver: '#c9ccd2', copper: '#c27a4a' };
const capOpt = { key: 'cap', label: 'Cap', type: 'select', choices: [{ value: 'gold', label: 'Gold' }, { value: 'silver', label: 'Silver' }, { value: 'copper', label: 'Copper' }] };
const finishOpt = { key: 'finish', label: 'Finish', type: 'select', choices: [{ value: 'gloss', label: 'Glossy' }, { value: 'satin', label: 'Satin' }, { value: 'matte', label: 'Matte' }] };
const col = (key = 'color', label = 'Colour') => ({ key, label, type: 'color' });
const FINISH = { gloss: { spec: 1 }, satin: { spec: 0.75, matte: true }, matte: { spec: 0.45, matte: true, rim: 0.3 } };
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// --- sphere helpers ---
/** Project lat/lon on a sphere facing the viewer. z>0 = visible. */
const proj = (lat, lon, r) => ({ x: r * Math.cos(lat) * Math.sin(lon), y: r * Math.sin(lat), z: Math.cos(lat) * Math.cos(lon) });
/** Fibonacci points over the front hemisphere. */
function fib(n, cb) {
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * 2, rr = Math.sqrt(1 - y * y), a = i * ga;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (z > 0.05) cb(x, y, z, i);
  }
}
/** Foreshortened disc on the sphere surface at unit point (x,y,z). */
function surfDot(ctx, x, y, z, r, s) {
  const ang = Math.atan2(y, x);
  ellipse(ctx, x * r, y * r, s * Math.max(0.2, z), s, ang);
}
/** Twisting meridian band from lon a..b. */
function meridianBand(ctx, r, a, b, twist) {
  const N = 24, cl = (v) => Math.max(-Math.PI / 2, Math.min(Math.PI / 2, v));
  ctx.beginPath();
  for (let i = 0; i <= N; i++) { const lat = -Math.PI / 2 + (i / N) * Math.PI, p = proj(lat, cl(a + twist * lat), r); ctx[i ? 'lineTo' : 'moveTo'](p.x, p.y); }
  for (let i = N; i >= 0; i--) { const lat = -Math.PI / 2 + (i / N) * Math.PI, p = proj(lat, cl(b + twist * lat), r); ctx.lineTo(p.x, p.y); }
  ctx.closePath();
}
function glitterDots(ctx, r, base, seed, t, density = 1, area = null) {
  const R = rng(seed), n = Math.min(420, Math.round(r * r * 0.9 * density));
  const lights = new Path2D(), darks = new Path2D(), sparks = [];
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * r, x = Math.cos(a) * d, y = Math.sin(a) * d, s = 0.35 + R() * 0.75, ph = R() * 50;
    if (area && !area(x, y)) continue;
    (R() < 0.5 ? lights : darks).rect(x - s / 2, y - s / 2, s, s);
    if (R() < 0.08) sparks.push([x, y, ph]);
  }
  ctx.fillStyle = shade(base, 0.5, 0.8); ctx.fill(lights);
  ctx.fillStyle = shade(base, -0.45, 0.7); ctx.fill(darks);
  for (const [x, y, ph] of sparks) {
    const k = twinkle(t, ph, 2.2, 6);
    if (k < 0.05) continue;
    glint(ctx, x, y, r * 0.16 * k, k);
  }
}
export function glint(ctx, x, y, s, a = 1) {
  ctx.fillStyle = `rgba(255,255,240,${a})`;
  ctx.beginPath();
  ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s); ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s);
  ctx.fill();
}
export function flake(ctx, s, lw) {
  ctx.lineWidth = lw; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6, c = Math.cos(a), sn = Math.sin(a);
    ctx.moveTo(0, 0); ctx.lineTo(c * s, sn * s);
    for (const k of [0.5, 0.75]) {
      const bx = c * s * k, by = sn * s * k, l = s * 0.28 * (1.2 - k);
      ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + 0.8) * l, by + Math.sin(a + 0.8) * l);
      ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a - 0.8) * l, by + Math.sin(a - 0.8) * l);
    }
  }
  ctx.stroke();
}
export function hollyLeaf(ctx, len, w, color) {
  ctx.beginPath(); ctx.moveTo(0, 0);
  const n = 3;
  for (let i = 1; i <= n; i++) { const x = (len * i) / n, bump = Math.sin((i / n) * Math.PI) * w; ctx.quadraticCurveTo(x - len / n / 2, -bump * 0.55, x, -bump * (i === n ? 0 : 1)); }
  for (let i = n - 1; i >= 0; i--) { const x = (len * i) / n, bump = Math.sin(((i + 1) / n) * Math.PI) * w; ctx.quadraticCurveTo(x + len / n / 2, bump * 0.55, x, i ? Math.sin((i / n) * Math.PI) * w : 0); }
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = shade(color, 0.35, 0.8); ctx.lineWidth = Math.max(0.5, len * 0.04);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.95, 0); ctx.stroke();
}

// --- bauble factory ---
function bauble(id, name, opts, options, body, cfg = {}) {
  const seedBase = hash(id);
  const type = {
    id, name, category: 'baubles', kind: 'point', anchor: 'tree', snap: null, unique: false, layer: 'normal',
    glow: !!cfg.glow, size: 0.065,
    build3d: (it, env) => build3d(id, it, env),
    update3d,
    opts: { cap: 'gold', ...opts },
    options: [...options, capOpt],
    draw(ctx, it, env) {
      const r = it.size, o = it.opts, seed = seedBase + (it.id | 0) * 977, t = env.t || 0;
      if (env.pass === 'glow') { cfg.glow?.(ctx, r, o, env, seed); return; }
      const shape = cfg.shape || ((c) => circle(c, 0, 0, r));
      softShadow(ctx, r * 0.25, r * 0.4, r * 1.1, r * 1.0, 0.28);
      ctx.save();
      shape(ctx, r); ctx.clip();
      body(ctx, r, o, t, seed, env);
      sphereShade(ctx, r, { ...(FINISH[o.finish] || FINISH.gloss), ...(cfg.shade || {}) });
      ctx.restore();
      cfg.after?.(ctx, r, o, t, seed);
      capAndLoop(ctx, r, (cfg.top ?? -1) * r + r * 0.06, CAPS[o.cap] || CAPS.gold);
    },
  };
  type.icon = pointIcon(1.38, -0.26);
  return type;
}
const fill = (ctx, r, c) => { ctx.fillStyle = c; ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4); };

export const BAUBLES = [
  bauble('glossy-red', 'Glossy Red', { color: '#c8102e', finish: 'gloss' }, [col(), finishOpt],
    (ctx, r, o) => fill(ctx, r, o.color)),

  bauble('matte-navy', 'Matte Navy', { color: '#1f2f5c', finish: 'matte' }, [col(), finishOpt],
    (ctx, r, o) => { fill(ctx, r, o.color); },
    { shade: { dark: 0.45 } }),

  bauble('glitter-gold', 'Glitter Gold', { color: '#d4a436' }, [col()],
    (ctx, r, o, t, seed) => { fill(ctx, r, shade(o.color, -0.1)); glitterDots(ctx, r, o.color, seed, t, 1.2); },
    { shade: { spec: 0.5, matte: true } }),

  bauble('candy-stripe', 'Candy Stripe', { color: '#d4202c', color2: '#fbf6ee' }, [col('color', 'Stripes'), col('color2', 'Base')],
    (ctx, r, o) => {
      fill(ctx, r, o.color2);
      ctx.fillStyle = o.color;
      for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI * 2; meridianBand(ctx, r, a, a + 0.32, 1.1); ctx.fill(); }
    }),

  bauble('polka-dot', 'Polka Dot', { color: '#2e7d4f', color2: '#fff4dc', finish: 'gloss' }, [col('color', 'Base'), col('color2', 'Dots'), finishOpt],
    (ctx, r, o) => { fill(ctx, r, o.color); ctx.fillStyle = o.color2; fib(46, (x, y, z) => { surfDot(ctx, x, y, z, r, r * 0.13); ctx.fill(); }); }),

  bauble('disco', 'Mirror Disco Ball', { color: '#b9c0cc' }, [col('color', 'Tint')],
    (ctx, r, o, t, seed) => {
      fill(ctx, r, shade(o.color, -0.6));
      const R = rng(seed), rows = 11;
      for (let i = 0; i < rows; i++) {
        const la0 = -Math.PI / 2 + (i / rows) * Math.PI, la1 = la0 + Math.PI / rows, cols = Math.max(4, Math.round(Math.cos((la0 + la1) / 2) * 22));
        for (let j = 0; j < cols; j++) {
          const lo0 = -Math.PI + (j / cols) * TAU, lo1 = lo0 + TAU / cols;
          const v = R(), ph = R() * 40;
          if (Math.cos((lo0 + lo1) / 2) < -0.05) continue;
          const g = 0.05;
          const pts = [proj(la0 + g * 0.05, lo0 + g * 0.05, r), proj(la0, lo1 - 0.03, r), proj(la1 - 0.03, lo1 - 0.03, r), proj(la1 - 0.03, lo0, r)];
          const z = (pts[0].z + pts[2].z) / 2, tw = twinkle(t, ph, 1.3, 14);
          // tiles facing up-left reflect light; vary per tile
          const lit = 0.25 + v * 0.45 - (pts[0].y / r) * 0.2 - (pts[0].x / r) * 0.15 + tw * 0.6;
          ctx.fillStyle = lit > 0.8 ? `rgba(255,252,235,1)` : shade(o.color, Math.max(-0.7, Math.min(0.9, lit * 1.2 - 0.6 + z * 0.1)));
          ctx.beginPath(); pts.forEach((p, k) => ctx[k ? 'lineTo' : 'moveTo'](p.x, p.y)); ctx.closePath(); ctx.fill();
          if (v > 0.9) { ctx.fillStyle = v > 0.95 ? 'rgba(255,170,120,0.35)' : 'rgba(140,190,255,0.35)'; ctx.fill(); }
        }
      }
    },
    {
      shade: { spec: 0.6, dark: 0.45 }, glow: (ctx, r, o, env, seed) => {
        ctx.globalCompositeOperation = 'lighter';
        const R = rng(seed + 5);
        for (let i = 0; i < 4; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r * 0.85, k = twinkle(env.t, R() * 30, 1.4, 6); if (k > 0.05) glint(ctx, Math.cos(a) * d, Math.sin(a) * d, r * 0.4 * k, 0.8 * env.dark * k); }
      },
      after: (ctx, r, o, t, seed) => { const R = rng(seed + 9); for (let i = 0; i < 3; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r * 0.8, k = twinkle(t, R() * 30, 1.4, 6); if (k > 0.05) glint(ctx, Math.cos(a) * d, Math.sin(a) * d, r * 0.35 * k, k); } },
    }),

  bauble('frosted-glass', 'Frosted Glass', { color: '#9fc6dd' }, [col()],
    (ctx, r, o, t, seed) => {
      fill(ctx, r, o.color);
      const g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r);
      g.addColorStop(0, 'rgba(255,255,255,0.15)'); g.addColorStop(1, 'rgba(255,255,255,0.75)');
      ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
      const R = rng(seed), p = new Path2D();
      for (let i = 0; i < 160; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r, s = 0.3 + R() * 0.8; p.rect(Math.cos(a) * d, Math.sin(a) * d, s, s); }
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill(p);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.save(); ctx.translate(r * 0.15, r * 0.12); flake(ctx, r * 0.42, Math.max(0.6, r * 0.05)); ctx.restore();
    },
    { shade: { spec: 0.5, matte: true, dark: 0.35 } }),

  bauble('kintsugi', 'Kintsugi Gold Crack', { color: '#1d2230', color2: '#e6b84d' }, [col('color', 'Base'), col('color2', 'Gold')],
    (ctx, r, o, t, seed) => {
      fill(ctx, r, o.color);
      const R = rng(seed);
      const g = ctx.createLinearGradient(-r, -r, r, r);
      g.addColorStop(0, shade(o.color2, 0.5)); g.addColorStop(0.5, o.color2); g.addColorStop(1, shade(o.color2, -0.3));
      ctx.strokeStyle = g; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const crack = (x, y, a, len, w, depth) => {
        ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y);
        for (let i = 0; i < 6; i++) {
          a += (R() - 0.5) * 1.1; x += Math.cos(a) * len / 6; y += Math.sin(a) * len / 6; ctx.lineTo(x, y);
          if (depth < 2 && R() < 0.3) { ctx.stroke(); crack(x, y, a + (R() < 0.5 ? 1 : -1) * (0.6 + R() * 0.6), len * 0.5, w * 0.6, depth + 1); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); }
        }
        ctx.stroke();
      };
      crack(-r, -r * 0.2 + R() * r * 0.3, 0.2, r * 2.2, Math.max(0.8, r * 0.07), 0);
      crack(r * 0.2, -r, 1.7, r * 1.5, Math.max(0.6, r * 0.05), 1);
    },
    { shade: { spec: 0.8, matte: true } }),

  bauble('swirl', 'Swirl', { color: '#6b2a7a', color2: '#e9e2f2' }, [col('color', 'Colour 1'), col('color2', 'Colour 2')],
    (ctx, r, o) => {
      fill(ctx, r, o.color2);
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i / 3) * TAU;
        ctx.fillStyle = o.color; meridianBand(ctx, r, a, a + 0.9, 2.6); ctx.fill();
        ctx.strokeStyle = '#e2bd62'; ctx.lineWidth = Math.max(0.6, r * 0.045); ctx.stroke();
      }
    }),

  bauble('snowflake-print', 'Snowflake Print', { color: '#a3162a', color2: '#ffffff' }, [col('color', 'Base'), col('color2', 'Snowflakes')],
    (ctx, r, o) => {
      fill(ctx, r, o.color);
      ctx.strokeStyle = o.color2;
      fib(14, (x, y, z, i) => {
        ctx.save(); ctx.translate(x * r, y * r); ctx.rotate(Math.atan2(y, x)); ctx.scale(Math.max(0.25, z), 1); ctx.rotate(i);
        flake(ctx, r * (i % 3 ? 0.17 : 0.26), Math.max(0.5, r * 0.035)); ctx.restore();
      });
    }),

  bauble('mercury-glass', 'Mercury Glass', { color: '#c9c6bf' }, [col('color', 'Silver tone')],
    (ctx, r, o, t, seed) => {
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, shade(o.color, 0.4)); g.addColorStop(0.45, shade(o.color, -0.25)); g.addColorStop(0.55, shade(o.color, -0.45)); g.addColorStop(1, shade(o.color, 0.15));
      ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
      const R = rng(seed);
      for (let i = 0; i < 18; i++) {
        const x = (R() * 2 - 1) * r, y = (R() * 2 - 1) * r, s = r * (0.08 + R() * 0.22), dark = R() < 0.6;
        const rg = ctx.createRadialGradient(x, y, 0, x, y, s);
        rg.addColorStop(0, dark ? 'rgba(70,55,35,0.55)' : 'rgba(255,255,250,0.6)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg; ctx.fillRect(x - s, y - s, s * 2, s * 2);
      }
    }),

  bauble('snow-globe', 'Glass Snow Globe', { color: '#2f7a46' }, [col('color', 'Little tree')],
    (ctx, r, o, t, seed) => {
      const g = ctx.createRadialGradient(0, -r * 0.2, 0, 0, 0, r);
      g.addColorStop(0, 'rgba(210,235,255,0.18)'); g.addColorStop(1, 'rgba(160,200,235,0.55)');
      ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
      // little tree
      ctx.fillStyle = shade(o.color, -0.15);
      for (let i = 0; i < 3; i++) { const y = -r * 0.35 + i * r * 0.2, w = r * (0.18 + i * 0.1); ctx.beginPath(); ctx.moveTo(0, y - r * 0.18); ctx.lineTo(w, y + r * 0.12); ctx.lineTo(-w, y + r * 0.12); ctx.fill(); }
      ctx.fillStyle = '#ffd34d'; circle(ctx, 0, -r * 0.55, r * 0.06); ctx.fill();
      // snow drift
      ctx.fillStyle = '#ffffff'; ellipse(ctx, 0, r * 0.82, r * 1.05, r * 0.5); ctx.fill();
      ctx.fillStyle = 'rgba(190,215,240,0.8)'; ellipse(ctx, r * 0.1, r * 0.4, r * 0.9, r * 0.08); ctx.fill();
      ctx.fillStyle = '#fff'; ellipse(ctx, 0, r * 0.45, r * 0.95, r * 0.12); ctx.fill();
      // falling snow
      const R = rng(seed);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      for (let i = 0; i < 22; i++) {
        const x0 = (R() * 2 - 1) * r * 0.85, sp = 0.08 + R() * 0.12, ph = R(), s = r * (0.025 + R() * 0.035);
        const y = -r + (((ph + t * sp) % 1) * r * 1.5), x = x0 + Math.sin(t * 1.3 + ph * 9) * r * 0.06;
        circle(ctx, x, y, s); ctx.fill();
      }
    },
    {
      shade: { dark: 0.15, rim: 0.9 },
      after: (ctx, r) => { ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(0.6, r * 0.05); circle(ctx, 0, 0, r * 0.97); ctx.stroke(); },
    }),

  bauble('tartan', 'Tartan Plaid', { color: '#a51d2d', color2: '#1d3b2a', finish: 'satin' }, [col('color', 'Base'), col('color2', 'Check'), finishOpt],
    (ctx, r, o) => {
      fill(ctx, r, o.color);
      ctx.save(); ctx.rotate(0.12);
      const u = r / 2.2;
      ctx.fillStyle = rgba(o.color2, 0.55);
      for (let i = -4; i <= 4; i += 2) { ctx.fillRect(i * u - u * 0.45, -r * 1.5, u * 0.9, r * 3); ctx.fillRect(-r * 1.5, i * u - u * 0.45, r * 3, u * 0.9); }
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (let i = -4; i <= 4; i += 2) { ctx.fillRect(i * u - u * 0.12, -r * 1.5, u * 0.24, r * 3); ctx.fillRect(-r * 1.5, i * u - u * 0.12, r * 3, u * 0.24); }
      ctx.fillStyle = 'rgba(255,225,140,0.7)';
      const lw = Math.max(0.5, r * 0.035);
      for (let i = -3; i <= 3; i += 2) { ctx.fillRect(i * u - lw / 2, -r * 1.5, lw, r * 3); ctx.fillRect(-r * 1.5, i * u - lw / 2, r * 3, lw); }
      ctx.restore();
    }),

  bauble('ombre', 'Ombré Fade', { color: '#ff9ac1', color2: '#5b2a86', finish: 'gloss' }, [col('color', 'Top'), col('color2', 'Bottom'), finishOpt],
    (ctx, r, o) => {
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, o.color); g.addColorStop(0.15, o.color); g.addColorStop(0.9, o.color2);
      ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
    }),

  bauble('metallic-teal', 'Metallic Teal', { color: '#138a8a' }, [col()],
    (ctx, r, o) => {
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, shade(o.color, 0.55)); g.addColorStop(0.35, shade(o.color, 0.1)); g.addColorStop(0.5, shade(o.color, -0.6));
      g.addColorStop(0.62, shade(o.color, -0.2)); g.addColorStop(1, shade(o.color, 0.35));
      ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.fillStyle = 'rgba(255,240,210,0.35)'; ellipse(ctx, 0, r * 0.03, r, r * 0.06); ctx.fill();
    },
    { shade: { dark: 0.35, rim: 0.8 } }),

  bauble('pearl', 'Pearl', { color: '#f3ece2' }, [col()],
    (ctx, r, o) => {
      fill(ctx, r, o.color);
      let g = ctx.createRadialGradient(r * 0.4, -r * 0.1, 0, r * 0.4, -r * 0.1, r * 0.9);
      g.addColorStop(0, 'rgba(255,170,210,0.35)'); g.addColorStop(1, 'rgba(255,170,210,0)');
      ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
      g = ctx.createRadialGradient(-r * 0.3, r * 0.5, 0, -r * 0.3, r * 0.5, r * 0.9);
      g.addColorStop(0, 'rgba(150,200,255,0.35)'); g.addColorStop(1, 'rgba(150,200,255,0)');
      ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
    },
    { shade: { spec: 0.9, matte: true, dark: 0.35, rim: 0.9 } }),

  bauble('glitter-band', 'Glitter Band', { color: '#0f4d3a', color2: '#e0b44c' }, [col('color', 'Base'), col('color2', 'Glitter')],
    (ctx, r, o, t, seed) => {
      fill(ctx, r, o.color);
      const edge = (y0) => (x) => y0 + Math.sqrt(Math.max(0, 1 - (x / r) ** 2)) * r * 0.12;
      const top = edge(-r * 0.28), bot = edge(r * 0.22);
      const band = new Path2D();
      band.moveTo(-r, top(-r)); for (let x = -r; x <= r; x += r / 10) band.lineTo(x, top(x));
      for (let x = r; x >= -r; x -= r / 10) band.lineTo(x, bot(x)); band.closePath();
      ctx.fillStyle = shade(o.color2, -0.1); ctx.fill(band);
      ctx.save(); ctx.clip(band); glitterDots(ctx, r, o.color2, seed, t, 2.2); ctx.restore();
      ctx.strokeStyle = shade(o.color2, 0.3); ctx.lineWidth = Math.max(0.6, r * 0.05); ctx.stroke(band);
    }),

  bauble('holly-painted', 'Hand-painted Holly', { color: '#f4ead6', color2: '#2f6b3a' }, [col('color', 'Base'), col('color2', 'Leaves')],
    (ctx, r, o) => {
      fill(ctx, r, o.color);
      ctx.save(); ctx.translate(-r * 0.05, r * 0.1);
      for (const [a, len] of [[-2.6, 0.75], [-0.4, 0.8], [0.9, 0.6]]) { ctx.save(); ctx.rotate(a); hollyLeaf(ctx, r * len, r * 0.22, o.color2); ctx.restore(); }
      for (const [x, y] of [[0, 0], [r * 0.14, -r * 0.08], [r * 0.03, -r * 0.17]]) {
        const g = ctx.createRadialGradient(x - r * 0.03, y - r * 0.03, 0, x, y, r * 0.1);
        g.addColorStop(0, '#ff6b6b'); g.addColorStop(1, '#a3101c'); ctx.fillStyle = g; circle(ctx, x, y, r * 0.09); ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = '#c99a3c'; ctx.lineWidth = Math.max(0.6, r * 0.05);
      ellipse(ctx, 0, -r * 0.62, r * 0.8, r * 0.12); ctx.stroke();
    },
    { shade: { spec: 0.85 } }),

  bauble('teardrop', 'Teardrop Finial', { color: '#b0182c', color2: '#e3b65a' }, [col('color', 'Colour'), col('color2', 'Accent')],
    (ctx, r, o) => {
      const g = ctx.createLinearGradient(-r, 0, r, 0);
      g.addColorStop(0, shade(o.color, -0.5)); g.addColorStop(0.3, shade(o.color, 0.3)); g.addColorStop(0.55, o.color); g.addColorStop(1, shade(o.color, -0.6));
      ctx.fillStyle = g; ctx.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 3);
      ctx.strokeStyle = rgba(o.color2, 0.9); ctx.lineWidth = Math.max(0.6, r * 0.05);
      for (const k of [-0.55, -0.2, 0.2, 0.55]) { ctx.beginPath(); ctx.moveTo(k * r * 0.95, -r); ctx.quadraticCurveTo(k * r * 1.25, r * 0.2, 0, r * 1.55); ctx.stroke(); }
      ctx.lineWidth = Math.max(0.8, r * 0.09);
      for (const y of [-r * 0.05, r * 0.65]) { ctx.beginPath(); ctx.ellipse(0, y, r * (y < 0 ? 0.78 : 0.42), r * 0.1, 0, 0, Math.PI); ctx.stroke(); }
    },
    {
      shape: (ctx, r) => { ctx.beginPath(); ctx.moveTo(0, -r * 0.92); ctx.bezierCurveTo(r * 1.0, -r * 0.92, r * 0.95, r * 0.35, 0, r * 1.6); ctx.bezierCurveTo(-r * 0.95, r * 0.35, -r * 1.0, -r * 0.92, 0, -r * 0.92); },
      top: -0.92,
    }),

  bauble('sequin', 'Sequin', { color: '#b31b5a' }, [col()],
    (ctx, r, o, t, seed) => {
      fill(ctx, r, shade(o.color, -0.55));
      const R = rng(seed), rows = 9;
      for (let i = 0; i <= rows; i++) {
        const lat = -Math.PI / 2 + (i / rows) * Math.PI, n = Math.max(1, Math.round(Math.cos(lat) * 18));
        for (let j = 0; j < n; j++) {
          const lon = -Math.PI / 2 + ((j + (i % 2) * 0.5) / n) * Math.PI * 2;
          const p = proj(lat, lon, r);
          if (p.z < 0.02) continue;
          const s = r * 0.13, ph = R() * 40, tw = twinkle(t, ph, 1.1, 8);
          const lit = Math.max(-0.5, Math.min(0.8, -p.y / r * 0.35 - p.x / r * 0.25 + (R() - 0.5) * 0.5 + tw));
          ctx.fillStyle = lit > 0.7 ? '#fff6e8' : shade(o.color, lit);
          ellipse(ctx, p.x, p.y, s * Math.max(0.3, Math.cos(lon)), s * Math.max(0.3, Math.cos(lat) * 0.6 + 0.4), 0); ctx.fill();
          ctx.strokeStyle = shade(o.color, -0.6, 0.5); ctx.lineWidth = Math.max(0.3, r * 0.015); ctx.stroke();
        }
      }
    },
    { shade: { spec: 0.6 } }),
];

// ======================= 3D =======================
// Unit layout (scaled by item.size): hanger loop at the origin, cap below, body hanging down (−Y), pushed out (+Z).
const W = 512, H = 256; // equirectangular pattern canvases: x = longitude, y = latitude (top = north pole)
const FIN3 = {
  gloss: { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 },
  satin: { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 },
  matte: { roughness: 0.9, clearcoat: 0 },
};
const CY = -1.34; // sphere centre (unit radius)
const sphereGeo = () => geo('b-sphere', () => new THREE.SphereGeometry(1, 48, 32));
const capGeo = () => geo('b-cap', () => new THREE.CylinderGeometry(0.2, 0.21, 0.24, 20).translate(0, -0.3, 0));

/** Run fn at x, x−W, x+W so drawings wrap around the sphere seam. */
const wrapX = (c, x, fn) => { for (const dx of [-W, 0, W]) { c.save(); c.translate(x + dx, 0); fn(); c.restore(); } };
/** Fibonacci points over the whole sphere as canvas coords + latitude. */
function fibAll(n, cb) {
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2, lat = Math.asin(y), lon = (i * ga) % TAU;
    cb((lon / TAU) * W, (0.5 - lat / Math.PI) * H, lat, i);
  }
}
const stretch = (lat) => Math.min(4, 1 / Math.max(0.25, Math.cos(lat)));
function helixBands(c, n, width, slope, color, stroke) {
  for (let i = 0; i < n; i++) {
    const x0 = (i / n) * W;
    wrapX(c, x0, () => {
      c.beginPath(); c.moveTo(-slope * H / 2, 0); c.lineTo(-slope * H / 2 + width, 0); c.lineTo(slope * H / 2 + width, H); c.lineTo(slope * H / 2, H); c.closePath();
      c.fillStyle = color; c.fill();
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = 3; c.stroke(); }
    });
  }
}
function crackPaint(c, style, lw) {
  const R = rng(4242);
  c.strokeStyle = style; c.lineCap = 'round'; c.lineJoin = 'round';
  const crack = (x, y, a, len, w, depth) => {
    c.lineWidth = w; c.beginPath(); c.moveTo(x, y);
    for (let i = 0; i < 8; i++) {
      a += (R() - 0.5) * 1.1; x += Math.cos(a) * len / 8; y += Math.sin(a) * len / 8 * 0.6; c.lineTo(x, y);
      if (depth < 2 && R() < 0.35) { c.stroke(); crack(x, y, a + (R() < 0.5 ? 1 : -1) * (0.6 + R() * 0.6), len * 0.45, w * 0.6, depth + 1); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); }
    }
    c.stroke();
  };
  const starts = [[0, 110, 0.15, 560, lw], [150, 30, 1.2, 260, lw * 0.7], [330, 210, -1.1, 280, lw * 0.7], [260, 70, 0.4, 300, lw * 0.8]];
  for (const [x, y, a, len, w] of starts) crack(x, y, a, len, w, 0);
}

/** Pattern painters: (ctx, o) → paints the colour map. mask(ctx, o) paints metal areas white (metalnessMap). */
const PAINT = {
  'candy-stripe': { map: (c, o) => { c.fillStyle = o.color2; c.fillRect(0, 0, W, H); helixBands(c, 8, W / 8 * 0.42, 1.1, o.color); } },
  'polka-dot': { map: (c, o) => { c.fillStyle = o.color; c.fillRect(0, 0, W, H); c.fillStyle = o.color2; fibAll(90, (x, y, lat) => wrapX(c, x, () => { ellipse(c, 0, y, 10 * stretch(lat), 10); c.fill(); })); } },
  kintsugi: {
    map: (c, o) => { c.fillStyle = o.color; c.fillRect(0, 0, W, H); crackPaint(c, o.color2, 6); },
    mask: (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); crackPaint(c, '#fff', 6); },
  },
  swirl: { map: (c, o) => { c.fillStyle = o.color2; c.fillRect(0, 0, W, H); helixBands(c, 3, W / 3 * 0.45, 2.4, o.color, '#e2bd62'); } },
  'snowflake-print': {
    map: (c, o) => {
      c.fillStyle = o.color; c.fillRect(0, 0, W, H); c.strokeStyle = o.color2;
      fibAll(26, (x, y, lat, i) => wrapX(c, x, () => { c.translate(0, y); c.scale(stretch(lat), 1); c.rotate(i); flake(c, i % 3 ? 11 : 17, 2.2); }));
    },
  },
  tartan: {
    map: (c, o) => {
      c.fillStyle = o.color; c.fillRect(0, 0, W, H);
      const u = W / 16, v = H / 8;
      c.fillStyle = rgba(o.color2, 0.55);
      for (let i = 0; i < 16; i += 2) c.fillRect(i * u + u * 0.1, 0, u * 0.8, H);
      for (let j = 0; j < 8; j += 2) c.fillRect(0, j * v + v * 0.1, W, v * 0.8);
      c.fillStyle = 'rgba(0,0,0,0.25)';
      for (let i = 0; i < 16; i += 2) c.fillRect(i * u + u * 0.38, 0, u * 0.24, H);
      for (let j = 0; j < 8; j += 2) c.fillRect(0, j * v + v * 0.38, W, v * 0.24);
      c.fillStyle = 'rgba(255,225,140,0.75)';
      for (let i = 1; i < 16; i += 2) c.fillRect(i * u + u * 0.45, 0, 2, H);
      for (let j = 1; j < 8; j += 2) c.fillRect(0, j * v + v * 0.45, W, 2);
    },
  },
  ombre: { map: (c, o) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, o.color); g.addColorStop(0.2, o.color); g.addColorStop(0.9, o.color2); c.fillStyle = g; c.fillRect(0, 0, W, H); } },
  'glitter-band': {
    map: (c, o) => {
      c.fillStyle = o.color; c.fillRect(0, 0, W, H);
      c.fillStyle = o.color2; c.fillRect(0, H * 0.4, W, H * 0.2);
      const R = rng(9);
      for (let i = 0; i < 2600; i++) { c.fillStyle = shade(o.color2, R() < 0.5 ? 0.55 : -0.4); c.fillRect(R() * W, H * 0.4 + R() * H * 0.2, 1.5, 1.5); }
      c.fillStyle = shade(o.color2, 0.35); c.fillRect(0, H * 0.4 - 2, W, 3); c.fillRect(0, H * 0.6 - 1, W, 3);
    },
    mask: (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.fillRect(0, H * 0.4 - 2, W, H * 0.2 + 4); },
  },
  'holly-painted': {
    map: (c, o) => {
      c.fillStyle = o.color; c.fillRect(0, 0, W, H);
      for (const x0 of [0, W / 4, W / 2, (3 * W) / 4]) wrapX(c, x0 + 40, () => {
        c.translate(0, H * 0.55);
        c.scale(1.5, 1.5);
        for (const [a, len] of [[-2.6, 58], [-0.4, 62], [0.9, 46]]) { c.save(); c.rotate(a); hollyLeaf(c, len, 17, o.color2); c.restore(); }
        for (const [x, y] of [[0, 0], [11, -6], [2, -13]]) { const g = c.createRadialGradient(x - 2, y - 2, 0, x, y, 8); g.addColorStop(0, '#ff6b6b'); g.addColorStop(1, '#a3101c'); c.fillStyle = g; circle(c, x, y, 7); c.fill(); }
      });
      c.fillStyle = '#c99a3c'; c.fillRect(0, H * 0.2, W, 4);
    },
    mask: (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.fillRect(0, H * 0.2, W, 4); },
  },
  'mercury-glass': {
    map: (c, o) => {
      c.fillStyle = o.color; c.fillRect(0, 0, W, H);
      const R = rng(31);
      for (let i = 0; i < 70; i++) {
        const x = R() * W, y = R() * H, s = 8 + R() * 34, dark = R() < 0.6;
        wrapX(c, x, () => { const g = c.createRadialGradient(0, y, 0, 0, y, s); g.addColorStop(0, dark ? 'rgba(60,45,25,0.6)' : 'rgba(255,255,250,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-s, y - s, s * 2, s * 2); });
      }
    },
  },
  'frosted-glass': {
    map: (c, o) => {
      c.fillStyle = o.color; c.fillRect(0, 0, W, H);
      const R = rng(5);
      c.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 900; i++) c.fillRect(R() * W, R() * H, 1.5, 1.5);
      c.strokeStyle = '#ffffff';
      fibAll(10, (x, y, lat, i) => wrapX(c, x, () => { c.translate(0, y); c.scale(stretch(lat), 1); flake(c, 22, 3); }));
    },
  },
  teardrop: {
    map: (c, o) => {
      c.fillStyle = o.color; c.fillRect(0, 0, W, H);
      c.fillStyle = o.color2;
      for (let i = 0; i < 8; i++) c.fillRect((i / 8) * W, 0, 4, H);
      for (const y of [0.3, 0.62]) c.fillRect(0, H * y, W, 7);
    },
    mask: (c) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff';
      for (let i = 0; i < 8; i++) c.fillRect((i / 8) * W, 0, 4, H);
      for (const y of [0.3, 0.62]) c.fillRect(0, H * y, W, 7);
    },
  },
};
const optKey = (o) => [o.color, o.color2].join('|');
const patTex = (id, o, which) => canvasTex(`b|${id}|${which}|${which === 'mask' ? '' : optKey(o)}`, W, H, (c) => PAINT[id][which](c, o), which !== 'mask');

/** Material parameters per bauble (unit-less), given its options. */
const MAT = {
  'glossy-red': (o) => ({ color: o.color, ...FIN3[o.finish || 'gloss'] }),
  'matte-navy': (o) => ({ color: o.color, ...FIN3[o.finish || 'matte'] }),
  'glitter-gold': (o) => { const n = glitterNormal(); return { color: o.color, metalness: 0.9, roughness: 0.38, normalMap: n, normalScale: new THREE.Vector2(1.2, 1.2), env: 1.2 }; },
  'candy-stripe': () => ({ ...FIN3.gloss }),
  'polka-dot': (o) => ({ ...FIN3[o.finish || 'gloss'] }),
  disco: (o) => ({ color: o.color, metalness: 1, roughness: 0.04, env: 1.4 }),
  'frosted-glass': (o) => ({ transmission: 0.75, roughness: 0.55, thickness: 1.2, ior: 1.4, attenuationColor: o.color, attenuationDistance: 1.2, sheen: 0.8, sheenColor: '#ffffff', sheenRoughness: 0.5 }),
  kintsugi: () => ({ roughness: 0.35, metalness: 1, clearcoat: 0.6 }),
  swirl: () => ({ ...FIN3.gloss }),
  'snowflake-print': () => ({ ...FIN3.satin }),
  'mercury-glass': () => ({ metalness: 1, roughness: 0.22, env: 1.2 }),
  tartan: (o) => ({ ...FIN3[o.finish || 'satin'] }),
  ombre: (o) => ({ ...FIN3[o.finish || 'gloss'] }),
  'metallic-teal': (o) => ({ color: o.color, metalness: 1, roughness: 0.16, env: 1.3 }),
  pearl: (o) => ({ color: new THREE.Color(o.color).multiplyScalar(0.8), roughness: 0.32, iridescence: 1, iridescenceIOR: 2.0, iridescenceThicknessRange: [300, 700], sheen: 0.5, sheenColor: '#ffc8e4', clearcoat: 0.8, clearcoatRoughness: 0.15, env: 0.8 }),
  'glitter-band': () => ({ roughness: 0.3, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.05 }),
  'holly-painted': () => ({ roughness: 0.3, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.08 }),
  teardrop: () => ({ roughness: 0.18, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.05 }),
  sequin: (o) => ({ color: new THREE.Color(o.color).multiplyScalar(0.35), roughness: 0.6 }),
  'snow-globe': () => ({ transmission: 1, roughness: 0.02, thickness: 0.15, ior: 1.45, color: '#f4fbff', clearcoat: 1, env: 1.2 }),
};

// --- special geometries ---
const teardropGeo = () => geo('b-tear', () => {
  const pts = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(new THREE.Vector2(0.92 * Math.sin(Math.PI * Math.pow(t, 1.94)) + (i === 0 || i === 40 ? 0 : 0.001), -2.55 * (1 - t))); }
  return new THREE.LatheGeometry(pts, 40);
});
/** Mirror tiles: one flat quad per lat/lon cell with a gap for the grout and a jittered normal so tiles flash individually. */
const discoGeo = () => geo('b-disco', () => {
  const pos = [], nor = [], R = rng(77), rows = 14, gap = 0.012;
  const P = (lat, lon) => new THREE.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
  for (let i = 0; i < rows; i++) {
    const la0 = -Math.PI / 2 + (i / rows) * Math.PI + gap, la1 = la0 + Math.PI / rows - gap * 2, cols = Math.max(5, Math.round(Math.cos((la0 + la1) / 2) * 30));
    for (let j = 0; j < cols; j++) {
      const lo0 = (j / cols) * TAU + gap, lo1 = lo0 + TAU / cols - gap * 2;
      const a = P(la0, lo0), b = P(la0, lo1), c = P(la1, lo1), d = P(la1, lo0);
      const n = P((la0 + la1) / 2, (lo0 + lo1) / 2).add(new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(0.12)).normalize();
      for (const v of [a, b, c, a, c, d]) { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
});
const sequinGeo = () => geo('b-sequin', () => new THREE.CircleGeometry(0.15, 10).translate(0, 0, 1.0));

function build3d(id, it, env) {
  const o = it.opts, root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.position.z = 0.45;
  const p = MAT[id](o);
  if (PAINT[id]) {
    p.map = patTex(id, o, 'map');
    if (PAINT[id].mask) p.metalnessMap = patTex(id, o, 'mask');
    else if (p.metalness == null) p.metalness = 0;
  }
  const m = mat(root, env, p);
  // cap + loop
  const metal = mat(root, env, { color: CAPS[o.cap] || CAPS.gold, metalness: 1, roughness: 0.28 }, THREE.MeshStandardMaterial);
  const loop = new THREE.Mesh(loopGeo(), metal);
  loop.position.y = -0.08;
  const cap = new THREE.Mesh(capGeo(), metal);
  body.add(loop, cap);
  const seed = hash(id) + (it.id | 0) * 977;
  const c = new THREE.Vector3(0, CY, 0);

  if (id === 'teardrop') {
    const mesh = new THREE.Mesh(teardropGeo(), m);
    mesh.position.y = -0.36;
    const tipM = mat(root, env, { color: o.color2, metalness: 1, roughness: 0.2 }, THREE.MeshStandardMaterial);
    const tip = new THREE.Mesh(sphereGeo(), tipM);
    tip.scale.setScalar(0.1); tip.position.y = -2.93;
    body.add(mesh, tip);
  } else if (id === 'disco') {
    const tiles = new THREE.Mesh(discoGeo(), m), grout = new THREE.Mesh(sphereGeo(), mat(root, env, { color: '#202024', roughness: 0.8 }, THREE.MeshStandardMaterial));
    tiles.position.copy(c); grout.position.copy(c); grout.scale.setScalar(0.985);
    body.add(tiles, grout);
    addGlints(body, 7, seed, 1, c, 0.8);
  } else if (id === 'sequin') {
    const base = new THREE.Mesh(sphereGeo(), m);
    base.position.copy(c); base.scale.setScalar(0.97);
    const fib = [], n = 240, ga = Math.PI * (3 - Math.sqrt(5)), R = rng(seed);
    const sm = mat(root, env, { color: o.color, metalness: 0.85, roughness: 0.18, side: THREE.DoubleSide, env: 1.2 }, THREE.MeshStandardMaterial);
    const inst = new THREE.InstancedMesh(sequinGeo(), sm, n), q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), dir = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.5) / n) * 2, rr = Math.sqrt(1 - y * y), a = i * ga;
      dir.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
      q.setFromUnitVectors(Z, dir).multiply(new THREE.Quaternion().setFromEuler(e.set((R() - 0.5) * 0.5, (R() - 0.5) * 0.5, 0)));
      inst.setMatrixAt(i, m4.compose(c, q, new THREE.Vector3(1, 1, 1)));
    }
    body.add(base, inst);
    addGlints(body, 6, seed, 1, c, 0.6);
  } else if (id === 'snow-globe') {
    const shell = new THREE.Mesh(sphereGeo(), m);
    shell.position.copy(c);
    const inner = new THREE.Group();
    inner.position.copy(c);
    const snowM = mat(root, env, { color: '#ffffff', roughness: 0.9 }, THREE.MeshStandardMaterial);
    const drift = new THREE.Mesh(geo('b-drift', () => new THREE.SphereGeometry(0.9, 32, 12, 0, TAU, Math.PI * 0.62, Math.PI * 0.38)), snowM);
    const lid = new THREE.Mesh(geo('b-driftTop', () => new THREE.CircleGeometry(0.73, 32).rotateX(-Math.PI / 2).translate(0, -0.56, 0)), snowM);
    const treeM = mat(root, env, { color: o.color, roughness: 0.7 }, THREE.MeshStandardMaterial);
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(geo('b-cone', () => new THREE.ConeGeometry(1, 1, 12)), treeM);
      cone.scale.set(0.34 - i * 0.08, 0.32, 0.34 - i * 0.08); cone.position.y = -0.38 + i * 0.2;
      inner.add(cone);
    }
    const star = new THREE.Mesh(sphereGeo(), mat(root, env, { color: '#ffd34d', emissive: '#ffb020', glow: 2 }, THREE.MeshStandardMaterial));
    star.scale.setScalar(0.05); star.position.y = 0.12;
    const flakes = new THREE.InstancedMesh(geo('b-flake', () => new THREE.IcosahedronGeometry(0.03, 0)), snowM, 36);
    flakes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const R = rng(seed), data = [];
    for (let i = 0; i < 36; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 0.6; data.push([Math.cos(a) * d, Math.sin(a) * d, R(), 0.06 + R() * 0.1, 0.6 + R() * 0.8]); }
    flakes.userData.snow = data;
    inner.add(drift, lid, star, flakes);
    root.userData.snow = flakes;
    body.add(inner, shell);
  } else {
    const mesh = new THREE.Mesh(sphereGeo(), m);
    mesh.position.copy(c);
    body.add(mesh);
    if (id === 'glitter-gold') addGlints(body, 8, seed, 1, c, 0.7);
    if (id === 'glitter-band') addGlints(body, 6, seed, 1, c, 0.6, (q) => Math.abs(q.y) < 0.28);
    if (id === 'kintsugi') addGlints(body, 3, seed, 1, c, 0.5);
  }
  root.scale.setScalar(it.size);
  return root;
}

const _m4 = new THREE.Matrix4();
function update3d(obj, it, env) {
  tick(obj, env);
  const flakes = obj.userData.snow;
  if (flakes) {
    const t = env.t || 0;
    flakes.userData.snow.forEach(([x, z, ph, sp, s], i) => {
      const y = 0.55 - ((ph + t * sp) % 1) * 1.05;
      _m4.makeScale(s, s, s).setPosition(x + Math.sin(t * 1.3 + ph * 9) * 0.05, y, z);
      flakes.setMatrixAt(i, _m4);
    });
    flakes.instanceMatrix.needsUpdate = true;
  }
}
