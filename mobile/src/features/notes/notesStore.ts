import { createPersistedStore } from '@/core/storage/persistedStore';
import { parseExhibitId } from '@/features/navigation/deepLinkParams';
import type { ExhibitRef } from '@/features/saved/savedStore';

export const NOTE_LIMIT = 100;
export const NOTE_MAX_LENGTH = 2000;
export interface ExhibitNote { exhibitId: string; roomSlug: string; name: string; text: string; updatedAt: number }

const isNote = (value: unknown): value is ExhibitNote => {
  const note = (value ?? {}) as Partial<ExhibitNote>;
  return Boolean(parseExhibitId(note.exhibitId)) && typeof note.roomSlug === 'string' && typeof note.name === 'string' &&
    typeof note.text === 'string' && note.text.length > 0 && typeof note.updatedAt === 'number';
};

/** Ghi chú riêng của khách, mới nhất trước, chỉ nằm trên máy này. */
export const notesStore = createPersistedStore<readonly ExhibitNote[]>('aura:visitor:notes:v1', [], (value) =>
  Array.isArray(value) ? value.filter(isNote).slice(0, NOTE_LIMIT) : []);

/** Lưu nội dung; để trống nghĩa là xóa. Đủ 100 ghi chú thì không thêm hiện vật mới (`false`). */
export function saveNote(ref: Pick<ExhibitRef, 'exhibitId' | 'roomSlug' | 'name'>, text: string): boolean {
  const notes = notesStore.get();
  if (text.trim() && notes.length >= NOTE_LIMIT && !notes.some((note) => note.exhibitId === ref.exhibitId)) return false;
  const updatedAt = Date.now();
  void notesStore.update((current) => {
    const rest = current.filter((note) => note.exhibitId !== ref.exhibitId);
    if (!text.trim()) return rest;
    const { exhibitId, roomSlug, name } = ref;
    return [{ exhibitId, roomSlug, name, text: text.slice(0, NOTE_MAX_LENGTH), updatedAt }, ...rest];
  });
  return true;
}

export function deleteNote(exhibitId: string): void {
  void notesStore.update((current) => current.filter((note) => note.exhibitId !== exhibitId));
}
