import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, StyleSheet, Text } from 'react-native';
import { contrast } from '@/theme/contrast';
import { museumColors, night } from '@/theme/tokens';
import { FloatingTabBar } from './FloatingTabBar';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 20 }) }));
jest.mock('@/features/catalogue/catalogueTheme', () => {
  const actual = jest.requireActual('@/features/catalogue/catalogueTheme');
  return { ...actual, useCatalogueTheme: () => actual.getCatalogueTheme('light') };
});

const ROUTES = [
  { key: 'index-1', name: 'index', title: 'Trang chủ', testID: 'tab-home' },
  { key: 'collection-1', name: 'collection', title: 'Bộ sưu tập', testID: 'tab-collection' },
  { key: 'tour-1', name: 'tour', title: 'Tham quan', testID: 'tab-tour' },
  { key: 'posts-1', name: 'posts', title: 'Bài viết', testID: 'tab-posts' },
  { key: 'me-1', name: 'me', title: 'Của tôi', testID: 'tab-me' },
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
  expect(tabs.map((tab) => tab.props.testID)).toEqual(['tab-home', 'tab-collection', 'tab-tour', 'tab-posts', 'tab-me']);
  expect(screen.getByRole('tab', { name: 'Trang chủ' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByRole('tab', { name: 'Của tôi' }).props.accessibilityState).toMatchObject({ selected: false });
  expect(screen.getByText('index:true')).toBeOnTheScreen();
  expect(screen.getByText('me:false')).toBeOnTheScreen();
  tabs.forEach((tab) => expect(StyleSheet.flatten(tab.props.style)).toMatchObject({ flex: 1, minHeight: 62 }));
});

it('marks the active label in gold and keeps labels on one line', () => {
  render(<FloatingTabBar {...props(1).value} />);
  const label = screen.getByText('Bộ sưu tập');
  expect(StyleSheet.flatten(label.props.style).color).toBe(night.gold);
  expect(StyleSheet.flatten(screen.getByText('Của tôi').props.style).color).toBe(night.muted);
  expect(label.props.numberOfLines).toBe(1);
  expect(label.props.adjustsFontSizeToFit).toBe(true);
});

it('floats a gold circle in a page-coloured notch over the active tab once the width is known', () => {
  render(<FloatingTabBar {...props(2).value} />);
  expect(screen.queryByTestId('tab-indicator')).toBeNull();
  layout();
  expect(StyleSheet.flatten(screen.getByTestId('tab-indicator').props.style)).toMatchObject({
    // Thanh 335, đệm 14: tab rộng 61,4 nên tâm tab thứ ba ở 167,5; cụm lõm rộng 76.
    transform: [{ translateX: 129.5 }],
  });
  expect(StyleSheet.flatten(screen.getByTestId('tab-circle').props.style).backgroundColor).toBe(night.gold);
  expect(StyleSheet.flatten(screen.getByTestId('tab-notch').props.style).backgroundColor).toBe(museumColors.light.background);
});

it('navigates to an unfocused tab after emitting tabPress', () => {
  const { navigation, value } = props(0);
  render(<FloatingTabBar {...value} />);
  fireEvent.press(screen.getByTestId('tab-me'));
  expect(navigation.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'me-1', canPreventDefault: true });
  expect(navigation.navigate).toHaveBeenCalledWith('me', undefined);
});

it('does not navigate when the focused tab is pressed or the press is prevented', () => {
  const focused = props(0);
  render(<FloatingTabBar {...focused.value} />);
  fireEvent.press(screen.getByTestId('tab-home'));
  expect(focused.navigation.emit).toHaveBeenCalled();
  expect(focused.navigation.navigate).not.toHaveBeenCalled();

  const prevented = props(0, { prevented: true });
  render(<FloatingTabBar {...prevented.value} />);
  fireEvent.press(screen.getAllByTestId('tab-tour').at(-1)!);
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

it('keeps every label colour at WCAG AA contrast on the night bar', () => {
  expect(contrast(night.gold, '#241C15')).toBeGreaterThanOrEqual(4.5);
  expect(contrast(night.muted, '#241C15')).toBeGreaterThanOrEqual(4.5);
});
