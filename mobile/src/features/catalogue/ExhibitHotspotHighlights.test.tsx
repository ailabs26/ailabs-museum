import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { ExhibitHotspotHighlights } from './ExhibitHotspotHighlights';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return {
    Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
      <Slot onPress={() => mockNavigate(href)}>{children}</Slot>,
  };
});

const hotspot = (id: string, label: string, order: number) => ({
  id, label, body: `Nội dung ${id}`, positionX: 0, positionY: 0, positionZ: 0, displayOrder: order,
});
const exhibit: PublicRoomExhibitPayload = {
  id: 'ex-1', roomId: 'r', displayOrder: 0, name: 'Trống đồng', description: '',
  placeholderShape: 'box', placeholderColor: '#fff',
  hotspots: [hotspot('h2', 'Hoa văn chim', 2), hotspot('h1', '  ', 1)],
};

beforeEach(() => mockNavigate.mockClear());

it('lists hotspots in display order and opens the 3D room at the tapped hotspot', () => {
  render(<ExhibitHotspotHighlights exhibit={exhibit} roomSlug="dong-son" canVisit3d />);
  expect(screen.getByRole('header', { name: 'Chi tiết đáng chú ý' })).toBeOnTheScreen();
  const links = screen.getAllByRole('link');
  expect(links.map((link) => link.props.accessibilityLabel)).toEqual([
    'Xem Điểm 1 trong phòng 3D', 'Xem Hoa văn chim trong phòng 3D',
  ]);
  fireEvent.press(links[1]!);
  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: '/room/[slug]', params: { slug: 'dong-son', exhibitId: 'ex-1', hotspotId: 'h2' },
  });
});

it('shows read-only hotspot cards when 3D is unavailable', () => {
  render(<ExhibitHotspotHighlights exhibit={exhibit} roomSlug="dong-son" canVisit3d={false} />);
  expect(screen.queryAllByRole('link')).toHaveLength(0);
  expect(screen.getByText('Hoa văn chim')).toBeOnTheScreen();
  expect(screen.getByText('Nội dung h1')).toBeOnTheScreen();
});

it('renders nothing without hotspots', () => {
  render(<ExhibitHotspotHighlights exhibit={{ ...exhibit, hotspots: [] }} roomSlug="dong-son" canVisit3d />);
  expect(screen.toJSON()).toBeNull();
});
