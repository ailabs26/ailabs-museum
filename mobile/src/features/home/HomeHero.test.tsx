import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { detail, firstRoom, image, rooms } from './homeFixtures';
import { selectHomeContent } from './homeContent';
import { HomeHero } from './HomeHero';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return { Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
    <Slot onPress={() => mockNavigate(href)}>{children}</Slot> };
});
jest.mock('expo-image', () => {
  const { View: MockImage } = jest.requireActual('react-native');
  return { Image: MockImage };
});
const hero = selectHomeContent(rooms, detail).hero;

it('features the published poster and opens the same exhibit', () => {
  render(<HomeHero hero={hero} firstRoom={firstRoom} canVisit3d />);
  expect(screen.getByText(/AURA MUSEUM/)).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: /Chạm vào di sản/ })).toBeOnTheScreen();
  const poster = screen.getByTestId('home-hero-image', { includeHiddenElements: true });
  expect(poster.props.source).toBe(image.url);
  expect(poster.props.alt).toBe('Ảnh gốm');
  expect(poster.props.contentFit).toBe('cover');
  expect(screen.getByText('TUYỂN CHỌN CỦA GIÁM TUYỂN')).toBeOnTheScreen();
  const action = screen.getByRole('link', { name: /Xem chi tiết.*Hiện vật c/ });
  expect(StyleSheet.flatten(action.props.style)).toMatchObject({ minHeight: 48 });
  fireEvent.press(action);
  expect(mockNavigate).toHaveBeenLastCalledWith({
    pathname: '/exhibit/[exhibitId]', params: { exhibitId: 'c', slug: firstRoom.slug },
  });
  fireEvent.press(screen.getByRole('link', { name: 'Tham quan 3D' }));
  expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/room/[slug]', params: { slug: firstRoom.slug } });
});

it('pairs a champagne primary CTA with a glass secondary CTA on one row over the gallery artwork', () => {
  render(<HomeHero hero={hero} firstRoom={firstRoom} canVisit3d />);
  expect(screen.getByTestId('home-hero-artwork', { includeHiddenElements: true }).props.contentFit).toBe('cover');
  expect(screen.getByTestId('home-hero-scrim', { includeHiddenElements: true })).toBeTruthy();
  const primary = StyleSheet.flatten(screen.getByRole('link', { name: 'Tham quan 3D' }).props.style);
  const secondary = StyleSheet.flatten(screen.getByRole('link', { name: 'Khám phá bộ sưu tập' }).props.style);
  expect(primary.backgroundColor).toBe('#E6B56F');
  expect(secondary.backgroundColor).toBe('rgba(246, 239, 226, 0.12)');
  expect(primary.flexGrow).toBe(1);
  expect(secondary.flexGrow).toBe(1);
});

it('promotes the collection link to the primary CTA without 3D', () => {
  render(<HomeHero canVisit3d={false} />);
  expect(StyleSheet.flatten(screen.getByRole('link', { name: 'Khám phá bộ sưu tập' }).props.style).backgroundColor)
    .toBe('#E6B56F');
});

it('always links to rooms and omits unrelated actions without a poster or 3D flag', () => {
  const { rerender } = render(<HomeHero canVisit3d />);
  fireEvent.press(screen.getByRole('link', { name: 'Khám phá bộ sưu tập' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/collection');
  expect(screen.getAllByRole('link')).toHaveLength(1);
  rerender(<HomeHero firstRoom={firstRoom} canVisit3d={false} />);
  expect(screen.getAllByRole('link')).toHaveLength(1);
});

it('preserves the failed frame and link until media identity changes', () => {
  const current = hero!;
  const { rerender } = render(<HomeHero hero={current} firstRoom={firstRoom} canVisit3d />);
  const original = screen.getByTestId('home-hero-image');
  const oldError = original.props.onError;
  fireEvent(original, 'error');
  expect(StyleSheet.flatten(screen.getByTestId('home-hero-frame').props.style)).toMatchObject({ width: 56, height: 56 });
  expect(screen.queryByTestId('home-hero-image')).toBeNull();
  expect(screen.getByRole('link', { name: /Xem chi tiết.*Hiện vật c/ })).toBeOnTheScreen();
  rerender(<HomeHero hero={{ ...current, exhibit: { ...current.exhibit, name: 'Vase' } }} canVisit3d />);
  expect(screen.queryByTestId('home-hero-image')).toBeNull();
  expect(screen.getByRole('link', { name: /Xem chi tiết.*Vase/ })).toBeOnTheScreen();

  const url = 'https://example.test/replaced.jpg';
  rerender(<HomeHero hero={{ ...current, exhibit: { ...current.exhibit, image: { ...image, url } } }} canVisit3d />);
  act(() => oldError());
  expect(screen.getByTestId('home-hero-image').props.recyclingKey).toBe(`${firstRoom.slug}:c:${url}`);
  rerender(<HomeHero hero={{ ...current, roomSlug: 'another-room' }} canVisit3d />);
  expect(screen.getByTestId('home-hero-image').props.recyclingKey).toBe(`another-room:c:${image.url}`);
  rerender(<HomeHero hero={{ ...current, exhibit: { ...current.exhibit, image: null } }} canVisit3d />);
  expect(screen.queryByTestId('home-hero-frame')).toBeNull();
  expect(screen.queryByRole('link', { name: /Xem chi tiết/ })).toBeNull();
});

it('uses the caption as the accessible name when the photo has no distinct alt text', () => {
  const current = hero!;
  render(<HomeHero hero={{ ...current, exhibit: { ...current.exhibit, image: { ...image, altText: {} } } }} canVisit3d={false} />);
  const poster = screen.getByTestId('home-hero-image', { includeHiddenElements: true });
  expect(poster.props.alt).toBe('');
  expect(poster.props.accessible).toBe(false);
  expect(screen.getByRole('link', { name: /Xem chi tiết.*Hiện vật c/ })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: /Khám phá theo cách của bạn/ }).props.numberOfLines).toBeUndefined();
  expect(screen.queryByTestId('catalogue-hero-motif')).toBeNull();
});
