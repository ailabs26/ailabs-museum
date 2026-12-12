import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import type { ReactElement } from 'react';
import { RoomCard } from './RoomCard';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return {
    Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
      <Slot onPress={() => mockNavigate(href)}>{children}</Slot>,
  };
});

const hidden = { includeHiddenElements: true };
const a = { id: '1', name: 'Phòng gốm', slug: 'gom-a', description: 'Mô tả đã công bố' };

beforeEach(() => mockNavigate.mockClear());

it('uses the correct slug for each separate action even when two rooms share a name', () => {
  const b = { ...a, id: '2', slug: 'gom-b', description: null };
  render(<>
    <RoomCard room={a} renderOfflineControl={() => <Text onPress={() => undefined}>Tải phòng</Text>} />
    <RoomCard room={b} />
  </>);
  expect(screen.getByText('Mô tả đã công bố')).toBeOnTheScreen();
  const second = within(screen.getByTestId('room-card-2'));
  const catalogue = second.getByRole('link', { name: 'Khám phá bộ sưu tập · Phòng gốm' });
  expect(catalogue.props.testID).toBe('open-catalogue-gom-b');
  expect(StyleSheet.flatten(catalogue.props.style)).toMatchObject({ minHeight: 48 });
  fireEvent.press(catalogue);
  expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/catalogue/[slug]', params: { slug: 'gom-b' } });
  fireEvent.press(second.getByRole('link', { name: /Tham quan 3D/ }));
  expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/room/[slug]', params: { slug: 'gom-b' } });
  fireEvent.press(screen.getByText('Tải phòng'));
  expect(mockNavigate).toHaveBeenCalledTimes(2);
});

it('opens the collection when the banner or copy area is pressed, without a duplicate screen-reader link', () => {
  render(<RoomCard room={a} />);
  const surface = screen.getByTestId('room-surface-1');
  expect(surface.props.accessible).toBe(false);
  fireEvent.press(surface);
  expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/catalogue/[slug]', params: { slug: 'gom-a' } });
  expect(screen.getAllByRole('link')).toHaveLength(2);
  expect(screen.getByRole('header', { name: 'Phòng gốm' })).toBeOnTheScreen();
});

it('shows the cover image with cover fit and the localized exhibit count pill', () => {
  render(<RoomCard room={{ ...a, exhibitCount: 1200, coverImageUrl: 'https://cdn.test/cover.webp' }} />);
  const cover = screen.getByTestId('room-cover', hidden);
  expect(cover.props.contentFit).toBe('cover');
  expect(screen.getByTestId('room-count', hidden)).toHaveTextContent(/1[.,\s ]?200 hiện vật/);
  expect(screen.getByTestId('room-banner', hidden).props.importantForAccessibility).toBe('no-hide-descendants');
  // Banner ẩn với trình đọc màn hình nên số hiện vật được đọc qua liên kết chính.
  expect(screen.getByRole('link', { name: /^Khám phá bộ sưu tập · Phòng gốm · 1[.,\s ]?200 hiện vật$/ })).toBeOnTheScreen();
});

it('falls back to the gallery artwork when there is no cover or it fails to load, and hides an unknown count', () => {
  const { rerender } = render(<RoomCard room={{ ...a, coverImageUrl: null }} />);
  expect(screen.getByTestId('room-artwork', hidden)).toBeOnTheScreen();
  expect(screen.queryByTestId('room-count', hidden)).toBeNull();

  rerender(<RoomCard room={{ ...a, coverImageUrl: 'https://cdn.test/broken.webp', exhibitCount: 0 }} />);
  fireEvent(screen.getByTestId('room-cover', hidden), 'error', { nativeEvent: { error: 'broken' } });
  expect(screen.getByTestId('room-artwork', hidden)).toBeOnTheScreen();
  expect(screen.getByTestId('room-count', hidden)).toHaveTextContent('0 hiện vật');
});

it('hides the 3D entry when the 3D feature is off and keeps a 48dp target when on', () => {
  const { rerender } = render(<RoomCard room={a} show3d={false} />);
  expect(screen.queryByRole('link', { name: /Tham quan 3D/ })).toBeNull();
  rerender(<RoomCard room={a} />);
  const enter = screen.getByRole('link', { name: 'Tham quan 3D · Phòng gốm' });
  expect(enter).toHaveTextContent('Vào 3D');
  expect(StyleSheet.flatten(enter.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
});
