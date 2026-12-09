/** Phần tử tối thiểu để sắp thứ tự tour: displayOrder rồi id (khớp web `tourOrder.ts`). */
export interface TourOrderItem {
  id: string;
  displayOrder?: number;
}

function compareTourIds(leftId: string, rightId: string): number {
  return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
}

function hasFiniteDisplayOrder(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Thứ tự tour công khai: `displayOrder` hữu hạn tăng dần đứng trước, mục không hữu hạn
 * (`undefined`, `NaN`, `±Infinity`) xếp sau ổn định; trùng thứ tự thì tie-break theo `id`.
 * Không bao giờ mutate mảng đầu vào.
 */
export function sortForTour<T extends TourOrderItem>(items: readonly T[]): T[] {
  return [...items].sort((left, right) => {
    const leftOrder = left.displayOrder;
    const rightOrder = right.displayOrder;
    const leftFinite = hasFiniteDisplayOrder(leftOrder);
    const rightFinite = hasFiniteDisplayOrder(rightOrder);
    if (leftFinite && rightFinite) {
      return leftOrder - rightOrder || compareTourIds(left.id, right.id);
    }
    if (leftFinite !== rightFinite) {
      return leftFinite ? -1 : 1;
    }
    return compareTourIds(left.id, right.id);
  });
}

/** Chuyển phần tử ở vị trí `from` tới `to` mà không mutate mảng đầu vào; chỉ số ngoài phạm vi giữ nguyên. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length
  ) {
    return [...items];
  }
  const next = [...items];
  const moved = items[from] as T;
  next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** Kiểm tra trình tự ID hiện vật đã thay đổi so với ban đầu chưa. */
export function isOrderChanged(
  original: readonly Pick<TourOrderItem, 'id'>[],
  current: readonly Pick<TourOrderItem, 'id'>[],
): boolean {
  return (
    original.length !== current.length ||
    original.some((item, index) => item.id !== current[index]?.id)
  );
}
