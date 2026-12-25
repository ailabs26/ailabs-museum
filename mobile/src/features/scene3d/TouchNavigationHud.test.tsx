import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, StyleSheet } from 'react-native';
import { TouchNavigationHud } from './TouchNavigationHud';
import { createNavigationInput, NAVIGATION, NavigationGestures } from './museumNavigation';

beforeEach(() => {
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function touch(identifier: number, pageX: number, pageY = 100) {
  return { identifier, pageX, pageY, locationX: pageX - 10, locationY: pageY - 20 };
}

function setUpHud() {
  const input = createNavigationInput();
  input.stop = jest.fn();
  input.wake = jest.fn();
  const gestures = new NavigationGestures();
  const onTap = jest.fn();
  const onAction = jest.fn();
  render(<TouchNavigationHud {...{ input, gestures, onTap, onAction }} />);
  const surface = screen.getByTestId('touch-look-surface');
  const send = (
    phase: string,
    touches: ReturnType<typeof touch>[] = [],
    changedTouches = touches,
  ) => {
    fireEvent(surface, `touch${phase}`, {
      nativeEvent: { ...changedTouches[0], touches, changedTouches },
    });
  };
  const tap = (finger: ReturnType<typeof touch>) => {
    send('Start', [finger]);
    send('End', [], [finger]);
  };
  return { input, onTap, onAction, send, tap };
}

it('bỏ qua joystick chỉ nhận kéo và giữ các nút điều hướng cho trình đọc màn hình', () => {
  const { onAction } = setUpHud();
  expect(screen.getByTestId('virtual-joystick').props.accessible).toBe(false);
  const controls = [
    ['Nâng góc nhìn', 'raise'], ['Hạ góc nhìn', 'lower'],
    ['Quay camera sang trái', 'left'], ['Bước tiến về phía trước', 'forward'],
    ['Bước lùi về phía sau', 'back'], ['Quay camera sang phải', 'right'],
    ['Đặt lại góc nhìn ban đầu', 'reset'],
  ];
  for (const [name, action] of controls) {
    const button = screen.getByRole('button', { name });
    fireEvent.press(button);
    expect(onAction).toHaveBeenLastCalledWith(action);
  }
  expect(onAction).toHaveBeenCalledTimes(controls.length);
});

it('dispatch đúng một tap bằng tọa độ local, không xoay hay ngắt camera', () => {
  const { input, onTap, tap } = setUpHud();
  tap(touch(1, 80, 120));
  expect(onTap).toHaveBeenCalledTimes(1);
  expect(onTap).toHaveBeenCalledWith(70, 100);
  expect(input.wake).not.toHaveBeenCalled();
  expect(input.look).toEqual({ x: 0, y: 0 });
});

it('drag quay về điểm đầu và release ngoài ngưỡng đều bị chặn, tap kế tiếp hoạt động', () => {
  const { input, onTap, send, tap } = setUpHud();
  const finger = touch(1, 80);
  send('Start', [finger]);
  send('Move', [touch(1, 100, 110)]);
  expect(input.look.x).toBeCloseTo(20 * NAVIGATION.touchSensitivity);
  expect(input.look.y).toBeCloseTo(10 * NAVIGATION.touchSensitivity);
  send('Move', [finger]);
  send('End', [], [finger]);
  send('Start', [finger]);
  send('End', [], [touch(1, 90)]);
  expect(onTap).not.toHaveBeenCalled();
  tap(finger);
  expect(onTap).toHaveBeenCalledTimes(1);
});

it.each([true, false])(
  'pinch (có move: %s) về một ngón không chọn, tap kế tiếp hoạt động',
  (move) => {
    const { input, onTap, send, tap } = setUpHud();
    const finger = touch(1, 80);
    const second = touch(2, 100);
    send('Start', [finger]);
    send('Start', [finger, second], [second]);
    if (move) {
      send('Move', [finger, touch(2, 120)]);
      expect(input.dolly).toBeCloseTo(0.24);
    }
    send('End', [finger], [second]);
    send('Move', [touch(1, 90)]);
    expect(input.look.x).toBeCloseTo(10 * NAVIGATION.touchSensitivity);
    send('End', [], [finger]);
    expect(onTap).not.toHaveBeenCalled();
    tap(finger);
    expect(onTap).toHaveBeenCalledTimes(1);
  },
);

it('hủy chạm và đưa app xuống nền đều dừng di chuyển và chặn chọn nhầm', () => {
  const { input, onTap, send, tap } = setUpHud();
  const listeners = jest.mocked(AppState.addEventListener).mock.calls
    .filter(([event]) => event === 'change')
    .map(([, listener]) => listener);
  const finger = touch(1, 80);
  send('Start', [finger]);
  send('Cancel');
  expect(input.stop).toHaveBeenCalledTimes(1);
  send('End', [], [finger]);
  send('Start', [finger]);
  act(() => listeners.forEach((listener) => listener('background')));
  expect(input.stop).toHaveBeenCalledTimes(2);
  act(() => listeners.forEach((listener) => listener('active')));
  send('End', [], [finger]);
  expect(onTap).not.toHaveBeenCalled();
  tap(finger);
  expect(onTap).toHaveBeenCalledTimes(1);
});

it('giữ hướng đi khi vuốt xoay bằng ngón khác, không chụm hay chọn nhầm', () => {
  const { input, onTap, onAction, send } = setUpHud();
  const joystick = screen.getByTestId('virtual-joystick');
  fireEvent(joystick, 'layout', { nativeEvent: { layout: { x: 12, y: 500, width: 84, height: 84 } } });
  const origin = touch(1, 60, 560);
  const forward = touch(1, 60, 510);
  const swipe = touch(2, 220, 200);
  send('Start', [origin]);
  send('Move', [forward]);
  expect(input.joystick.y).toBe(1);
  send('Start', [forward, swipe], [swipe]);
  send('Move', [forward, touch(2, 250, 200)]);
  expect(input.look.x).toBeCloseTo(30 * NAVIGATION.touchSensitivity);
  expect(input.dolly).toBe(0);
  send('End', [forward], [swipe]);
  expect(input.joystick).toEqual({ x: 0, y: 1 });
  send('End', [], [forward]);
  expect(input.joystick.y).toBe(0);
  send('Start', [swipe]);
  send('Start', [swipe, origin], [origin]);
  send('Move', [swipe, forward]);
  expect(input.joystick.y).toBe(1);
  send('Cancel');
  expect(input.joystick.y).toBe(0);
  fireEvent.press(screen.getByRole('button', { name: 'Bước tiến về phía trước' }));
  expect(onAction).toHaveBeenCalledWith('forward');
  expect(onTap).not.toHaveBeenCalled();
});

it('chạm để nâng một bước và giữ để nâng liên tục trong lúc đi, không kích hoạt pinch', () => {
  jest.useFakeTimers();
  const { input, onTap, onAction, send, tap } = setUpHud();
  const up = screen.getByRole('button', { name: 'Nâng góc nhìn' });
  const down = screen.getByRole('button', { name: 'Hạ góc nhìn' });
  fireEvent.press(down);
  expect(onAction).toHaveBeenCalledWith('lower');
  fireEvent(up, 'layout', { nativeEvent: { layout: { x: 104, y: 490, width: 44, height: 44 } } });
  fireEvent(screen.getByTestId('virtual-joystick'), 'layout', {
    nativeEvent: { layout: { x: 12, y: 500, width: 84, height: 84 } },
  });
  const finger = touch(2, 130, 530);
  tap(finger);
  expect(onAction).toHaveBeenLastCalledWith('raise');
  const origin = touch(1, 60, 560);
  const moved = touch(1, 60, 510);
  send('Start', [origin]);
  send('Start', [origin, finger], [finger]);
  jest.mocked(input.wake).mockClear();
  act(() => jest.advanceTimersByTime(150));
  expect(input.wake).toHaveBeenCalled();
  jest.mocked(input.wake).mockClear();
  send('Move', [moved, finger]);
  expect(input.wake).toHaveBeenCalled();
  expect(input.lift).toBe(1);
  expect(input.joystick.y).toBe(1);
  expect(input.dolly).toBe(0);
  send('End', [moved], [finger]);
  expect(input.lift).toBe(0);
  expect(input.joystick.y).toBe(1);
  send('End', [], [moved]);
  send('Start', [finger]);
  send('Cancel');
  act(() => jest.advanceTimersByTime(200));
  expect(input.lift).toBe(0);
  expect(onAction).toHaveBeenCalledTimes(2);
  expect(onTap).not.toHaveBeenCalled();
});

it('lifts the joystick row above a floating dock while the look surface stays full-bleed', () => {
  const input = createNavigationInput();
  render(<TouchNavigationHud input={input} gestures={new NavigationGestures()} onAction={jest.fn()} insetBottom={132} />);
  expect(StyleSheet.flatten(screen.getByTestId('touch-navigation-hud').props.style).paddingBottom).toBe(132);
  expect(StyleSheet.flatten(screen.getByTestId('touch-look-surface').props.style)).toMatchObject({ position: 'absolute', top: 0, bottom: 0 });
});
