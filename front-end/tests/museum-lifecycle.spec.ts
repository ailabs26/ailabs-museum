import { exitMuseumIfOpen, sceneReady } from './fixtures/museumUi';
import { expect, test } from '@playwright/test';
import { installMuseumApi } from './fixtures/museumApi';
import { installRendererProbe, readRendererProbe, waitForGallerySurfaces, waitForRendererIdle } from './fixtures/museumProbe';

test.beforeEach(async ({ page }) => { await installMuseumApi(page); });

test.use({ deviceScaleFactor: 3 });

test('idle scene stops GPU draw calls and repeated start/stop stays usable', async ({ page }) => {
  test.setTimeout(150_000);
  await installRendererProbe(page);
  await page.addInitScript(() => {
    // Balanced tier (DPR cap 1.5) regardless of the host: 4-core CI runners pick the low tier.
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 });
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 });
    Reflect.set(window, '__museumDraws', 0);
    const original = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (...args: Parameters<typeof original>) {
      Reflect.set(window, '__museumDraws', Reflect.get(window, '__museumDraws') + 1);
      return original.apply(this, args);
    };
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/tour');
  for (let cycle = 0; cycle < 3; cycle++) {
    await page.getByRole('button', { name: 'Mở phòng 3D' }).click();
    const canvas = page.getByLabel('Phòng trưng bày 3D');
    // The label is attached once R3F mounts the scene: slow on CI runners, like the other specs.
    await expect(canvas).toBeVisible(sceneReady);
    await expect(page.locator('canvas')).toHaveCount(1);
    const dpr = await canvas.evaluate((element: HTMLCanvasElement) => element.width / element.clientWidth);
    expect(dpr).toBeGreaterThan(1);
    expect(dpr).toBeLessThanOrEqual(1.5);
    await expect.poll(() => page.evaluate(() => Reflect.get(window, '__museumDraws'))).toBeGreaterThan(0);
    await waitForGallerySurfaces(page);
    await waitForRendererIdle(page);
    const draws = await page.evaluate(() => Reflect.get(window, '__museumDraws'));
    await page.waitForTimeout(350);
    expect(await page.evaluate(() => Reflect.get(window, '__museumDraws'))).toBe(draws);
    await canvas.press('ArrowRight');
    await expect.poll(() => page.evaluate(() => Reflect.get(window, '__museumDraws'))).toBeGreaterThan(draws);
    await page.getByRole('button', { name: 'Thoát tham quan' }).click();
    await expect(page.locator('canvas')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('leaving the tour releases its canvas and returning starts in DOM mode', async ({ page }) => {
  await installRendererProbe(page);
  await page.goto('/tour');
  await page.getByRole('button', { name: 'Mở phòng 3D' }).click();
  // Prove a live scene rendered before checking that navigation releases it.
  await expect.poll(async () => (await readRendererProbe(page))
    .some(renderer => renderer.live && renderer.frames > 0), sceneReady).toBe(true);
  await expect(page.getByLabel('Phòng trưng bày 3D')).toBeVisible();
  const museumRendererCount = (await readRendererProbe(page)).length;
  await exitMuseumIfOpen(page);
  await page.getByRole('banner').getByRole('link', { name: 'Aura Museum — Trang chủ', exact: true }).click();
  // Home intentionally mounts HeroCanvas. Verify the retired museum renderers,
  // without treating another page's legitimate canvas as a museum leak.
  await expect(page.getByLabel('Phòng trưng bày 3D')).toHaveCount(0);
  await expect.poll(async () => (await readRendererProbe(page)).slice(0, museumRendererCount).filter(item => item.live).length).toBe(0);
  await page.getByRole('banner').getByRole('link', { name: 'Tham quan 3D', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mở phòng 3D' })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});
