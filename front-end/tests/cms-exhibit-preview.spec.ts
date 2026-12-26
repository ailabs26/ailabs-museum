import { expect, test } from '@playwright/test';
import { installExhibitEditApi } from './fixtures/exhibitEditApi';
import { fulfillMuseum } from './fixtures/museumApi';
import { envelope, roomA } from './fixtures/museumContent';
import { sceneReady } from './fixtures/museumUi';

const SCENE_ERROR = 'Trình duyệt không mở được không gian 3D';

/**
 * Trang xem trước nằm ngoài khung trang khách nên không có `PublicLocaleProvider`. Component dùng chung với phòng 3D
 * mà đòi provider này thì cả khung 3D sập, còn trang chỉ báo "trình duyệt không mở được".
 */
test('the CMS preview opens the draft in the 3D room and follows the chosen language', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const { records: [draft] } = await installExhibitEditApi(page);
  draft.room = { id: roomA.id, slug: roomA.slug, name: roomA.name } as typeof draft.room;
  draft.content.name = { vi: 'Trống đồng nháp', en: 'Draft bronze drum' };
  await page.route(`**/api/rooms/${roomA.slug}`, (route) => fulfillMuseum(route, envelope(roomA)));

  await page.goto(`/admin/exhibits/${draft.id}/preview`);

  await expect(page.getByLabel('Phòng trưng bày 3D', { exact: true })).toBeVisible(sceneReady);
  await expect(page.getByText(SCENE_ERROR)).toHaveCount(0);
  const dock = page.getByRole('group', { name: 'Chọn nhanh hiện vật' });
  const detail = page.getByRole('complementary', { name: 'Chi tiết hiện vật' });
  await expect(dock.getByRole('button', { name: 'Lia camera tới Trống đồng nháp' })).toHaveAttribute('aria-pressed', 'true');
  await expect(detail).toContainText('Trống đồng nháp');

  // Đổi ngôn ngữ nội dung: tên hiện vật đổi theo, khung 3D vẫn còn.
  await page.getByRole('radiogroup', { name: 'Ngôn ngữ nội dung xem trước' }).getByText('English', { exact: true }).click();
  await expect(dock.getByRole('button', { name: 'Lia camera tới Draft bronze drum' })).toBeVisible();
  await expect(detail).toContainText('Draft bronze drum');
  await expect(page.getByLabel('Phòng trưng bày 3D', { exact: true })).toBeVisible();

  // Bản nháp thay chỗ hiện vật đầu tiên (cùng id). Bấm hiện vật bên cạnh thì khung chi tiết chuyển theo.
  const neighbour = roomA.exhibits[1].name;
  await dock.getByRole('button', { name: `Lia camera tới ${neighbour}`, exact: true }).click();
  await expect(detail).toContainText(neighbour);
  expect(errors).toEqual([]);
});
