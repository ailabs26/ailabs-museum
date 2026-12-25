import { expect, test, type Locator, type Page } from '@playwright/test';
import { PUBLIC_UI_STRINGS } from '../../back-end/src/database/seeds/public-ui-strings';
import { fulfillMuseum, installMuseumApi } from './fixtures/museumApi';
import { envelope, roomA } from './fixtures/museumContent';
import { uiText } from './fixtures/uiText';

type Locale = keyof (typeof PUBLIC_UI_STRINGS)[number]['values'];

/** Chữ cái chỉ tiếng Việt mới có; không khớp nghĩa là vùng đó không còn chữ tiếng Việt. */
const VIETNAMESE = /[ăđơưĂĐƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/;

async function installStrings(page: Page, override: Record<string, string> = {}) {
  await page.route('**/api/public/translations**', (route) => {
    const locale = new URL(route.request().url()).searchParams.get('locale') as Locale;
    const strings = Object.fromEntries(PUBLIC_UI_STRINGS.map((item) => [item.namespace, item.values[locale]]));
    return fulfillMuseum(route, envelope({ ...strings, ...override }));
  });
}

async function expectNoVietnamese(area: Locator) {
  // Ô chọn ngôn ngữ luôn ghi tên tiếng Việt bằng chính tiếng Việt.
  expect((await area.innerText()).replace('Tiếng Việt', '')).not.toMatch(VIETNAMESE);
}

const chooseLanguage = (page: Page, locale: string) => page.getByRole('combobox', { name: /./ }).first().selectOption(locale);

test('detail breadcrumb and same-room label use the active locale and CMS overrides', async ({ page }) => {
  test.setTimeout(60000);
  await installMuseumApi(page);
  await installStrings(page);
  const [, second] = roomA.exhibits;
  await page.route('**/api/rooms/sculpture', (route) => fulfillMuseum(route, envelope({
    ...roomA,
    exhibits: [roomA.exhibits[0], {
      ...second,
      i18n: {
        vi: { name: null, description: null, transcript: null },
        en: { name: 'Ceramic bowl', description: 'Published translation', transcript: null },
      },
    }],
  })));
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(`/collection/${roomA.slug}/exhibits/${roomA.exhibits[0].id}`);
  for (const locale of ['vi', 'en', 'fr', 'zh', 'ko', 'ja'] as const) {
    if (locale !== 'vi') {
      // The desktop language picker stays outside the page and is available without the mobile drawer.
      await page.setViewportSize({ width: 1280, height: 800 });
      await chooseLanguage(page, locale);
      await page.setViewportSize({ width: 320, height: 800 });
    }
    const value = (key: string) => PUBLIC_UI_STRINGS.find((item) => item.namespace === key)!.values[locale];
    await expect(page.getByRole('navigation', { name: value('ui.exhibit.breadcrumb') })).toBeVisible();
    await expect(page.getByRole('heading', { name: value('ui.exhibit.related') })).toBeVisible();
    if (locale === 'en') {
      const related = page.getByRole('region', { name: value('ui.exhibit.related') });
      await expect(related.getByRole('heading', { name: 'Ceramic bowl' })).toBeVisible();
      await expect(related.getByRole('link', { name: value('ui.collection.details-aria').replace('{name}', 'Ceramic bowl') }))
        .toHaveAttribute('href', `/collection/${roomA.slug}/exhibits/${second.id}`);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await installStrings(page, { 'ui.exhibit.related': 'CMS label' });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'CMS label' })).toBeVisible();
});

test.describe('Giao diện Client theo ngôn ngữ', () => {
  test.beforeEach(async ({ page }) => { await installMuseumApi(page); });

  for (const locale of ['en', 'fr', 'zh', 'ko', 'ja'] as const) {
    test(`${locale}: header, footer và trang chủ không còn chữ tiếng Việt`, async ({ page }) => {
      await installStrings(page);
      await page.goto('/');
      await chooseLanguage(page, locale);
      const value = (key: string) => PUBLIC_UI_STRINGS.find((item) => item.namespace === key)!.values[locale];
      await expect(page.getByRole('heading', { level: 1 })).toContainText(value('ui.home.title.first'));

      await expectNoVietnamese(page.locator('header'));
      await expectNoVietnamese(page.locator('footer'));
      const story = page.getByRole('region', { name: value('ui.home.story.title') });
      await expectNoVietnamese(story);
      await expect(story).toContainText(value('ui.home.story.intro'));
      await expect(story).toContainText(value('ui.home.story.tour.title'));
      await expect(story).toContainText(value('ui.home.story.audio.title'));
      await expect(story.getByRole('link', { name: value('ui.home.story.cta.tour') })).toHaveAttribute('href', '/tour');
      await expect(story.getByRole('link', { name: value('ui.home.story.cta.collection') })).toHaveAttribute('href', '/collection');
      const hero = page.locator('section[aria-labelledby="home-title"]');
      await expectNoVietnamese(hero);
      await expect(hero.getByRole('link', { name: value('ui.nav.tour'), exact: true })).toHaveAttribute('href', '/tour');
      await expect(hero).toContainText(value('ui.home.intro'));
      await expect(page.getByRole('heading', { name: value('ui.home.featured.title') })).toBeVisible();
    });
  }

  test('chính sách riêng tư mở từ chân trang và đủ nội dung ở mọi ngôn ngữ', async ({ page }) => {
    await installStrings(page);
    await page.goto('/collection');
    await page.getByRole('contentinfo').getByRole('link', { name: 'Chính sách riêng tư' }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Chính sách riêng tư' })).toBeVisible();
    const strings = PUBLIC_UI_STRINGS.filter((item) => item.namespace.startsWith('ui.privacy.'));
    for (const locale of ['vi', 'en', 'fr', 'zh', 'ko', 'ja'] as const) {
      if (locale !== 'vi') await chooseLanguage(page, locale);
      const main = page.getByRole('main');
      for (const { values } of strings) await expect(main).toContainText(values[locale]);
      if (locale !== 'vi') await expectNoVietnamese(main);
    }
  });

  for (const locale of ['vi', 'en', 'fr', 'zh', 'ko', 'ja'] as const) {
    test(`${locale}: gallery detail link and CTA labels use the selected language`, async ({ page }) => {
      await installStrings(page);
      await page.route('https://media.example/**', (route) => route.fulfill({
        contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
      }));
      const exhibits = roomA.exhibits.slice(0, 3).map((item, index) => ({
        ...item,
        name: `Announced exhibit ${index + 1}`,
        description: `Announcement description ${index + 1}`,
        image: {
          id: `30000000-0000-4000-8000-00000000000${index + 1}`,
          url: `https://media.example/announced-${index + 1}.svg`,
          mimeType: 'image/svg+xml', sizeBytes: 128, rights: { source: null, author: null, license: null },
          altText: { vi: `Alt ${index + 1}`, en: `Alt ${index + 1}` },
        },
      }));
      await page.route('**/api/rooms/sculpture', (route) => fulfillMuseum(route, envelope({ ...roomA, exhibits })));
      await page.addInitScript((selectedLocale) =>
        localStorage.setItem('aura:visitor:locale:v1', JSON.stringify({ version: 1, value: selectedLocale })), locale);
      await page.goto('/');
      const value = (key: string) => PUBLIC_UI_STRINGS.find((item) => item.namespace === key)!.values[locale];
      const hero = page.locator('section[aria-labelledby="home-title"]');
      const gallery = hero.locator('[data-gallery-stage]');
      await expect(gallery.getByRole('img')).toHaveCount(3);
      await expect(gallery.getByRole('link', {
        name: value('ui.collection.details-aria').replace('{name}', exhibits[0].name),
      })).toHaveAttribute('href', `/collection/${roomA.slug}/exhibits/${exhibits[0].id}`);
      await expect(hero.getByRole('link', { name: value('ui.home.cta.view-collection'), exact: true })).toHaveAttribute('href', '/collection');
    });
  }
  test('API bản dịch lỗi: tiếng Việt dùng câu dự phòng, ngôn ngữ khác dùng từ điển dựng sẵn', async ({ page }) => {
    await page.route('**/api/public/translations**', (route) => route.abort());
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Chạm vào di sản.');
    await chooseLanguage(page, 'ko');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(uiText('ko', 'ui.home.title.first', 'Chạm vào di sản.'));
  });

  test('sửa bản tiếng Việt trên CMS thì trang đổi theo', async ({ page }) => {
    await installStrings(page, { 'ui.home.title.first': 'Tiêu đề do Admin sửa.' });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Tiêu đề do Admin sửa.');
  });

  test('trang 404 cũng theo ngôn ngữ đã chọn', async ({ page }) => {
    await installStrings(page);
    await page.addInitScript(() => localStorage.setItem('aura:visitor:locale:v1', '{"version":1,"value":"ko"}'));
    await page.goto('/khong-co-trang-nay');
    await expect(page.getByText('요청하신 페이지를 찾을 수 없습니다.')).toBeVisible();
  });
});

test.describe('Bộ sưu tập và chi tiết theo ngôn ngữ', () => {
  const value = (key: string, locale: Locale = 'ko') => PUBLIC_UI_STRINGS.find((item) => item.namespace === key)!.values[locale];

  test('collection search clear stays usable and localized in all six languages', async ({ page }) => {
    await page.goto('/collection');
    for (const locale of ['vi', 'en', 'fr', 'zh', 'ko', 'ja'] as const) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await chooseLanguage(page, locale);
      await page.setViewportSize({ width: 320, height: 800 });
      const input = page.getByRole('textbox', { name: value('ui.collection.search-aria', locale), exact: true });
      await input.fill('zzz');
      await page.getByRole('button', { name: value('ui.collection.search-clear', locale), exact: true }).click();
      await expect(input).toBeFocused();
      await expect(input).toBeEmpty();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    }
  });

  test('collection search clear uses the bundled dictionary when CMS is empty, then a CMS override', async ({ page }) => {
    await installStrings(page, { 'ui.collection.search-clear': '' });
    await page.goto('/collection');
    const input = page.getByRole('textbox', { name: value('ui.collection.search-aria'), exact: true });
    await input.fill('zzz');
    await expect(page.getByRole('button', { name: uiText('ko', 'ui.collection.search-clear', 'Xóa tìm kiếm'), exact: true })).toBeVisible();

    await installStrings(page, { 'ui.collection.search-clear': '입력한 검색어 지우기' });
    await page.reload();
    await input.fill('zzz');
    await expect(page.getByRole('button', { name: '입력한 검색어 지우기', exact: true })).toBeVisible();
  });

  test.beforeEach(async ({ page }) => {
    await installMuseumApi(page);
    await installStrings(page);
    await page.addInitScript(() => localStorage.setItem('aura:visitor:locale:v1', '{"version":1,"value":"ko"}'));
  });

  test('ko: tiêu đề, tìm kiếm, đếm, nút và lời nhắn đều đã dịch', async ({ page }) => {
    await page.goto('/collection?room=sculpture');
    await expect(page.getByRole('heading', { level: 1, name: value('ui.collection.title') })).toBeVisible();
    await expect(page.getByPlaceholder(value('ui.collection.search'))).toBeVisible();
    await expect(page.getByText(value('ui.collection.count').replace('{total}', '5'))).toBeVisible();
    await expect(page.getByRole('link', { name: value('ui.collection.tour-link') })).toBeVisible();
    await expect(page.getByRole('button', { name: value('ui.collection.compare-aria').replace('{name}', 'Hiện vật 1') })).toHaveAttribute('title', value('ui.collection.compare'));
    await expect(page.getByText('Xem chi tiết')).toHaveCount(0);

    await page.getByPlaceholder(value('ui.collection.search')).fill('zzz');
    await expect(page.getByText(value('ui.collection.no-match').replace('{query}', 'zzz'), { exact: true })).toBeVisible();
  });

  test('ko: trang chi tiết dịch tiêu đề các mục và công cụ khách', async ({ page }) => {
    await page.goto('/collection/sculpture/exhibits/10000000-0000-4000-8000-000000000001');
    await expect(page.getByRole('heading', { level: 2, name: value('ui.exhibit.story') })).toBeVisible();
    await expect(page.getByRole('button', { name: value('ui.reading.mode'), exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: value('ui.theme.to-dark') })).toBeVisible();
    await expect(page.getByRole('textbox', { name: value('ui.notes.label') })).toBeVisible();
    await expect(page.getByRole('link', { name: value('ui.exhibit.back-to-room') })).toBeVisible();

    await page.getByRole('button', { name: value('ui.common.report-content') }).click();
    const dialog = page.getByRole('dialog', { name: value('ui.report.title') });
    await expect(dialog.getByRole('combobox', { name: value('ui.report.category') })).toContainText(value('ui.report.category.typo'));
    await expect(dialog.getByRole('textbox', { name: value('ui.report.details') })).toBeVisible();
    await expect(dialog.getByRole('button', { name: value('ui.report.send') })).toBeVisible();
  });
});

test('ko: trang tour dịch phần giới thiệu, nút mở 3D và danh mục', async ({ page }) => {
  const value = (key: string) => PUBLIC_UI_STRINGS.find((item) => item.namespace === key)!.values.ko;
  await installMuseumApi(page);
  await installStrings(page);
  await page.addInitScript(() => localStorage.setItem('aura:visitor:locale:v1', '{"version":1,"value":"ko"}'));
  await page.goto('/tour?room=sculpture');
  await expect(page.getByRole('heading', { level: 1, name: value('ui.tour.picker-title') })).toBeVisible();
  await expect(page.getByRole('button', { name: value('ui.tour.open') })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: value('ui.catalogue.title') })).toBeVisible();
  await expect(page.getByText(value('ui.tour.summary-shapes').replace('{count}', '5'))).toBeVisible();
  await expect(page.getByText('Mở phòng 3D')).toHaveCount(0);
});

test('tiêu đề tab và mô tả trang theo ngôn ngữ và theo trang', async ({ page }) => {
  const value = (key: string) => PUBLIC_UI_STRINGS.find((item) => item.namespace === key)!.values.ko;
  await installMuseumApi(page);
  await installStrings(page);
  await page.goto('/');
  await expect(page).toHaveTitle('Aura Museum — Nghệ thuật và di sản');

  await page.addInitScript(() => localStorage.setItem('aura:visitor:locale:v1', '{"version":1,"value":"ko"}'));
  await page.goto('/collection?room=sculpture');
  await expect(page).toHaveTitle(value('ui.meta.title').replace('{page}', value('ui.collection.title')));
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', value('ui.meta.description'));

  await page.goto('/collection/sculpture/exhibits/10000000-0000-4000-8000-000000000001');
  await expect(page).toHaveTitle('Hiện vật 1 — Aura Museum');
  await page.goto('/khong-co-trang-nay');
  await expect(page).toHaveTitle(value('ui.meta.title').replace('{page}', value('ui.not-found.title')));
});

test('ko: tiêu đề thông báo sau khi gửi báo cáo cũng đã dịch', async ({ page }) => {
  const value = (key: string) => PUBLIC_UI_STRINGS.find((item) => item.namespace === key)!.values.ko;
  await installMuseumApi(page);
  await installStrings(page);
  await page.route('**/api/public/reports', (route) =>
    fulfillMuseum(route, envelope({ id: 'c1111111-1111-4111-8111-111111111111', status: 'open' }), 201));
  await page.addInitScript(() => localStorage.setItem('aura:visitor:locale:v1', '{"version":1,"value":"ko"}'));
  await page.goto('/collection/sculpture/exhibits/10000000-0000-4000-8000-000000000001');

  await page.getByRole('button', { name: value('ui.common.report-content') }).click();
  const dialog = page.getByRole('dialog', { name: value('ui.report.title') });
  await dialog.getByRole('combobox', { name: value('ui.report.category') }).selectOption('typo');
  await dialog.getByRole('textbox', { name: value('ui.report.details') }).fill('오타가 있습니다');
  await dialog.getByRole('button', { name: value('ui.report.send') }).click();

  const notification = page.getByRole('alert').filter({ hasText: value('ui.report.sent') });
  await expect(notification).toContainText(value('ui.notify.success'));
  await expect(notification).not.toContainText('Thành công');
});

