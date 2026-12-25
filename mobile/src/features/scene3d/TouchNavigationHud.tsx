import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutRectangle,
  type NativeTouchEvent,
} from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { night, radius } from '@/theme/tokens';
import {
  NAVIGATION,
  computePinchStep,
  getJoystickVector,
  type CameraAction,
  type NavigationGestures,
  type NavigationInput,
} from './museumNavigation';

export interface TouchNavigationHudProps {
  input: NavigationInput;
  gestures: NavigationGestures;
  onAction: (action: CameraAction) => void;
  onTap?: (x: number, y: number) => void;
  /** Khoảng chừa ở đáy để joystick/nút không nằm dưới dock nổi của phòng 3D. */
  insetBottom?: number;
  insetLeft?: number;
  insetRight?: number;
}

const JOYSTICK_RADIUS = 34;
type LiftAction = 'raise' | 'lower';

function contains(bounds: LayoutRectangle | null, touch: NativeTouchEvent) {
  return bounds && touch.locationX >= bounds.x && touch.locationX <= bounds.x + bounds.width &&
    touch.locationY >= bounds.y && touch.locationY <= bounds.y + bounds.height;
}

function pinchDistance(touches: readonly NativeTouchEvent[]): number | null {
  const [first, second] = touches;
  return first && second ? Math.hypot(second.pageX - first.pageX, second.pageY - first.pageY) : null;
}

/**
 * Lớp điều khiển cảm ứng trên viewport 3D (MOB-E6-05):
 * - Vuốt 1 ngón trên vùng nhìn để xoay góc camera (yaw/pitch).
 * - Chụm/tách 2 ngón để tiến gần / lùi xa.
 * - Cần joystick ảo góc dưới trái để bước đi tự do mượt mà.
 * - Thanh nút rời (Tiến/Lùi/Trái/Phải/Đặt lại) cho khả năng tiếp cận VoiceOver/TalkBack.
 */
export function TouchNavigationHud({
  input, gestures, onAction, onTap, insetBottom = 0, insetLeft = 0, insetRight = 0,
}: TouchNavigationHudProps) {
  const t = useT();
  const [knob] = useState(() => new Animated.ValueXY());
  const liftBounds = useRef<Partial<Record<LiftAction, LayoutRectangle>>>({});
  const lift = useRef<{
    id: NativeTouchEvent['identifier'];
    action: LiftAction;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const stickBounds = useRef<LayoutRectangle | null>(null);
  const stick = useRef<NativeTouchEvent | null>(null);
  const previous = useRef<NativeTouchEvent | undefined>(undefined);
  const pinch = useRef<number | null>(null);

  const releaseStick = useCallback(() => {
    stick.current = null;
    input.joystick.x = input.joystick.y = 0;
    knob.setValue({ x: 0, y: 0 });
  }, [input, knob]);

  const releaseLift = useCallback(() => {
    if (lift.current) clearTimeout(lift.current.timer);
    lift.current = null;
    input.lift = 0;
  }, [input]);

  const cancel = useCallback(() => {
    previous.current = undefined;
    pinch.current = null;
    gestures.cancel();
    releaseStick();
    releaseLift();
    input.stop();
  }, [gestures, input, releaseStick, releaseLift]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') cancel();
    });
    return () => {
      subscription.remove();
      cancel();
    };
  }, [cancel]);

  // Android giao cả chuỗi chạm cho view nhận ngón đầu tiên. Phân vai theo
  // điểm bắt đầu và giữ nguyên identifier kể cả khi ngón tay trượt ra ngoài.
  function lookTouches(touches: NativeTouchEvent[]) {
    return touches.filter((touch) =>
      touch.identifier !== stick.current?.identifier && touch.identifier !== lift.current?.id);
  }

  function rebaseLook(touches: NativeTouchEvent[]) {
    const look = lookTouches(touches);
    previous.current = look.length === 1 ? look[0] : undefined;
    pinch.current = pinchDistance(look);
  }

  function start({ nativeEvent: { changedTouches, touches } }: GestureResponderEvent) {
    for (const touch of changedTouches) {
      const action = (['raise', 'lower'] as const).find((key) => contains(liftBounds.current[key] ?? null, touch));
      if (action && !lift.current) {
        input.wake();
        // Chạm nhanh đi một bước, giữ để di chuyển liên tục.
        const timer = setTimeout(() => {
          input.lift = action === 'raise' ? 1 : -1;
          input.wake();
        }, 120);
        lift.current = { id: touch.identifier, action, timer };
      } else if (!stick.current && contains(stickBounds.current, touch)) {
        stick.current = touch;
        input.wake();
      } else {
        gestures.start(Number(touch.identifier), touch.pageX, touch.pageY);
      }
    }
    if (touches.length > 1 || stick.current || lift.current) gestures.cancel();
    rebaseLook(touches);
  }

  function move({ nativeEvent: { touches } }: GestureResponderEvent) {
    const origin = stick.current;
    if (origin) {
      const finger = touches.find((touch) => touch.identifier === origin.identifier);
      if (finger) {
        const dx = finger.pageX - origin.pageX;
        const dy = finger.pageY - origin.pageY;
        const vector = getJoystickVector(dx, dy, JOYSTICK_RADIUS);
        if (!input.joystick.x && !input.joystick.y && (vector.x || vector.y)) input.wake();
        input.joystick.x = vector.x;
        input.joystick.y = vector.y;
        knob.setValue({ x: vector.x * 23, y: -vector.y * 23 });
      }
    }

    const look = lookTouches(touches);
    const distance = pinchDistance(look);
    if (distance !== null && pinch.current !== null) {
      input.wake();
      input.dolly += computePinchStep(pinch.current, distance);
    } else if (look.length === 1 && look[0]) {
      const touch = look[0];
      gestures.move(Number(touch.identifier), touch.pageX, touch.pageY);
      const last = previous.current;
      if (!gestures.canSelect && last?.identifier === touch.identifier) {
        input.wake();
        input.look.x += (touch.pageX - last.pageX) * NAVIGATION.touchSensitivity;
        input.look.y += (touch.pageY - last.pageY) * NAVIGATION.touchSensitivity;
      }
    }
    previous.current = look.length === 1 ? look[0] : undefined;
    pinch.current = distance;
  }

  function end({ nativeEvent: { changedTouches, touches } }: GestureResponderEvent) {
    for (const touch of changedTouches) {
      if (touch.identifier === stick.current?.identifier) {
        releaseStick();
      } else if (touch.identifier === lift.current?.id) {
        if (!input.lift) onAction(lift.current.action);
        releaseLift();
      } else {
        const id = Number(touch.identifier);
        gestures.move(id, touch.pageX, touch.pageY);
        gestures.end(id);
        if (gestures.canSelect && !touches.length && previous.current?.identifier === touch.identifier) {
          onTap?.(touch.locationX, touch.locationY);
        }
      }
    }
    rebaseLook(touches);
  }

  // Dùng chung vùng chạm với joystick, vẫn giữ nút riêng cho VoiceOver và TalkBack.
  const liftButton = (action: LiftAction, label: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => onAction(action)}
      onLayout={({ nativeEvent }) => { liftBounds.current[action] = nativeEvent.layout; }}
      style={[styles.hudBtn, {
        position: 'absolute',
        left: insetLeft + 104,
        bottom: insetBottom + (action === 'raise' ? 62 : 12),
      }]}
    >
      <Text style={styles.hudBtnLabel}>{action === 'raise' ? '↑' : '↓'}</Text>
    </Pressable>
  );

  return (
    <View testID="touch-navigation-hud" style={[styles.overlay, { paddingBottom: insetBottom }]} pointerEvents="box-none">
      {liftButton('raise', t('ui.hud.raise', 'Nâng góc nhìn'))}
      {liftButton('lower', t('ui.hud.lower', 'Hạ góc nhìn'))}
      <View
        testID="touch-look-surface"
        style={styles.lookArea}
        pointerEvents="box-only"
        onTouchStart={start}
        onTouchMove={move}
        onTouchEnd={end}
        onTouchCancel={cancel}
      >
        <View
          testID="virtual-joystick"
          accessible={false}
          onLayout={({ nativeEvent }) => { stickBounds.current = nativeEvent.layout; }}
          style={[styles.joystickBase, { left: insetLeft + 12, bottom: insetBottom + 12 }]}
        >
          <Animated.View style={[styles.joystickKnob, { transform: knob.getTranslateTransform() }]} />
        </View>
      </View>

      <View style={[styles.bottomRow, { marginLeft: insetLeft, marginRight: insetRight }]} pointerEvents="box-none">

        {/* Bộ nút điều khiển rời cho người dùng không dùng đa chạm / screen reader */}
        <View style={styles.dpad}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ui.mobile.hud.turn-left', 'Quay camera sang trái')}
            onPress={() => onAction('left')}
            style={styles.hudBtn}
          >
            <Text style={styles.hudBtnLabel}>◀</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ui.mobile.hud.forward', 'Bước tiến về phía trước')}
            onPress={() => onAction('forward')}
            style={styles.hudBtn}
          >
            <Text style={styles.hudBtnLabel}>▲</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ui.mobile.hud.back', 'Bước lùi về phía sau')}
            onPress={() => onAction('back')}
            style={styles.hudBtn}
          >
            <Text style={styles.hudBtnLabel}>▼</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ui.mobile.hud.turn-right', 'Quay camera sang phải')}
            onPress={() => onAction('right')}
            style={styles.hudBtn}
          >
            <Text style={styles.hudBtnLabel}>▶</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ui.mobile.hud.reset', 'Đặt lại góc nhìn ban đầu')}
            onPress={() => onAction('reset')}
            style={[styles.hudBtn, styles.resetBtn]}
          >
            <Text style={styles.hudBtnLabel}>↺</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
  },
  lookArea: {
    ...StyleSheet.absoluteFillObject,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    padding: 12,
    paddingLeft: 156,
  },
  joystickBase: {
    position: 'absolute',
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(11, 9, 7, 0.6)',
    borderWidth: 1.5,
    borderColor: 'rgba(230, 181, 111, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  joystickKnob: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: night.gold,
  },
  dpad: {
    flexDirection: 'row',
    flexShrink: 1,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
  },
  hudBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: night.glass,
    borderWidth: 1,
    borderColor: night.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetBtn: {
    backgroundColor: 'rgba(26, 20, 15, 0.94)',
  },
  hudBtnLabel: {
    color: night.ink,
    fontSize: 16,
    fontWeight: '700',
  },
});
