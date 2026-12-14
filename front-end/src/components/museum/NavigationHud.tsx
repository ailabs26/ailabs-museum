import { IconChevronDown, IconChevronUp, IconHelp } from '@tabler/icons-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { getJoystickVector, type NavigationInput } from '@/helpers/museumNavigation';
import type { NavigationAction } from '@/helpers/attachNavigationInput';
import classes from './NavigationHud.module.css';
import { usePublicT } from '@/core/i18n/public-locale';

export type NavigationMode = 'explore' | 'focusing' | 'inspect';

const TAP_STEP_MS = 180;

export function NavigationHud({ input, mode, isActive, hasTouch, immersive = false, onCommand }: {
  input: NavigationInput; mode: NavigationMode; isActive: boolean; hasTouch: boolean; immersive?: boolean;
  onCommand?: (action: NavigationAction) => void;
}) {
  const t = usePublicT();
  const [isHelpVisible, setIsHelpVisible] = useState(!immersive);
  const [isPressed, setIsPressed] = useState(false);
  const [elevationActive, setElevationActive] = useState<-1 | 0 | 1>(0);
  const pointerRef = useRef<number | null>(null);
  const elevationPointerRef = useRef<{ id: number; direction: 1 | -1; startedAt: number; target: HTMLButtonElement } | null>(null);
  const baseRef = useRef<HTMLButtonElement>(null), thumbRef = useRef<HTMLSpanElement>(null);
  const centerRef = useRef({ x: 0, y: 0 });
  const resetRef = useRef<() => void>(() => {});
  const stopElevation = (triggerTapStep = false) => {
    const active = elevationPointerRef.current;
    elevationPointerRef.current = null;
    if (active && active.target.hasPointerCapture(active.id)) active.target.releasePointerCapture(active.id);
    input.elevation = 0;
    setElevationActive(0);
    if (active && triggerTapStep && performance.now() - active.startedAt < TAP_STEP_MS) {
      onCommand?.(active.direction > 0 ? 'elevateUp' : 'elevateDown');
    } else {
      input.invalidate();
    }
  };
  const reset = () => {
    const pointer = pointerRef.current; pointerRef.current = null;
    if (pointer !== null && baseRef.current?.hasPointerCapture(pointer)) baseRef.current.releasePointerCapture(pointer);
    input.joystick.x = input.joystick.y = 0;
    if (thumbRef.current) thumbRef.current.style.transform = 'translate(0px, 0px)';
    setIsPressed(false);
    stopElevation(false);
  };
  resetRef.current = reset;
  useEffect(() => {
    const clear = () => resetRef.current();
    const visibility = () => { if (document.hidden) clear(); };
    window.addEventListener('blur', clear); window.addEventListener('resize', clear);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', clear); window.removeEventListener('resize', clear);
      document.removeEventListener('visibilitychange', visibility);
      input.joystick.x = input.joystick.y = input.elevation = 0;
    };
  }, [input]);
  const startElevation = (direction: 1 | -1) => (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || elevationPointerRef.current) return;
    event.preventDefault(); event.stopPropagation();
    const target = event.currentTarget;
    elevationPointerRef.current = { id: event.pointerId, direction, startedAt: performance.now(), target };
    target.setPointerCapture(event.pointerId);
    input.elevation = direction;
    setElevationActive(direction);
    input.wake();
  };
  const endElevation = (triggerTapStep: boolean) => (event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (elevationPointerRef.current?.id === event.pointerId) stopElevation(triggerTapStep);
  };
  const keyElevation = (direction: 1 | -1) => (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onCommand?.(direction > 0 ? 'elevateUp' : 'elevateDown');
    }
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerId !== pointerRef.current) return;
    const dx = event.clientX - centerRef.current.x, dy = event.clientY - centerRef.current.y;
    const vector = getJoystickVector(dx, dy, 38), scale = Math.min(1, 38 / (Math.hypot(dx, dy) || 1));
    input.joystick.x = vector.x; input.joystick.y = vector.y;
    if (thumbRef.current) thumbRef.current.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    input.wake();
  };
  return <div className={`${classes.hud} ${immersive ? classes.immersive : ''}`} data-navigation-mode={mode}>
    <div className={classes.help}>
      <button type="button" onClick={() => setIsHelpVisible(value => !value)} title={isHelpVisible ? t('ui.hud.hide-help', 'Ẩn hướng dẫn') : t('ui.hud.show-help', 'Hướng dẫn di chuyển')} aria-expanded={isHelpVisible} aria-controls="navigation-instructions">
        {immersive && <IconHelp size={21} aria-hidden="true" />}
        {isHelpVisible ? t('ui.hud.hide-help', 'Ẩn hướng dẫn') : t('ui.hud.show-help', 'Hướng dẫn di chuyển')}
      </button>
      {isHelpVisible && <p id="navigation-instructions">{hasTouch
        ? t('ui.hud.help-touch', 'Joystick trái để đi · Nút lên/xuống bên phải để đổi độ cao · Vuốt để quay · Chạm hiện vật để xem')
        : t('ui.hud.help-keys', 'WASD để đi · E/Q hoặc Space/C nâng/hạ góc nhìn · Giữ và kéo chuột để nhìn · Shift đi nhanh · F tập trung · Home đặt lại')}</p>}
      <span role="status">{mode === 'focusing' ? t('ui.hud.focusing', 'Đang tập trung hiện vật')
        : mode === 'inspect' ? t('ui.hud.inspecting', 'Đang xem hiện vật · Di chuyển để khám phá tiếp')
          : isActive ? t('ui.hud.ready', 'Sẵn sàng khám phá')
            : hasTouch ? t('ui.hud.touch-start', 'Chạm joystick hoặc vuốt để khám phá') : t('ui.hud.keys-start', 'Chọn khung 3D để bắt đầu di chuyển')}</span>
    </div>
    <div className={classes.elevation} role="group" aria-label={t('ui.hud.elevation-group', 'Điều chỉnh độ cao góc nhìn')}>
      <button type="button" aria-label={t('ui.hud.elevate-up', 'Nâng góc nhìn')} title={t('ui.hud.elevate-up-title', 'Nâng góc nhìn (E / Space / PageUp)')} aria-pressed={elevationActive === 1}
        onPointerDown={startElevation(1)} onPointerMove={event => event.stopPropagation()}
        onPointerUp={endElevation(true)} onPointerCancel={endElevation(false)} onLostPointerCapture={endElevation(false)}
        onKeyDown={keyElevation(1)} onBlur={() => stopElevation(false)}>
        <IconChevronUp size={20} aria-hidden="true" />
      </button>
      <button type="button" aria-label={t('ui.hud.elevate-down', 'Hạ góc nhìn')} title={t('ui.hud.elevate-down-title', 'Hạ góc nhìn (Q / C / PageDown)')} aria-pressed={elevationActive === -1}
        onPointerDown={startElevation(-1)} onPointerMove={event => event.stopPropagation()}
        onPointerUp={endElevation(true)} onPointerCancel={endElevation(false)} onLostPointerCapture={endElevation(false)}
        onKeyDown={keyElevation(-1)} onBlur={() => stopElevation(false)}>
        <IconChevronDown size={20} aria-hidden="true" />
      </button>
    </div>
    {hasTouch && <button ref={baseRef} type="button" className={classes.joystick} aria-label={t('ui.hud.joystick-aria', 'Di chuyển bằng joystick')} aria-pressed={isPressed}
      onPointerDown={event => {
        event.preventDefault(); event.stopPropagation();
        if (pointerRef.current !== null) return;
        pointerRef.current = event.pointerId;
        const box = event.currentTarget.getBoundingClientRect(); centerRef.current = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        event.currentTarget.setPointerCapture(event.pointerId); setIsPressed(true); move(event);
      }}
      onPointerMove={event => { event.stopPropagation(); move(event); }}
      onPointerUp={event => { event.stopPropagation(); if (pointerRef.current === event.pointerId) reset(); }}
      onPointerCancel={event => { if (pointerRef.current === event.pointerId) reset(); }}
      onLostPointerCapture={event => { if (pointerRef.current === event.pointerId) reset(); }}
      onKeyDown={event => {
        const keys: Record<string, string> = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD' };
        const key = keys[event.key]; if (key) { event.preventDefault(); input.keys.add(key); input.wake(); }
      }}
      onKeyUp={() => { input.keys.clear(); input.invalidate(); }} onBlur={() => { input.keys.clear(); reset(); }}>
      <span className={classes.cross}>↕<br />↔</span><span ref={thumbRef} className={classes.thumb} />
    </button>}
  </div>;
}
