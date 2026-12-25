import { museumExhibitButton, selectMuseumExhibit } from './fixtures/museumUi';
import { expect, test, type Page } from '@playwright/test';
import { installMuseumApi } from './fixtures/museumApi';
import { installRendererProbe, waitForGallerySurfaces, waitForRendererIdle } from './fixtures/museumProbe';
import { installFiveModels } from './fixtures/museumGlb';

// Local cold chunk transfer was measured at 18.9s; keep gesture assertions
// strict while allowing the scene to finish loading before measuring controls.
test.setTimeout(60_000);

async function cameraState(page: Page) {
  return page.evaluate(() => {
    const camera = window.museumProbe.at(-1)?.camera?.deref();
    return camera ? { position: camera.position.toArray(), rotation: camera.quaternion.toArray() } : null;
  });
}
/** SwiftShader can render only a few frames per second, and movement per frame is capped,
 *  so compare walking distances after the same number of rendered frames, not milliseconds. */
async function holdKeysForFrames(page: Page, keys: string[], frames: number) {
  const frameCount = () => page.evaluate(() => window.museumProbe.at(-1)?.frames ?? 0);
  const start = await frameCount();
  for (const key of keys) await page.keyboard.down(key);
  try {
    await expect.poll(frameCount, { timeout: 30_000, intervals: [25] }).toBeGreaterThanOrEqual(start + frames);
  } finally {
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  }
  return await frameCount() - start;
}
async function openTour(page: Page) {
  await installMuseumApi(page); await installRendererProbe(page);
  await page.goto('/tour.html'); await page.getByRole('button', { name: 'Mở phòng 3D' }).click();
  const canvas = page.getByLabel('Phòng trưng bày 3D', { exact: true });
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await waitForGallerySurfaces(page);
  await expect.poll(() => cameraState(page)).not.toBeNull();
  return canvas;
}

test('WASD walks, Shift sprints, focus loss stops input and idle rendering sleeps', async ({ page }) => {
  const canvas = await openTour(page); await canvas.focus();
  const before = (await cameraState(page))!.position;
  await page.keyboard.down('w');
  try {
    // A throttled software renderer can produce too few capped-delta frames in
    // 450 ms. Observe real movement while input is held; unit tests cover speed.
    await expect.poll(async () => (await cameraState(page))!.position[2], { timeout: 20_000 }).toBeLessThan(before[2] - 0.3);
  } finally {
    await page.keyboard.up('w');
  }
  const after = (await cameraState(page))!;
  expect(Math.abs(after.position[0] - before[0])).toBeLessThan(0.02);
  await waitForRendererIdle(page);
  await page.keyboard.down('d'); await page.waitForTimeout(100);
  await page.getByLabel('Chọn phòng trưng bày').focus(); await page.keyboard.up('d');
  const stopped = await cameraState(page); await page.waitForTimeout(200);
  expect(await cameraState(page)).toEqual(stopped);
  await page.keyboard.press('w'); expect(await cameraState(page)).toEqual(stopped);
});

test('fly up, look down and move at the chosen height, then descend and reset', async ({ page }, info) => {
  const canvas = await openTour(page);
  await canvas.focus();
  const height = async () => (await cameraState(page))!.position[1];
  await page.keyboard.down('e');
  try {
    await expect.poll(height, { timeout: 20_000 }).toBeGreaterThan(4);
  } finally {
    await page.keyboard.up('e');
  }
  await waitForRendererIdle(page);
  const elevated = (await cameraState(page))!.position;
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.width * 0.55, box.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(box.width * 0.55, box.height * 0.25 + 470);
  await page.mouse.up();
  await expect.poll(async () => page.evaluate(() => {
    const camera = window.museumProbe.at(-1)!.camera!.deref()!;
    return camera.getWorldDirection(camera.position.clone()).y;
  }), { timeout: 15_000 }).toBeLessThan(-0.999);
  await holdKeysForFrames(page, ['w'], 5);
  expect((await cameraState(page))!.position[2]).toBeLessThan(elevated[2]);
  expect(await height()).toBeCloseTo(elevated[1], 4);
  await page.screenshot({ path: info.outputPath('overhead.png') });
  await holdKeysForFrames(page, ['q'], 5);
  expect(await height()).toBeLessThan(elevated[1]);
  await page.keyboard.press('Home');
  expect((await cameraState(page))!.position).toEqual([0, 1.7, 14.4]);
});

test('PageUp and PageDown step the height and "Về tầm mắt" returns to eye level in place', async ({ page }) => {
  const canvas = await openTour(page);
  await canvas.focus();
  const position = async () => (await cameraState(page))!.position;
  const start = await position();
  for (let i = 0; i < 4; i++) await page.keyboard.press('PageUp');
  expect((await position())[1]).toBeCloseTo(3.5, 2);
  await page.keyboard.press('PageDown');
  expect((await position())[1]).toBeCloseTo(3.05, 2);
  await holdKeysForFrames(page, ['w'], 5);
  await waitForRendererIdle(page);
  const walked = await position();
  expect(walked[2]).toBeLessThan(start[2]);
  await page.getByLabel('Thêm điều khiển', { exact: true }).click();
  await page.getByRole('button', { name: 'Về tầm mắt', exact: true }).click();
  const landed = await position();
  expect(landed[1]).toBeCloseTo(1.7, 2);
  expect(landed[2]).toBeCloseTo(walked[2], 2);
});

test('"Về tầm mắt" over an exhibit steps off it instead of stopping on top', async ({ page }) => {
  await openTour(page);
  await page.evaluate(() => window.museumProbe.at(-1)!.camera!.deref()!.position.set(0, 7, 0));
  await page.getByLabel('Thêm điều khiển', { exact: true }).click();
  await page.getByRole('button', { name: 'Về tầm mắt', exact: true }).click();
  const [x, y, z] = (await cameraState(page))!.position;
  expect(y).toBeCloseTo(1.7, 2);
  // Beside the plinth, not somewhere else in the room.
  expect(Math.hypot(x, z)).toBeGreaterThan(0.5);
  expect(Math.hypot(x, z)).toBeLessThan(4);
});

test('focus can start directly over the central exhibit', async ({ page }) => {
  await openTour(page);
  await page.evaluate(() => window.museumProbe.at(-1)!.camera!.deref()!.position.set(0, 7, 0));
  await selectMuseumExhibit(page, 'Xem chi tiết Hiện vật 2');
  await expect(page.locator('[data-navigation-mode]')).toHaveAttribute('data-navigation-mode', 'inspect', { timeout: 15_000 });
  expect((await cameraState(page))!.position[1]).toBeLessThan(4);
});

test('turning and zooming keep held movement keys active', async ({ page }) => {
  const canvas = await openTour(page);
  await canvas.focus();
  await page.keyboard.down('w');
  try {
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Equal');
    const before = (await cameraState(page))!.position[2];
    // Needs about four capped-delta frames; CI rendered only two or three in 5 s.
    // A released key coasts at most 0.25 m, so waiting longer cannot hide a regression.
    await expect.poll(async () => (await cameraState(page))!.position[2], { timeout: 30_000 }).toBeLessThan(before - 0.5);
  } finally {
    await page.keyboard.up('w');
  }
});

test('drag look changes orientation without selecting, returning drag stays rejected, tap still works', async ({ page }, testInfo) => {
  const canvas = await openTour(page); const before = await cameraState(page);
  const box = (await canvas.boundingBox())!, x = box.x + box.width * 0.65, y = box.y + box.height * 0.5;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 70, y - 30, { steps: 8 }); await page.mouse.up();
  await expect.poll(async () => (await cameraState(page))!.rotation).not.toEqual(before!.rotation);
  await expect(page.getByRole('complementary', { name: 'Chi tiết hiện vật' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Góc nhìn ban đầu' }).click();
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 70, y, { steps: 6 }); await page.mouse.move(x, y, { steps: 6 }); await page.mouse.up();
  await expect(page.getByRole('complementary', { name: 'Chi tiết hiện vật' })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('navigation-desktop.png'), fullPage: true });
});

test('walking cannot pass through the central plinth; manual movement interrupts focus and reset recovers', async ({ page }) => {
  const canvas = await openTour(page); await canvas.focus();
  await page.keyboard.down('w'); await page.waitForTimeout(2600); await page.keyboard.up('w');
  expect((await cameraState(page))!.position[2]).toBeGreaterThan(1.45);
  await selectMuseumExhibit(page, 'Xem chi tiết Hiện vật 2');
  const mode = page.locator('[data-navigation-mode]');
  await expect(page.locator('[data-exhibit-detail-title]')).toBeFocused();
  await expect(mode).toHaveAttribute('data-navigation-mode', 'focusing');
  await page.keyboard.press('s');
  await expect(canvas).toBeFocused();
  await expect(mode).toHaveAttribute('data-navigation-mode', 'explore');
  const before = (await cameraState(page))!.position;
  await holdKeysForFrames(page, ['d'], 5);
  expect((await cameraState(page))!.position).not.toEqual(before);
  await page.getByRole('button', { name: 'Góc nhìn ban đầu' }).click();
  await expect.poll(async () => (await cameraState(page))!.position).toEqual([0, 1.7, 14.4]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('complementary', { name: 'Chi tiết hiện vật' })).toHaveCount(0);
});

test('Shift increases walking speed; narrow mouse viewport never shows a joystick', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const canvas = await openTour(page); await expect(page.getByRole('button', { name: 'Di chuyển bằng joystick' })).toHaveCount(0);
  // Distance per held frame after coasting stops; long holds make the ramp-up negligible.
  await canvas.focus();
  const walkFrames = await holdKeysForFrames(page, ['d'], 16);
  await waitForRendererIdle(page);
  const walking = (await cameraState(page))!.position[0] / walkFrames;
  expect(walking).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Góc nhìn ban đầu' }).click();
  await expect.poll(async () => (await cameraState(page))!.position[0]).toBe(0);
  await waitForRendererIdle(page); await canvas.focus();
  const sprintFrames = await holdKeysForFrames(page, ['Shift', 'd'], 16);
  await waitForRendererIdle(page);
  expect((await cameraState(page))!.position[0] / sprintFrames).toBeGreaterThan(walking * 1.35);
  await page.getByRole('button', { name: 'Hướng dẫn di chuyển', exact: true }).click();
  await expect(page.locator('#navigation-instructions')).toBeVisible();
  await page.getByRole('button', { name: 'Ẩn hướng dẫn' }).click();
  await expect(page.locator('#navigation-instructions')).toHaveCount(0);
});

test('neutral viewport resize preserves focus instead of turning it into manual exploration', async ({ page }) => {
  await openTour(page);
  await selectMuseumExhibit(page, 'Xem chi tiết Hiện vật 2');
  await expect(page.locator('[data-navigation-mode]')).toHaveAttribute('data-navigation-mode', 'inspect');
  await page.setViewportSize({ width: 700, height: 950 });
  await expect(page.locator('[data-navigation-mode]')).toHaveAttribute('data-navigation-mode', 'inspect');
});

test('reduced-motion focus completes without waiting for a future render frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openTour(page);
  await page.waitForTimeout(200); // Let initial demand frames settle before freezing RAF.
  const before = await cameraState(page);
  await page.evaluate(() => {
    Reflect.set(window, '__navigationRaf', window.requestAnimationFrame);
    window.requestAnimationFrame = () => 0;
  });
  try {
    // Direct DOM clicks deliberately avoid Playwright's RAF-based stability
    // wait: this test proves focus does not depend on the next renderer frame.
    await museumExhibitButton(page, 'Xem chi tiết Hiện vật 2').evaluate(button => button.click());
    await expect(page.locator('[data-navigation-mode]')).toHaveAttribute('data-navigation-mode', 'inspect');
    const focused = await cameraState(page); expect(focused!.position).not.toEqual(before!.position);
    await page.getByRole('button', { name: 'Đóng chi tiết hiện vật' }).evaluate(button => button.click());
    await expect(page.getByRole('complementary', { name: 'Chi tiết hiện vật' })).toHaveCount(0);
    expect(await cameraState(page)).toEqual(focused);
  } finally {
    await page.evaluate(() => { window.requestAnimationFrame = Reflect.get(window, '__navigationRaf'); });
  }
});

test('a selected delayed GLB still reframes after resize and remains fully visible in portrait', async ({ page }) => {
  let finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  const { exhibits } = await installFiveModels(page, { gate }); await installRendererProbe(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tour.html'); await page.getByRole('button', { name: 'Mở phòng 3D' }).click();
  await expect(page.getByLabel('Phòng trưng bày 3D', { exact: true })).toBeVisible({ timeout: 30_000 });
  await selectMuseumExhibit(page, 'Xem chi tiết Hiện vật 1');
  await expect(page.locator('[data-navigation-mode]')).toHaveAttribute('data-navigation-mode', 'inspect');
  await page.setViewportSize({ width: 390, height: 844 });
  const before = (await cameraState(page))!.position; finish();
  await expect(page.getByText('Đã tải 5/5 mô hình 3D', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-navigation-mode]')).toHaveAttribute('data-navigation-mode', 'inspect');
  await expect.poll(async () => (await cameraState(page))!.position).not.toEqual(before);
  await waitForRendererIdle(page);
  const extent = await page.evaluate(id => {
    const record = window.museumProbe.at(-1)!, scene = record.scene!.deref()!, camera = record.camera!.deref()!;
    let extent = 0; scene.updateMatrixWorld(true);
    scene.traverse(root => {
      if (!root.userData.modelLoaded || root.userData.artifactId !== id) return;
      const size = root.userData.normalization.size as number[];
      for (const x of [-size[0] / 2, size[0] / 2]) for (const y of [0, size[1]]) for (const z of [-size[2] / 2, size[2] / 2]) {
        const point = root.localToWorld(root.position.clone().set(x, y, z)).project(camera);
        extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y));
      }
    }); return extent;
  }, exhibits[0].id);
  expect(extent).toBeGreaterThan(0); expect(extent).toBeLessThan(1);
});

test.describe('touch exploration', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('lift and joystick are independent and reachable after rotation', async ({ page, context }, info) => {
    await openTour(page);
    const raise = page.getByRole('button', { name: 'Nâng góc nhìn', exact: true });
    const lower = page.getByRole('button', { name: 'Hạ góc nhìn', exact: true });
    const joystick = page.getByRole('button', { name: 'Di chuyển bằng joystick' });
    const session = await context.newCDPSession(page);
    const button = (await raise.boundingBox())!, stick = (await joystick.boundingBox())!;
    const up = { id: 1, x: button.x + 22, y: button.y + 22 };
    const forward = { id: 2, x: stick.x + stick.width / 2, y: stick.y + 16 };
    const initial = (await cameraState(page))!.position;
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [up] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [up, forward] });
    await expect.poll(async () => (await cameraState(page))!.position[1], { timeout: 15_000 }).toBeGreaterThan(initial[1] + 0.4);
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [up] });
    const afterLift = (await cameraState(page))!.position;
    await expect.poll(async () => (await cameraState(page))!.position[2], { timeout: 15_000 }).toBeLessThan(afterLift[2] - 0.4);
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await waitForRendererIdle(page);
    const raised = (await cameraState(page))!.position[1];
    await lower.tap();
    await expect.poll(async () => (await cameraState(page))!.position[1]).toBeLessThan(raised);
    await session.detach();
    for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      const note = (await page.getByText('Hình khối minh họa cho hiện vật chưa có mô hình').boundingBox())!;
      for (const control of [raise, lower, joystick, page.getByRole('button', { name: 'Hướng dẫn di chuyển', exact: true })]) {
        await control.tap({ trial: true });
        const box = (await control.boundingBox())!;
        expect(note.x >= box.x + box.width || note.y + note.height <= box.y).toBe(true);
      }
      await page.screenshot({ path: info.outputPath(`touch-${viewport.width}.png`) });
      await page.getByRole('button', { name: 'Lia camera tới Hiện vật 2', exact: true }).tap();
      const panel = page.getByRole('complementary', { name: 'Chi tiết hiện vật' });
      for (const control of [raise, lower, joystick]) await control.tap({ trial: true });
      await panel.getByRole('button', { name: 'Đóng chi tiết hiện vật' }).tap();
    }
  });
  test('analog joystick and look work simultaneously, release/cancel stops, UI does not rotate camera', async ({ page, context }, testInfo) => {
    const canvas = await openTour(page); await canvas.scrollIntoViewIfNeeded();
    const joystick = page.getByRole('button', { name: 'Di chuyển bằng joystick' });
    await expect(joystick).toBeVisible();
    const j = (await joystick.boundingBox())!, c = (await canvas.boundingBox())!;
    const session = await context.newCDPSession(page);
    const left = { id: 1, x: j.x + j.width / 2, y: j.y + j.height / 2 };
    const right = { id: 2, x: c.x + c.width * 0.8, y: c.y + c.height * 0.4 };
    const before = (await cameraState(page))!;
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [left] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...left, y: left.y - 35 }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...left, y: left.y - 35 }, right] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...left, y: left.y - 35 }, { ...right, x: right.x + 40, y: right.y - 20 }] });
    // Poll instead of a fixed wait: SwiftShader may render only a few capped frames per second.
    await expect.poll(async () => (await cameraState(page))!.position[2], { timeout: 20_000 }).toBeLessThan(before.position[2] - 0.15);
    await expect.poll(async () => (await cameraState(page))!.rotation, { timeout: 20_000 }).not.toEqual(before.rotation);
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await waitForRendererIdle(page); const stopped = await cameraState(page); await page.waitForTimeout(200);
    expect(await cameraState(page)).toEqual(stopped);
    await expect(page.getByRole('complementary', { name: 'Chi tiết hiện vật' })).toHaveCount(0);
    await expect(joystick).toHaveAttribute('aria-pressed', 'false');
    await page.screenshot({ path: testInfo.outputPath('navigation-mobile.png'), fullPage: true });
    await page.getByRole('button', { name: 'Hướng dẫn di chuyển', exact: true }).tap();
    await expect(page.locator('#navigation-instructions')).toBeVisible();
    await page.getByRole('button', { name: 'Ẩn hướng dẫn' }).tap();
    await expect(page.locator('#navigation-instructions')).toHaveCount(0);
    expect(await cameraState(page)).toEqual(stopped);
    await session.detach();
  });
  for (const releaseFirst of ['joystick', 'look']) test(`multitouch release ${releaseFirst} keeps the other pointer independent`, async ({ page, context }) => {
    const canvas = await openTour(page); await canvas.scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      Reflect.set(window, '__navigationReleased', []);
      window.addEventListener('pointerup', event => {
        (Reflect.get(window, '__navigationReleased') as unknown[]).push((event.target as Element)?.getAttribute('aria-label'));
      }, { once: true, capture: true });
    });
    const joystick = page.getByRole('button', { name: 'Di chuyển bằng joystick' });
    const j = (await joystick.boundingBox())!, c = (await canvas.boundingBox())!;
    const session = await context.newCDPSession(page);
    const left = { id: 1, x: j.x + j.width / 2, y: j.y + j.height / 2 }, movedLeft = { ...left, y: left.y - 35 };
    const right = { id: 2, x: c.x + c.width * 0.75, y: c.y + c.height * 0.4 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [left] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [movedLeft] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [movedLeft, right] });
    // CDP emits pointerup for the supplied point on a partial touchEnd.
    // Verify the released target so emulation cannot silently swap this case.
    const released = releaseFirst === 'joystick' ? movedLeft : right;
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [released] });
    expect(await page.evaluate(() => Reflect.get(window, '__navigationReleased'))).toEqual([releaseFirst === 'joystick' ? 'Di chuyển bằng joystick' : 'Phòng trưng bày 3D']);
    const before = (await cameraState(page))!;
    if (releaseFirst === 'joystick') {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...right, x: right.x + 35 }] });
      await expect.poll(async () => (await cameraState(page))!.rotation).not.toEqual(before.rotation);
    } else {
      await expect.poll(async () => (await cameraState(page))!.position[2], { timeout: 20_000 }).toBeLessThan(before.position[2] - 0.1);
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await waitForRendererIdle(page); const stopped = await cameraState(page); await page.waitForTimeout(200);
    expect(await cameraState(page)).toEqual(stopped);
    await expect(joystick).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('complementary', { name: 'Chi tiết hiện vật' })).toHaveCount(0);
    await session.detach();
  });
});
