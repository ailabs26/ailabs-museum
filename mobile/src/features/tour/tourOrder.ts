/** Phần tử tối thiểu để sắp thứ tự tour: displayOrder rồi id. */
export interface TourOrderItem {
  id: string;
  displayOrder: number;
}

/** Thứ tự tour công khai: displayOrder tăng dần, trùng thứ tự thì so id theo thứ tự từ điển. */
export function sortForTour<T extends TourOrderItem>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.displayOrder - b.displayOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
