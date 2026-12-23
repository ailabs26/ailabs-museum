import { IconChevronsDown, IconChevronsUp, IconHelp } from '@tabler/icons-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { getJoystickVector, type NavigationInput } from '@/helpers/museumNavigation';
import classes from './NavigationHud.module.css';
import { usePublicT } from '@/core/i18n/public-locale';

export type NavigationMode = 'explore' | 'focusing' | 'inspect';

export function NavigationHud({ input, mode, isActive, hasTouch, immersive = false }: {
  input: NavigationInput; mode: NavigationMode; isActive: boolean; hasTouch: boolean; immersive?: boolean;
}) {
  const t = usePublicT();
  const [isHelpVisible, setIsHelpVisible] = useState(!immersive);
  const [isPressed, setIsPressed] = useState(false);
  const pointerRef = useRef<number | null>(null);
  const liftRef = useRef<{ id: number; button: HTMLButtonElement } | null>(null);
  const baseRef = useRef<HTMLButtonElement>(null), thumbRef = useRef<HTMLSpanElement>(null);
  const centerRef = useRef({ x: 0, y: 0 });
  const resetRef = useRef<() => void>(() => {});
  const endLift = (cancelled: boolean) => {
    const owner = liftRef.current;
    liftRef.current = null;
    if (owner?.button.hasPointerCapture(owner.id)) owner.button.releasePointerCapture(owner.id);
    input.lift = 0;
    if (cancelled) input.liftTap = 0;
    input.invalidate();
  };
  const resetStick = () => {
    const pointer = pointerRef.current; pointerRef.current = null;
    if (pointer !== null && baseRef.current?.hasPointerCapture(pointer)) baseRef.current.releasePointerCapture(pointer);
    input.joystick.x = input.joystick.y = 0;
    if (thumbRef.current) thumbRef.current.style.transform = 'translate(0px, 0px)';
    setIsPressed(false); input.invalidate();
  };
  resetRef.current = () => { resetStick(); endLift(true); };
  useEffect(() => {
    const clear = () => resetRef.current();
    const visibility = () => { if (document.hidden) clear(); };
    window.addEventListener('blur', clear); window.addEventListener('resize', clear);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', clear); window.removeEventListener('resize', clear);
      document.removeEventListener('visibilitychange', visibility);
      input.joystick.x = input.joystick.y = 0;
      input.lift = input.liftTap = 0;
    };
  }, [input]);
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerId !== pointerRef.current) return;
    const dx = event.clientX - centerRef.current.x, dy = event.clientY - centerRef.current.y;
    const vector = getJoystickVector(dx, dy, 38), scale = Math.min(1, 38 / (Math.hypot(dx, dy) || 1));
    input.joystick.x = vector.x; input.joystick.y = vector.y;
    if (thumbRef.current) thumbRef.current.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    input.wake();
  };
  const heightButton = (direction: number, label: string, shortcut: string) => (
    <button type="button" aria-label={label} title={`${label} (${shortcut})`}
      onPointerDown={event => {
        event.preventDefault();
        if (event.button !== 0 || liftRef.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        liftRef.current = { id: event.pointerId, button: event.currentTarget };
        input.lift = input.liftTap = direction;
        input.wake();
      }}
      onPointerUp={event => { if (event.pointerId === liftRef.current?.id) endLift(false); }}
      onPointerCancel={event => { if (event.pointerId === liftRef.current?.id) endLift(true); }}
      onLostPointerCapture={event => { if (event.pointerId === liftRef.current?.id) endLift(true); }}
      onClick={event => {
        if (event.detail !== 0) return;
        input.liftTap = direction;
        input.wake();
      }}>
      {direction > 0 ? <IconChevronsUp size={22} aria-hidden /> : <IconChevronsDown size={22} aria-hidden />}
      {!hasTouch && <kbd aria-hidden>{shortcut}</kbd>}
    </button>
  );
  return <div className={`${classes.hud} ${immersive ? classes.immersive : ''}`} data-navigation-mode={mode}>
    <div className={classes.help}>
      <button type="button" onClick={() => setIsHelpVisible(value => !value)} title={isHelpVisible ? t('ui.hud.hide-help', 'Ẩn hướng dẫn') : t('ui.hud.show-help', 'Hướng dẫn di chuyển')} aria-expanded={isHelpVisible} aria-controls="navigation-instructions">
        {immersive && <IconHelp size={21} aria-hidden="true" />}
        {isHelpVisible ? t('ui.hud.hide-help', 'Ẩn hướng dẫn') : t('ui.hud.show-help', 'Hướng dẫn di chuyển')}
      </button>
      {isHelpVisible && <p id="navigation-instructions">{hasTouch
        ? t('ui.hud.help-touch', 'Joystick trái để đi · Vuốt vùng nhìn bên phải để quay · Chạm hiện vật để xem')
        : t('ui.hud.help-keys', 'WASD để đi · Giữ và kéo chuột để nhìn · Shift đi nhanh · F tập trung · Home đặt lại')}
        <br />{t('ui.hud.height-help', 'Giữ E hoặc Space để lên, Q để xuống. Bạn cũng có thể giữ nút nâng hoặc hạ góc nhìn.')}
      </p>}
      <span role="status">{mode === 'focusing' ? t('ui.hud.focusing', 'Đang tập trung hiện vật')
        : mode === 'inspect' ? t('ui.hud.inspecting', 'Đang xem hiện vật · Di chuyển để khám phá tiếp')
          : isActive ? t('ui.hud.ready', 'Sẵn sàng khám phá')
            : hasTouch ? t('ui.hud.touch-start', 'Chạm joystick hoặc vuốt để khám phá') : t('ui.hud.keys-start', 'Chọn khung 3D để bắt đầu di chuyển')}</span>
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
      onPointerUp={event => { event.stopPropagation(); if (pointerRef.current === event.pointerId) resetStick(); }}
      onPointerCancel={event => { if (pointerRef.current === event.pointerId) resetStick(); }}
      onLostPointerCapture={event => { if (pointerRef.current === event.pointerId) resetStick(); }}
      onKeyDown={event => {
        const keys: Record<string, string> = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD' };
        const key = keys[event.key]; if (key) { event.preventDefault(); input.keys.add(key); input.wake(); }
      }}
      onKeyUp={() => { input.keys.clear(); input.invalidate(); }} onBlur={() => { input.keys.clear(); resetStick(); }}>
      <span className={classes.cross}>↕<br />↔</span><span ref={thumbRef} className={classes.thumb} />
    </button>}
    <div className={classes.height}>
      {heightButton(1, t('ui.hud.raise', 'Nâng góc nhìn'), 'E')}
      {heightButton(-1, t('ui.hud.lower', 'Hạ góc nhìn'), 'Q')}
    </div>
  </div>;
}
