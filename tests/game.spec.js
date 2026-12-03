import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const IMAGE = fileURLToPath(new URL('./fixtures/test-image.png', import.meta.url));
const CATS = ['baubles', 'lights', 'ornaments', 'toppers', 'extras'];

/** Screen position of a point on the tree surface facing the camera. v = 0 (tip) .. 1 (base), da = angle offset (rad). */
const treePoint = (page, v = 0.6, da = 0) => page.evaluate(([v, da]) => __game.treeScreenPoint(v, da), [v, da]);
/** A screen point well inside item `id`: centroid of the pixels near its hook point that hit it. */
const itemPoint = (page, id) => page.evaluate((id) => {
  const c = __game.toClient(__game.itemPos(__game.state.items.find((i) => i.id === id)));
  let sx = 0, sy = 0, n = 0;
  for (let dy = -90; dy <= 90; dy += 6) for (let dx = -90; dx <= 90; dx += 6) {
    if (__game.itemAt(c.x + dx, c.y + dy) === id) { sx += c.x + dx; sy += c.y + dy; n++; }
  }
  return n ? { x: sx / n, y: sy / n } : c;
}, id);
const s = (page) => page.evaluate(() => JSON.parse(JSON.stringify(__game.state)));

async function dragTo(page, locator, to) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 20, box.y - 20, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

/** Wait for the per-phase camera move to finish so screen <-> world mapping is stable. */
const settle = async (page) => {
  await page.waitForFunction(() => __game.isCameraSettled(), null, { timeout: 15_000 });
  await page.waitForTimeout(300);
};

function trackErrors(page) {
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

async function unlockAllViaHunt(page) {
  await page.getByTestId('to-find').click();
  // Jingles' intro note blocks the room until dismissed
  await expect(page.getByTestId('elf-intro').locator('.jingles[data-mood=wink]')).toBeVisible(); // peeking over the note
  await page.getByTestId('elf-intro-go').click();
  await expect(page.getByTestId('elf-intro')).toBeHidden();
  await settle(page);
  // hint ladder: riddle only, then the vaguer nudge, then the glowing arrow
  const elf = page.getByTestId('clue-card').locator('.jingles');
  await expect(elf).toHaveAttribute('data-mood', 'smug');
  expect(await page.evaluate(() => !!__game.ui.pointAt)).toBe(false);
  // clicking empty floor makes him cackle a taunt
  const vp = page.viewportSize();
  await page.mouse.click(vp.width / 2, vp.height - 40);
  await expect(elf).toHaveAttribute('data-mood', 'laugh');
  await expect(page.getByTestId('elf-quip')).toHaveText(/./);
  await expect(elf).toHaveAttribute('data-mood', 'smug', { timeout: 5000 });
  await page.getByTestId('need-hint').click();
  await expect(elf).toHaveAttribute('data-mood', 'grumpy');
  await expect(page.getByTestId('nudge')).toHaveText(/ceiling/);
  await page.getByTestId('need-hint').click();
  await expect(page.getByTestId('need-hint')).toHaveCount(0);
  expect(await page.evaluate(() => __game.ui.pointAt)).toBe(true);
  for (let i = 0; i < 5; i++) {
    // follow the hint: the hinted spot is the first not-yet-found one
    const hint = await page.getByTestId('hint').textContent();
    const target = await page.evaluate(() => {
      const s = __game.ROOM_SPOTS.find((s) => !__game.state.spots[s.id]);
      return { ...__game.spotScreenPoint(s.id), hint: s.hint, category: s.category };
    });
    expect(hint).toContain(target.hint);
    await page.mouse.move(target.x, target.y);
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
    if (i < 4) await expect(page.getByTestId('elf-quip')).toHaveText(/./); // the elf grumbles above the next riddle
  }
  await expect(page.getByTestId('elf-finale').locator('.jingles[data-mood=sulk]')).toBeVisible(); // his wanted poster, stamped CAUGHT
  await page.getByTestId('elf-finale-go').click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('catalogue: 20 baubles and 20 lights, every decoration builds a visible 3D object', async ({ page }) => {
  const errors = trackErrors(page);
  const icons = await page.evaluate(() => {
    const { catalog } = __game;
    const out = { counts: {}, blankIcon: [], noBuild: [] };
    for (const t of catalog.all) {
      out.counts[t.category] = (out.counts[t.category] || 0) + 1;
      if (typeof t.build3d !== 'function') out.noBuild.push(t.category + '/' + t.id);
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const ctx = c.getContext('2d');
      ctx.translate(64, 64);
      t.icon(ctx, 104, 1.3);
      const px = ctx.getImageData(0, 0, 128, 128).data;
      let n = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 20) n++;
      if (n < 150) out.blankIcon.push(t.category + '/' + t.id);
    }
    out.ids = { baubles: catalog.inCategory('baubles').map((t) => t.id), lights: catalog.inCategory('lights').map((t) => t.id) };
    return out;
  });
  expect(icons.counts.baubles).toBe(20);
  expect(icons.counts.lights).toBe(20);
  expect(new Set(icons.ids.baubles).size).toBe(20);
  expect(new Set(icons.ids.lights).size).toBe(20);
  expect(icons.counts.ornaments).toBeGreaterThanOrEqual(10);
  expect(icons.counts.toppers).toBeGreaterThanOrEqual(5);
  expect(icons.counts.extras).toBeGreaterThanOrEqual(10);
  expect(icons.blankIcon).toEqual([]);
  expect(icons.noBuild).toEqual([]);

  // place every type in the 3D scene and check the engine built a non-empty object for it
  await page.evaluate(() => { for (const c of ['baubles', 'lights', 'ornaments', 'toppers', 'extras']) __game.state.unlocked[c] = true; __game.setPhase('decorate'); });
  const tiny = [];
  for (const cat of CATS) {
    const ids = await page.evaluate((cat) => __game.catalog.inCategory(cat).map((t) => t.id), cat);
    for (const id of ids) {
      const itemId = await page.evaluate(([cat, id]) => {
        const g = __game, t = g.catalog.get(cat, id);
        g.state.items = [];
        return g.placeItem(t, t.kind === 'strand' || t.snap ? {} : g.randomPoint(t)).id;
      }, [cat, id]);
      // the engine builds it on its next frame(s); first builds of texture-heavy types can take a while
      const size = await page.evaluate((i) => new Promise((resolve) => {
        const t0 = performance.now();
        const poll = () => { const sz = __game.itemSize(i); if (Math.max(...sz) > 0 || performance.now() - t0 > 3000) resolve(sz); else requestAnimationFrame(poll); };
        poll();
      }), itemId);
      if (Math.max(...size) < 0.02) tiny.push(`${cat}/${id} ${size}`);
    }
  }
  expect(tiny).toEqual([]);
  expect(errors).toEqual([]);
});

test('every bauble and light type can be placed from the tray and draws on the tree', async ({ page }) => {
  const errors = trackErrors(page);
  await unlockAllViaHunt(page);
  await page.getByTestId('night').click();
  await settle(page);
  await page.waitForTimeout(1200); // night fade
  const clip = await page.evaluate(() => {
    const tip = __game.treeScreenPoint(0, 0, 0), l = __game.treeScreenPoint(1, -Math.PI / 2, 1.1), r = __game.treeScreenPoint(1, Math.PI / 2, 1.1);
    const x0 = Math.min(l.x, r.x), x1 = Math.max(l.x, r.x);
    return { x: x0, y: tip.y, width: x1 - x0, height: Math.max(l.y, r.y) - tip.y };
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
  expect((await s(page)).items.filter((i) => i.cat === 'lights').length).toBe(20);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/all-baubles-and-lights-night.png' });
  const decorated = await page.screenshot({ clip });
  expect(decorated.equals(bare)).toBe(false);
  expect(Math.abs(decorated.length - bare.length) / bare.length).toBeGreaterThan(0.02);
  expect(errors).toEqual([]);
});

test('full game flow driven by the mouse', async ({ page }) => {
  const errors = trackErrors(page);

  // --- 1. customise the tree ---
  await page.locator('[data-tree-type=spruce]').click();
  expect((await s(page)).tree.type).toBe('spruce');
  for (const [key, frac] of [['height', 0.95], ['width', 0.2], ['density', 0.9], ['snow', 0.8]]) {
    const slider = page.locator(`input[data-tree=${key}]`);
    const b = await slider.boundingBox();
    await page.mouse.click(b.x + b.width * frac, b.y + b.height / 2);
  }
  const tree = (await s(page)).tree;
  expect(tree.height).toBeGreaterThan(0.85);
  expect(tree.width).toBeLessThan(0.55);
  expect(tree.density).toBeGreaterThan(0.8);
  expect(tree.snow).toBeGreaterThan(0.6);
  await page.locator('.swatch').nth(7).click();
  await page.locator('input[data-tree=color]').fill('#3366cc');
  expect((await s(page)).tree.color).toBe('#3366cc');
  await page.locator('select[data-tree=pot]').selectOption({ index: 2 });
  expect((await s(page)).tree.pot).not.toBe('terracotta');
  await settle(page);
  await page.screenshot({ path: 'test-results/flow-1-tree.png' });

  // the camera orbits: drag on empty space and the view changes
  const cam0 = await page.evaluate(() => __game.floorScreenPoint(1, 0));
  const vp = page.viewportSize();
  await page.mouse.move(vp.width - 80, 300);
  await page.mouse.down();
  await page.mouse.move(vp.width - 280, 300, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const cam1 = await page.evaluate(() => __game.floorScreenPoint(1, 0));
  expect(Math.hypot(cam1.x - cam0.x, cam1.y - cam0.y)).toBeGreaterThan(2);

  // --- 2. follow the hints, open the boxes ---
  await unlockAllViaHunt(page);
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'decorate');
  await settle(page);
  await page.screenshot({ path: 'test-results/flow-2-decorate.png' });

  // --- 3. drag one of each category onto the tree ---
  for (const [i, cat] of CATS.entries()) {
    await page.locator(`.tray-tab[data-cat=${cat}]`).click();
    const thumb = page.locator(`[data-testid=tray-item][data-cat=${cat}]`).first();
    await dragTo(page, thumb, await treePoint(page, 0.45 + i * 0.08, i % 2 ? 0.5 : -0.5));
    const n = await page.evaluate((c) => __game.state.items.filter((it) => it.cat === c).length, cat);
    expect(n, `dragged a ${cat}`).toBe(1);
  }
  // a present onto the floor beside the tree
  await page.locator('.tray-tab[data-cat=extras]').click();
  const present = page.locator('[data-testid=tray-item][data-cat=extras][data-type^=present]').first();
  const fp = await page.evaluate(() => __game.floorScreenPointRel(-1.1, __game.getGeom().maxRadius + 0.35));
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [fp.x, fp.y])).toBe('scene'); // floor beside the tree is visible
  await dragTo(page, present, fp);
  expect((await s(page)).items.some((i) => i.type.startsWith('present'))).toBe(true);

  // --- lights: switch patterns ---
  await page.locator('.tray-tab[data-cat=lights]').click();
  await dragTo(page, page.locator('[data-testid=tray-item][data-cat=lights]').nth(2), await treePoint(page, 0.5));
  const patternSel = page.locator('#inspector select[data-opt=pattern]');
  await expect(patternSel).toBeVisible();
  const patterns = await patternSel.locator('option').evaluateAll((os) => os.map((o) => o.value));
  expect(patterns.length).toBeGreaterThanOrEqual(7);
  for (const p of ['chase', 'twinkle', 'rainbow']) {
    await patternSel.selectOption(p);
    expect(await page.evaluate(() => __game.state.items.find((i) => i.id === __game.ui.selectedId).opts.pattern)).toBe(p);
  }
  const last = patterns[patterns.length - 1];
  await page.getByTestId('all-pattern').selectOption(last);
  expect((await s(page)).items.filter((i) => i.cat === 'lights').every((i) => i.opts.pattern === last)).toBe(true);

  // --- draw a custom light path ---
  await page.locator('[data-testid=tray-item][data-cat=lights]').nth(0).click();
  await page.getByTestId('draw-path').click();
  const a = await treePoint(page, 0.3, -0.7), b = await treePoint(page, 0.75, 0.7);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 15 });
  await page.mouse.up();
  const pathItem = await page.evaluate(() => __game.state.items.find((i) => i.id === __game.ui.selectedId));
  expect(pathItem.mode).toBe('path');
  expect(pathItem.points.length).toBeGreaterThan(3);

  // --- flat ornament with an uploaded image ---
  await page.locator('.tray-tab[data-cat=ornaments]').click();
  await dragTo(page, page.locator('[data-testid=tray-item][data-cat=ornaments]').first(), await treePoint(page, 0.7, 0.25));
  await page.locator('#inspector input[type=file][data-opt=image]').setInputFiles(IMAGE);
  await expect.poll(() => page.evaluate(() => {
    const it = __game.state.items.find((i) => i.id === __game.ui.selectedId);
    return it?.opts.image?.slice(0, 11);
  })).toBe('data:image/');
  await page.locator('#inspector select[data-opt=fit]').selectOption({ index: 1 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/flow-3-ornament-image.png' });

  // --- topper snaps to the tip and is unique ---
  await page.locator('.tray-tab[data-cat=toppers]').click();
  const toppers = page.locator('[data-testid=tray-item][data-cat=toppers]');
  await dragTo(page, toppers.nth(1), await treePoint(page, 0.5));
  await dragTo(page, toppers.nth(2), await treePoint(page, 0.2));
  const tops = (await s(page)).items.filter((i) => i.cat === 'toppers');
  expect(tops.length).toBe(1);
  const tipDist = await page.evaluate((id) => {
    const it = __game.state.items.find((i) => i.id === id), p = __game.itemPos(it);
    return Math.hypot(p.x, p.y - __game.getGeom().topY, p.z);
  }, tops[0].id);
  expect(tipDist).toBeLessThan(0.001);

  // --- select, move, rotate, scale, delete, undo ---
  const bauble = (await s(page)).items.find((i) => i.cat === 'baubles');
  await page.keyboard.press('Escape');
  const pos = await itemPoint(page, bauble.id);
  await page.mouse.click(pos.x, pos.y);
  expect(await page.evaluate(() => __game.ui.selectedId)).toBe(bauble.id);
  await page.mouse.move(pos.x, pos.y);
  await page.mouse.down();
  await page.mouse.move(pos.x + 30, pos.y + 20, { steps: 6 });
  await page.mouse.up();
  const moved = (await s(page)).items.find((i) => i.id === bauble.id);
  expect(Math.abs(moved.a - bauble.a) + Math.abs(moved.v - bauble.v)).toBeGreaterThan(0.01);
  const pos2 = await itemPoint(page, bauble.id);
  await page.mouse.move(pos2.x, pos2.y);
  expect(await page.evaluate(([x, y]) => __game.itemAt(x, y), [pos2.x, pos2.y])).toBe(bauble.id);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(100);
  expect((await s(page)).items.find((i) => i.id === bauble.id).scale).toBeGreaterThan(1);
  const rot = page.locator('#inspector input[data-opt=rot]');
  const rb = await rot.boundingBox();
  await page.mouse.click(rb.x + rb.width * 0.8, rb.y + rb.height / 2);
  expect((await s(page)).items.find((i) => i.id === bauble.id).rot).not.toBe(0);
  const count = (await s(page)).items.length;
  await page.getByTestId('delete').click();
  expect((await s(page)).items.length).toBe(count - 1);
  await page.getByTestId('undo').click();
  expect((await s(page)).items.length).toBe(count);

  // --- room lights off, photo download, save & load ---
  await page.getByTestId('night').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/flow-4-night.png' });
  const download = page.waitForEvent('download');
  await page.getByTestId('screenshot').click(); // opens the group-photo strip
  await page.getByTestId('shutter').click();
  expect((await download).suggestedFilename()).toMatch(/\.png$/);
  await page.getByRole('button', { name: 'Close photo mode' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  const saved = (await s(page)).items.length;
  await page.reload();
  await page.getByRole('button', { name: 'Load' }).click();
  expect((await s(page)).items.length).toBe(saved);
  expect((await s(page)).dark).toBe(true);

  expect(errors).toEqual([]);
});

test('group photo: up to 4 faces stand by the tree and switch group poses together', async ({ page }) => {
  const errors = trackErrors(page);
  const people = () => page.evaluate(() => __game.peopleCount());
  await page.getByTestId('screenshot').click();
  await expect(page.locator('#photo')).toBeVisible();
  await expect(page.locator('#side')).toBeHidden();
  for (let i = 0; i < 4; i++) {
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('face-' + i).click();
    await (await chooser).setFiles(IMAGE);
    // the crop editor opens on upload: drag the photo and zoom, then Done
    const crop = page.getByTestId('face-crop');
    await expect(crop).toBeVisible();
    if (i === 0) {
      const b = await crop.boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2 + 30, { steps: 5 }); await page.mouse.up();
      await page.getByTestId('face-zoom').fill('2.5');
    }
    await page.getByTestId('face-done').click();
    await expect(crop).toBeHidden();
    await expect(page.getByRole('button', { name: `Adjust face ${i + 1}` })).toBeVisible();
  }
  expect(await people()).toBe(4);
  // tapping a face reopens the editor
  await page.getByRole('button', { name: 'Adjust face 1' }).click();
  await expect(page.getByTestId('face-crop')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('face-crop')).toBeHidden();
  for (const name of ['Big cheer', 'Arm in arm', 'Kick line', 'Jump shot', 'Ta-da!']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(250);
    await page.screenshot({ path: `test-results/group-photo-${name.replace(/\W+/g, '').toLowerCase()}.png` });
  }
  await page.getByTestId('pose-random').click();
  await expect(page.locator('.ph-pose[aria-pressed=true]')).not.toHaveText('Ta-da!');
  await page.getByRole('button', { name: 'Remove face 2' }).click();
  expect(await people()).toBe(3);
  const download = page.waitForEvent('download');
  await page.getByTestId('shutter').click();
  expect((await download).suggestedFilename()).toMatch(/\.png$/);
  // phone width: the strip wraps but stays fully on screen, shutter included
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1800); // camera eases to the portrait framing
  const strip = await page.locator('#photo').boundingBox();
  expect(strip.x).toBeGreaterThanOrEqual(0);
  expect(strip.x + strip.width).toBeLessThanOrEqual(390);
  expect(strip.y + strip.height).toBeLessThanOrEqual(844);
  await expect(page.getByTestId('shutter')).toBeInViewport();
  await page.screenshot({ path: 'test-results/group-photo-phone.png' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Close photo mode' }).click();
  expect(await people()).toBe(0);
  await expect(page.locator('#side')).toBeVisible();
  expect(errors).toEqual([]);
});

test('decorations must land on the tree; locked categories explain where to look', async ({ page }) => {
  const errors = trackErrors(page);
  await page.getByRole('button', { name: '3 Decorate' }).click();
  await expect(page.locator('#tray-grid .locked-msg')).toBeVisible();
  await page.evaluate(() => { __game.state.unlocked.baubles = true; });
  await page.locator('.tray-tab[data-cat=baubles]').click();
  await settle(page);
  const off = await page.evaluate(() => __game.treeScreenPoint(0.3, Math.PI / 2, 2.5)); // in mid-air beside the tree
  await dragTo(page, page.locator('[data-testid=tray-item]').first(), off);
  expect(await page.evaluate(() => __game.state.items.length)).toBe(0);
  await expect(page.locator('.toast').last()).toContainText(/tree/i);
  expect(errors).toEqual([]);
});

test('the tree autosaves when you leave and comes back on reload', async ({ page }) => {
  await page.evaluate(() => { const t = __game.catalog.inCategory('baubles')[0]; __game.placeItem(t, { point: __game.randomPoint(t) }); });
  await page.reload(); // no Save press: pagehide autosave + startup restore
  expect((await s(page)).items.length).toBe(1);
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'decorate');
});

test('every location can be picked and all five of its hiding spots clicked open', async ({ page }) => {
  const errors = trackErrors(page);
  for (const loc of ['cabin', 'workshop', 'kitchen', 'lighthouse', 'village']) {
    await page.locator('.phase-tab[data-phase=tree]').click();
    await page.locator(`[data-location=${loc}]`).click();
    await expect(page.locator(`[data-location=${loc}]`)).toHaveClass(/active/);
    await page.getByTestId('to-find').click();
    if (loc === 'cabin') await page.getByTestId('elf-intro-go').click(); // the intro shows once per visit
    await settle(page);
    for (let i = 0; i < 5; i++) {
      const target = await page.evaluate(() => {
        const s = __game.ROOM_SPOTS.find((s) => !__game.state.spots[s.id]);
        return { ...__game.spotScreenPoint(s.id), id: s.id, hint: s.hint };
      });
      expect(target.id.startsWith(loc === 'workshop' ? 'shop' : loc === 'village' ? 'square' : loc === 'lighthouse' ? 'light' : loc)).toBe(true);
      await expect(page.getByTestId('hint')).toHaveText(target.hint);
      await page.mouse.click(target.x, target.y);
      await expect(page.getByTestId('box')).toBeVisible();
      await page.getByTestId('box').click();
      await expect(page.getByTestId('unpack')).toBeEnabled({ timeout: 5000 });
      await page.getByTestId('unpack').click();
      await expect(page.getByTestId('box')).toBeHidden();
      expect(await page.evaluate((id) => __game.state.spots[id], target.id)).toBe('found');
    }
    await page.getByTestId('elf-finale-go').click();
  }
  expect(errors).toEqual([]);
});
