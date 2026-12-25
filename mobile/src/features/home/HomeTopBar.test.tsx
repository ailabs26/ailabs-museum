import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { HomeTopBar } from './HomeTopBar';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return { Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
    <Slot onPress={() => mockNavigate(href)}>{children}</Slot> };
});

it('always offers search and hides the shortcuts without a destination', () => {
  render(<HomeTopBar />);
  expect(screen.getByRole('header', { name: 'AURA MUSEUM' })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('link', { name: 'Tìm kiếm' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/search');
  expect(screen.getAllByRole('link')).toHaveLength(1);
});

it('links to the QR scanner and the saved list with a count badge', () => {
  render(<HomeTopBar scanHref="/" savedHref="/tour" savedCount={3} />);
  fireEvent.press(screen.getByRole('link', { name: 'Quét mã QR hiện vật' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/');
  const saved = screen.getByRole('link', { name: 'Hiện vật đã lưu: 3' });
  expect(screen.getByText('3')).toBeOnTheScreen();
  fireEvent.press(saved);
  expect(mockNavigate).toHaveBeenLastCalledWith('/tour');
});

it('caps the badge and drops it when nothing is saved', () => {
  const { rerender } = render(<HomeTopBar savedHref="/tour" savedCount={120} />);
  expect(screen.getByText('99+')).toBeOnTheScreen();
  rerender(<HomeTopBar savedHref="/tour" savedCount={0} />);
  expect(screen.getByRole('link', { name: 'Hiện vật đã lưu' })).toBeOnTheScreen();
  expect(screen.queryByText('0')).toBeNull();
});
