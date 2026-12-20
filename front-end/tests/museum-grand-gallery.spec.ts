import { expect, test } from '@playwright/test';
import { fulfillMuseum, installMuseumApi } from './fixtures/museumApi';
import { envelope, exhibit, roomA } from './fixtures/museumContent';
import { installRendererProbe, waitForRendererIdle } from './fixtures/museumProbe';

test('the art gallery keeps the room sign without extra framed prints', async ({ page }) => {
  test.setTimeout(90_000);
  const slug = 'phong-nghe-thuat-viet-nam';
  const room = { ...roomA, slug, name: 'Phòng Nghệ thuật Việt Nam' };
  await installMuseumApi(page);
  await installRendererProbe(page);
  await page.route('**/api/rooms', route => fulfillMuseum(route, envelope([room])));
  await page.route('**/api/rooms/' + slug, route => fulfillMuseum(route, envelope(room)));
  await page.goto('/tour?room=' + slug);
  await page.getByRole('button', { name: 'Mở phòng 3D' }).click();
  await expect.poll(() => page.evaluate(() => {
    const scene = window.museumProbe.at(-1)?.scene?.deref();
    const wall = scene?.getObjectByName('Gallery friezes');
    if (!wall) return;
    const [faces, frames] = wall.children as [import('three').Mesh, import('three').InstancedMesh];
    return { triangles: faces.geometry.getAttribute('position').count / 3, frameBars: frames.count };
  }), { timeout: 60_000 }).toEqual({ triangles: 2, frameBars: 4 });
});

test('failed suspended model and wall image retain the cradle, minimap, focus and illustrated wall', async ({ page }) => {
  test.setTimeout(120_000);
  const slug = 'phong-cong-nghe-tien-tien';
  const id = 'efa46aa1-29cf-4dc3-91f0-528626df5b1f';
  const checksumSha256 = '70d0619a69312a45cbf740ba9a491fad854e10226dc5936c213fb1f93f063678';
  const url = '/rooms/' + slug + '/exhibits/' + id + '/model?version=' + checksumSha256;
  const model = { id, checksumSha256, url, sizeBytes: 1024, storageKey: 'fixture.glb' };
  const image = { id: '09b13812-b141-4c01-999a-df44c9ddec09', url: 'http://localhost:3001/media/uploads/images/missing.jpg',
    altText: { vi: 'ISS', en: 'ISS' }, width: 1000, variantWidths: [320, 640], mimeType: 'image/jpeg', sizeBytes: 2300,
    rights: { author: 'NASA', license: 'NASA Images and Media Usage Guidelines', source: null } };
  const room = { ...roomA, slug, exhibits: [{ ...exhibit(), name: 'ISS', id, model, image }] };
  await installMuseumApi(page);
  await installRendererProbe(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/rooms', route => fulfillMuseum(route, envelope([{ ...roomA, slug }])));
  await page.route('**/api/rooms/' + slug, route => fulfillMuseum(route, envelope(room)));
  await page.route('**/api/rooms/**/model?*', route => fulfillMuseum(route, {}, 404));
  const images: string[] = [];
  await page.route('**/media/uploads/images/missing.jpg*', route => {
    images.push(route.request().url());
    return fulfillMuseum(route, {}, 404);
  });
  await page.goto('/tour?room=' + slug);
  await page.getByRole('button', { name: 'Mở phòng 3D' }).click();
  await expect(page.locator('[data-model-status]')).toContainText('Không tải được mô hình', { timeout: 30_000 });
  // This room has no floor mounts, so there is no contact-shadow map to await.
  await expect.poll(() => page.evaluate(() =>
    !!window.museumProbe.at(-1)?.scene?.deref()?.getObjectByName('Gallery friezes')), { timeout: 60_000 }).toBe(true);
  const marker = page.locator('g[data-mount="suspended"]');
  expect(Number(await marker.locator('circle').first().getAttribute('cx'))).toBeCloseTo(50 - 2.45 * 88 / 35);
  await marker.press('Enter');
  await expect(marker).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-navigation-mode]')).toHaveAttribute('data-navigation-mode', 'inspect');
  await waitForRendererIdle(page);
  const result = await page.evaluate(() => {
    const record = window.museumProbe.at(-1)!;
    const scene = record.scene!.deref()!;
    const camera = record.camera!.deref()!;
    const wall = scene.getObjectByName('Gallery friezes')!.children[0] as import('three').Mesh;
    const map = (wall.material as import('three').MeshBasicMaterial).map!;
    const atlas = map.image as HTMLCanvasElement;
    const pixel = atlas.getContext('2d')!.getImageData(atlas.width * .85, atlas.height * .8, 1, 1);
    let fallback: number[] = [];
    scene.traverse(o => {
      if (o.userData.artifactFallback && !o.userData.isLoading) fallback = o.getWorldPosition(o.position.clone()).toArray();
    });
    return { fallback, alpha: pixel.data[3], ignored: scene.getObjectByName('Suspension')?.userData.xrIgnore,
      height: camera.position.y, lookY: camera.getWorldDirection(camera.position.clone()).y };
  });
  expect(images.some(request => /w=(320|640)/.test(request))).toBe(true);
  expect(result.fallback).toEqual([-2.45, 4.75, -1.6]);
  expect(result.ignored).toBe(true);
  expect(result.alpha).toBe(255);
  expect(result.height).toBeCloseTo(1.7);
  expect(result.lookY).toBeGreaterThan(0);
});
