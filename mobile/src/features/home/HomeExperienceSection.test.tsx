import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { exhibit, firstRoom, track } from './homeFixtures';
import { HomeExperienceSection } from './HomeExperienceSection';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return { Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
    <Slot onPress={() => mockNavigate(href)}>{children}</Slot> };
});
it.each(['vi', 'en'] as const)('links to a real exhibit with a %s recording and a 3D room', (lang) => {
  const audio = { roomSlug: firstRoom.slug, exhibit: exhibit('audio', 0, { audio: { vi: null, en: null, [lang]: track } }) };
  render(<HomeExperienceSection firstRoom={firstRoom} audio={audio} canVisit3d />);
  fireEvent.press(screen.getByRole('link', { name: 'Tham quan 3D' }));
  expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/room/[slug]', params: { slug: firstRoom.slug } });
  fireEvent.press(screen.getByRole('link', { name: 'Xem hiện vật có thuyết minh' }));
  expect(mockNavigate).toHaveBeenLastCalledWith({
    pathname: '/exhibit/[exhibitId]', params: { exhibitId: 'audio', slug: firstRoom.slug },
  });
});

it('removes unavailable links and hides 3D copy with the flag off', () => {
  const { rerender } = render(<HomeExperienceSection canVisit3d />);
  expect(screen.queryByRole('link')).toBeNull();
  rerender(<HomeExperienceSection firstRoom={firstRoom} canVisit3d={false} />);
  expect(screen.getByRole('header', { name: 'Khám phá di sản' })).toBeOnTheScreen();
  expect(screen.queryByText('Tham quan trong không gian 3D')).toBeNull();
  expect(screen.queryByRole('link')).toBeNull();
});

it('renders two side-by-side experience cards with bronze icon rings', () => {
  render(<HomeExperienceSection firstRoom={firstRoom} canVisit3d />);
  expect(screen.getByTestId('experience-3d')).toBeOnTheScreen();
  expect(screen.getByTestId('experience-audio')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Hai cách khám phá di sản' })).toBeOnTheScreen();
});
