import { useState } from 'react';
import { useIsOnline } from '@/core/network/online-status';
import type { PublicExhibitAudioTrack } from '@/features/scene3d/museumTypes';
import type { OfflineAudioState } from './useOfflineAudio';

/**
 * Chọn nguồn phát cho một phiên nghe (MD-08): có file trên máy thì phát từ file, không thì stream khi có mạng.
 *
 * Nguồn giữ nguyên trong cả phiên: tải xong giữa chừng không làm bài đang nghe mở lại từ đầu. Chỉ đổi sang
 * file khi đang stream mà mất mạng (stream không phát tiếp được nữa).
 *
 * `identity` định danh phiên nghe; null là không có phiên — bỏ nguồn đã chọn để phiên sau chọn lại.
 */
export function useAudioSource(
  identity: string | null,
  track: PublicExhibitAudioTrack | null | undefined,
  offline: Pick<OfflineAudioState, 'checked' | 'cachedUri'>,
): string | undefined {
  const online = useIsOnline();
  const [chosen, setChosen] = useState<{ identity: string; uri: string } | null>(null);

  if (identity === null) {
    if (chosen) setChosen(null);
    return undefined;
  }

  const stream = online ? track?.audio.url.trim() || undefined : undefined;
  // Chờ kiểm cache xong để không mở nhầm bản stream.
  const best = offline.checked ? (offline.cachedUri ?? stream) : undefined;
  const current = chosen?.identity === identity ? chosen.uri : undefined;
  const mustLeaveStream = !online && offline.cachedUri !== null;
  const source = current && !mustLeaveStream ? current : best;
  if (source && source !== current) setChosen({ identity, uri: source });
  return source;
}
