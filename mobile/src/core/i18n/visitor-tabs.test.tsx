import type { ReactElement, ReactNode } from 'react';
import { render, screen } from '@testing-library/react-native';
import TabsLayout from '../../../app/(tabs)/_layout';

type LabelRenderer = (props: { color: string; focused: boolean }) => ReactElement;
type ScreenProps = { name: string; options: { title: string; tabBarLabel: LabelRenderer } };

const screens: ScreenProps[] = [];
let screenOptions: Record<string, unknown> = {};

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('@react-navigation/bottom-tabs', () => {
  const { Text } = jest.requireActual('react-native');
  return { BottomTabBar: () => <Text testID="bottom-tab-bar" /> };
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

it('keeps the four visitor route names in order', () => {
  render(<TabsLayout />);
  expect(screens.map((s) => s.name)).toEqual(['index', 'rooms', 'search', 'settings']);
});

it('hides the tab bar while the keyboard is open', () => {
  render(<TabsLayout />);
  expect(screenOptions.tabBarHideOnKeyboard).toBe(true);
});

it('renders long localized labels on a single shrinkable line', () => {
  render(<TabsLayout />);
  const settings = screens.find((s) => s.name === 'settings')!;
  render(settings.options.tabBarLabel({ color: '#000', focused: true }));
  const label = screen.getByText('Paramètres');
  expect(label.props.numberOfLines).toBe(1);
  expect(label.props.adjustsFontSizeToFit).toBe(true);
});
