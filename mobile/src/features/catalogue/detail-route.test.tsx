import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import ExhibitDetailScreen from '../../../app/exhibit/[exhibitId]';
import { publicRoomApi } from '@/features/scene3d/publicRoomApi';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { CatalogueSurface } from './CatalogueSurface';
import { roomKeys } from './room-queries';

const mockPush = jest.fn();
let mockParams: Record<string, string | string[] | undefined>;
let mockScene = true;
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return {
    Link: ({ href, children }: { href: unknown; children: ReactNode }) =>
      <Slot onPress={() => mockPush(href)}>{children}</Slot>,
    useRouter: () => ({ push: mockPush }),
    useLocalSearchParams: () => mockParams,
    useFocusEffect: jest.requireActual('react').useEffect,
  };
});
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('@/config/env', () => ({ ...jest.requireActual('@/config/env'), isFeatureEnabled: () => mockScene }));
jest.mock('@/features/scene3d/publicRoomApi', () => ({ publicRoomApi: { detail: jest.fn() } }));

const exhibit: PublicRoomExhibitPayload = {
  id: 'item', roomId: 'room-id', name: 'Bình gốm', description: 'Mô tả', displayOrder: 0,
  placeholderShape: 'box', placeholderColor: '#fff',
};
const room = { id: exhibit.roomId, slug: 'gom', name: 'Phòng gốm', description: null, exhibits: [exhibit] };

beforeEach(() => {
  mockParams = { exhibitId: 'item', slug: 'gom' };
  mockScene = true;
  mockPush.mockReset();
  jest.mocked(publicRoomApi.detail).mockReset();
});

function setup(cached = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false, gcTime: Infinity } },
  });
  if (cached) client.setQueryData(roomKeys.detail('gom'), room);
  const wrap = (node: ReactNode) => <QueryClientProvider client={client}>{node}</QueryClientProvider>;
  return { client, wrap };
}

it('uses the scoped detail surface without reserving space for the existing Stack header', () => {
  const { wrap } = setup();
  render(wrap(<ExhibitDetailScreen />));
  expect(screen.UNSAFE_getByType(CatalogueSurface).props.edges).toEqual(['bottom', 'left', 'right']);
  expect(screen.getByRole('header', { name: 'Bình gốm' })).toBeOnTheScreen();
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
});

it('uses the cached room context for the legacy roomSlug parameter', () => {
  mockParams = { exhibitId: 'item', roomSlug: 'gom' };
  const { wrap } = setup();
  render(wrap(<ExhibitDetailScreen />));
  expect(screen.getByText('Phòng gốm')).toBeOnTheScreen();
  expect(screen.getByText('Mô tả').props.numberOfLines).toBeUndefined();
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
});

it('links to the matching catalogue and 3D room, and hides the 3D link when disabled', () => {
  const { wrap } = setup();
  const { rerender } = render(wrap(<ExhibitDetailScreen />));
  fireEvent.press(screen.getByRole('link', { name: 'Phòng gốm' }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/catalogue/[slug]', params: { slug: 'gom' } });
  fireEvent.press(screen.getByRole('link', { name: 'Tham quan 3D' }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/room/[slug]', params: { slug: 'gom', exhibitId: 'item' } });
  mockScene = false;
  rerender(wrap(<ExhibitDetailScreen />));
  expect(screen.queryByRole('link', { name: 'Tham quan 3D' })).toBeNull();
});
