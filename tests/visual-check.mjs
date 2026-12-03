// Dev helper: renders key game states to PNGs and prints fps + console errors.
// Usage: npx vite preview --port 4175 &  then  node tests/visual-check.mjs http://localhost:4175 <out-dir>
import { chromium } from '@playwright/test';

const [url = 'http://localhost:4175', out = 'test-results'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--use-angle=gl', '--enable-gpu-rasterization'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto(url);
const settle = () => p.waitForFunction(() => __game.isCameraSettled(), null, { timeout: 10000 }).then(() => p.waitForTimeout(400));
const fps = () => p.evaluate(() => new Promise((r) => {
  let n = 0; const t0 = performance.now();
  const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(Math.round(n / 3)); };
  requestAnimationFrame(f);
}));

await settle(); await p.screenshot({ path: `${out}/v-tree.png` });
await p.evaluate(() => __game.setPhase('find')); await settle(); await p.screenshot({ path: `${out}/v-find.png` });
await p.evaluate(() => { ['baubles', 'lights', 'ornaments', 'toppers', 'extras'].forEach((c) => (__game.state.unlocked[c] = true)); __game.setPhase('decorate'); });
await settle();
await p.evaluate(() => {
  const g = __game, C = g.catalog;
  g.placeItem(C.get('extras', 'tree-skirt'), {});
  g.placeItem(C.get('lights', 'multi-mini'), {});
  g.placeItem(C.get('extras', 'tinsel-gold'), {});
  C.inCategory('baubles').forEach((t) => g.placeItem(t, g.randomPoint(t)));
  C.inCategory('ornaments').slice(0, 5).forEach((t) => g.placeItem(t, g.randomPoint(t)));
  ['candy-cane', 'pinecone', 'icicle', 'red-bow'].forEach((id) => g.placeItem(C.get('extras', id), g.randomPoint()));
  g.placeItem(C.get('toppers', 'star5'), {});
  ['present-box', 'present-tall', 'hat-box', 'teddy'].forEach((id) => { const t = C.get('extras', id); g.placeItem(t, g.randomPoint(t)); });
  g.select(null);
});
await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/v-decor.png` });
const day = await fps();
await p.evaluate(() => document.querySelector('[data-testid=night]').click());
await p.waitForTimeout(2000); await p.screenshot({ path: `${out}/v-night.png` });
console.log('fps day', day, 'night', await fps(), 'errors', errs);
await b.close();
