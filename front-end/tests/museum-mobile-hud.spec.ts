import { expect, test, type Locator, type Page } from '@playwright/test';
import { installMuseumApi } from './fixtures/museumApi';
import { waitForGallerySurfaces, installRendererProbe } from './fixtures/museumProbe';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });
test.setTimeout(120_000);

async function openTour(page: Page) {
  // Fullscreen thật chặn đổi kích thước màn hình trong test.
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await installMuseumApi(page);
  await installRendererProbe(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tour.html');
  await page.getByRole('button', { name: 'Mở phòng 3D' }).click();
  await expect(page.getByLabel('Phòng trưng bày 3D', { exact: true })).toBeVisible({ timeout: 30_000 });
  await waitForGallerySurfaces(page);
}

/** Không cặp phần tử nào đè lên nhau và mọi phần tử nằm trọn trong màn hình. */
async function expectClear(page: Page, items: Record<string, Locator>) {
  const { width, height } = page.viewportSize()!;
  const boxes = await Promise.all(Object.entries(items).map(async ([name, item]) => ({ name, ...(await item.boundingBox())! })));
  for (const [index, a] of boxes.entries()) {
    expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= width && a.y + a.height <= height, `${a.name} tràn màn hình`).toBe(true);
    for (const b of boxes.slice(index + 1)) {
      const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
      expect(apart, `${a.name} đè lên ${b.name} (${width}px)`).toBe(true);
    }
  }
}

test('landscape phone keeps the tour controls on the edges without overlap', async ({ page }, info) => {
  await openTour(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const tools = button('Công cụ tham quan');
  for (const viewport of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) {
    await page.setViewportSize(viewport);
    const top = { tools, reset: button('Góc nhìn ban đầu'), photo: button('Chụp ảnh'), exit: button('Thoát tham quan') };
    await expectClear(page, {
      ...top, room: page.getByRole('combobox', { name: 'Chọn phòng trưng bày' }), title: page.getByRole('dialog').getByRole('heading', { level: 2 }).first(),
      more: page.locator('summary[aria-label="Thêm điều khiển"]'), help: button('Hướng dẫn di chuyển'),
      raise: button('Nâng góc nhìn'), lower: button('Hạ góc nhìn'), joystick: button('Di chuyển bằng joystick'),
      dock: page.getByRole('group', { name: 'Chọn nhanh hiện vật' }), map: page.getByRole('group', { name: 'Sơ đồ mặt bằng phòng trưng bày' }),
    });
    const rows = await Promise.all(Object.values(top).map(async (item) => (await item.boundingBox())!));
    for (const box of rows) {
      expect(Math.abs(box.y - rows[0].y)).toBeLessThanOrEqual(1);
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    await page.screenshot({ path: info.outputPath(`hud-${viewport.width}.png`) });
    await tools.tap();
    await expect(page.locator('[data-hotspots] > summary')).toBeVisible();
    await expectClear(page, { hotspots: page.locator('[data-hotspots] > summary'), reset: top.reset });
    await page.screenshot({ path: info.outputPath(`hud-tools-${viewport.width}.png`) });
    await tools.tap();
  }
  // Chọn hiện vật: vẫn ở trong phòng 3D, chi tiết đứng cột phải và không che giữa màn hình, nơi camera đặt hiện vật.
  const panel = page.getByRole('complementary', { name: 'Chi tiết hiện vật' });
  for (const viewport of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) {
    await page.setViewportSize(viewport);
    await page.getByRole('button', { name: 'Lia camera tới Hiện vật 2', exact: true }).tap();
    await expect(panel).toBeVisible();
    await expect(page.getByLabel('Phòng trưng bày 3D', { exact: true })).toBeVisible();
    await expectClear(page, { panel, exit: button('Thoát tham quan'), photo: button('Chụp ảnh'), joystick: button('Di chuyển bằng joystick'),
      dock: page.getByRole('group', { name: 'Chọn nhanh hiện vật' }), map: page.getByRole('group', { name: 'Sơ đồ mặt bằng phòng trưng bày' }) });
    expect((await panel.boundingBox())!.x).toBeGreaterThan(viewport.width / 2 + 40);
    // Link rời phòng nằm sau phần mô tả, không ở ngay chỗ ngón tay.
    const order = await panel.evaluate((element) => {
      const top = (selector: string) => element.querySelector(selector)!.getBoundingClientRect().top;
      return top('a[href*="/exhibits/"]') - top('section[aria-label="Mô tả hiện vật"]');
    });
    expect(order).toBeGreaterThan(0);
    await page.screenshot({ path: info.outputPath(`hud-detail-${viewport.width}.png`) });
    await panel.getByRole('button', { name: 'Đóng chi tiết hiện vật' }).tap();
    await expect(panel).toHaveCount(0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: info.outputPath('hud-portrait.png') });
});
