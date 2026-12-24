import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import RootLayout from '../../../app/_layout';
import { fetchUiStrings } from './translations-api';

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useI18n } = jest.requireActual('./I18nProvider');
  const Stack = ({ children }: { children: ReactNode }) => {
    const { setLocale } = useI18n();
    return <><Text onPress={() => setLocale('fr')}>FR</Text>{children}</>;
  };
  Stack.Screen = function MockStackScreen({ options }: { options?: { title?: string } }) {
    return options?.title ? <Text>{options.title}</Text> : null;
  };
  return { Stack };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/core/query/QueryProvider', () => ({ QueryProvider: ({ children }: { children: ReactNode }) => children }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  SafeAreaProvider: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/core/auth/AuthProvider', () => ({ AuthProvider: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/core/observability/sentry', () => ({ initSentry: jest.fn() }));
jest.mock('@/core/observability/startup-timing', () => ({ useStartupTiming: jest.fn() }));
jest.mock('@/components/feedback/OfflineBanner', () => ({ OfflineAware: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/components/feedback/ToastProvider', () => ({ ToastProvider: ({ children }: { children: ReactNode }) => children }));
jest.mock('./translations-api', () => ({ ...jest.requireActual('./translations-api'), fetchUiStrings: jest.fn() }));

it('updates visitor stack titles after switching locale inside the mounted stack', async () => {
  jest.mocked(fetchUiStrings).mockImplementation(async (locale): Promise<Record<string, string>> => locale === 'fr' ? {
    'ui.mobile.tabs.rooms': 'Salles',
    'ui.mobile.catalogue.title': 'Liste des objets',
    'ui.exhibit.page-title': 'Détails de l’objet',
    'ui.report.title': 'Signaler un contenu',
  } : {});
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  render(<QueryClientProvider client={client}><RootLayout /></QueryClientProvider>);
  expect(screen.getByText('Danh sách hiện vật')).toBeOnTheScreen();
  fireEvent.press(screen.getByText('FR'));
  expect(await screen.findByText('Liste des objets')).toBeOnTheScreen();
  expect(screen.getByText('Salles')).toBeOnTheScreen();
  expect(screen.getByText('Détails de l’objet')).toBeOnTheScreen();
  expect(screen.getByText('Signaler un contenu')).toBeOnTheScreen();
  expect(screen.getByText('Xem trong không gian thực')).toBeOnTheScreen();
});
