import { createHash } from 'node:crypto';

/** Độ dài mục tiêu của một đoạn (ký tự) — đủ ngữ cảnh mà vẫn khớp chính xác khi tìm kiếm. */
export const CHUNK_TARGET = 1200;
const CHUNK_OVERLAP = 150;

/** Gom khoảng trắng thừa, giữ ngắt đoạn. */
export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Cắt văn bản thành các đoạn ~`target` ký tự, ưu tiên cắt ở ranh giới đoạn văn rồi câu, chồng lấn
 * `overlap` ký tự để câu ở mép đoạn không mất ngữ cảnh.
 */
export function chunkText(text: string, target = CHUNK_TARGET, overlap = CHUNK_OVERLAP): string[] {
  const clean = normalizeText(text);
  if (clean.length === 0) return [];
  if (clean.length <= target) return [clean];

  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + target, clean.length);
    if (end < clean.length) {
      const window = clean.slice(start, end);
      const minCut = Math.floor(target * 0.5);
      const paragraph = window.lastIndexOf('\n');
      const sentence = Math.max(window.lastIndexOf('. '), window.lastIndexOf('? '), window.lastIndexOf('! '), window.lastIndexOf('。'));
      const space = window.lastIndexOf(' ');
      const cut = [paragraph, sentence + 1, space].find((index) => index >= minCut);
      if (cut !== undefined) end = start + cut;
    }
    const piece = clean.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
    // Không bắt đầu đoạn mới giữa một từ.
    const nextSpace = clean.indexOf(' ', start);
    if (nextSpace !== -1 && nextSpace < end) start = nextSpace + 1;
  }
  return chunks;
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/** Cosine giữa hai vector cùng số chiều; vector rỗng/0 → 0. */
export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface Scored<T> {
  item: T;
  /** Cosine thật (dùng so ngưỡng và hiển thị). */
  score: number;
  /** Điểm xếp hạng = cosine + boost. */
  rank: number;
}

/** `k` phần tử xếp hạng cao nhất. `boost` cộng điểm xếp hạng cho phần tử ưu tiên (trang khách đang xem). */
export function topK<T>(
  items: readonly T[],
  vectorOf: (item: T) => ArrayLike<number>,
  query: ArrayLike<number>,
  k: number,
  boost: (item: T) => number = () => 0,
): Scored<T>[] {
  return items
    .map((item) => {
      const score = cosine(vectorOf(item), query);
      return { item, score, rank: score + boost(item) };
    })
    .sort((left, right) => right.rank - left.rank)
    .slice(0, k);
}
