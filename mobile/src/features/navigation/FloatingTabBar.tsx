import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCatalogueTheme, type CatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Bảng màu riêng của thanh điều hướng "Floating Active Icon".
 * Inactive dùng #6B716F thay cho #858B89 của bản thiết kế để nhãn đạt contrast ≥4.5:1 trên nền trắng.
 */
export const NAV_PALETTE = {
  light: { surface: '#FFFFFF', active: '#176B52', activeBg: '#E6F5EE', inactive: '#6B716F' },
  dark: { surface: '#16221E', active: '#7ED6B2', activeBg: '#1E4335', inactive: '#A3ABA7' },
} as const;

const CIRCLE = 64;
const RING = 6;
/** Phần vòng tròn nhô lên trên mép thanh — container chừa đúng khoảng này để không bị cắt. */
const CIRCLE_RISE = 30;
const ICON = 24;
const ICON_TOP = 8;
/** Đưa tâm icon (ICON_TOP + ICON/2) lên trùng tâm vòng tròn (CIRCLE/2 - CIRCLE_RISE). */
const ICON_LIFT = ICON_TOP + ICON / 2 - (CIRCLE / 2 - CIRCLE_RISE);
const INDICATOR = 24;
const DURATION = 300;
const EASE = Easing.bezier(0.4, 0, 0.2, 1);
const NATIVE = Platform.OS !== 'web';

export function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const theme = useCatalogueTheme();
  const colors = NAV_PALETTE[theme.scheme];
  const reduced = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const pos = useRef(new Animated.Value(state.index)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const focusedOptions = descriptors[state.routes[state.index]?.key ?? '']?.options;
  const keyboardOpen = useKeyboardVisible(Boolean(focusedOptions?.tabBarHideOnKeyboard));

  useEffect(() => {
    if (reduced) {
      pos.setValue(state.index);
      scale.setValue(1);
      return;
    }
    const move = Animated.parallel([
      Animated.timing(pos, { toValue: state.index, duration: DURATION, easing: EASE, useNativeDriver: NATIVE }),
      Animated.sequence([
        Animated.timing(scale, { toValue: 0.88, duration: DURATION * 0.4, easing: EASE, useNativeDriver: NATIVE }),
        Animated.timing(scale, { toValue: 1, duration: DURATION * 0.6, easing: EASE, useNativeDriver: NATIVE }),
      ]),
    ]);
    move.start();
    return () => move.stop();
  }, [state.index, reduced, pos, scale]);

  if (keyboardOpen) return null;

  const count = state.routes.length;
  const tabWidth = count > 0 ? width / count : 0;
  const slide = (size: number) => pos.interpolate({
    inputRange: [0, Math.max(count - 1, 1)],
    outputRange: [tabWidth / 2 - size / 2, Math.max(count - 1, 1) * tabWidth + tabWidth / 2 - size / 2],
  });

  return (
    <View style={[styles.container, { paddingBottom: Math.max(bottom, 10) }]}>
      <View
        testID="floating-tab-bar"
        accessibilityRole="tablist"
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={[styles.bar, theme.cardShadow, { backgroundColor: colors.surface }]}
      >
        {width > 0 ? (
          <>
            <Animated.View
              testID="tab-floating-circle"
              pointerEvents="none"
              style={[styles.circle, theme.cardShadow, {
                backgroundColor: colors.activeBg,
                borderColor: colors.surface,
                transform: [{ translateX: slide(CIRCLE) }, { scale }],
              }]}
            />
            <Animated.View
              testID="tab-indicator"
              pointerEvents="none"
              style={[styles.indicator, { backgroundColor: colors.active, transform: [{ translateX: slide(INDICATOR) }] }]}
            />
          </>
        ) : null}
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          const focused = index === state.index;
          const label = options.title ?? route.name;
          const color = focused ? colors.active : colors.inactive;
          return (
            <TabItem
              key={route.key}
              testID={options.tabBarButtonTestID}
              label={label}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              focused={focused}
              color={color}
              reduced={reduced}
              theme={theme}
              icon={options.tabBarIcon?.({ focused, color, size: ICON })}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </View>
  );
}

function TabItem({ testID, label, accessibilityLabel, focused, color, reduced, theme, icon, onPress, onLongPress }: {
  testID?: string;
  label: string;
  accessibilityLabel: string;
  focused: boolean;
  color: string;
  reduced: boolean;
  theme: CatalogueTheme;
  icon: ReactNode;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const lift = useRef(new Animated.Value(focused ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      lift.setValue(focused ? 1 : 0);
      return;
    }
    const move = Animated.timing(lift, { toValue: focused ? 1 : 0, duration: DURATION, easing: EASE, useNativeDriver: NATIVE });
    move.start();
    return () => move.stop();
  }, [focused, reduced, lift]);

  const translateY = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -ICON_LIFT] });
  const iconScale = lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.17] });

  return (
    <Pressable
      testID={testID}
      accessibilityRole="tab"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.item}
    >
      <Animated.View testID={testID ? `${testID}-icon` : undefined} style={{ transform: [{ translateY }, { scale: iconScale }] }}>
        {icon}
      </Animated.View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={[focused ? theme.type.bold : theme.type.medium, styles.label, { color }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Thay cho `tabBarHideOnKeyboard` của BottomTabBar mặc định: ẩn thanh khi bàn phím mở. */
function useKeyboardVisible(enabled: boolean) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
      setVisible(false);
    };
  }, [enabled]);
  return enabled && visible;
}

const styles = StyleSheet.create({
  container: { paddingTop: CIRCLE_RISE + 4, paddingHorizontal: 12 },
  bar: { flexDirection: 'row', borderRadius: 24 },
  circle: {
    position: 'absolute',
    top: -CIRCLE_RISE,
    left: 0,
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    borderWidth: RING,
  },
  indicator: { position: 'absolute', bottom: 6, left: 0, width: INDICATOR, height: 3, borderRadius: 2 },
  item: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    paddingTop: ICON_TOP,
    paddingBottom: 14,
    paddingHorizontal: 2,
    gap: 6,
  },
  label: { fontSize: 11.5, letterSpacing: 0.2, textAlign: 'center', alignSelf: 'stretch' },
});
