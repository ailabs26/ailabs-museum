export interface SubtitleCue { startMillis: number; endMillis: number; text: string }

const TIME = String.raw`(?:(\d{1,3}):)?(\d{2}):(\d{2})[.,](\d{3})`;
const RANGE = new RegExp(`^\\s*${TIME}\\s+-->\\s+${TIME}`);
const toMillis = (parts: (string | undefined)[]) =>
  Number(parts[0] ?? 0) * 3_600_000 + Number(parts[1]) * 60_000 + Number(parts[2]) * 1000 + Number(parts[3]);
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"' };

/** Đọc phụ đề WebVTT: bỏ NOTE/STYLE, mã câu, thẻ định dạng và câu hỏng; kết quả sắp theo thời gian. */
export function parseWebVtt(source: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  for (const block of source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => RANGE.test(line));
    // Dòng thời gian chỉ được đứng đầu hoặc ngay sau mã câu.
    if (at < 0 || at > 1) continue;
    const match = RANGE.exec(lines[at]!)!;
    const startMillis = toMillis(match.slice(1, 5));
    const endMillis = toMillis(match.slice(5, 9));
    const text = lines.slice(at + 1).join(' ')
      .replace(/<[^>]*>/g, '')
      .replace(/&(amp|lt|gt|nbsp|quot);/g, (_all, name: string) => ENTITIES[name]!)
      .replace(/\s+/g, ' ').trim();
    if (text && endMillis > startMillis) cues.push({ startMillis, endMillis, text });
  }
  return cues.sort((a, b) => a.startMillis - b.startMillis);
}

/** Vị trí câu đang đọc; -1 khi đang ở khoảng lặng. */
export function activeCueIndex(cues: readonly SubtitleCue[], positionMillis: number): number {
  for (let index = cues.length - 1; index >= 0; index -= 1) {
    const cue = cues[index]!;
    if (cue.startMillis <= positionMillis) return positionMillis < cue.endMillis ? index : -1;
  }
  return -1;
}
