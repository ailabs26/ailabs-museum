import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { HomeContinueSection } from './HomeContinueSection';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return { Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
    <Slot onPress={() => mockNavigate(href)}>{children}</Slot> };
});
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: View };
});

const items = [
  { exhibitId: 'x', roomSlug: 'phong-a', name: 'Trống đồng', imageUrl: 'https://example.test/x.jpg' },
  { exhibitId: 'y', roomSlug: 'phong-b', name: 'Bình gốm', imageUrl: null },
];

it('renders nothing without history', () => {
  render(<HomeContinueSection items={[]} />);
  expect(screen.queryByTestId('home-continue')).toBeNull();
});

it('reopens recently viewed exhibits in their rooms', () => {
  render(<HomeContinueSection items={items} allHref="/rooms" />);
  expect(screen.getByRole('header', { name: 'Tiếp tục khám phá' })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('link', { name: 'Xem chi tiết · Bình gốm' }));
  expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: 'y', slug: 'phong-b' } });
  fireEvent.press(screen.getByRole('link', { name: 'Xem tất cả' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/rooms');
});
