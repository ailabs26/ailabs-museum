import { fireEvent, render, screen } from '@testing-library/react-native';
import type { MuseumDisplay } from './museumTypes';
import { toPlanPoint } from './RoomMinimap';
import { RoomNavigatorSheet } from './RoomNavigatorSheet';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const display = (id: string, title: string) => ({ id, title, position: [0, 0, 0] }) as unknown as MuseumDisplay;

it('places exhibits on the plan and pulls stray ones to the edge', () => {
  expect(toPlanPoint([8.75, 0, -9])).toEqual({ x: 0.75, y: 0.25 });
  expect(toPlanPoint([0, 1, 0])).toEqual({ x: 0.5, y: 0.5 });
  expect(toPlanPoint([-17.5, 0, 18])).toEqual({ x: 0.04, y: 0.96 });
});

it('finds an exhibit without diacritics and offers the other rooms', () => {
  const onSelect = jest.fn();
  const onSwitchRoom = jest.fn();
  const onClose = jest.fn();
  render(<RoomNavigatorSheet visible onClose={onClose} selectedId="a" onSelect={onSelect} currentSlug="gom" onSwitchRoom={onSwitchRoom}
    displays={[display('a', 'Bình gốm'), display('b', 'Trống đồng')]} rooms={[{ slug: 'gom', name: 'Gốm' }, { slug: 'dong', name: 'Đồ đồng' }]} />);
  expect(screen.getByTestId('minimap-a')).toBeSelected();
  expect(screen.queryByTestId('switch-gom')).toBeNull();
  fireEvent.press(screen.getByTestId('switch-dong'));
  expect(onSwitchRoom).toHaveBeenCalledWith('dong');
  fireEvent.changeText(screen.getByTestId('room-navigator-search'), 'trong dong');
  expect(screen.queryByTestId('navigate-a')).toBeNull();
  fireEvent.press(screen.getByTestId('navigate-b'));
  expect(onSelect).toHaveBeenCalledWith('b');
  expect(onClose).toHaveBeenCalledTimes(2);
});
