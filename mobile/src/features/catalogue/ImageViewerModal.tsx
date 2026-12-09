import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  PanResponder,
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
  type NativeTouchEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/theme/ThemeProvider';
import {
  clampPan,
  DOUBLE_TAP_MS,
  MAX_ZOOM,
  MIN_ZOOM,
  pinchScale,
  stepZoom,
  toggleZoom,
  touchDistance,
  type Point,
  type Size,
} from './image-zoom';
import { useI18n } from '@/core/i18n/I18nProvider';
import { formatPercent, toBcp47 } from '@/core/i18n/format';

const TAP_SLOP = 6;
const ZERO: Point = { x: 0, y: 0 };
const toPoint = (touch: NativeTouchEvent): Point => ({ x: touch.pageX, y: touch.pageY });

interface GestureState {
  startScale: number;
  startDistance: number;
  /** Gốc kéo: offset lúc bắt đầu + dx/dy tích lũy khi chuyển từ pinch sang kéo một ngón. */
  panOrigin: { offset: Point; dx: number; dy: number } | null;
  pinched: boolean;
  lastTapAt: number;
}

/**
 * Trình xem ảnh hiện vật toàn màn hình (MOB-E5-03): pinch-zoom, kéo khi đã phóng, chạm đúp để
 * phóng/thu, nút +/− và accessibility action cho VoiceOver/TalkBack; alt text vừa là nhãn đọc
 * vừa hiển thị thành chú thích.
 */
export function ImageViewerModal({
  visible,
  uri,
  alt,
  onClose,
}: {
  visible: boolean;
  uri: string;
  alt: string;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const reducedMotion = useReducedMotion();
  const [scale, setScale] = useState(MIN_ZOOM);
  const [offset, setOffset] = useState<Point>(ZERO);
  const frame = useRef<Size>({ width: 0, height: 0 });
  const scaleRef = useRef(scale);
  const offsetRef = useRef(offset);
  scaleRef.current = scale;
  offsetRef.current = offset;

  // Mở lại luôn bắt đầu ở trạng thái vừa khung.
  useEffect(() => {
    if (!visible) {
      setScale(MIN_ZOOM);
      setOffset(ZERO);
    }
  }, [visible]);

  const applyScale = (next: number) => {
    setScale(next);
    setOffset((current) => clampPan(current, next, frame.current));
  };
  const applyScaleRef = useRef(applyScale);
  applyScaleRef.current = applyScale;

  const responder = useMemo(() => {
    const gesture: GestureState = {
      startScale: MIN_ZOOM,
      startDistance: 0,
      panOrigin: null,
      pinched: false,
      lastTapAt: 0,
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        gesture.startDistance = 0;
        gesture.pinched = false;
        gesture.panOrigin = { offset: offsetRef.current, dx: 0, dy: 0 };
      },
      onPanResponderMove: (event, state) => {
        const touches = event.nativeEvent.touches;
        if (touches.length >= 2 && touches[0] && touches[1]) {
          const distance = touchDistance(toPoint(touches[0]), toPoint(touches[1]));
          if (!gesture.startDistance) {
            gesture.startDistance = distance;
            gesture.startScale = scaleRef.current;
            gesture.pinched = true;
            return;
          }
          applyScaleRef.current(pinchScale(gesture.startScale, gesture.startDistance, distance));
          gesture.panOrigin = null;
          return;
        }
        // Nhấc một ngón sau pinch: neo lại gốc kéo để ảnh không nhảy.
        gesture.startDistance = 0;
        gesture.panOrigin ??= { offset: offsetRef.current, dx: state.dx, dy: state.dy };
        if (scaleRef.current <= MIN_ZOOM) return;
        const origin = gesture.panOrigin;
        setOffset(
          clampPan(
            {
              x: origin.offset.x + state.dx - origin.dx,
              y: origin.offset.y + state.dy - origin.dy,
            },
            scaleRef.current,
            frame.current,
          ),
        );
      },
      onPanResponderRelease: (_event, state) => {
        const isTap =
          !gesture.pinched && Math.abs(state.dx) < TAP_SLOP && Math.abs(state.dy) < TAP_SLOP;
        gesture.startDistance = 0;
        gesture.panOrigin = null;
        if (!isTap) return;
        const now = Date.now();
        if (now - gesture.lastTapAt <= DOUBLE_TAP_MS) {
          gesture.lastTapAt = 0;
          applyScaleRef.current(toggleZoom(scaleRef.current));
        } else {
          gesture.lastTapAt = now;
        }
      },
    });
  }, []);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    frame.current = { width, height };
  };

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'increment') applyScale(stepZoom(scale, 1));
    if (event.nativeEvent.actionName === 'decrement') applyScale(stepZoom(scale, -1));
  };

  const label = alt
    ? t('ui.mobile.image.label', 'Ảnh: {alt}', { alt })
    : t('ui.mobile.image.fallback-label', 'Ảnh hiện vật');
  const zoomIn = t('ui.mobile.image.zoom-in', 'Phóng to ảnh');
  const zoomOut = t('ui.mobile.image.zoom-out', 'Thu nhỏ ảnh');
  const zoomPercent = formatPercent(scale, locale);

  return (
    <Modal
      visible={visible}
      animationType={reducedMotion ? 'none' : 'fade'}
      onRequestClose={onClose}
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
    >
      <SafeAreaView style={styles.root} testID="image-viewer">
        <View style={[styles.toolbar, { padding: theme.spacing.sm, gap: theme.spacing.sm }]}>
          <Button
            label="−"
            variant="secondary"
            accessibilityLabel={zoomOut}
            disabled={scale <= MIN_ZOOM}
            onPress={() => applyScale(stepZoom(scale, -1))}
          />
          <Text
            style={styles.zoomText}
            accessibilityLanguage={toBcp47(locale)}
            accessibilityLiveRegion="polite"
            testID="image-viewer-zoom"
          >
            {zoomPercent}
          </Text>
          <Button
            label="+"
            variant="secondary"
            accessibilityLabel={zoomIn}
            disabled={scale >= MAX_ZOOM}
            onPress={() => applyScale(stepZoom(scale, 1))}
          />
          <View style={styles.spacer} />
          <Button
            label={t('ui.mobile.image.close', 'Đóng')}
            accessibilityLabel={t('ui.mobile.image.close-aria', 'Đóng ảnh phóng to')}
            onPress={onClose}
          />
        </View>

        <View
          style={styles.stage}
          onLayout={onLayout}
          testID="image-viewer-stage"
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityHint={t(
            'ui.mobile.image.zoom-hint',
            'Vuốt lên để phóng to, vuốt xuống để thu nhỏ. Chạm đúp hai lần để phóng nhanh.',
          )}
          accessibilityValue={{ text: zoomPercent }}
          accessibilityActions={[
            { name: 'increment', label: zoomIn },
            { name: 'decrement', label: zoomOut },
          ]}
          onAccessibilityAction={onAccessibilityAction}
          {...responder.panHandlers}
        >
          <Image
            source={{ uri }}
            contentFit="contain"
            accessible={false}
            style={[
              styles.image,
              { transform: [{ translateX: offset.x }, { translateY: offset.y }, { scale }] },
            ]}
          />
        </View>

        {alt ? (
          <Text
            style={[styles.caption, { padding: theme.spacing.md }]}
            testID="image-viewer-caption"
          >
            {alt}
          </Text>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

// Trình xem luôn nền tối bất kể theme để ảnh nổi bật và chữ trắng đủ tương phản (WCAG AA).
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  spacer: { flex: 1 },
  zoomText: { color: '#FFFFFF', fontSize: 16, minWidth: 56, textAlign: 'center' },
  stage: { flex: 1, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  caption: { color: '#FFFFFF', fontSize: 16, lineHeight: 22 },
});
