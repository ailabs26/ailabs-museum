import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PublicLocaleProvider, usePublicLocale } from '@/core/i18n/public-locale';
import { publicLocaleStore } from '@/helpers/publicLocale';
import { envelope, failure, stubHttp, type StubReply } from '@/services/stubHttp.testHelper';
import type { RoomSummary } from '@/validations/roomSchema';
import { cleanupHooks, installDom, renderHook, settle, waitUntil } from './renderHook.testHelper';
import { makeRoom, makeSummary } from './roomFixtures.testHelper';
import { useMuseumRooms } from './useMuseumRooms';

describe('useMuseumRooms', () => {
  let client: QueryClient;
  let stub: ReturnType<typeof stubHttp>;
  let list: RoomSummary[];
  let details: Record<string, () => StubReply>;
  const requests = (path: string) => stub.seen.filter((request) => request.url === path).length;

  beforeEach(() => {
    installDom();
    publicLocaleStore.update(() => 'vi');
    client = new QueryClient();
    list = [makeSummary(1), makeSummary(2)];
    details = { '/rooms/phong-1': () => ({ body: envelope(makeRoom(1)) }), '/rooms/phong-2': () => ({ body: envelope(makeRoom(2)) }) };
    stub = stubHttp(({ url }) => {
      if (url === '/rooms') return { body: envelope(list) };
      return details[url]?.() ?? { body: envelope({}) };
    });
  });
  afterEach(() => {
    cleanupHooks();
    stub.restore();
    client.clear();
  });

  const mount = (slug: string | null) => renderHook((requested: string | null) => ({ ...useMuseumRooms(requested), locale: usePublicLocale() }), {
    props: slug,
    wrapper: ({ children }) => createElement(QueryClientProvider, { client }, createElement(PublicLocaleProvider, null, children)),
  });

  it('không chỉ định phòng → mở phòng đầu tiên; có slug → mở đúng phòng đó', async () => {
    const view = mount(null);
    await waitUntil(() => view.result.current.room.isSuccess);
    expect(view.result.current.room.data?.slug).toBe('phong-1');
    view.rerender('phong-2');
    await waitUntil(() => view.result.current.room.data?.slug === 'phong-2');
    expect(view.result.current.selectedRoom?.slug).toBe('phong-2');
  });

  it('slug không tồn tại → không chọn phòng và không gọi API chi tiết', async () => {
    const { result } = mount('khong-co');
    await waitUntil(() => result.current.rooms.isSuccess);
    await settle();
    expect(result.current).toMatchObject({ selectedRoom: undefined, selectedSlug: 'khong-co', room: { fetchStatus: 'idle' } });
    expect(stub.seen.some((request) => request.url.startsWith('/rooms/'))).toBe(false);
  });

  it('phòng vừa bị ẩn (404) → tải lại danh sách và chuyển sang phòng còn lại', async () => {
    details['/rooms/phong-1'] = () => {
      list = [makeSummary(2)];
      return failure(404, 'Không tìm thấy phòng');
    };
    const { result } = mount(null);
    await waitUntil(() => result.current.room.data?.slug === 'phong-2', 'phòng còn lại');
    expect(result.current.rooms.data?.map((room) => room.slug)).toEqual(['phong-2']);
    expect([requests('/rooms'), requests('/rooms/phong-1')]).toEqual([2, 1]);
  });

  it('phòng lỗi máy chủ (500) → báo lỗi, không tải lại danh sách và không tự thử lại', async () => {
    details['/rooms/phong-1'] = () => failure(500, 'Lỗi');
    const { result } = mount(null);
    await waitUntil(() => result.current.room.isError);
    await settle();
    expect([requests('/rooms'), requests('/rooms/phong-1')]).toEqual([1, 1]);
  });

  it('đổi ngôn ngữ dịch tên phòng từ cache, không tải lại phòng', async () => {
    const i18n = { vi: { name: 'Phòng 1', description: null }, en: { name: 'Room 1', description: null } };
    list = [makeSummary(1, { i18n })];
    details['/rooms/phong-1'] = () => ({ body: envelope(makeRoom(1, 1, { i18n })) });
    const { result } = mount(null);
    await waitUntil(() => result.current.room.isSuccess);
    act(() => result.current.locale.setLocale('en'));
    expect([result.current.selectedRoom?.name, result.current.room.data?.name]).toEqual(['Room 1', 'Room 1']);
    await settle();
    expect([requests('/rooms'), requests('/rooms/phong-1')]).toEqual([1, 1]);
  });

  it('refresh tải lại cả danh sách lẫn phòng đang xem', async () => {
    const { result } = mount(null);
    await waitUntil(() => result.current.room.isSuccess);
    await act(async () => { await result.current.refresh(); });
    expect([requests('/rooms'), requests('/rooms/phong-1')]).toEqual([2, 2]);
  });
});
