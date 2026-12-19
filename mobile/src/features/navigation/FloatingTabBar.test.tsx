import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, StyleSheet, Text } from 'react-native';
import { FloatingTabBar, NAV_PALETTE } from './FloatingTabBar';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 20 }) }));
jest.mock('@/features/catalogue/catalogueTheme', () => {
  const actual = jest.requireActual('@/features/catalogue/catalogueTheme');
  return { ...actual, useCatalogueTheme: () => actual.getCatalogueTheme('light') };
});

const ROUTES = [
  { key: 'index-1', name: 'index', title: 'Trang chủ', testID: 'tab-home' },
  { key: 'rooms-1', name: 'rooms', title: 'Phòng', testID: 'tab-rooms' },
  { key: 'search-1', name: 'search', title: 'Tìm kiếm', testID: 'tab-search' },
  { key: 'saved-1', name: 'saved', title: 'Đã lưu', testID: 'tab-saved' },
  { key: 'settings-1', name: 'settings', title: 'Cài đặt', testID: 'tab-settings' },
];

function props(index: number, { prevented = false, hideOnKeyboard = false } = {}) {
  const navigation = {
    emit: jest.fn(() => ({ defaultPrevented: prevented })),
    navigate: jest.fn(),
  };
  const descriptors = Object.fromEntries(ROUTES.map((route) => [route.key, {
    options: {
      title: route.title,
      tabBarButtonTestID: route.testID,
      tabBarHideOnKeyboard: hideOnKeyboard,
      tabBarIcon: ({ focused }: { focused: boolean }) => <Text>{`${route.name}:${String(focused)}`}</Text>,
    },
  }]));
  const state = { key: 'tabs', index, routes: ROUTES.map(({ key, name }) => ({ key, name })) };
  return { navigation, value: { state, descriptors, navigation } as unknown as BottomTabBarProps };
}

function layout(width = 335) {
  fireEvent(screen.getByTestId('floating-tab-bar'), 'layout', { nativeEvent: { layout: { width, height: 70 } } });
}

it('renders five evenly spread tabs with the selected state on the focused route', () => {
  render(<FloatingTabBar {...props(0).value} />);
  const tabs = screen.getAllByRole('tab');
  expect(tabs.map((tab) => tab.props.testID)).toEqual(['tab-home', 'tab-rooms', 'tab-search', 'tab-saved', 'tab-settings']);
  expect(screen.getByRole('tab', { name: 'Trang chủ' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByRole('tab', { name: 'Đã lưu' }).props.accessibilityState).toMatchObject({ selected: false });
  expect(screen.getByText('index:true')).toBeOnTheScreen();
  expect(screen.getByText('saved:false')).toBeOnTheScreen();
  tabs.forEach((tab) => expect(StyleSheet.flatten(tab.props.style)).toMatchObject({ flex: 1, minHeight: 48 }));
});

it('colours the active label in primary green and inactive labels in the accessible grey', () => {
  render(<FloatingTabBar {...props(1).value} />);
  expect(StyleSheet.flatten(screen.getByText('Phòng').props.style).color).toBe(NAV_PALETTE.light.active);
  expect(StyleSheet.flatten(screen.getByText('Cài đặt').props.style).color).toBe(NAV_PALETTE.light.inactive);
  const label = screen.getByText('Phòng');
  expect(label.props.numberOfLines).toBe(1);
  expect(label.props.adjustsFontSizeToFit).toBe(true);
});

it('draws the floating circle and the indicator once the bar width is known', () => {
  render(<FloatingTabBar {...props(0).value} />);
  expect(screen.queryByTestId('tab-floating-circle')).toBeNull();
  layout();
  const circle = StyleSheet.flatten(screen.getByTestId('tab-floating-circle').props.style);
  expect(circle).toMatchObject({ backgroundColor: NAV_PALETTE.light.activeBg, borderColor: '#FFFFFF', borderRadius: 32 });
  expect(circle.width).toBeGreaterThanOrEqual(64);
  expect(circle.width).toBeLessThanOrEqual(76);
  expect(StyleSheet.flatten(screen.getByTestId('tab-indicator').props.style).backgroundColor).toBe(NAV_PALETTE.light.active);
});

it('navigates to an unfocused tab after emitting tabPress', () => {
  const { navigation, value } = props(0);
  render(<FloatingTabBar {...value} />);
  fireEvent.press(screen.getByTestId('tab-saved'));
  expect(navigation.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'saved-1', canPreventDefault: true });
  expect(navigation.navigate).toHaveBeenCalledWith('saved', undefined);
});

it('does not navigate when the focused tab is pressed or the press is prevented', () => {
  const focused = props(0);
  render(<FloatingTabBar {...focused.value} />);
  fireEvent.press(screen.getByTestId('tab-home'));
  expect(focused.navigation.emit).toHaveBeenCalled();
  expect(focused.navigation.navigate).not.toHaveBeenCalled();

  const prevented = props(0, { prevented: true });
  render(<FloatingTabBar {...prevented.value} />);
  fireEvent.press(screen.getAllByTestId('tab-rooms').at(-1)!);
  expect(prevented.navigation.navigate).not.toHaveBeenCalled();
});

it('hides itself while the keyboard is open when the focused screen asks for it', () => {
  const listeners: Record<string, () => void> = {};
  const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, cb: () => void) => {
    listeners[event] = cb;
    return { remove: jest.fn() };
  }) as unknown as typeof Keyboard.addListener);
  try {
    render(<FloatingTabBar {...props(2, { hideOnKeyboard: true }).value} />);
    const show = Object.keys(listeners).find((name) => name.endsWith('Show'))!;
    const hide = Object.keys(listeners).find((name) => name.endsWith('Hide'))!;
    act(() => listeners[show]!());
    expect(screen.queryByTestId('floating-tab-bar')).toBeNull();
    act(() => listeners[hide]!());
    expect(screen.getByTestId('floating-tab-bar')).toBeOnTheScreen();
  } finally {
    spy.mockRestore();
  }
});

function luminance(hex: string) {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

it.each(['light', 'dark'] as const)('keeps every label colour at WCAG AA contrast in %s mode', (scheme) => {
  const palette = NAV_PALETTE[scheme];
  expect(contrast(palette.active, palette.surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.inactive, palette.surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.active, palette.activeBg)).toBeGreaterThanOrEqual(3);
});
