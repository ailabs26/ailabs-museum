import { useRoute, type RouteProp } from '@react-navigation/native';
import { parseExhibitIntent } from '@/features/navigation/deepLinkParams';
import { renderRouter } from 'expo-router/testing-library';
import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import NotFoundScreen from '../../../app/+not-found';
import ExhibitAliasScreen from '../../../app/e/[exhibitId]';

jest.mock('@/core/i18n/I18nProvider', () => {
  const translations: Record<string, string> = {
    'ui.not-found.title': 'Page not found',
    'ui.not-found.message': 'The page you requested was not found.',
    'ui.not-found.home': 'Back to home',
  };
  return { useT: () => (key: string, fallback: string) => translations[key] ?? fallback };
});

const exhibitId = 'a1111111-1111-4111-8111-111111111111';

function open(initialUrl: string) {
  return renderRouter({
    index: () => <Text>Museum Home</Text>,
    rooms: () => <Text>Museum Rooms</Text>,
    'e/[exhibitId]': ExhibitAliasScreen,
    'exhibit/[exhibitId]': () => <Text>Exhibit Detail</Text>,
    '+not-found': NotFoundScreen,
  }, { initialUrl });
}

afterEach(() => jest.useRealTimers());

it('replaces the alias with normalized Detail ID and drops unrelated query parameters', () => {
  const route = open(`/e/${exhibitId.toUpperCase()}?slug=ceramics&revisionId=old&redirect=%2Frooms`);

  expect(screen.getByText('Exhibit Detail')).toBeOnTheScreen();
  expect(route.getPathname()).toBe(`/exhibit/${exhibitId}`);
  expect(route.getSearchParams()).toEqual({ exhibitId });
});

it('keeps an invalid alias on its feedback screen with a way to Rooms', () => {
  const route = open('/e/invalid-id');

  expect(screen.getByText('Liên kết không hợp lệ')).toBeOnTheScreen();
  expect(screen.queryByText('Exhibit Detail')).toBeNull();
  expect(route.getPathname()).toBe('/e/invalid-id');

  fireEvent.press(screen.getByRole('link', { name: 'Danh sách phòng' }));
  expect(route.getPathname()).toBe('/rooms');
});

it('localizes unknown route feedback and provides a working home action', () => {
  const route = open('/missing-route');

  expect(screen.getByText('Page not found')).toBeOnTheScreen();
  expect(screen.getByText('The page you requested was not found.')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('link', { name: 'Back to home' }));
  expect(route.getPathname()).toBe('/');
});

it('does not open Detail for a twice-encoded alias path', () => {
  open(`/e/%2561${exhibitId.slice(1)}`);

  expect(screen.getByText('Liên kết không hợp lệ')).toBeOnTheScreen();
  expect(screen.queryByText('Exhibit Detail')).toBeNull();
});

it('preserves repeated recognized query arguments as an invalid intent in the SDK router', () => {
  function DetailParamProbe() {
    const { params } = useRoute<RouteProp<Record<string, Record<string, unknown>>>>();
    const intent = parseExhibitIntent(params ?? {});
    return <Text>{intent.kind}</Text>;
  }

  renderRouter({ 'exhibit/[exhibitId]': DetailParamProbe }, {
    initialUrl: `/exhibit/${exhibitId}?slug=ceramics&slug=ceramics`,
  });

  expect(screen.getByText('invalid')).toBeOnTheScreen();
});
