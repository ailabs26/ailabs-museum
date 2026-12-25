import { createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { envelope, failure, stubHttp } from '@/services/stubHttp.testHelper';
import { cleanupHooks, installDom, renderHook, settle, waitUntil } from './renderHook.testHelper';
import { makeRoom, makeSummary, uuid } from './roomFixtures.testHelper';
import { useResolvedVisitorExhibits } from './useResolvedVisitorExhibits';

const ref = (room: number, exhibit: number) => ({ roomId: uuid(room), exhibitId: uuid(exhibit) });

describe('useResolvedVisitorExhibits', () => {
  let client: QueryClient;
  let stub: ReturnType<typeof stubHttp>;

  beforeEach(() => {
    installDom();
    client = new QueryClient();
    stub = stubHttp(({ url }) => {
      const room = Number(/^\/rooms\/phong-(\d+)$/.exec(url)?.[1]);
      return room === 3 ? failure(500, 'Lỗi') : { body: envelope(makeRoom(room)) };
    });
  });
  afterEach(() => {
    cleanupHooks();
    stub.restore();
    client.clear();
  });

  async function resolve(refs: ReturnType<typeof ref>[], rooms = [1, 2, 3].map((n) => makeSummary(n))) {
    const { result } = renderHook(() => useResolvedVisitorExhibits(refs, rooms), {
      props: undefined, wrapper: ({ children }) => createElement(QueryClientProvider, { client }, children),
    });
    await waitUntil(() => !result.current.isLoading);
    return result.current;
  }

  it('giữ thứ tự đã lưu dù nằm ở nhiều phòng; mỗi phòng chỉ tải một lần', async () => {
    const { entries, hasError } = await resolve([ref(2, 201), ref(1, 102), ref(2, 202)]);
    expect(entries.map((entry) => [entry?.room.slug, entry?.exhibit.name])).toEqual([
      ['phong-2', 'Hiện vật 201'], ['phong-1', 'Hiện vật 102'], ['phong-2', 'Hiện vật 202'],
    ]);
    expect(hasError).toBe(false);
    expect(stub.seen.map((request) => request.url).sort()).toEqual(['/rooms/phong-1', '/rooms/phong-2']);
  });

  it('hiện vật đã gỡ hoặc phòng không còn công khai → chỗ đó trống, không đoán sang phòng khác', async () => {
    const { entries, hasError } = await resolve([ref(1, 999), ref(9, 101), ref(2, 101), ref(1, 101)]);
    expect(entries.map((entry) => entry?.exhibit.name)).toEqual([undefined, undefined, undefined, 'Hiện vật 101']);
    expect(hasError).toBe(false);
  });

  it('một phòng lỗi → báo lỗi nhưng hiện vật phòng khác vẫn dùng được', async () => {
    const { entries, hasError } = await resolve([ref(3, 301), ref(1, 101)]);
    expect(hasError).toBe(true);
    expect(entries.map((entry) => entry?.exhibit.name)).toEqual([undefined, 'Hiện vật 101']);
  });

  it('cache cũ chưa được dùng cho tới khi kiểm tra lại với máy chủ', async () => {
    client.setQueryData(['museum-tour', 'room', uuid(1), 'phong-1'], makeRoom(1, 2));
    const { result } = renderHook(() => useResolvedVisitorExhibits([ref(1, 101)], [makeSummary(1)]), {
      props: undefined, wrapper: ({ children }) => createElement(QueryClientProvider, { client }, children),
    });
    expect(result.current).toMatchObject({ entries: [undefined], isLoading: true });
    await waitUntil(() => !!result.current.entries[0]);
    expect(stub.seen).toHaveLength(1);
  });

  it('chưa lưu hiện vật nào → không gọi API', async () => {
    expect(await resolve([])).toEqual({ entries: [], isLoading: false, hasError: false });
    await settle();
    expect(stub.seen).toHaveLength(0);
  });
});
