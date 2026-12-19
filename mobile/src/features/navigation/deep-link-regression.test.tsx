import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { renderRouter, testRouter } from 'expo-router/testing-library';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Text, TextInput } from 'react-native';
import { useEffect, useState } from 'react';
import TabsLayout from '../../../app/(tabs)/_layout';
import * as rootLayout from '../../../app/_layout';
import ExhibitAliasScreen from '../../../app/e/[exhibitId]';

jest.mock('@/core/auth/AuthProvider', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/core/query/QueryProvider', () => ({
  QueryProvider: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/core/i18n/I18nProvider', () => ({
  I18nProvider: ({ children }: { children: ReactNode }) => children,
  useT: () => (_key: string, fallback: string) => fallback,
}));
jest.mock('@/core/observability/sentry', () => ({ initSentry: jest.fn() }));
jest.mock('@/core/observability/startup-timing', () => ({ useStartupTiming: jest.fn() }));
jest.mock('@/components/feedback/OfflineBanner', () => ({
  OfflineAware: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/components/feedback/ToastProvider', () => ({
  ToastProvider: ({ children }: { children: ReactNode }) => children,
}));

jest.mock('@/components/ui/VisitorIcon', () => ({ VisitorIcon: () => null }));

const mockHomeMounted = jest.fn();
const exhibitId = 'a1111111-1111-4111-8111-111111111111';

function SearchTab() {
  const [query, setQuery] = useState('');
  return <TextInput accessibilityLabel="Search fixture" value={query} onChangeText={setQuery} />;
}

function HomeTab() {
  useEffect(() => { mockHomeMounted(); }, []);
  return <Text>Home fixture</Text>;
}

function EmptyScreen() {
  return null;
}

function open(initialUrl: string) {
  return renderRouter({
    _layout: rootLayout,
    '(tabs)/_layout': TabsLayout,
    '(tabs)/index': HomeTab,
    '(tabs)/rooms': EmptyScreen,
    '(tabs)/search': SearchTab,
    '(tabs)/saved': EmptyScreen,
    '(tabs)/settings': EmptyScreen,
    'e/[exhibitId]': ExhibitAliasScreen,
    'exhibit/[exhibitId]': () => <Text>Detail fixture</Text>,
    'room/[slug]': EmptyScreen,
    'catalogue/[slug]': EmptyScreen,
    'report/[exhibitId]': EmptyScreen,
    'spike-3d': EmptyScreen,
    'glb-preview': EmptyScreen,
    'spike-ar': EmptyScreen,
    'ar-exhibit': EmptyScreen,
    scan: EmptyScreen,
    '+not-found': EmptyScreen,
  }, { initialUrl });
}

beforeEach(() => { mockHomeMounted.mockClear(); });
afterEach(() => jest.useRealTimers());

it.each([`/exhibit/${exhibitId}`, `/e/${exhibitId}`])('anchors cold %s behind Tabs and skips the alias on Back', (href) => {
  const route = open(href);

  expect(route.getPathname()).toBe(`/exhibit/${exhibitId}`);
  expect(screen.getByText('Detail fixture')).toBeOnTheScreen();
  expect(mockHomeMounted).not.toHaveBeenCalled();

  testRouter.back();
  expect(route.getPathname()).toBe('/');
  expect(screen.getByText('Home fixture')).toBeOnTheScreen();
  expect(mockHomeMounted).toHaveBeenCalledTimes(1);
});

it('returns from a warm alias to the existing Search tab and preserves input state', () => {
  const route = open('/search');
  fireEvent.changeText(screen.getByLabelText('Search fixture'), 'ceramics');

  act(() => router.push(`/e/${exhibitId}`));
  expect(route.getPathname()).toBe(`/exhibit/${exhibitId}`);

  testRouter.back('/search');
  expect(screen.getByLabelText('Search fixture')).toHaveDisplayValue('ceramics');
});
