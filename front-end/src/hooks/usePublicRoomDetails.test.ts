import { createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { envelope, failure, stubHttp } from '@/services/stubHttp.testHelper';
import { cleanupHooks, installDom, renderHook, settle, waitUntil } from './renderHook.testHelper';
import { makeRoom, makeSummary } from './roomFixtures.testHelper';
import { usePublicRoomDetails } from './usePublicRoomDetails';

describe('usePublicRoomDetails', () => {
  let client: QueryClient;
  let stub: ReturnType<typeof stubHttp>;
  const ROOMS = [makeSummary(2), makeSummary(1)];

  beforeEach(() => {
    installDom();
    client = new QueryClient();
    stub = stubHttp(({ url }) => (url === '/rooms/phong-1' ? failure(500, 'Lỗi') : { body: envelope(makeRoom(2)) }));
  });
  afterEach(() => {
    cleanupHooks();
    stub.restore();
    client.clear();
  });

  const mount = (enabled: boolean, scope?: 'museum-tour' | 'museum-footer') => renderHook((isEnabled: boolean) => usePublicRoomDetails(ROOMS, isEnabled, scope), {
    props: enabled, wrapper: ({ children }) => createElement(QueryClientProvider, { client }, children),
  });

  it('kết quả theo đúng thứ tự truyền vào; một phòng lỗi không ảnh hưởng phòng khác và không tự thử lại', async () => {
    const { result } = mount(true);
    await waitUntil(() => result.current.every((query) => !query.isPending));
    await settle();
    expect(result.current.map((query) => query.data?.slug)).toEqual(['phong-2', undefined]);
    expect(result.current[1].isError).toBe(true);
    expect(stub.seen).toHaveLength(2);
  });

  it('chưa bật thì không gọi API; bật lên mới tải', async () => {
    const view = mount(false);
    await settle();
    expect(stub.seen).toHaveLength(0);
    view.rerender(true);
    await waitUntil(() => view.result.current[0].isSuccess);
  });

  it('chân trang dùng cache riêng, không giữ request của trang đang xem', async () => {
    const { result } = mount(true, 'museum-footer');
    await waitUntil(() => result.current[0].isSuccess);
    const scopes = client.getQueryCache().getAll().map((query) => query.queryKey[0]);
    expect(new Set(scopes)).toEqual(new Set(['museum-footer']));
  });
});
