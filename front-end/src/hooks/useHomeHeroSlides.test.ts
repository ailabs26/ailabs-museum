import { createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PublicLocaleProvider } from '@/core/i18n/public-locale';
import { publicLocaleStore } from '@/helpers/publicLocale';
import { envelope, failure, stubHttp, type StubReply } from '@/services/stubHttp.testHelper';
import { cleanupHooks, installDom, renderHook, settle, waitUntil } from './renderHook.testHelper';
import { makeRoom, makeSummary } from './roomFixtures.testHelper';
import { useHomeHeroSlides } from './useHomeHeroSlides';

type Input = Parameters<typeof useHomeHeroSlides>[0];
const input = (count: number, isRoomReady = true) => ({
  rooms: { isSuccess: true, data: Array.from({ length: count }, (_, index) => makeSummary(index + 1)) },
  room: isRoomReady ? { isSuccess: true, data: makeRoom(1) } : { isSuccess: false, data: undefined },
  selectedRoom: makeSummary(1),
}) as unknown as Input;

describe('useHomeHeroSlides', () => {
  let client: QueryClient;
  let stub: ReturnType<typeof stubHttp>;
  let answerRoom: (room: number) => StubReply | Promise<StubReply>;
  const roomRequests = () => stub.seen.map((request) => request.url).filter((url) => url.startsWith('/rooms/'));

  beforeEach(() => {
    installDom();
    publicLocaleStore.update(() => 'vi');
    client = new QueryClient();
    answerRoom = (room) => ({ body: envelope(makeRoom(room)) });
    stub = stubHttp(({ url }) => {
      const room = /^\/rooms\/phong-(\d+)$/.exec(url)?.[1];
      return room ? answerRoom(Number(room)) : { body: envelope({}) };
    });
  });
  afterEach(() => {
    cleanupHooks();
    stub.restore();
    client.clear();
  });

  const mount = (props: Input) => renderHook((value: Input) => useHomeHeroSlides(value), {
    props, wrapper: ({ children }) => createElement(QueryClientProvider, { client }, createElement(PublicLocaleProvider, null, children)),
  }).result;
  const namesOf = (slides: ReturnType<typeof useHomeHeroSlides>) => slides.map((slide) => slide.name.replace('Hiện vật ', ''));

  it('đang tải các phòng khác → chỉ hiện phòng đang chọn; tải xong mới trộn xen kẽ một lần', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    answerRoom = async (room) => {
      if (room === 3) await gate;
      return { body: envelope(makeRoom(room)) };
    };
    const slides = mount(input(3));
    await waitUntil(() => client.getQueryCache().findAll({ queryKey: ['museum-tour'] }).some((query) => query.state.status === 'success'));
    await settle();
    expect(namesOf(slides.current)).toEqual(['101', '102']);
    release();
    await waitUntil(() => slides.current.length > 2);
    expect(namesOf(slides.current)).toEqual(['101', '201', '301', '102', '202', '302']);
  });

  it('một phòng lỗi thì bỏ qua phòng đó, không treo dải ảnh', async () => {
    answerRoom = (room) => (room === 2 ? failure(500, 'Lỗi') : { body: envelope(makeRoom(room)) });
    const slides = mount(input(3));
    await waitUntil(() => slides.current.length > 2);
    expect(namesOf(slides.current)).toEqual(['101', '301', '102', '302']);
  });

  it('chỉ tải thêm tối đa 4 phòng và không tải lại phòng đang chọn', async () => {
    const slides = mount(input(8));
    await waitUntil(() => slides.current.length > 2);
    expect(roomRequests().sort()).toEqual(['/rooms/phong-2', '/rooms/phong-3', '/rooms/phong-4', '/rooms/phong-5']);
    expect(slides.current).toHaveLength(9);
  });

  it('phòng đang chọn chưa tải xong → chưa tải thêm phòng nào', async () => {
    const slides = mount(input(3, false));
    await settle();
    expect(slides.current).toEqual([]);
    expect(roomRequests()).toEqual([]);
  });
});
