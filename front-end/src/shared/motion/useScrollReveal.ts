import { useLayoutEffect } from 'react';

const SELECTOR = "[data-motion='reveal']";
/** Khoảng trễ giữa các phần tử cùng hiện ra một lượt (lưới thẻ) và mức trễ tối đa. */
const STAGGER_MS = 90;
const MAX_DELAY_MS = 540;

/**
 * Hiện dần các phần tử `data-motion="reveal"` khi cuộn tới (kiểu trang sản phẩm Apple): mỗi phần tử chỉ chạy một lần.
 * Phần tử cùng vào khung nhìn một lượt (một hàng thẻ) nối tiếp nhau theo thứ tự trên trang.
 * Chỉ khi hook đã chạy, `html[data-reveal]` mới bật trạng thái ẩn ban đầu trong `motion.css`, nên khi không có JS
 * hoặc người dùng chọn giảm chuyển động thì nội dung luôn hiện sẵn.
 */
export function useScrollReveal() {
  // Trước lần vẽ đầu: phần tử chưa hiện không bị nháy rõ rồi mới ẩn.
  useLayoutEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const root = document.documentElement;

    const reveal = (element: HTMLElement, delay: number) => {
      element.style.setProperty('--aura-reveal-delay', `${delay}ms`);
      element.dataset.revealed = 'true';
    };
    const observer = new IntersectionObserver((entries) => {
      const entering = entries
        .filter((entry) => entry.isIntersecting)
        .map((entry) => entry.target as HTMLElement)
        // Thứ tự trên trang (trên xuống, trái sang phải), không theo thứ tự trình duyệt báo về.
        .sort((left, right) => left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
      entering.forEach((element, index) => {
        observer.unobserve(element);
        reveal(element, Math.min(index * STAGGER_MS, MAX_DELAY_MS));
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

    const track = (scope: ParentNode) => {
      const found = scope instanceof HTMLElement && scope.matches(SELECTOR) ? [scope] : [];
      found.push(...scope.querySelectorAll<HTMLElement>(SELECTOR));
      for (const element of found) if (!element.dataset.revealed) observer.observe(element);
    };
    // Trang tải dữ liệu xong mới render thẻ: theo dõi cả phần tử thêm vào sau.
    const mutations = new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) if (node instanceof HTMLElement) track(node);
    });
    // Bàn phím đi tới phần tử chưa hiện thì hiện ngay, không bắt chờ cuộn.
    const onFocus = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(SELECTOR) : null;
      if (target && !target.dataset.revealed) { observer.unobserve(target); reveal(target, 0); }
    };

    root.dataset.reveal = 'true';
    track(document);
    mutations.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('focusin', onFocus);
    return () => {
      observer.disconnect();
      mutations.disconnect();
      document.removeEventListener('focusin', onFocus);
      delete root.dataset.reveal;
    };
  }, []);
}
