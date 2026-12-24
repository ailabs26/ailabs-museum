import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { motion, night } from '@/theme/tokens';

const ICON = 22;
const INDICATOR = 28;
const NATIVE = Platform.OS !== 'web';

/** Thanh điều hướng phẳng, luôn nền đêm ở cả hai chế độ; một vạch vàng trượt trên mép báo tab đang mở. */
export function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const reduced = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const pos = useRef(new Animated.Value(state.index)).current;
  const focusedOptions = descriptors[state.routes[state.index]?.key ?? '']?.options;
  const keyboardOpen = useKeyboardVisible(Boolean(focusedOptions?.tabBarHideOnKeyboard));

  useEffect(() => {
    if (reduced) {
      pos.setValue(state.index);
      return;
    }
    const move = Animated.timing(pos, {
      toValue: state.index, duration: motion.base, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: NATIVE,
    });
    move.start();
    return () => move.stop();
  }, [state.index, reduced, pos]);

  if (keyboardOpen) return null;

  const tabWidth = state.routes.length > 0 ? width / state.routes.length : 0;
  const last = Math.max(state.routes.length - 1, 1);
  const inset = (tabWidth - INDICATOR) / 2;

  return (
    <View style={[styles.container, { paddingBottom: Math.max(bottom, 6) }]}>
      <View
        testID="floating-tab-bar"
        accessibilityRole="tablist"
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={styles.bar}
      >
        {width > 0 ? (
          <Animated.View
            testID="tab-indicator"
            pointerEvents="none"
            style={[styles.indicator, {
              transform: [{ translateX: pos.interpolate({ inputRange: [0, last], outputRange: [inset, last * tabWidth + inset] }) }],
            }]}
          />
        ) : null}
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          const focused = index === state.index;
          const label = options.title ?? route.name;
          const color = focused ? night.gold : night.muted;
          return (
            <TabItem
              key={route.key}
              testID={options.tabBarButtonTestID}
              label={label}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              focused={focused}
              color={color}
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

function TabItem({ testID, label, accessibilityLabel, focused, color, icon, onPress, onLongPress }: {
  testID?: string;
  label: string;
  accessibilityLabel: string;
  focused: boolean;
  color: string;
  icon: ReactNode;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const theme = useCatalogueTheme();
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
      {icon}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={1.4}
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
  container: { backgroundColor: night.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: night.lineStrong },
  bar: { flexDirection: 'row', width: '100%', maxWidth: 640, alignSelf: 'center' },
  indicator: { position: 'absolute', top: 0, left: 0, width: INDICATOR, height: 2, backgroundColor: night.gold },
  item: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingTop: 8, paddingBottom: 6, paddingHorizontal: 2, gap: 4 },
  label: { fontSize: 11, lineHeight: 15, letterSpacing: 0.2, textAlign: 'center', alignSelf: 'stretch' },
});
