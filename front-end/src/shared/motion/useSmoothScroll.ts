import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { useEffect } from 'react';

/** Vùng tự xử lý con lăn (cảnh 3D phóng to/thu nhỏ, hộp thoại, bảng nổi): để trình duyệt cuộn bình thường. */
const NATIVE_SCROLL = '[data-immersive-tour], dialog, [role="dialog"], [data-lenis-prevent], canvas';

let active: Lenis | null = null;

/**
 * Nhảy ngay tới vị trí (sang trang mới, về đầu trang): dừng cả đà cuộn còn lại, nếu không trang mới sẽ bị
 * kéo trôi tiếp theo đà của trang cũ.
 */
export function jumpTo(top: number) {
  // Native scroll có thể đã thay đổi trước khi Lenis nhận sự kiện và cập nhật đích cuộn.
  window.scrollTo({ top, behavior: 'instant' });
  active?.reset();
}

/** Cuộn mượt về đầu trang; khi người dùng chọn giảm chuyển động (không có Lenis) thì nhảy thẳng. */
export function glideToTop() {
  if (active) active.scrollTo(0, { duration: 1.2, force: true });
  else jumpTo(0);
}

/**
 * Cuộn trang có quán tính (con lăn chuột, bàn di chuột): trang trôi tiếp rồi chậm dần thay vì giật theo từng nấc.
 * Cảm ứng giữ cuộn gốc của thiết bị (vốn đã có quán tính). Tắt khi người dùng chọn giảm chuyển động.
 */
export function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({
      lerp: 0.085,
      wheelMultiplier: 0.9,
      anchors: true,
      // Khung cuộn lồng bên trong (danh sách dài, bảng phòng) vẫn cuộn riêng của nó.
      allowNestedScroll: true,
      prevent: (node) => node.closest(NATIVE_SCROLL) !== null,
    });
    active = lenis;
    let frame = requestAnimationFrame(function raf(time) {
      lenis.raf(time);
      frame = requestAnimationFrame(raf);
    });
    return () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
      if (active === lenis) active = null;
    };
  }, []);
}
