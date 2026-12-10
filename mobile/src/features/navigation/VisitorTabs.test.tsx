
import { render, screen } from '@testing-library/react-native';
import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import TabsLayout from '../../../app/(tabs)/_layout';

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
  expect(screen.getByText('business:false')).toBeTruthy();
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
