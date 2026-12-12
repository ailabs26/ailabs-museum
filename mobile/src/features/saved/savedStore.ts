import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';

/** Khóa lưu trên máy, đặt theo quy ước `aura:visitor:*:v1` như ngôn ngữ. */
export const SAVED_STORAGE_KEY = 'aura:visitor:saved:v1';
/** Số hiện vật xem gần đây giữ lại. */
export const RECENT_LIMIT = 12;
/** Giới hạn an toàn cho danh sách yêu thích (tránh dữ liệu phình vô hạn trên máy). */
export const SAVED_LIMIT = 200;

/** Thông tin tối thiểu để hiển thị và mở lại một hiện vật mà không cần gọi API. */
export interface ExhibitRef {
  exhibitId: string;
  roomSlug: string;
  name: string;
  imageUrl?: string;
}

export interface SavedExhibitRef extends ExhibitRef { savedAt: number }
export interface RecentExhibitRef extends ExhibitRef { viewedAt: number }

export interface SavedState {
  saved: SavedExhibitRef[];
  recent: RecentExhibitRef[];
}

export const EMPTY_SAVED_STATE: SavedState = { saved: [], recent: [] };

const refShape = {
  exhibitId: z.string().min(1),
  roomSlug: z.string().min(1),
  name: z.string(),
  imageUrl: z.string().min(1).optional().catch(undefined),
};

// Mỗi mục hỏng bị bỏ riêng lẻ, không làm mất cả danh sách.
const listOf = <T extends z.ZodTypeAny>(item: T) => z.array(z.unknown()).catch([]).transform((items) =>
  items.flatMap((value) => {
    const parsed = item.safeParse(value);
    return parsed.success ? [parsed.data as z.infer<T>] : [];
  }));

const stateSchema = z.object({
  saved: listOf(z.object({ ...refShape, savedAt: z.number() })),
  recent: listOf(z.object({ ...refShape, viewedAt: z.number() })),
});

function pickRef({ exhibitId, roomSlug, name, imageUrl }: ExhibitRef): ExhibitRef {
  return imageUrl ? { exhibitId, roomSlug, name, imageUrl } : { exhibitId, roomSlug, name };
}

export function isSaved(state: SavedState, exhibitId: string): boolean {
  return state.saved.some((item) => item.exhibitId === exhibitId);
}

/** Lưu nếu chưa có (mới nhất lên đầu), bỏ lưu nếu đã có. */
export function toggleSaved(state: SavedState, ref: ExhibitRef, now: number): SavedState {
  if (isSaved(state, ref.exhibitId)) return removeSaved(state, ref.exhibitId);
  return { ...state, saved: [{ ...pickRef(ref), savedAt: now }, ...state.saved].slice(0, SAVED_LIMIT) };
}

export function removeSaved(state: SavedState, exhibitId: string): SavedState {
  return { ...state, saved: state.saved.filter((item) => item.exhibitId !== exhibitId) };
}

/** Ghi một lượt xem: đưa hiện vật lên đầu, không trùng, giữ tối đa `RECENT_LIMIT`. */
export function recordRecent(state: SavedState, ref: ExhibitRef, now: number): SavedState {
  const rest = state.recent.filter((item) => item.exhibitId !== ref.exhibitId);
  return { ...state, recent: [{ ...pickRef(ref), viewedAt: now }, ...rest].slice(0, RECENT_LIMIT) };
}

export function removeRecent(state: SavedState, exhibitId: string): SavedState {
  return { ...state, recent: state.recent.filter((item) => item.exhibitId !== exhibitId) };
}

export function clearRecent(state: SavedState): SavedState {
  return { ...state, recent: [] };
}

/** Đọc dữ liệu đã lưu; chưa có, JSON hỏng hoặc storage lỗi → danh sách rỗng. */
export async function loadSavedState(): Promise<SavedState> {
  try {
    const raw = await AsyncStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return EMPTY_SAVED_STATE;
    const parsed = stateSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return EMPTY_SAVED_STATE;
    return {
      saved: parsed.data.saved.slice(0, SAVED_LIMIT),
      recent: parsed.data.recent.slice(0, RECENT_LIMIT),
    };
  } catch {
    return EMPTY_SAVED_STATE;
  }
}

/** Ghi lại toàn bộ; lỗi ghi không chặn thao tác trong phiên hiện tại. Trả `false` nếu lỗi. */
export async function persistSavedState(state: SavedState): Promise<boolean> {
  try {
    await AsyncStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
