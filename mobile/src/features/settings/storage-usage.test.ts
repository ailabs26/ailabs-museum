import { onlineManager } from '@tanstack/react-query';
import { translationsQueryKey } from '@/core/i18n/translations-api';
import { createQueryClient } from '@/core/query/query-client';
import { roomKeys } from '@/features/catalogue/room-queries';
import { clearStorage, countCatalogue } from './storage-usage';

describe('storage-usage: nhóm "Nội dung xem offline"', () => {
  const setup = () => {
    const client = createQueryClient();
    client.setQueryData(roomKeys.detail('phong'), { slug: 'phong' });
    client.setQueryData(translationsQueryKey('en'), { 'ui.common.retry': 'Try again' });
    client.getQueryCache().build(client, { queryKey: ['search', 'gom'], meta: { persist: false } });
    client.setQueryData(['search', 'gom'], { items: [] });
    return client;
  };

  afterEach(() => onlineManager.setOnline(true));

  it('chỉ đếm nội dung đã tải, không đếm bản dịch giao diện hay dữ liệu tạm', () => {
    expect(countCatalogue(setup())).toBe(1);
  });

  it('xóa khi offline: bỏ nội dung phòng nhưng giữ bản dịch giao diện và kết quả tìm kiếm', async () => {
    const client = setup();
    onlineManager.setOnline(false);
    await clearStorage('catalogue', client);
    expect(client.getQueryData(roomKeys.detail('phong'))).toBeUndefined();
    expect(client.getQueryData(translationsQueryKey('en'))).toEqual({ 'ui.common.retry': 'Try again' });
    expect(client.getQueryData(['search', 'gom'])).toEqual({ items: [] });
    client.clear();
  });
});
