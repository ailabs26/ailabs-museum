import { useCallback, useRef, useState } from 'react';

/**
 * Trạng thái kéo-để-làm-mới do người dùng chủ động: chỉ hiện spinner cho lần kéo (không cho refetch nền),
 * bỏ qua lần kéo trùng khi đang làm mới và luôn tắt spinner kể cả khi tải lỗi.
 */
export function usePullRefresh(refresh: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const running = useRef(false);
  const onRefresh = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setRefreshing(true);
    try {
      await refresh();
    } catch {
      // Lỗi đã hiện qua trạng thái query của màn hình; spinner vẫn phải tắt.
    } finally {
      running.current = false;
      setRefreshing(false);
    }
  }, [refresh]);
  return { refreshing, onRefresh };
}
