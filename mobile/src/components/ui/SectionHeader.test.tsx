import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { SectionHeader } from './SectionHeader';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return { Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
    <Slot onPress={() => mockNavigate(href)}>{children}</Slot> };
});

it('renders the bronze eyebrow, heading and see-all link', () => {
  render(<SectionHeader eyebrow="Bộ sưu tập" title="Phòng trưng bày" actionLabel="Xem tất cả"
    actionHref="/rooms" actionAccessibilityLabel="Xem tất cả phòng" />);
  expect(screen.getByText('BỘ SƯU TẬP')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Phòng trưng bày' })).toBeOnTheScreen();
  const link = screen.getByRole('link', { name: 'Xem tất cả phòng' });
  expect(StyleSheet.flatten(link.props.style).minHeight).toBe(48);
  fireEvent.press(link);
  expect(mockNavigate).toHaveBeenCalledWith('/rooms');
});

it('omits the link without a destination', () => {
  render(<SectionHeader title="Hiện vật nổi bật" actionLabel="Xem tất cả" />);
  expect(screen.queryByRole('link')).toBeNull();
});
