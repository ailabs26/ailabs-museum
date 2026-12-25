import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import {
  Animated, Easing, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, StyleSheet, Text, View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { motion } from '@/theme/tokens';
import { VisitorIcon } from './VisitorIcon';

const DISMISS_DISTANCE = 110;
const NATIVE = Platform.OS !== 'web';

/**
 * Bảng trượt từ đáy. Đóng bằng nút Đóng, chạm nền mờ, kéo tay nắm xuống, hoặc nút Back của Android.
 * Kéo chỉ là lối tắt: luôn có nút Đóng cho khách không vuốt được. Tránh bàn phím khi có ô nhập.
 */
export function BottomSheet({ visible, onClose, title, children, height = 'auto', testID }: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** `auto` ôm nội dung (tối đa 85% màn hình); `tall` cao 90%, co lại khi mở bàn phím. */
  height?: 'auto' | 'tall';
  testID?: string;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const offset = useRef(new Animated.Value(0)).current;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!visible) return;
    if (reduced) {
      offset.setValue(0);
      return;
    }
    offset.setValue(window.height * 0.4);
    const enter = Animated.timing(offset, {
      toValue: 0, duration: motion.base, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE,
    });
    enter.start();
    return () => enter.stop();
    // Chỉ chạy khi mở: xoay máy lúc đang mở không được giật bảng xuống.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reduced, offset]);

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 6 && gesture.dy > Math.abs(gesture.dx),
    onPanResponderMove: (_event, gesture) => offset.setValue(Math.max(0, gesture.dy)),
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dy > DISMISS_DISTANCE || gesture.vy > 1.2) closeRef.current();
      else Animated.spring(offset, { toValue: 0, bounciness: 0, useNativeDriver: NATIVE }).start();
    },
    onPanResponderTerminate: () => {
      Animated.spring(offset, { toValue: 0, bounciness: 0, useNativeDriver: NATIVE }).start();
    },
  }), [offset]);

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType={reduced ? 'none' : 'fade'}
      onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.fill}>
        <Pressable testID={testID ? `${testID}-backdrop` : undefined} accessible={false} onPress={onClose}
          style={[StyleSheet.absoluteFill, styles.scrim]} />
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={[styles.sheet, {
            backgroundColor: theme.paper,
            borderColor: theme.hairline,
            paddingBottom: Math.max(insets.bottom, 16),
            maxHeight: height === 'tall' ? '100%' : window.height * 0.85,
            transform: [{ translateY: offset }],
          }, height === 'tall' && { height: window.height * 0.9 }]}
        >
          <View {...pan.panHandlers} style={styles.header}>
            <View style={[styles.handle, { backgroundColor: theme.controlBorder }]} />
            <View style={styles.titleRow}>
              <Text accessibilityRole="header" style={[styles.title, theme.type.heading, { color: theme.ink }]}>{title}</Text>
              <Pressable testID={testID ? `${testID}-close` : undefined} accessibilityRole="button"
                accessibilityLabel={t('ui.mobile.image.close', 'Đóng')} onPress={onClose} style={styles.close}>
                <VisitorIcon name="close" color={theme.ink} size={22} />
              </Pressable>
            </View>
          </View>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  scrim: { backgroundColor: 'rgba(11, 9, 7, 0.6)' },
  sheet: {
    width: '100%', maxWidth: 640, alignSelf: 'center', borderTopLeftRadius: 6, borderTopRightRadius: 6,
    // Bàn phím mở thì chỗ trống nhỏ lại: bảng phải co theo để tiêu đề và nút Đóng không trôi khỏi màn hình.
    borderTopWidth: 1, overflow: 'hidden', flexShrink: 1,
  },
  header: { paddingTop: 10, paddingHorizontal: 20 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  title: { flex: 1, fontSize: 22, lineHeight: 28 },
  close: { width: 48, height: 48, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
});
