import { fireEvent, render, screen, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { firstRoom, rooms, secondRoom } from './homeFixtures';
import { HomeRoomsSection } from './HomeRoomsSection';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return { Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
    <Slot onPress={() => mockNavigate(href)}>{children}</Slot> };
});

it('previews two rooms in API order and opens the correct slug even with duplicate names', () => {
  render(<HomeRoomsSection rooms={rooms} state="ready" onRetry={jest.fn()} canVisit3d={false} />);
  expect(screen.getAllByTestId(/^room-card-/).map((card) => card.props.testID)).toEqual([
    `room-card-${firstRoom.id}`, `room-card-${secondRoom.id}`,
  ]);
  const second = within(screen.getByTestId(`room-card-${secondRoom.id}`));
  fireEvent.press(second.getByRole('link', { name: /Xem danh sách hiện vật/ }));
  expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/catalogue/[slug]', params: { slug: secondRoom.slug } });
  expect(screen.queryByRole('link', { name: /Tham quan 3D/ })).toBeNull();
  expect(screen.queryByText(/Tải để xem offline/)).toBeNull();
  expect(second.queryByText(firstRoom.description!)).toBeNull();
  fireEvent.press(screen.getByRole('link', { name: 'Xem tất cả phòng' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/rooms');
});

it('retries a failed room list without rendering room cards', () => {
  const retry = jest.fn();
  render(<HomeRoomsSection rooms={[]} state="error" onRetry={retry} canVisit3d />);
  expect(screen.getByRole('alert', { name: 'Không tải được danh sách phòng' })).toBeOnTheScreen();
  expect(screen.queryAllByTestId(/^room-card-/)).toHaveLength(0);
  fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  expect(retry).toHaveBeenCalledTimes(1);
});
