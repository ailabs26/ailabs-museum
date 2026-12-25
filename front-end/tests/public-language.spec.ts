import { expect, test, type Page } from '@playwright/test';
import { fulfillMuseum, installMuseumApi } from './fixtures/museumApi';
import { envelope, roomA } from './fixtures/museumContent';
import { LANGUAGE_LABEL, uiText } from './fixtures/uiText';

/** Chuỗi UI từ CMS theo ngôn ngữ; `en` đủ, `ja` chỉ một phần để kiểm dự phòng. */
const STRINGS: Record<string, Record<string, string>> = {
  en: { 'ui.nav.collection': 'Collection', 'ui.collection.title': 'Our Collection', 'ui.collection.refresh': 'Refresh', 'ui.language.label': 'Language' },
  ja: { 'ui.nav.collection': 'コレクション' },
};

async function install(page: Page) {
  await installMuseumApi(page);
  const requested: string[] = [];
  await page.route('**/api/public/translations**', (route) => {
    const locale = new URL(route.request().url()).searchParams.get('locale') ?? '';
    requested.push(locale);
    return fulfillMuseum(route, envelope(STRINGS[locale] ?? {}));
  });
  const first = { ...roomA.exhibits[0], i18n: {
    vi: { name: roomA.exhibits[0].name, description: roomA.exhibits[0].description, transcript: null },
    en: { name: 'Bronze statue', description: 'English description', transcript: null },
  } };
  await page.route('**/api/rooms/sculpture', (route) => fulfillMuseum(route, envelope({ ...roomA, exhibits: [first, ...roomA.exhibits.slice(1)] })));
  return { requested, first };
}

const language = (page: Page) => page.getByRole('combobox', { name: LANGUAGE_LABEL }).first();

test('mặc định tiếng Việt, chỉ gọi API bản dịch của tiếng Việt; chọn English đổi giao diện, nội dung hiện vật và html lang', async ({ page }) => {
  const { requested } = await install(page);
  await page.goto('/collection');
  await expect(page.getByRole('heading', { name: 'Bộ sưu tập', level: 1 })).toBeVisible();
  expect(requested).toEqual(['vi']);
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');

  await language(page).selectOption('en');
  await expect(page.getByRole('heading', { name: 'Our Collection', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bronze statue', level: 3 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('CMS thiếu chuỗi thì dùng từ điển dựng sẵn của ngôn ngữ đó (không hiện khóa, không rơi về tiếng Việt); API lỗi vẫn dùng được; lựa chọn còn sau khi tải lại', async ({ page }) => {
  await install(page);
  await page.goto('/collection');
  await language(page).selectOption('ja');
  await expect(page.getByRole('link', { name: 'コレクション' }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: uiText('ja', 'ui.collection.title', 'Bộ sưu tập'), level: 1 })).toBeVisible();
  await expect(page.getByText('ui.collection.title')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(language(page)).toHaveValue('ja');

  await page.route('**/api/public/translations**', (route) => fulfillMuseum(route, { success: false, data: null, message: 'Lỗi' }, 500));
  await language(page).selectOption('fr');
  await expect(page.getByRole('heading', { name: uiText('fr', 'ui.collection.title', 'Bộ sưu tập'), level: 1 })).toBeVisible();
});

test('trang chi tiết hiện vật theo ngôn ngữ đã chọn', async ({ page }) => {
  const { first } = await install(page);
  await page.goto('/collection');
  await language(page).selectOption('en');
  await page.goto(`/collection/sculpture/exhibits/${first.id}`);
  await expect(page.getByRole('heading', { name: 'Bronze statue', level: 1 })).toBeVisible();
  await expect(page.getByText('English description')).toBeVisible();
});

test('320px: không tràn ngang; ô ngôn ngữ nằm trong menu và vẫn đổi được', async ({ page }) => {
  await install(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/collection');
  await expect(page.getByRole('heading', { name: 'Bộ sưu tập', level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
  await page.getByRole('dialog').getByRole('combobox', { name: LANGUAGE_LABEL }).selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('danh sách ngôn ngữ tự vẽ: chọn được bằng chuột và bằng bàn phím', async ({ page }) => {
  await install(page);
  await page.goto('/collection');
  test.skip(!await page.evaluate(() => CSS.supports('appearance', 'base-select')), 'Trình duyệt dùng danh sách native');
  const select = language(page);
  await select.click();
  await page.getByRole('option', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('option', { name: 'English' })).toBeHidden();

  await select.focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('option', { name: 'Français' })).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
});
