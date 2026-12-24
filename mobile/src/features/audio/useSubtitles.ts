import { useEffect, useState } from 'react';
import { appConfig } from '@/config/env';
import { parseWebVtt, type SubtitleCue } from './webvtt';

const MAX_LENGTH = 500_000;
const cache = new Map<string, SubtitleCue[]>();
const NONE: SubtitleCue[] = [];

/** Phụ đề của bản thu; lỗi tải chỉ làm ẩn phụ đề, không ảnh hưởng tới việc nghe. */
export function useSubtitles(url: string | null | undefined): SubtitleCue[] {
  const [loaded, setLoaded] = useState<{ url: string; cues: SubtitleCue[] }>();
  useEffect(() => {
    if (!url || cache.has(url)) return undefined;
    const controller = new AbortController();
    void (async () => {
      try {
        const target = url.startsWith('/') ? `${appConfig.apiUrl.replace(/\/+$/, '')}${url}` : url;
        const response = await fetch(target, { signal: controller.signal });
        if (!response.ok) return;
        const text = await response.text();
        if (text.length > MAX_LENGTH) return;
        const cues = parseWebVtt(text);
        cache.set(url, cues);
        if (!controller.signal.aborted) setLoaded({ url, cues });
      } catch {
        // Mất mạng: lần mở sau tải lại.
      }
    })();
    return () => controller.abort();
  }, [url]);
  if (!url) return NONE;
  return cache.get(url) ?? (loaded?.url === url ? loaded.cues : NONE);
}
