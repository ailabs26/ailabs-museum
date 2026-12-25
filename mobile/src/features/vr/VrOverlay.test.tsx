import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { BackHandler, StyleSheet } from 'react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { watchDeviceRotation } from './motionSensor';
import { VrOverlay, type VrOverlayProps } from './VrOverlay';
import { VrSession } from './VrSession';

const mockStop = jest.fn();
jest.mock('./motionSensor', () => ({ watchDeviceRotation: jest.fn(() => mockStop) }));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => {}),
  deactivateKeepAwake: jest.fn(async () => {}),
}));
const keepAwake = jest.requireMock('expo-keep-awake') as Record<string, jest.Mock>;

function setup(overrides: Partial<VrOverlayProps> = {}) {
  const props: VrOverlayProps = {
    session: new VrSession(), holdSide: 1, card: null, onCardTimeout: jest.fn(), onExit: jest.fn(), ...overrides,
  };
  const view = render(<ThemeProvider><VrOverlay {...props} /></ThemeProvider>);
  return { props, view };
}

function touch(moves: [number, number][]) {
  const surface = screen.getByTestId('vr-look-surface');
  const event = (x: number, y: number, time: number) => {
    const point = { identifier: 1, pageX: x, pageY: y, timestamp: time };
    return {
      nativeEvent: { ...point, touches: [point], changedTouches: [point] },
      touchHistory: {
        indexOfSingleActiveTouch: 0, mostRecentTimeStamp: time, numberActiveTouches: 1,
        touchBank: [{ touchActive: true, startPageX: 0, startPageY: 0, startTimeStamp: 1,
          currentPageX: x, currentPageY: y, currentTimeStamp: time, previousPageX: 0, previousPageY: 0, previousTimeStamp: 1 }],
      },
    };
  };
  fireEvent(surface, 'responderGrant', event(0, 0, 1));
  moves.forEach(([x, y], i) => fireEvent(surface, 'responderMove', event(x, y, i + 2)));
  const [x, y] = moves.at(-1) ?? [0, 0];
  fireEvent(surface, 'responderRelease', event(x, y, 99));
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.useRealTimers(); jest.clearAllMocks(); });

describe('VrOverlay', () => {
  it('khi chưa có cảm biến thì hướng dẫn chế độ mô phỏng, có cảm biến thì hướng dẫn dùng kính', () => {
    setup();
    expect(within(screen.getByTestId('vr-card-top')).getByText(/Đang mô phỏng/)).toBeTruthy();
    const listener = jest.mocked(watchDeviceRotation).mock.calls[0]![0];
    act(() => listener({ alpha: 0, beta: 0, gamma: -1.5 }));
    expect(within(screen.getByTestId('vr-card-top')).getByText(/vào kính/)).toBeTruthy();
  });

  it('hiện thông tin hiện vật cho cả hai mắt, trình đọc màn hình chỉ đọc một bản', () => {
    const { props } = setup({ card: { title: 'Trống đồng', body: 'Ngọc Lũ' } });
    const hidden = { includeHiddenElements: true };
    expect(screen.getAllByText('Trống đồng', hidden)).toHaveLength(2);
    expect(screen.getAllByText('Trống đồng')).toHaveLength(1);
    act(() => jest.advanceTimersByTime(12000));
    expect(props.onCardTimeout).toHaveBeenCalledTimes(1);
  });

  it('chữ xoay theo chiều máy nằm ngang', () => {
    setup({ holdSide: -1 });
    expect(StyleSheet.flatten(screen.getByTestId('vr-card-top').props.style).transform).toEqual([{ rotate: '-90deg' }]);
  });

  it('chạm để chọn, kéo để nhìn quanh mà không chọn nhầm', () => {
    const session = new VrSession();
    const drag = jest.spyOn(session.pose, 'drag');
    setup({ session });
    touch([]);
    expect(session.consumeTap()).toBe(true);
    touch([[0, 40]]);
    expect(session.consumeTap()).toBe(false);
    expect(drag.mock.calls.at(-1)![0]).toBeGreaterThan(0);
  });

  it('nút thoát và nút Back của Android đều thoát VR', () => {
    let back: (() => boolean | null | undefined) | undefined;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_name, handler) => {
      back = handler;
      return { remove: jest.fn() };
    });
    const { props } = setup();
    fireEvent.press(screen.getByTestId('vr-exit'));
    expect(back!()).toBe(true);
    expect(props.onExit).toHaveBeenCalledTimes(2);
  });

  it('giữ màn hình sáng khi đang xem và trả lại khi thoát', () => {
    const { view } = setup();
    expect(keepAwake.activateKeepAwakeAsync).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(keepAwake.deactivateKeepAwake).toHaveBeenCalledTimes(1);
    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it('đặt lại hướng nhìn', () => {
    const session = new VrSession();
    const recenter = jest.spyOn(session, 'recenter');
    setup({ session });
    fireEvent.press(screen.getByTestId('vr-recenter'));
    expect(recenter).toHaveBeenCalledTimes(1);
  });
});
