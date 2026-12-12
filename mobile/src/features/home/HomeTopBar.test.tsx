import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { HomeTopBar } from './HomeTopBar';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return { Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
    <Slot onPress={() => mockNavigate(href)}>{children}</Slot> };
});

it('shows only the wordmark until destinations are provided', () => {
  render(<HomeTopBar />);
  expect(screen.getByRole('header', { name: 'AURA MUSEUM' })).toBeOnTheScreen();
  expect(screen.queryByRole('link')).toBeNull();
});

it('links to the QR scanner and the saved list with a count badge', () => {
  render(<HomeTopBar scanHref="/" savedHref="/rooms" savedCount={3} />);
  fireEvent.press(screen.getByRole('link', { name: 'Quét mã QR hiện vật' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/');
  const saved = screen.getByRole('link', { name: 'Hiện vật đã lưu: 3' });
  expect(screen.getByText('3')).toBeOnTheScreen();
  fireEvent.press(saved);
  expect(mockNavigate).toHaveBeenLastCalledWith('/rooms');
});

it('caps the badge and drops it when nothing is saved', () => {
  const { rerender } = render(<HomeTopBar savedHref="/rooms" savedCount={120} />);
  expect(screen.getByText('99+')).toBeOnTheScreen();
  rerender(<HomeTopBar savedHref="/rooms" savedCount={0} />);
  expect(screen.getByRole('link', { name: 'Hiện vật đã lưu' })).toBeOnTheScreen();
  expect(screen.queryByText('0')).toBeNull();
});
