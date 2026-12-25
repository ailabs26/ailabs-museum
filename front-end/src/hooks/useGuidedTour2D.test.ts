import { act, createElement } from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MuseumProvider } from '@/contexts/MuseumContext';
import { buildGuidedTourSteps } from '@/helpers/buildGuidedTourSteps';
import type { RoomDetail, RoomSummary } from '@/validations/roomSchema';
import { cleanupHooks, installDom, renderHook } from './renderHook.testHelper';
import { makeRoom, makeSummary } from './roomFixtures.testHelper';
import { useGuidedTour2D } from './useGuidedTour2D';

const ROOM = makeRoom(1, 3);
const STEPS = buildGuidedTourSteps(ROOM).map((step) => step.exhibitId);
const detailPath = (exhibitId: string) => `/collection/phong-1/exhibits/${exhibitId}`;
type Props = { room?: RoomDetail; publicRooms?: readonly RoomSummary[] };

describe('useGuidedTour2D', () => {
  beforeEach(() => { installDom(); });
  afterEach(cleanupHooks);

  /** Route suy từ URL như trang chi tiết thật, nên điều hướng của hook tác động ngược lại hook. */
  function mount(props: Props = { room: ROOM, publicRooms: [makeSummary(1)] }) {
    return renderHook(({ room, publicRooms }: Props) => {
      const location = useLocation();
      const navigate = useNavigate();
      const [, slug, exhibitId] = /^\/collection\/([^/]+)\/exhibits\/([^/]+)$/.exec(location.pathname) ?? [];
      const route = { roomId: slug === ROOM.slug ? ROOM.id : null, exhibitId: exhibitId ?? null };
      return { tour: useGuidedTour2D({ room, publicRooms, route }), url: location.pathname + location.search, navigate };
    }, {
      props,
      wrapper: ({ children }) => createElement(MemoryRouter, { initialEntries: ['/collection'] }, createElement(MuseumProvider, null, children)),
    });
  }
  function started() {
    const view = mount();
    act(() => view.result.current.tour.startFromRoom(ROOM));
    return view;
  }

  it('bắt đầu từ phòng → mở hiện vật đầu tiên và tour vẫn chạy', () => {
    const { result } = started();
    expect(result.current.url).toBe(detailPath(STEPS[0]));
    expect(result.current.tour).toMatchObject({ status: 'running', isCurrentRoute: true, isSameRoom: true });
  });

  it('tiếp / lùi mở đúng trang hiện vật; lùi ở bước đầu không làm gì', () => {
    const { result } = started();
    act(() => result.current.tour.previous());
    expect(result.current.url).toBe(detailPath(STEPS[0]));
    act(() => result.current.tour.next());
    expect(result.current).toMatchObject({ url: detailPath(STEPS[1]), tour: { status: 'running', currentIndex: 1 } });
    act(() => result.current.tour.previous());
    expect(result.current).toMatchObject({ url: detailPath(STEPS[0]), tour: { currentIndex: 0 } });
  });

  it('bấm Tiếp hai lần liền khi trang chưa kịp đổi chỉ tiến một bước', () => {
    const { result } = started();
    act(() => { result.current.tour.next(); result.current.tour.next(); });
    expect(result.current).toMatchObject({ url: detailPath(STEPS[1]), tour: { currentIndex: 1 } });
  });

  it('Tiếp ở bước cuối → hoàn thành và ở lại trang', () => {
    const { result } = started();
    for (let step = 0; step < STEPS.length; step += 1) act(() => result.current.tour.next());
    expect(result.current).toMatchObject({ url: detailPath(STEPS[2]), tour: { status: 'completed' } });
  });

  it('khách tự sang trang khác → tạm dừng; tiếp tục thì quay về đúng hiện vật', () => {
    const { result } = started();
    act(() => result.current.tour.next());
    act(() => result.current.navigate(detailPath(STEPS[2])));
    expect(result.current.tour).toMatchObject({ status: 'paused', isCurrentRoute: false, currentIndex: 1 });
    act(() => result.current.tour.resume());
    expect(result.current).toMatchObject({ url: detailPath(STEPS[1]), tour: { status: 'running', isCurrentRoute: true } });
  });

  it('chuyển sang 3D → tạm dừng tour 2D và mở đúng phòng, hiện vật', () => {
    const { result } = started();
    act(() => result.current.tour.continueIn3D());
    expect(result.current.url).toBe(`/tour?room=phong-1&exhibit=${STEPS[0]}`);
    expect(result.current.tour.status).toBe('paused');
  });

  it('phòng bị ẩn khỏi danh sách công khai → kết thúc tour', () => {
    const view = started();
    view.rerender({ room: ROOM, publicRooms: [makeSummary(2)] });
    expect(view.result.current.tour).toMatchObject({ status: 'idle', currentStep: null });
  });

  it('danh sách phòng chưa tải xong thì chưa được kết thúc tour', () => {
    const view = started();
    view.rerender({ room: ROOM, publicRooms: undefined });
    expect(view.result.current.tour.status).toBe('running');
  });

  it('phòng trống hoặc hiện vật không thuộc phòng → không bắt đầu, không chuyển trang', () => {
    const { result } = mount();
    act(() => result.current.tour.startFromRoom(makeRoom(1, 0)));
    act(() => result.current.tour.startFromExhibit(ROOM, 'khong-co'));
    expect(result.current).toMatchObject({ url: '/collection', tour: { status: 'idle' } });
  });

  it('bắt đầu từ hiện vật đang xem → tour bắt đầu ở đúng bước đó', () => {
    const { result } = mount();
    act(() => result.current.navigate(detailPath(STEPS[1])));
    act(() => result.current.tour.startFromExhibit(ROOM, STEPS[1]));
    expect(result.current).toMatchObject({ url: detailPath(STEPS[1]), tour: { status: 'running', currentIndex: 1 } });
  });

  it('thoát → về idle, trang giữ nguyên', () => {
    const { result } = started();
    act(() => result.current.tour.exit());
    expect(result.current).toMatchObject({ url: detailPath(STEPS[0]), tour: { status: 'idle' } });
  });
});
