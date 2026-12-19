import { useEffect, useLayoutEffect, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { IconX } from '@tabler/icons-react';
import { Button, FocusTrap } from '@mantine/core';
import classes from './ImmersiveTour.module.css';
import { usePublicT } from '@/core/i18n/public-locale';

export function ImmersiveTour({ containerRef, roomName, onClose, onEscape, hasModal, children }: {
  containerRef: RefObject<HTMLDivElement>; roomName: string; onClose: () => void;
  onEscape: () => void; hasModal: boolean; children: ReactNode;
}) {
  const t = usePublicT();
  useEffect(() => {
    // Removing a focused canvas/XR button can temporarily leave focus on body.
    // Keep Escape owned by the active tour even during loading and recovery.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || hasModal) return;
      // Mantine may close/unmount a modal in the capture phase. Its original
      // event path still owns this Escape even after React updates hasModal.
      if (event.composedPath().some(node => node instanceof HTMLElement && node !== containerRef.current
        && node.getAttribute('role') === 'dialog' && node.getAttribute('aria-modal') === 'true')) return;
      event.preventDefault(); event.stopPropagation(); onEscape();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [onEscape, hasModal, containerRef]);
  useLayoutEffect(() => {
    const host = containerRef.current!;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const bodyOverflow = document.body.style.overflow;
    const scroll = { x: window.scrollX, y: window.scrollY };
    const siblings = [...document.body.children].filter((item): item is HTMLElement => item instanceof HTMLElement && item !== host);
    const inert = siblings.map(item => item.inert);
    siblings.forEach(item => { item.inert = true; });
    document.body.style.overflow = 'hidden';
    return () => {
      siblings.forEach((item, index) => { item.inert = inert[index]; });
      document.body.style.overflow = bodyOverflow;
      window.scrollTo({ left: scroll.x, top: scroll.y, behavior: 'instant' });
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [containerRef]);
  return createPortal(
    <FocusTrap active={!hasModal} innerRef={containerRef}>
      <div className={classes.immersive} data-immersive-tour="true" role="dialog" aria-modal="true"
        aria-label={t('ui.immersive.aria', 'Tham quan bảo tàng')} tabIndex={-1}>
        <header className={classes.header} data-motion="panel">
          <div className={classes.identity}><span>AURA<small>MUSEUM</small></span><h2 title={roomName}>{roomName}</h2></div>
          <Button variant="default" rightSection={<IconX size={16} aria-hidden="true" />} onClick={onClose} aria-label={t('ui.immersive.exit', 'Thoát tham quan')}>{t('ui.immersive.exit', 'Thoát tham quan')}</Button>
        </header>
        {children}
      </div>
    </FocusTrap>, document.body,
  );
}
