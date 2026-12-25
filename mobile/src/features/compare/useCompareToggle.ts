import { useOptionalToast } from '@/components/feedback/ToastProvider';
import { useT } from '@/core/i18n/I18nProvider';
import type { ExhibitRef } from '@/features/saved/savedStore';
import { toggleCompare, useCompareSelection } from './compareStore';

/** Bật/tắt một hiện vật trong danh sách so sánh và báo kết quả cho khách. */
export function useCompareToggle() {
  const t = useT();
  const toast = useOptionalToast();
  const selection = useCompareSelection();
  return {
    isComparing: (exhibitId: string) => selection.some((item) => item.exhibitId === exhibitId),
    toggle: (ref: ExhibitRef) => {
      const outcome = toggleCompare(ref);
      if (outcome === 'added') toast?.show(t('ui.compare.added', 'Đã thêm hiện vật vào so sánh.'), 'success');
      else if (outcome === 'removed') toast?.show(t('ui.compare.removed', 'Đã bỏ hiện vật khỏi so sánh.'));
      else toast?.show(t('ui.compare.max', 'Tối đa 3 hiện vật. Hãy bỏ một lựa chọn trước khi thêm.'), 'error');
    },
  };
}
