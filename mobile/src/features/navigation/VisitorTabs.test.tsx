
import { render, screen } from '@testing-library/react-native';
import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import TabsLayout from '../../../app/(tabs)/_layout';

let mockFocused = true;
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('@react-navigation/bottom-tabs', () => {
  const { Text } = jest.requireActual('react-native');
  return { BottomTabBar: () => <Text testID="bottom-tab-bar" /> };
});
jest.mock('@/features/audio/MiniAudioBar', () => {
  const { Text } = jest.requireActual('react-native');
  return { MiniAudioBar: () => <Text testID="mini-audio-slot" /> };
});
beforeEach(() => { mockFocused = true; });

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  function MockTabScreen({ name, options }: { name: string; options: {
    title: string; tabBarIcon?: (props: { color: string; focused: boolean; size: number }) => React.ReactNode;
  } }) {
    return <Text testID={name}>{options.title}
      {options.tabBarIcon?.({ color: 'black', focused: name === 'index', size: 24 })}
    </Text>;
  }
  return { Tabs: Object.assign(jest.fn(({ children }: { children: React.ReactNode }) => children), { Screen: MockTabScreen }) };
});
jest.mock('@/core/i18n/I18nProvider', () => ({ useT: () => (_key: string, fallback: string) => fallback }));
jest.mock('@/components/ui/VisitorIcon', () => {
  const { Text } = jest.requireActual('react-native');
  return { VisitorIcon: ({ name, focused }: { name: string; focused: boolean }) => <Text>{name}:{String(focused)}</Text> };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 20 }) }));

it('keeps the four translated tab routes and passes selected state to their icons', () => {
  render(<TabsLayout />);
  expect(screen.getAllByTestId(/^(index|rooms|search|settings)$/).map((tab) => tab.props.testID))
    .toEqual(['index', 'rooms', 'search', 'settings']);
  expect(screen.getByTestId('rooms')).toHaveTextContent(/Phòng/);
  expect(screen.getByText('home:true')).toBeTruthy();
  expect(screen.getByText('easel:false')).toBeTruthy();
  expect(screen.getByText('search:false')).toBeTruthy();
  expect(screen.getByText('settings:false')).toBeTruthy();
});

it('uses visited-tab history on Web so a direct Search entry can reach Home', () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'web');
  try {
    render(<TabsLayout />);
    expect(jest.mocked(Tabs).mock.lastCall?.[0].backBehavior).toBe('history');
  } finally {
    platform.restore();
  }
});

it('waits for the first focus of a cold Back anchor, then keeps the tabs mounted', () => {
  mockFocused = false;
  const view = render(<TabsLayout />);
  expect(screen.queryByTestId('index')).toBeNull();

  mockFocused = true;
  view.rerender(<TabsLayout />);
  expect(screen.getByTestId('index')).toBeOnTheScreen();

  mockFocused = false;
  view.rerender(<TabsLayout />);
  expect(screen.getByTestId('index')).toBeOnTheScreen();
});

it('marks the focused tab with a thin bronze indicator above its icon', () => {
  render(<TabsLayout />);
  expect(screen.getByTestId('tab-home-indicator')).toBeTruthy();
  expect(screen.queryByTestId('tab-rooms-indicator')).toBeNull();
});

it('stacks the shared mini audio bar directly above the bottom tab bar', () => {
  render(<TabsLayout />);
  const tabBar = jest.mocked(Tabs).mock.lastCall?.[0].tabBar as (props: object) => React.ReactElement;
  render(tabBar({}));
  const slots = screen.getAllByTestId(/^(mini-audio-slot|bottom-tab-bar)$/).map((node) => node.props.testID);
  expect(slots).toEqual(['mini-audio-slot', 'bottom-tab-bar']);
});
