import { TAU, shade, rgba, rng, twinkle, circle, ellipse, softShadow, sphereShade, capAndLoop, pointIcon } from './draw-utils.js';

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
    glow: !!cfg.glow, size: 22,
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
