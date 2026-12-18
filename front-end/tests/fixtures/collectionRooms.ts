import type { Page } from '@playwright/test';

export const roomTrigger = (page: Page) => page.getByRole('button', { name: /^Chọn phòng trưng bày: / });

/** Mở bảng chọn phòng của trang Bộ sưu tập (nếu đang đóng) và trả về nhóm nút phòng. */
export async function openRooms(page: Page) {
  const trigger = roomTrigger(page);
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  return page.getByRole('group', { name: 'Chọn phòng trưng bày' });
}
