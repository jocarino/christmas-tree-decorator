import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const IMAGE = fileURLToPath(new URL('./fixtures/test-image.png', import.meta.url));
const CATS = ['baubles', 'lights', 'ornaments', 'toppers', 'extras'];

/** Screen position of a point on the tree, v = 0 (tip) .. 1 (base), u = -1..1 across. */
async function treePoint(page, v = 0.6, u = 0) {
  return page.evaluate(([v, u]) => {
    const g = __game.getGeom();
    return __game.toClient(g.cx + u * g.halfWidthAt(v) * 0.6, g.topY + v * g.height);
  }, [v, u]);
}

async function dragTo(page, locator, to) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 20, box.y - 20, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

/** Wait for the per-phase camera to settle so screen <-> scene mapping is stable. */
const settle = (page) => page.waitForTimeout(900);

function trackErrors(page) {
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

async function unlockAllViaHunt(page) {
  await page.getByTestId('to-find').click();
  await settle(page);
  for (let i = 0; i < 5; i++) {
    // follow the hint: the hinted spot is the first not-yet-found one
    const hint = await page.getByTestId('hint').textContent();
    const target = await page.evaluate(() => {
      const s = __game.ROOM_SPOTS.find((s) => !__game.state.spots[s.id]);
      return { ...__game.toClient(s.x + s.w / 2, s.y + s.h / 2), hint: s.hint, category: s.category };
    });
    expect(hint).toContain(target.hint);
    await page.mouse.click(target.x, target.y);
    const box = page.getByTestId('box');
    await expect(box).toBeVisible();
    await box.click();
    const unpack = page.getByTestId('unpack');
    await expect(unpack).toBeEnabled({ timeout: 5000 });
    await expect(unpack).toBeVisible();
    await unpack.click();
    await expect(box).toBeHidden();
    expect(await page.evaluate((c) => __game.state.unlocked[c], target.category)).toBe(true);
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('catalogue: 20 baubles and 20 lights, every decoration renders', async ({ page }) => {
  const errors = trackErrors(page);
  const report = await page.evaluate(() => {
    const { catalog } = __game;
    const geom = __game.getGeom();
    const painted = (ctx, w, h) => {
      const px = ctx.getImageData(0, 0, w, h).data;
      let n = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 20) n++;
      return n;
    };
    const out = { counts: {}, blankIcon: [], blankDraw: [] };
    for (const t of catalog.all) {
      out.counts[t.category] = (out.counts[t.category] || 0) + 1;
      // tray icon
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const ctx = c.getContext('2d');
      ctx.translate(64, 64);
      t.icon(ctx, 104, 1.3);
      if (painted(ctx, 128, 128) < 150) out.blankIcon.push(t.category + '/' + t.id);
      // the real in-scene draw(), every pass, onto a scene-sized canvas
      const item = { id: 999, cat: t.category, type: t.id, kind: t.kind || 'point', anchor: t.anchor || 'tree', rot: 0, scale: 1,
        size: t.size || 26, opts: structuredClone(t.opts || {}), mode: 'spiral', points: [] };
      const sc = document.createElement('canvas');
      sc.width = 1600; sc.height = 1000;
      const sctx = sc.getContext('2d');
      for (const pass of ['back', 'front', ...(t.glow ? ['glow'] : [])]) {
        const env = { t: 1.3, dt: 0.016, dark: 1, tree: __game.state.tree, geom, pass, selected: null, phase: 'decorate',
          getImage: __game.getImage, strandPath: __game.strandPath, resample: __game.resample };
        sctx.save();
        if (item.kind !== 'strand') { sctx.translate(800, 500); }
        t.draw(sctx, item, env);
        sctx.restore();
      }
      if (painted(sctx, 1600, 1000) < 150) out.blankDraw.push(t.category + '/' + t.id);
    }
    out.ids = { baubles: catalog.inCategory('baubles').map((t) => t.id), lights: catalog.inCategory('lights').map((t) => t.id) };
    return out;
  });
  expect(report.counts.baubles).toBe(20);
  expect(report.counts.lights).toBe(20);
  expect(new Set(report.ids.baubles).size).toBe(20);
  expect(new Set(report.ids.lights).size).toBe(20);
  expect(report.counts.ornaments).toBeGreaterThanOrEqual(10);
  expect(report.counts.toppers).toBeGreaterThanOrEqual(5);
  expect(report.counts.extras).toBeGreaterThanOrEqual(10);
  expect(report.blankIcon).toEqual([]);
  expect(report.blankDraw).toEqual([]);
  expect(errors).toEqual([]);
});

test('every bauble and light type can be placed from the tray and draws on the tree', async ({ page }) => {
  const errors = trackErrors(page);
  await unlockAllViaHunt(page);
  await page.getByTestId('night').click();
  await settle(page);
  const clip = await page.evaluate(() => {
    const g = __game.getGeom(), a = __game.toClient(g.cx - g.width / 2, g.topY), b = __game.toClient(g.cx + g.width / 2, g.baseY);
    return { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y };
  });
  const bare = await page.screenshot({ clip });
  for (const cat of ['baubles', 'lights']) {
    await page.locator(`.tray-tab[data-cat=${cat}]`).click();
    const thumbs = page.locator(`[data-testid=tray-item][data-cat=${cat}]`);
    await expect(thumbs).toHaveCount(20);
    for (let i = 0; i < 20; i++) {
      const before = await page.evaluate(() => __game.state.items.length);
      await thumbs.nth(i).click(); // click = hang somewhere on the tree
      expect(await page.evaluate(() => __game.state.items.length)).toBe(before + 1);
    }
  }
  expect(await page.evaluate(() => __game.state.items.filter((i) => i.cat === 'lights').length)).toBe(20);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/all-baubles-and-lights-night.png' });
  // the decorations really draw: the tree region differs a lot from the bare tree in the same pose
  const decorated = await page.screenshot({ clip });
  expect(decorated.equals(bare)).toBe(false);
  expect(Math.abs(decorated.length - bare.length) / bare.length).toBeGreaterThan(0.02);
  expect(errors).toEqual([]);
});

test('full game flow driven by the mouse', async ({ page }) => {
  const errors = trackErrors(page);
  const s = () => page.evaluate(() => JSON.parse(JSON.stringify(__game.state)));

  // --- 1. customise the tree ---
  await page.locator('[data-tree-type=spruce], [data-tree-type]').nth(1).click();
  const typeAfter = (await s()).tree.type;
  expect(typeAfter).not.toBe('fir');
  for (const [key, frac] of [['height', 0.95], ['width', 0.2], ['density', 0.9], ['snow', 0.8]]) {
    const slider = page.locator(`input[data-tree=${key}]`);
    const b = await slider.boundingBox();
    await page.mouse.click(b.x + b.width * frac, b.y + b.height / 2);
  }
  let tree = (await s()).tree;
  expect(tree.height).toBeGreaterThan(0.85);
  expect(tree.width).toBeLessThan(0.55);
  expect(tree.density).toBeGreaterThan(0.8);
  expect(tree.snow).toBeGreaterThan(0.6);
  await page.locator('.swatch').nth(7).click(); // pink-ish swatch
  await page.locator('input[data-tree=color]').fill('#3366cc');
  expect((await s()).tree.color).toBe('#3366cc');
  await page.locator('select[data-tree=pot]').selectOption({ index: 2 });
  expect((await s()).tree.pot).not.toBe('terracotta');
  await page.screenshot({ path: 'test-results/flow-1-tree.png' });

  // --- 2. follow the hints, open the boxes ---
  await unlockAllViaHunt(page);
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'decorate');
  await settle(page);
  await page.screenshot({ path: 'test-results/flow-2-decorate.png' });

  // --- 3. drag one of each category onto the tree ---
  for (const [i, cat] of CATS.entries()) {
    await page.locator(`.tray-tab[data-cat=${cat}]`).click();
    const thumb = page.locator(`[data-testid=tray-item][data-cat=${cat}]`).first();
    const isFloor = await page.evaluate((c) => __game.catalog.inCategory(c)[0].anchor === 'floor', cat);
    const to = isFloor ? await page.evaluate(() => __game.toClient(700, 860)) : await treePoint(page, 0.45 + i * 0.08, i % 2 ? 0.5 : -0.5);
    await dragTo(page, thumb, to);
    const n = await page.evaluate((c) => __game.state.items.filter((it) => it.cat === c).length, cat);
    expect(n, `dragged a ${cat}`).toBe(1);
  }
  // an extra floor item (present) and the tree skirt
  await page.locator('.tray-tab[data-cat=extras]').click();
  const present = page.locator('[data-testid=tray-item][data-cat=extras][data-type^=present]').first();
  await dragTo(page, present, await page.evaluate(() => __game.toClient(980, 870)));
  expect((await s()).items.some((i) => i.type.startsWith('present'))).toBe(true);

  // --- lights: switch patterns ---
  await page.locator('.tray-tab[data-cat=lights]').click();
  await dragTo(page, page.locator('[data-testid=tray-item][data-cat=lights]').nth(2), await treePoint(page, 0.5));
  const patternSel = page.locator('#inspector select[data-opt=pattern]');
  await expect(patternSel).toBeVisible();
  const patterns = await patternSel.locator('option').evaluateAll((os) => os.map((o) => o.value));
  expect(patterns.length).toBeGreaterThanOrEqual(7);
  for (const p of ['chase', 'twinkle', 'rainbow']) {
    if (!patterns.includes(p)) continue;
    await patternSel.selectOption(p);
    const sel = await page.evaluate(() => __game.state.items.find((i) => i.id === __game.ui.selectedId).opts.pattern);
    expect(sel).toBe(p);
  }
  await page.getByTestId('all-pattern').selectOption(patterns[patterns.length - 1]);
  expect((await s()).items.filter((i) => i.cat === 'lights').every((i) => i.opts.pattern === patterns[patterns.length - 1])).toBe(true);

  // --- draw a custom light path ---
  await page.getByTestId('draw-path').click();
  const a = await treePoint(page, 0.3, -0.8), b = await treePoint(page, 0.7, 0.8);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 15 });
  await page.mouse.up();
  const pathItem = await page.evaluate(() => __game.state.items.find((i) => i.id === __game.ui.selectedId));
  expect(pathItem.mode).toBe('path');
  expect(pathItem.points.length).toBeGreaterThan(3);

  // --- flat ornament with an uploaded image ---
  await page.locator('.tray-tab[data-cat=ornaments]').click();
  await dragTo(page, page.locator('[data-testid=tray-item][data-cat=ornaments]').first(), await treePoint(page, 0.75, 0.3));
  await page.locator('#inspector input[type=file][data-opt=image]').setInputFiles(IMAGE);
  await expect.poll(() => page.evaluate(() => {
    const it = __game.state.items.find((i) => i.id === __game.ui.selectedId);
    return it?.opts.image?.slice(0, 11);
  })).toBe('data:image/');
  const fitSel = page.locator('#inspector select[data-opt=fit]');
  if (await fitSel.count()) await fitSel.selectOption({ index: 1 });
  await page.screenshot({ path: 'test-results/flow-3-ornament-image.png' });

  // --- topper snaps to the tip and is unique ---
  await page.locator('.tray-tab[data-cat=toppers]').click();
  const toppers = page.locator('[data-testid=tray-item][data-cat=toppers]');
  await dragTo(page, toppers.nth(1), await treePoint(page, 0.5));
  await dragTo(page, toppers.nth(2), await treePoint(page, 0.2));
  const tops = (await s()).items.filter((i) => i.cat === 'toppers');
  expect(tops.length).toBe(1);
  const tipDist = await page.evaluate((id) => {
    const it = __game.state.items.find((i) => i.id === id), g = __game.getGeom(), p = __game.itemPos(it);
    return Math.hypot(p.x - g.cx, p.y - g.topY);
  }, tops[0].id);
  expect(tipDist).toBeLessThan(1);

  // --- select, move, rotate, scale, delete, undo ---
  const bauble = (await s()).items.find((i) => i.cat === 'baubles');
  const pos = await page.evaluate((id) => {
    const it = __game.state.items.find((i) => i.id === id), p = __game.itemPos(it);
    return __game.toClient(p.x, p.y);
  }, bauble.id);
  await page.keyboard.press('Escape');
  await page.mouse.click(pos.x, pos.y);
  expect(await page.evaluate(() => __game.ui.selectedId)).toBe(bauble.id);
  await page.mouse.move(pos.x, pos.y);
  await page.mouse.down();
  await page.mouse.move(pos.x + 25, pos.y + 15, { steps: 6 });
  await page.mouse.up();
  const moved = (await s()).items.find((i) => i.id === bauble.id);
  expect(Math.abs(moved.u - bauble.u) + Math.abs(moved.v - bauble.v)).toBeGreaterThan(0.01);
  const rot = page.locator('#inspector input[data-opt=rot]');
  const rb = await rot.boundingBox();
  await page.mouse.click(rb.x + rb.width * 0.8, rb.y + rb.height / 2);
  expect((await s()).items.find((i) => i.id === bauble.id).rot).not.toBe(0);
  await page.mouse.move(pos.x + 25, pos.y + 15);
  await page.mouse.wheel(0, -300);
  expect((await s()).items.find((i) => i.id === bauble.id).scale).toBeGreaterThan(1);
  const count = (await s()).items.length;
  await page.getByTestId('delete').click();
  expect((await s()).items.length).toBe(count - 1);
  await page.getByTestId('undo').click();
  expect((await s()).items.length).toBe(count);

  // --- room lights off, photo download, save & load ---
  await page.getByTestId('night').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/flow-4-night.png' });
  const download = page.waitForEvent('download');
  await page.getByTestId('screenshot').click();
  expect((await download).suggestedFilename()).toMatch(/\.png$/);
  await page.getByRole('button', { name: /Save/ }).click();
  const saved = (await s()).items.length;
  await page.reload();
  await page.getByRole('button', { name: /Load/ }).click();
  expect((await s()).items.length).toBe(saved);
  expect((await s()).dark).toBe(true);

  expect(errors).toEqual([]);
});

test('decorations must land on the tree; locked categories explain where to look', async ({ page }) => {
  const errors = trackErrors(page);
  await page.getByRole('button', { name: '3 Decorate' }).click();
  await expect(page.locator('#tray-grid .locked-msg')).toBeVisible();
  await page.evaluate(() => { __game.state.unlocked.baubles = true; });
  await page.locator('.tray-tab[data-cat=baubles]').click();
  await settle(page);
  const off = await page.evaluate(() => __game.toClient(1450, 300)); // wall, far from the tree
  await dragTo(page, page.locator('[data-testid=tray-item]').first(), off);
  expect(await page.evaluate(() => __game.state.items.length)).toBe(0);
  await expect(page.locator('.toast').last()).toContainText(/tree/i);
  expect(errors).toEqual([]);
});
