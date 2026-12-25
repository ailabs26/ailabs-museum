import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, PanResponder, Pressable, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { NAVIGATION } from '../scene3d/museumNavigation';
import { watchDeviceRotation } from './motionSensor';
import { metersToDp, VR_LENS } from './vrOptics';
import type { VrSession } from './VrSession';

const KEEP_AWAKE_TAG = 'aura-vr';
const TAP_SLOP = 8;
const HINT_MS = 9000;
const CARD_MS = 12000;
const CARD_WIDTH = 230;
const CARD_HEIGHT = 96;

export interface VrCard {
  title: string;
  body: string;
}

export interface VrOverlayProps {
  session: VrSession;
  holdSide: 1 | -1;
  card: VrCard | null;
  onCardTimeout: () => void;
  onExit: () => void;
}

/** Lớp phủ của chế độ VR. Chữ hiện hai lần, mỗi mắt một bản, và xoay theo chiều máy nằm ngang. */
export function VrOverlay({ session, holdSide, card, onCardTimeout, onExit }: VrOverlayProps) {
  const t = useT();
  const catalogue = useCatalogueTheme();
  const { width, height } = useWindowDimensions();
  const [tracking, setTracking] = useState(false);
  const [hint, setHint] = useState(true);

  useEffect(() => watchDeviceRotation((rotation) => {
    session.pose.applySensor(rotation);
    setTracking(session.pose.tracking);
  }), [session]);

  useEffect(() => {
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => { Promise.resolve(deactivateKeepAwake(KEEP_AWAKE_TAG)).catch(() => {}); };
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onExit();
      return true;
    });
    return () => subscription.remove();
  }, [onExit]);

  useEffect(() => {
    const timer = setTimeout(() => setHint(false), HINT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!card) return;
    const timer = setTimeout(onCardTimeout, CARD_MS);
    return () => clearTimeout(timer);
  }, [card, onCardTimeout]);

  const sideRef = useRef(holdSide);
  sideRef.current = holdSide;
  const responder = useMemo(() => {
    let last = { x: 0, y: 0 };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { last = { x: 0, y: 0 }; },
      onPanResponderMove: (_event, { dx, dy }) => {
        // Trục x của màn hình là phương thẳng đứng của người xem, trục y là phương ngang.
        const scale = NAVIGATION.touchSensitivity * sideRef.current;
        session.pose.drag((dy - last.y) * scale, (dx - last.x) * scale);
        last = { x: dx, y: dy };
      },
      onPanResponderRelease: (_event, { dx, dy }) => {
        if (Math.hypot(dx, dy) < TAP_SLOP) session.tap();
      },
    });
  }, [session]);

  const shown = card ?? (hint ? {
    title: t('ui.mobile.vr.title', 'Chế độ VR'),
    body: tracking
      ? t('ui.mobile.vr.hint', 'Đặt điện thoại nằm ngang vào kính. Nhìn vào hiện vật để xem, nhìn xuống sàn để đi tới.')
      : t('ui.mobile.vr.hint-simulated', 'Đang mô phỏng: xoay ngang điện thoại, kéo để nhìn quanh. Nhìn vào hiện vật để xem, nhìn xuống sàn để đi tới.'),
  } : null);

  const rotate = holdSide > 0 ? '90deg' : '-90deg';
  // Không để hai bản chữ chồng nhau trên máy nhỏ.
  const eyeOffset = Math.max(CARD_WIDTH / 2 + 8, Math.min(height / 4, metersToDp(VR_LENS.separation / 2)));
  const cardX = width / 2 - holdSide * width * 0.24;

  return (
    <View style={StyleSheet.absoluteFill} testID="vr-overlay">
      <StatusBar hidden />
      <View {...responder.panHandlers} testID="vr-look-surface" style={StyleSheet.absoluteFill}
        accessible accessibilityLabel={t('ui.mobile.vr.title', 'Chế độ VR')} />
      {shown ? [-1, 1].map((eye) => (
        <View
          key={eye}
          testID={eye < 0 ? 'vr-card-top' : 'vr-card-bottom'}
          pointerEvents="none"
          // Trình đọc màn hình chỉ đọc một bản.
          accessibilityElementsHidden={eye > 0}
          importantForAccessibility={eye > 0 ? 'no-hide-descendants' : 'auto'}
          accessibilityLiveRegion={eye < 0 ? 'polite' : 'none'}
          style={[styles.card, {
            left: cardX - CARD_WIDTH / 2,
            top: height / 2 + eye * eyeOffset - CARD_HEIGHT / 2,
            transform: [{ rotate }],
          }]}
        >
          <Text numberOfLines={1} style={[catalogue.type.heading, styles.title]}>{shown.title}</Text>
          <Text numberOfLines={3} style={[catalogue.type.body, styles.body]}>{shown.body}</Text>
        </View>
      )) : null}
      <VrButton testID="vr-exit" icon="close" label={t('ui.mobile.vr.exit', 'Thoát VR')} onPress={onExit}
        style={{ top: height / 2 - 24, [holdSide > 0 ? 'right' : 'left']: 8 }} />
      <VrButton testID="vr-recenter" icon="locate-outline" label={t('ui.mobile.vr.recenter', 'Đặt lại hướng nhìn')}
        onPress={() => session.recenter()} style={{ top: height / 2 - 24, [holdSide > 0 ? 'left' : 'right']: 8 }} />
    </View>
  );
}

function VrButton({ testID, icon, label, onPress, style }: {
  testID: string;
  icon: 'close' | 'locate-outline';
  label: string;
  onPress: () => void;
  style: { top: number; left?: number; right?: number };
}) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={[styles.button, style]}>
      <VisitorIcon name={icon} color="#F7F3EA" size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(11, 9, 7, 0.86)',
  },
  title: { color: '#F6DC8F', fontSize: 14, lineHeight: 19 },
  body: { color: '#F7F3EA', fontSize: 12, lineHeight: 17 },
  button: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(11, 9, 7, 0.7)',
  },
});
