import type { ReactNode } from 'react';
import { render } from '@testing-library/react-native';
import TabsLayout from '../../../app/(tabs)/_layout';

type ScreenProps = { name: string; options: { title: string; tabBarAccessibilityLabel: string } };

const screens: ScreenProps[] = [];
let screenOptions: Record<string, unknown> = {};

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('@/features/navigation/FloatingTabBar', () => {
  const { Text } = jest.requireActual('react-native');
  return { FloatingTabBar: () => <Text testID="bottom-tab-bar" /> };
});
jest.mock('@/features/audio/MiniAudioBar', () => {
  const { Text } = jest.requireActual('react-native');
  return { MiniAudioBar: () => <Text testID="mini-audio-slot" /> };
});
jest.mock('expo-router', () => {
  const Tabs = ({ children, screenOptions: options }: { children: ReactNode; screenOptions: Record<string, unknown> }) => {
    screenOptions = options;
    return children;
  };
  Tabs.Screen = function MockTabsScreen(props: ScreenProps) {
    screens.push(props);
    return null;
  };
  return { Tabs };
});
jest.mock('@/core/i18n/I18nProvider', () => ({
  useT: () => (key: string, fallback: string) => (key === 'ui.mobile.tabs.settings' ? 'Paramètres' : fallback),
}));
jest.mock('@/features/catalogue/catalogueTheme', () => {
  const actual = jest.requireActual('@/features/catalogue/catalogueTheme');
  return { ...actual, useCatalogueTheme: () => actual.getCatalogueTheme('light') };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 34 }) }));

beforeEach(() => {
  screens.length = 0;
});

it('keeps the five visitor route names in order', () => {
  render(<TabsLayout />);
  expect(screens.map((s) => s.name)).toEqual(['index', 'rooms', 'search', 'saved', 'settings']);
});

it('hides the tab bar while the keyboard is open', () => {
  render(<TabsLayout />);
  expect(screenOptions.tabBarHideOnKeyboard).toBe(true);
});

it('passes translated titles to the floating bar as tab names', () => {
  render(<TabsLayout />);
  const settings = screens.find((s) => s.name === 'settings')!;
  expect(settings.options.title).toBe('Paramètres');
  expect(settings.options.tabBarAccessibilityLabel).toBe('Paramètres');
});
