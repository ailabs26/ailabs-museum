import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text, type PressableProps } from 'react-native';
import type { ReactElement } from 'react';
import { RoomCard } from './RoomCard';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { cloneElement } = jest.requireActual('react');
  return {
    Link: ({ href, children }: { href: unknown; children: ReactElement<PressableProps> }) =>
      cloneElement(children, { onPress: () => mockNavigate(href) }),
  };
});

it('uses the correct slug for each separate action even when two rooms share a name', () => {
  const a = { id: '1', name: 'Phòng gốm', slug: 'gom-a', description: 'Mô tả đã công bố' };
  const b = { ...a, id: '2', slug: 'gom-b', description: null };
  render(<>
    <RoomCard room={a} renderOfflineControl={() => <Text onPress={() => undefined}>Tải phòng</Text>} />
    <RoomCard room={b} />
  </>);
  expect(screen.getByText('Mô tả đã công bố')).toBeOnTheScreen();
  const second = within(screen.getByTestId('room-card-2'));
  const catalogue = second.getByRole('link', { name: /Xem danh sách hiện vật/ });
  expect(StyleSheet.flatten(catalogue.props.style)).toMatchObject({ minHeight: 48 });
  fireEvent.press(catalogue);
  expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/catalogue/[slug]', params: { slug: 'gom-b' } });
  fireEvent.press(second.getByRole('link', { name: /Tham quan 3D/ }));
  expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/room/[slug]', params: { slug: 'gom-b' } });
  fireEvent.press(screen.getByText('Tải phòng'));
  expect(mockNavigate).toHaveBeenCalledTimes(2);
});
