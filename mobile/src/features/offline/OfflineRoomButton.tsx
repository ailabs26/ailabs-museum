import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View, type ViewStyle } from 'react-native';
import { isFeatureEnabled } from '@/config/env';
import { fileCache } from '@/core/cache/file-cache';
import { useT, type Translator } from '@/core/i18n/I18nProvider';
import { useIsOnline } from '@/core/network/online-status';
import { roomKeys } from '@/features/catalogue/room-queries';
import type { PublicRoomPayload } from '@/features/scene3d/museumTypes';
import { publicRoomApi } from '@/features/scene3d/publicRoomApi';
import { formatBytes } from '@/shared/format-bytes';
import { useTheme } from '@/theme/ThemeProvider';
import {
  OFFLINE_STATUS_KEY,
  OfflinePrefetchError,
  isRoomAvailableOffline,
  prefetchRoom,
  roomModels,
  type PrefetchFailureReason,
} from './room-prefetch';

interface Props {
  slug: string;
  name: string;
  containerStyle?: ViewStyle;
}

/** Lỗi lưu dạng dữ liệu, dịch lúc render → đổi ngôn ngữ thì thông báo đổi theo. */
type DownloadError =
  | { kind: 'partial'; failed: number; total: number; reason: PrefetchFailureReason | null }
  | { kind: 'too-large'; requiredBytes: number; maxBytes: number }
  | { kind: 'room-unavailable' };

/**
 * Nút Hủy hiện đúng chỗ nút Tải vừa bấm: chạm thứ hai của một cú double-tap rơi vào nút Hủy.
 * Bỏ qua lệnh hủy ngay sau khi bắt đầu để double-tap không tự hủy lần tải.
 */
export const CANCEL_GUARD_MS = 400;

/** Nút "Tải để xem offline" của một phòng (MOB-E12-02). Ẩn khi tắt flag hoặc không có file system (web). */
export function OfflineRoomButton(props: Props) {
  if (!isFeatureEnabled('offlinePrefetch') || !fileCache.enabled) return null;
  return <OfflineRoomControl {...props} />;
}

export function OfflineRoomControl({ slug, name, containerStyle }: Props) {
  const theme = useTheme();
  const t = useT();
  const client = useQueryClient();
  const online = useIsOnline();
  const running = useRef<AbortController | null>(null);
  const startedAt = useRef(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<DownloadError | null>(null);

  // Chỉ theo dõi nội dung đã có trong cache, không tự tải.
  const { data: room } = useQuery<PublicRoomPayload>({
    queryKey: roomKeys.detail(slug),
    queryFn: ({ signal }) => publicRoomApi.detail(slug, signal),
    enabled: false,
  });
  // Kiểm file thật trên máy thay vì lưu cờ "đã tải": LRU hoặc hệ điều hành có thể đã dọn.
  const { data: available = false } = useQuery({
    queryKey: [...OFFLINE_STATUS_KEY, slug, room ? roomModels(room).map((m) => m.checksumSha256) : null],
    queryFn: () => (room ? isRoomAvailableOffline(room) : false),
    enabled: Boolean(room),
    networkMode: 'always',
    staleTime: 0,
    gcTime: 0,
    meta: { persist: false },
  });

  useEffect(
    () => () => {
      running.current?.abort();
      running.current = null;
    },
    [],
  );

  const start = async () => {
    // Bấm đúp: lần bấm thứ hai đến trước khi nút kịp đổi sang trạng thái "đang tải".
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    startedAt.current = Date.now();
    // Lần tải đã bị hủy/thay thế/unmount không được ghi đè state của lần tải hiện tại.
    const owns = () => running.current === controller && !controller.signal.aborted;
    setError(null);
    setProgress({ done: 0, total: 0 });
    try {
      const result = await prefetchRoom(client, slug, controller.signal, (done, total) => {
        if (owns()) setProgress({ done, total });
      });
      if (owns() && result.failed) {
        setError({ kind: 'partial', failed: result.failed, total: result.total, reason: result.reason });
      }
    } catch (cause) {
      if (owns()) {
        setError(
          cause instanceof OfflinePrefetchError
            ? { kind: 'too-large', requiredBytes: cause.requiredBytes, maxBytes: cause.maxBytes }
            : { kind: 'room-unavailable' },
        );
      }
    } finally {
      // Tải phòng này có thể đẩy model của phòng khác ra khỏi cache.
      void client.invalidateQueries({ queryKey: OFFLINE_STATUS_KEY });
      if (running.current === controller) {
        running.current = null;
        setProgress(null);
      }
    }
  };
  const cancel = () => {
    if (Date.now() - startedAt.current < CANCEL_GUARD_MS) return;
    running.current?.abort();
    running.current = null;
    setProgress(null);
  };

  const text = { fontSize: theme.fontSize.sm };
  return (
    <View style={containerStyle}>
      {progress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('ui.mobile.offline.cancel-a11y', 'Hủy tải {name}', { name })}
          onPress={cancel}
          style={{ minHeight: 48, justifyContent: 'center' }}
        >
          <Text accessibilityLiveRegion="polite" style={[text, { color: theme.colors.textMuted }]}>
            {progress.total
              ? t('ui.mobile.offline.progress', 'Đang tải {done}/{total} mô hình — Hủy', progress)
              : t('ui.mobile.offline.preparing', 'Đang chuẩn bị tải… — Hủy')}
          </Text>
        </Pressable>
      ) : available ? (
        <Text style={[text, { color: theme.colors.textMuted }]}>
          {t('ui.mobile.offline.downloaded', 'Đã tải phòng và mô hình 3D để xem offline')}
        </Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('ui.mobile.offline.download-a11y', 'Tải {name} để xem offline', { name })}
          accessibilityHint={t('ui.mobile.offline.scope', 'Gồm thông tin phòng và mô hình 3D; ảnh và audio vẫn cần mạng.')}
          accessibilityState={{ disabled: !online }}
          disabled={!online}
          onPress={() => void start()}
          style={{ minHeight: 48, justifyContent: 'center', opacity: online ? 1 : 0.5 }}
        >
          <Text style={[text, { color: theme.colors.primary }]}>
            {t('ui.mobile.offline.download', 'Tải để xem offline')}
          </Text>
        </Pressable>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={[text, { color: theme.colors.danger }]}>
          {errorText(t, error)}
        </Text>
      ) : null}
    </View>
  );
}

function errorText(t: Translator, error: DownloadError): string {
  switch (error.kind) {
    case 'too-large':
      return t('ui.mobile.offline.too-large', 'Phòng cần {required}, vượt bộ nhớ đệm mô hình 3D ({max}).', {
        required: formatBytes(error.requiredBytes),
        max: formatBytes(error.maxBytes),
      });
    case 'room-unavailable':
      return t('ui.mobile.offline.room-unavailable', 'Không tải được thông tin phòng. Kiểm tra kết nối rồi thử lại.');
    case 'partial':
      return t('ui.mobile.offline.partial', 'Thiếu {failed}/{total} mô hình. {reason}', {
        failed: error.failed,
        total: error.total,
        reason: reasonText(t, error.reason),
      });
  }
}

function reasonText(t: Translator, reason: PrefetchFailureReason | null): string {
  switch (reason) {
    case 'network':
      return t('ui.mobile.offline.reason.network', 'Mất kết nối khi tải mô hình 3D.');
    case 'storage':
      return t('ui.mobile.offline.reason.storage', 'Không lưu được mô hình xuống máy. Kiểm tra dung lượng trống rồi thử lại.');
    case 'server':
      return t('ui.mobile.offline.reason.server', 'Máy chủ không trả được mô hình 3D.');
    case 'invalid':
      return t('ui.mobile.offline.reason.invalid', 'Tệp mô hình 3D không hợp lệ.');
    default:
      return t('ui.mobile.offline.reason.unknown', 'Không tải được mô hình 3D.');
  }
}
