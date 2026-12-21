import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type ReactNode } from 'react';
import classes from './ZoomDialog.module.css';

export interface ZoomDialogHandle {
  /** Thu khung về chỗ cũ rồi mới gọi `onClosed`. */
  close: () => void;
  element: HTMLDialogElement | null;
}

const OPEN_MS = 620;
const CLOSE_MS = 400;
const reducesMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Tư thế ban đầu của khung: thu nhỏ và nằm đúng trên ảnh vừa bấm (không có ảnh thì thu nhẹ tại chỗ). */
function originTransform(dialog: HTMLElement, origin: HTMLElement | null) {
  const from = origin?.getBoundingClientRect();
  const to = dialog.getBoundingClientRect();
  if (!from?.width || !to.width) return 'scale(.86)';
  const x = from.left + from.width / 2 - (to.left + to.width / 2);
  const y = from.top + from.height / 2 - (to.top + to.height / 2);
  return `translate(${x}px, ${y}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}

/**
 * Khung nổi phóng to từ phần tử vừa bấm như mở cửa sổ trên macOS, nền phía sau mờ và tối đi.
 * Dùng `<dialog>` gốc: trình duyệt tự khóa nội dung phía sau và giữ focus bên trong.
 */
export const ZoomDialog = forwardRef<ZoomDialogHandle, {
  label: string;
  /** Lớp thêm cho khung, vd. khung ôm vừa ảnh thay vì rộng cố định. */
  className?: string;
  getOrigin: () => HTMLElement | null;
  onClosed: () => void;
  children: ReactNode;
}>(function ZoomDialog({ label, className, getOrigin, onClosed, children }, ref) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isClosing = useRef(false);
  const isMounted = useRef(false);
  const isBackdropPress = useRef(false);
  const latest = useRef({ getOrigin, onClosed });
  latest.current = { getOrigin, onClosed };

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const origin = latest.current.getOrigin();
    if (!dialog.open) dialog.showModal();
    isClosing.current = false;
    isMounted.current = true;
    // Ảnh gốc "rời" khỏi trang trong lúc khung mở, như thể chính nó được phóng to.
    if (origin) origin.style.opacity = '0';
    const animation = reducesMotion() ? undefined : dialog.animate([
      { transform: originTransform(dialog, origin), opacity: 0 },
      { opacity: 1, offset: 0.22 },
      { transform: 'none', opacity: 1 },
    ], { duration: OPEN_MS, easing: 'cubic-bezier(.22, 1, .3, 1)' });
    return () => {
      isMounted.current = false;
      animation?.cancel();
      if (origin) origin.style.opacity = '';
      if (dialog.open) dialog.close();
    };
  }, []);

  const close = () => {
    const dialog = dialogRef.current;
    if (!dialog?.open || isClosing.current) return;
    isClosing.current = true;
    // Đóng dialog trước khi báo ra ngoài, để trang nhận lại được focus.
    const finish = () => { if (dialog.open) dialog.close(); };
    if (reducesMotion()) { finish(); return; }
    const transform = originTransform(dialog, latest.current.getOrigin());
    dialog.dataset.closing = 'true';
    dialog.animate([
      { transform: 'none', opacity: 1 },
      { opacity: 1, offset: 0.6 },
      { transform, opacity: 0 },
    ], { duration: CLOSE_MS, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' }).finished.then(finish, () => undefined);
  };
  useImperativeHandle(ref, () => ({ close, get element() { return dialogRef.current; } }));

  return (
    <dialog ref={dialogRef} className={className ? `${classes.dialog} ${className}` : classes.dialog} aria-label={label} data-zoom-dialog data-vitrine
      onCancel={(event) => { if (event.target === event.currentTarget) { event.preventDefault(); close(); } }}
      onClose={(event) => {
        // Sự kiện `close` đến muộn: bỏ qua nếu khung đã mở lại (StrictMode chạy effect hai lần) hoặc đã bị gỡ (chuyển trang).
        if (event.target === event.currentTarget && !event.currentTarget.open && isMounted.current) latest.current.onClosed();
      }}
      onPointerDown={(event) => { isBackdropPress.current = event.target === event.currentTarget; }}
      onClick={(event) => { if (isBackdropPress.current && event.target === event.currentTarget) close(); }}>
      {children}
    </dialog>
  );
});
