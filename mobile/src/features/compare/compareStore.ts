import { useSyncExternalStore } from 'react';
import type { ExhibitRef } from '@/features/saved/savedStore';

/** Như web: so sánh tối đa 3 hiện vật, có thể từ các phòng khác nhau. */
export const COMPARE_LIMIT = 3;
export const COMPARE_MINIMUM = 2;

let selection: readonly ExhibitRef[] = [];
const listeners = new Set<() => void>();

function set(next: readonly ExhibitRef[]) {
  selection = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const getSelection = () => selection;

/** Thêm hoặc bỏ một hiện vật. `full` nghĩa là đã đủ 3 nên không thêm. */
export function toggleCompare(ref: ExhibitRef): 'added' | 'removed' | 'full' {
  if (selection.some((item) => item.exhibitId === ref.exhibitId)) {
    removeCompare(ref.exhibitId);
    return 'removed';
  }
  if (selection.length >= COMPARE_LIMIT) return 'full';
  set([...selection, ref]);
  return 'added';
}

export function removeCompare(exhibitId: string): void {
  set(selection.filter((item) => item.exhibitId !== exhibitId));
}

export function clearCompare(): void {
  set([]);
}

/** Lựa chọn so sánh chỉ giữ trong phiên, đóng app là hết. */
export function useCompareSelection(): readonly ExhibitRef[] {
  return useSyncExternalStore(subscribe, getSelection, getSelection);
}
