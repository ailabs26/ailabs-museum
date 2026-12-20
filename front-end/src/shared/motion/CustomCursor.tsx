import { useEffect, useRef } from 'react';
import classes from './CustomCursor.module.css';

/**
 * Vùng giữ con trỏ gốc: cảnh 3D tự đổi con trỏ (grab/pointer), ô nhập cần dấu nháy chữ.
 * `dialog[open]`: `showModal()` đưa hộp thoại lên top layer, che mọi z-index kể cả lớp con trỏ này —
 * nếu không trả về con trỏ gốc thì người dùng mất chuột khi mở khung chi tiết hiện vật.
 */
const NATIVE_ZONE = 'canvas, [data-immersive-tour], dialog[open], input, textarea, select, [contenteditable="true"], [data-cursor="native"]';
/** Phần tử bấm được: vòng phóng to, chấm thu lại. */
const INTERACTIVE = 'a[href], button:not(:disabled), [role="button"], [role="tab"], [role="option"], label[for], summary, [data-cursor="hover"]';

/** Độ "đuổi theo" của vòng mỗi khung 60 Hz (0..1): nhỏ hơn thì trễ và mềm hơn. */
const RING_FOLLOW = 0.2;
/** Vòng đã sát chấm thì dừng vòng lặp rAF để không tốn CPU khi chuột đứng yên. */
const SETTLE_DISTANCE = 0.1;

/**
 * Con trỏ tùy biến cho phần công khai: chấm bám đúng vị trí chuột, vòng đuổi theo có quán tính,
 * phóng to khi rê lên phần tử bấm được và co lại khi nhấn.
 *
 * Chỉ bật với chuột thật (`hover: hover` + `pointer: fine`) và khi người dùng không chọn giảm chuyển động;
 * màn cảm ứng, trang admin và người dùng giảm chuyển động giữ con trỏ gốc. Lớp phủ `pointer-events: none`
 * nên không chặn cú bấm; ẩn con trỏ gốc chỉ khi con trỏ tùy biến đang hiện (`html[data-cursor-mode="custom"]`).
 */
export function CustomCursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring || !finePointer.matches || reducedMotion.matches) return;

    const root = document.documentElement;
    const target = { x: -100, y: -100 };
    const ringPos = { x: -100, y: -100 };
    let frame = 0;
    let lastTime = 0;
    let shown = false;

    const setMode = (mode: 'custom' | 'native' | 'hidden') => {
      root.dataset.cursorMode = mode;
      shown = mode === 'custom';
    };

    const tick = (time: number) => {
      // Nội suy theo thời gian thực để màn 120 Hz hay 60 Hz đều mượt như nhau.
      const dt = lastTime ? Math.min(time - lastTime, 64) : 16.67;
      lastTime = time;
      const follow = 1 - Math.pow(1 - RING_FOLLOW, dt / 16.67);
      ringPos.x += (target.x - ringPos.x) * follow;
      ringPos.y += (target.y - ringPos.y) * follow;
      ring.style.transform = `translate3d(${ringPos.x}px, ${ringPos.y}px, 0)`;
      if (Math.abs(target.x - ringPos.x) + Math.abs(target.y - ringPos.y) > SETTLE_DISTANCE) {
        frame = requestAnimationFrame(tick);
      } else {
        frame = 0;
        lastTime = 0;
      }
    };

    /** Cập nhật theo phần tử dưới chuột: vùng gốc thì nhường con trỏ gốc, còn lại dời chấm/vòng. */
    const update = (x: number, y: number, element: Element | null) => {
      // Luôn nhớ vị trí (kể cả ở vùng gốc) để lần xét lại sau cú bấm dùng đúng tọa độ.
      target.x = x;
      target.y = y;
      if (element?.closest(NATIVE_ZONE)) {
        setMode('native');
        return;
      }
      if (!shown) {
        // Lần đầu hiện (hoặc quay lại từ vùng gốc): đặt vòng ngay tại chuột, không bay từ góc màn hình.
        ringPos.x = target.x;
        ringPos.y = target.y;
        setMode('custom');
      }
      dot.style.transform = `translate3d(${target.x}px, ${target.y}px, 0)`;
      ring.dataset.hover = element?.closest(INTERACTIVE) ? 'true' : 'false';
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      update(event.clientX, event.clientY, event.target instanceof Element ? event.target : null);
    };

    const onDown = (event: PointerEvent) => { if (event.pointerType === 'mouse') ring.dataset.pressed = 'true'; };
    const onUp = () => {
      ring.dataset.pressed = 'false';
      // Cú bấm có thể mở/đóng hộp thoại mà chuột không nhúc nhích: xét lại phần tử dưới chuột ở khung sau.
      requestAnimationFrame(() => {
        if (root.dataset.cursorMode !== 'hidden') update(target.x, target.y, document.elementFromPoint(target.x, target.y));
      });
    };
    const onLeave = () => setMode('hidden');
    // Chuột rời hẳn cửa sổ: mouseout không còn phần tử đích kế tiếp.
    const onOut = (event: MouseEvent) => { if (!event.relatedTarget) onLeave(); };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('mouseout', onOut);
    window.addEventListener('blur', onLeave);
    setMode('hidden');

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseout', onOut);
      window.removeEventListener('blur', onLeave);
      delete root.dataset.cursorMode;
    };
  }, []);

  return (
    <>
      <div ref={ringRef} className={classes.ring} aria-hidden="true" />
      <div ref={dotRef} className={classes.dot} aria-hidden="true" />
    </>
  );
}
