import { expect, test } from '@playwright/test';
import { installMedia } from './fixtures/publicMediaApi';
import { LANGUAGE_LABEL, uiText } from './fixtures/uiText';

const transcript = (locale: string) => uiText(locale, 'ui.exhibit.transcript', 'Bản thuyết minh');
const trackGroupName = (locale: string) => uiText(locale, 'ui.audio.language-switch', 'Ngôn ngữ bản thu');
const audioNote = (locale: string, language: string) =>
  uiText(locale, 'ui.exhibit.audioLanguage', 'Thuyết minh và phụ đề hiện có bằng {language}.').replace('{language}', language);
const panelName = (locale: string) => uiText(locale, 'ui.panel.aria', 'Chi tiết hiện vật');

test('card text and image alt use the selected locale', async ({ page }) => {
  await installMedia(page);
  await page.goto('/collection');
  await page.getByRole('combobox', { name: LANGUAGE_LABEL }).selectOption('en');
  const card = page.getByRole('list', { name: uiText('en', 'ui.collection.grid-aria', 'Hiện vật trong bộ sưu tập') }).getByRole('listitem').first();
  await expect(card.getByRole('heading', { name: 'Ceramic vase' })).toBeVisible();
  await expect(card.getByRole('img', { name: 'Vase photo' })).toBeAttached();
});

test('2D detail and 3D tour panel switch audio tracks across locales and show language notes', async ({ page }) => {
  const room = await installMedia(page);
  const exhibit = room.exhibits[0];
  await page.route('**/api/public/translations**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, data: {}, message: null }),
    headers: {
      'Access-Control-Allow-Origin': route.request().headers().origin ?? 'http://127.0.0.1:4173',
      'Access-Control-Allow-Credentials': 'true',
    },
  }));

  // 2D detail page: switch to English, then French + manual English audio track selection.
  await page.goto(`/collection/${room.slug}/exhibits/${exhibit.id}`);
  await page.getByRole('combobox', { name: LANGUAGE_LABEL }).selectOption('en');
  await expect(page.locator('audio[data-guide-audio="true"]')).toHaveAttribute('src', /3d6c8cb8-/);
  await expect(page.getByRole('region', { name: transcript('en') })).toContainText('Narration');

  await page.getByRole('combobox', { name: LANGUAGE_LABEL }).selectOption('fr');
  await expect(page.locator('audio[data-guide-audio="true"]')).toHaveAttribute('src', /guide\.wav/);
  await expect(page.getByText(audioNote('fr', 'Tiếng Việt'))).toBeVisible();
  const trackGroup = page.getByRole('group', { name: trackGroupName('fr') });
  await trackGroup.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('audio[data-guide-audio="true"]')).toHaveAttribute('src', /3d6c8cb8-/);
  await expect(page.getByText(audioNote('fr', 'English')).first()).toBeVisible();
  await expect(page.getByRole('region', { name: transcript('fr') })).toContainText('Narration');

  // 3D tour panel (DOM mode before opening WebGL): selects English audio/transcript and supports switching.
  await page.goto(`/tour?room=${room.slug}&exhibit=${exhibit.id}`);
  await page.getByRole('combobox', { name: LANGUAGE_LABEL }).selectOption('en');
  const enPanel = page.getByRole('complementary', { name: panelName('en') });
  await expect(enPanel.locator('audio[data-guide-audio="true"]')).toHaveAttribute('src', /3d6c8cb8-/);
  await expect(enPanel.getByRole('region', { name: transcript('en') })).toContainText('Narration');
  await page.getByRole('combobox', { name: LANGUAGE_LABEL }).selectOption('fr');
  const panel = page.getByRole('complementary', { name: panelName('fr') });
  await expect(panel.locator('audio[data-guide-audio="true"]')).toHaveAttribute('src', /guide\.wav/);
  await expect(panel.getByText(audioNote('fr', 'Tiếng Việt'))).toBeVisible();
  await panel.getByRole('group', { name: trackGroupName('fr') }).getByRole('button', { name: 'English' }).click();
  await expect(panel.locator('audio[data-guide-audio="true"]')).toHaveAttribute('src', /3d6c8cb8-/);
  await expect(panel.getByRole('region', { name: transcript('fr') })).toContainText('Narration');
});
