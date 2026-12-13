import { createRequire } from 'node:module';
const { chromium, expect } = createRequire(new URL('../../front-end/package.json', import.meta.url))('@playwright/test');
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ baseURL: 'http://127.0.0.1:' + Number(process.env.WEB_PORT) });
  const failures = [];
  page.on('pageerror', error => failures.push(error.name));
  for (const path of ['/', '/admin/login', '/collection', '/tour']) {
    await page.goto(path);
    await expect(page.locator('#root')).not.toBeEmpty();
    await page.reload();
    if (path === '/admin/login') await expect(page.locator('input[type=password]')).toBeVisible();
    else if (path === '/tour') await expect(page.getByRole('button', { name: 'Mở phòng 3D', exact: true })).toBeVisible({ timeout: 15000 });
    else await expect(page.getByText('Mũ bảo hộ', { exact: false }).first()).toBeVisible({ timeout: 15000 });
  }
  await page.getByRole('button', { name: 'Mở phòng 3D', exact: true }).click();
  await expect(page.getByLabel('Phòng trưng bày 3D', { exact: true })).toBeVisible({ timeout: 45000 });
  expect(failures).toEqual([]);
  console.log('Docker browser refresh and WebGL passed');
} finally {
  await browser.close();
}
