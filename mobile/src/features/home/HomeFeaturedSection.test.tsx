import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { firstRoom, detail, rooms } from './homeFixtures';
import { selectHomeContent } from './homeContent';
import { carouselCardWidth, HomeFeaturedSection } from './HomeFeaturedSection';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return { Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
    <Slot onPress={() => mockNavigate(href)}>{children}</Slot> };
});
const items = selectHomeContent(rooms, detail).featured;
it('opens the selected item and the collection for its room', () => {
  const select = jest.fn();
  render(<HomeFeaturedSection items={items} firstRoom={firstRoom} state="ready" onRetry={jest.fn()} onSelect={select} />);
  expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
    'Hiện vật a', 'Hiện vật c', 'Hiện vật b',
  ]);
  fireEvent.press(screen.getByRole('button', { name: 'Hiện vật a' }));
  expect(select).toHaveBeenCalledWith(items[0]);
  fireEvent.press(screen.getByRole('link', { name: 'Xem bộ sưu tập của phòng' }));
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/catalogue/[slug]', params: { slug: firstRoom.slug } });
});

it('shows only its own feedback while detail is loading, empty, offline or failed', () => {
  const retry = jest.fn();
  const section = (state: 'loading' | 'empty' | 'offline' | 'error') => (
    <HomeFeaturedSection items={[]} firstRoom={firstRoom} state={state} onRetry={retry} onSelect={jest.fn()} />
  );
  const { rerender } = render(section('loading'));
  expect(screen.getByRole('progressbar', { name: 'Đang tải hiện vật nổi bật…' })).toBeOnTheScreen();
  rerender(section('empty'));
  expect(screen.getByText('Phòng này chưa có hiện vật được xuất bản.')).toBeOnTheScreen();
  rerender(section('offline'));
  expect(screen.getByText(/Bạn đang offline/)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
  rerender(section('error'));
  expect(screen.getByRole('alert', { name: 'Không tải được hiện vật nổi bật' })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  expect(retry).toHaveBeenCalledTimes(1);
});

it('snaps a horizontal carousel of cover cards and forwards the save toggle', () => {
  const toggle = jest.fn();
  render(<HomeFeaturedSection items={items} firstRoom={firstRoom} state="ready" onRetry={jest.fn()} onSelect={jest.fn()}
    isSaved={(item) => item.exhibit.id === 'c'} onToggleSave={toggle} />);
  const carousel = screen.getByTestId('home-featured-carousel');
  expect(carousel.props.horizontal).toBe(true);
  expect(carousel.props.decelerationRate).toBe('fast');
  expect(carousel.props.snapToInterval).toBe(carouselCardWidth(750) + 12);
  expect(screen.getByRole('button', { name: 'Bỏ lưu Hiện vật c' })).toBeSelected();
  fireEvent.press(screen.getByRole('button', { name: 'Lưu Hiện vật a' }));
  expect(toggle).toHaveBeenCalledWith(items[0]);
});

it('caps the card width to the 600pt content column', () => {
  expect(carouselCardWidth(375)).toBe(285);
  expect(carouselCardWidth(1024)).toBe(456);
});

it('draws a carousel skeleton while featured items load', () => {
  render(<HomeFeaturedSection items={[]} firstRoom={firstRoom} state="loading" onRetry={jest.fn()} onSelect={jest.fn()} />);
  expect(screen.getByTestId('catalogue-skeleton-carousel')).toBeOnTheScreen();
});
