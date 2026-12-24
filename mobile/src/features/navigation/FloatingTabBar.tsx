import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { motion, night, shadows } from '@/theme/tokens';

const ICON = 22;
const BAR = '#241C15';
/** Đệm hai đầu để khoảng lõm của tab đầu và tab cuối không chạm góc thanh. */
const PAD = 14;
const CIRCLE = 48;
const NOTCH = 60;
/** Bo mềm hai vai của khoảng lõm. */
const SHOULDER = 8;
const CUTOUT = NOTCH + SHOULDER * 2;
/** Tâm khối tròn nằm dưới mép trên của thanh bấy nhiêu. */
const DROP = 6;
const ICON_TOP = 12;
/** Đưa tâm biểu tượng lên trùng tâm khối tròn. */
const ICON_LIFT = ICON_TOP + ICON / 2 - DROP;
const EASE = Easing.bezier(0.4, 0, 0.2, 1);
const NATIVE = Platform.OS !== 'web';

/** Thanh điều hướng nền đêm: khối tròn vàng nổi trong khoảng lõm, trượt tới tab đang mở và nâng biểu tượng lên theo. */
export function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const page = useCatalogueTheme().background;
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
      toValue: state.index, duration: motion.base, easing: EASE, useNativeDriver: NATIVE,
    });
    move.start();
    return () => move.stop();
  }, [state.index, reduced, pos]);

  if (keyboardOpen) return null;

  const tabWidth = state.routes.length > 0 ? Math.max(width - PAD * 2, 0) / state.routes.length : 0;
  const last = Math.max(state.routes.length - 1, 1);
  const inset = PAD + (tabWidth - CUTOUT) / 2;

  return (
    <View style={[styles.container, { paddingBottom: Math.max(bottom, 10) }]}>
      <View
        testID="floating-tab-bar"
        accessibilityRole="tablist"
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={[styles.bar, shadows.floating]}
      >
        {width > 0 ? (
          <Animated.View
            testID="tab-indicator"
            pointerEvents="none"
            style={[styles.indicator, {
              transform: [{ translateX: pos.interpolate({ inputRange: [0, last], outputRange: [inset, last * tabWidth + inset] }) }],
            }]}
          >
            <View style={[styles.shoulder, { backgroundColor: page }]}><View style={[styles.shoulderFill, styles.shoulderLeft]} /></View>
            <View testID="tab-notch" style={[styles.notch, { backgroundColor: page }]} />
            <View style={[styles.shoulder, { backgroundColor: page }]}><View style={[styles.shoulderFill, styles.shoulderRight]} /></View>
            <View style={[styles.seam, { backgroundColor: page }]} />
            <View testID="tab-circle" style={styles.circle} />
          </Animated.View>
        ) : null}
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          const focused = index === state.index;
          const label = options.title ?? route.name;
          return (
            <TabItem
              key={route.key}
              testID={options.tabBarButtonTestID}
              label={label}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              focused={focused}
              reduced={reduced}
              icon={options.tabBarIcon?.({ focused, color: focused ? night.bg : night.muted, size: ICON })}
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

function TabItem({ testID, label, accessibilityLabel, focused, reduced, icon, onPress, onLongPress }: {
  testID?: string;
  label: string;
  accessibilityLabel: string;
  focused: boolean;
  reduced: boolean;
  icon: ReactNode;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const theme = useCatalogueTheme();
  const lift = useRef(new Animated.Value(focused ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      lift.setValue(focused ? 1 : 0);
      return;
    }
    const move = Animated.timing(lift, { toValue: focused ? 1 : 0, duration: motion.base, easing: EASE, useNativeDriver: NATIVE });
    move.start();
    return () => move.stop();
  }, [focused, reduced, lift]);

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
      <Animated.View style={{ transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -ICON_LIFT] }) }] }}>
        {icon}
      </Animated.View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={1.4}
        style={[focused ? theme.type.bold : theme.type.medium, styles.label, { color: focused ? night.gold : night.muted }]}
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
  // Chừa đúng phần khối tròn nhô lên trên mép thanh.
  container: { paddingTop: CIRCLE / 2 - DROP + 4, paddingHorizontal: 12 },
  bar: {
    flexDirection: 'row', width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: PAD,
    borderTopLeftRadius: 10, borderTopRightRadius: 10, borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
    backgroundColor: BAR,
  },
  indicator: { position: 'absolute', top: 0, left: 0, width: CUTOUT, flexDirection: 'row' },
  shoulder: { width: SHOULDER, height: SHOULDER },
  // Lấn ra ngoài 1px để màu nền trang không lộ thành vệt ở mép.
  shoulderFill: { flex: 1, marginBottom: -1, backgroundColor: BAR },
  shoulderLeft: { marginLeft: -1, borderTopRightRadius: SHOULDER },
  shoulderRight: { marginRight: -1, borderTopLeftRadius: SHOULDER },
  notch: {
    width: NOTCH, height: NOTCH / 2 + DROP,
    borderBottomLeftRadius: NOTCH / 2, borderBottomRightRadius: NOTCH / 2,
  },
  /** Che kẽ hở dưới 1px giữa vai và khoảng lõm khi vị trí rơi vào giữa hai điểm ảnh. */
  seam: { position: 'absolute', top: -1, left: SHOULDER - 1, right: SHOULDER - 1, height: SHOULDER / 2 + 1 },
  circle: { position: 'absolute', top: DROP - CIRCLE / 2, left: (CUTOUT - CIRCLE) / 2, width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, backgroundColor: night.gold },
  item: { flex: 1, minHeight: 62, alignItems: 'center', paddingTop: ICON_TOP, paddingBottom: 8, paddingHorizontal: 2, gap: 6 },
  label: { fontSize: 11, lineHeight: 15, textAlign: 'center', alignSelf: 'stretch' },
});
