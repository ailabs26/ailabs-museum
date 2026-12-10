
import { http } from '@/core/api/http-client';
import { searchExhibits } from './search-api';

jest.mock('@/core/api/http-client', () => ({ http: { raw: { get: jest.fn() } } }));
const id = 'c8a43701-5f82-4cb1-9d60-a82170000001';
const roomId = 'c8a43701-5f82-4cb1-9d60-a82170000002';
const item = { id, roomId, name: '清代', description: 'Đã dịch', image: { id, url: 'file:///tmp/image' }, model: {} };
const envelope = { success: true, data: [item], meta: { page: 1, pageSize: 12, total: 15 } };
const get = jest.mocked(http.raw.get);

it('passes the unmodified query params to Axios and retains only the public search projection', async () => {
  get.mockResolvedValueOnce({ data: envelope });
  const signal = new AbortController().signal;
  await expect(searchExhibits({ q: 'Gốm %_ 清', roomId, locale: 'zh' }, 1, signal)).resolves.toEqual({
    items: [{ id, roomId, name: '清代', description: 'Đã dịch', image: null }], page: 1, pageSize: 12, total: 15,
  });
  expect(get).toHaveBeenLastCalledWith('/rooms/search', { params: { q: 'Gốm %_ 清', roomId, lang: 'zh', page: 1, pageSize: 12 }, signal });
});

it.each([
  { ...envelope, success: false },
  { ...envelope, meta: { ...envelope.meta, page: 2 } },
  { ...envelope, meta: { ...envelope.meta, total: -1 } },
  { ...envelope, data: [{ ...item, id: 'bogus' }] },
  { ...envelope, data: [{ ...item, roomId: id }] },
])('rejects a response with a contract mismatch', async (data) => {
  get.mockResolvedValueOnce({ data });
  await expect(searchExhibits({ q: 'Gốm', roomId, locale: 'vi' }, 1)).rejects.toMatchObject({ status: 502 });
});

it('omits the room filter for all rooms', async () => {
  get.mockResolvedValueOnce({ data: envelope });
  await searchExhibits({ q: 'Gốm', roomId: null, locale: 'vi' }, 1);
  expect(get.mock.lastCall?.[1]?.params).not.toHaveProperty('roomId');
});
