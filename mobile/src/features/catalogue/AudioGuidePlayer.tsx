import { useEffect, useState } from 'react';
import { useListeningLocale, useOptionalGlobalAudio } from '@/features/audio/GlobalAudioProvider';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { formatBytes } from '@/shared/format-bytes';
import { formatDuration } from '@/shared/format-duration';
import { SubtitlePanel } from '@/features/audio/SubtitlePanel';
import { PLAYBACK_RATES, useAudioGuide } from './useAudioGuide';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useIsOnline } from '@/core/network/online-status';
import { LOCALES, type AppLocale } from '@/core/i18n/locales';
import { formatNumber, toBcp47 } from '@/core/i18n/format';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { resolveAudioTrackLocale, type AudioTrackLocale } from './audioLocale';
import type { AudioDownloadError } from './audioOfflineCache';
import { useCatalogueTheme } from './catalogueTheme';
import { useAudioSource } from './useAudioSource';
import { useOfflineAudio } from './useOfflineAudio';
import type { Translator } from '@/core/i18n/I18nProvider';

const SKIP_MS = 10_000;

/**
 * Trình phát audio guide (MOB-E5-02): play/pause, tua ±10s, hiển thị tiến độ,
 * và đổi ngôn ngữ track khi hiện vật có nhiều bản audio. Đổi locale nạp lại track tương ứng.
 */
export function AudioGuidePlayer({
  exhibitId,
  audio,
  active = true,
  sessionKey = exhibitId,
  title,
  imageUrl,
  roomSlug,
}: {
  exhibitId: string;
  audio: NonNullable<PublicRoomExhibitPayload['audio']>;
  active?: boolean;
  sessionKey?: string;
  /** Nhãn cho thanh mini toàn app (Phase 5). */
  title?: string;
  imageUrl?: string;
  roomSlug?: string;
}) {
  const theme = useCatalogueTheme();
  const [retryKey, setRetryKey] = useState(0);
  const [barWidth, setBarWidth] = useState(0);
  const online = useIsOnline();
  const { locale: appLocale, t } = useI18n();
  const tracks = {
    vi: audio.vi?.audio.url.trim() ? audio.vi : null,
    en: audio.en?.audio.url.trim() ? audio.en : null,
  };
  const available = LOCALES.flatMap(({ code, label }) =>
    (code === 'vi' || code === 'en') && tracks[code] ? [{ code, label }] : [],
  );
  const [override, setOverride] = useState<{
    exhibitId: string;
    appLocale: AppLocale;
    trackLocale: AudioTrackLocale;
  } | null>(null);
  const hasOverride = override &&
    override.exhibitId === exhibitId && override.appLocale === appLocale && tracks[override.trackLocale];

  // Discard an invalid override so it cannot return with an old scope or track.
  if (override && !hasOverride) setOverride(null);
  // Mở lại trang khi đang nghe dở: giữ đúng bản đang nghe, vì đổi bản thu sẽ ngắt bài.
  const listening = useListeningLocale(exhibitId);
  const locale = hasOverride ? override.trackLocale : resolveAudioTrackLocale(tracks, appLocale, listening);
  const track = locale ? tracks[locale] : null;
  const offline = useOfflineAudio(track);
  // Mất mạng mà chưa tải về máy: báo rõ và không gọi stream.
  const needsNetwork = !online && !offline.cachedUri;
  const canOpen = active && !needsNetwork;
  // Mã media nằm trong khóa: đổi bản thu thì nạp lại, cùng bản thu mà chỉ đổi URL thì không.
  const playerKey = `${sessionKey}:${locale ?? ''}:${track?.audio.id ?? ''}`;
  // Trong GlobalAudioProvider: một phiên phát chung toàn app, nghe tiếp khi rời trang. Ngoài provider
  // (test đơn lẻ): trình phát tự giữ phiên, chọn nguồn theo cùng quy tắc.
  const global = useOptionalGlobalAudio();
  const source = useAudioSource(global ? null : `${playerKey}:${retryKey}`, track, offline);
  const local = useAudioGuide(source, { active: canOpen, sessionKey: playerKey, retryKey });
  const claim = global?.claim;
  const release = global?.release;
  const trackLabel = title ?? exhibitId;
  useEffect(() => {
    if (!claim || !canOpen || !track || !locale) return;
    claim({
      key: playerKey, audio: track,
      track: { exhibitId, roomSlug, exhibitTitle: trackLabel, imageUrl, locale, subtitleUrl: track.subtitle?.url },
    });
  }, [claim, canOpen, track, locale, playerKey, exhibitId, roomSlug, trackLabel, imageUrl]);
  useEffect(() => {
    if (!release || !canOpen) return undefined;
    return () => release(playerKey);
  }, [release, canOpen, playerKey]);

  const mine = !global || global.activeKey === playerKey;
  const takeOver = () => {
    if (!claim || !track || !locale) return Promise.resolve();
    claim({
      key: playerKey, audio: track, autoplay: true,
      track: { exhibitId, roomSlug, exhibitTitle: trackLabel, imageUrl, locale, subtitleUrl: track.subtitle?.url },
    });
    return Promise.resolve();
  };
  const retry = global ? global.retry : () => setRetryKey((value) => value + 1);
  const engine = !global ? local
    : mine ? { ...global.state, rate: global.rate, togglePlay: global.togglePlay, seekBy: global.seekBy, setRate: global.setRate }
      : {
        isLoaded: false, playRequested: false, positionMillis: 0, durationMillis: 0, error: false,
        rate: global.rate, togglePlay: takeOver, seekBy: () => Promise.resolve(), setRate: global.setRate,
      };
  const { isLoaded, playRequested, positionMillis, durationMillis, error, rate, togglePlay, seekBy, setRate } = engine;
  // Bản thu khác đang giữ phiên chung: vẫn cho bấm Phát để chuyển sang thuyết minh của hiện vật này.
  const canTakeOver = !mine && canOpen;

  if (!locale) return null;

  const progress = durationMillis > 0 ? Math.max(0, Math.min(positionMillis / durationMillis, 1)) : 0;
  const ready = isLoaded && !error;
  const canControl = ready && !needsNetwork;
  // Mất mạng giữa chừng: phần đã đệm vẫn phát nốt nên phải tạm dừng được, nhưng không phát lại từ stream.
  const canPlay = canControl || canTakeOver || (ready && playRequested);

  return (
    <View style={[styles.panel, theme.cardShadow, { backgroundColor: theme.paper, borderColor: theme.hairline }]}>
      <View style={styles.titleRow}>
        <View style={[styles.titleIcon, { backgroundColor: theme.bronzeSoft }]}>
          <VisitorIcon name="headset-outline" color={theme.bronzeText} size={18} />
        </View>
        <Text accessibilityRole="header" style={[styles.heading, theme.type.heading, { color: theme.ink }]}>
          {t('ui.audio.default-label', 'Thuyết minh audio')}
        </Text>
      </View>

      {available.length > 1 ? (
        <View
          accessibilityRole="radiogroup"
          style={[styles.segment, { borderColor: theme.border, backgroundColor: theme.background }]}
        >
          {available.map(({ code, label }) => {
            const selected = code === locale;
            return (
              <Pressable
                key={code}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={label}
                accessibilityLanguage={toBcp47(code)}
                onPress={() => setOverride({ exhibitId, appLocale, trackLocale: code })}
                style={[styles.segmentOption, selected && { backgroundColor: theme.action }]}
              >
                <Text style={[styles.trackText, theme.type.bold, { color: selected ? theme.onAction : theme.ink }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {locale !== appLocale ? (
        <Text style={[styles.caption, { color: theme.muted }]}>
          {t('ui.mobile.audio.language-fallback', 'Ngôn ngữ bản thu: {language}', {
            language: available.find(({ code }) => code === locale)?.label ?? locale,
          })}
        </Text>
      ) : null}

      {needsNetwork ? (
        <Text style={[styles.caption, { color: theme.muted }]} accessibilityLiveRegion="polite">
          {offline.canDownload
            ? t('ui.mobile.audio.not-downloaded', 'Bản thu này chưa được tải về máy. Kết nối mạng để nghe hoặc tải về.')
            : t('ui.mobile.audio.offline', 'Cần kết nối mạng để nghe thuyết minh.')}
        </Text>
      ) : error ? (
        <View style={styles.feedback}>
          <Text style={[styles.caption, { color: theme.error }]} accessibilityRole="alert">
            {t('ui.audio.status.error', 'Không phát được audio. Vui lòng thử lại.')}
          </Text>
          <Button label={t('ui.common.retry', 'Thử lại')} onPress={retry} variant="secondary" />
        </View>
      ) : active && mine && !isLoaded ? (
        <Text style={[styles.caption, { color: theme.muted }]} accessibilityLiveRegion="polite">
          {t('ui.audio.status.loading', 'Đang mở audio…')}
        </Text>
      ) : null}

      {/* Chạm vào thanh để tua; trình đọc màn hình dùng nút ±10 giây. */}
      <Pressable
        testID="audio-progress"
        accessible
        disabled={!canControl || durationMillis <= 0}
        hitSlop={{ top: 20, bottom: 12 }}
        onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
        onPress={(event) => {
          if (barWidth <= 0) return;
          const ratio = Math.max(0, Math.min(event.nativeEvent.locationX / barWidth, 1));
          void seekBy(ratio * durationMillis - positionMillis);
        }}
        accessibilityRole="progressbar"
        accessibilityLabel={t('ui.mobile.detail.audio-progress', 'Tiến độ thuyết minh')}
        accessibilityValue={durationMillis > 0 ? { now: Math.round(progress * 100), min: 0, max: 100 } : undefined}
        style={[styles.track, { backgroundColor: theme.sand }]}
      >
        <View style={[styles.trackFill, { width: `${progress * 100}%`, backgroundColor: theme.bronze }]} />
      </Pressable>
      <View style={styles.times}>
        <Text style={[styles.caption, theme.type.medium, { color: theme.muted }]}>
          {formatDuration(positionMillis)}
        </Text>
        <Text style={[styles.caption, theme.type.medium, { color: theme.muted }]}>
          {durationMillis > 0 ? formatDuration(durationMillis) : '—'}
        </Text>
      </View>

      <View style={styles.transport}>
        <RoundControl
          icon="play-back-outline"
          label={t('ui.mobile.audio.seek-back', 'Lùi 10 giây')}
          onPress={() => void seekBy(-SKIP_MS)}
          disabled={!canControl}
        />
        <Pressable
          testID="audio-play-toggle"
          accessibilityRole="button"
          accessibilityLabel={
            playRequested
              ? t('ui.mobile.audio.pause-a11y', 'Tạm dừng audio')
              : t('ui.mobile.audio.play-a11y', 'Phát audio')
          }
          accessibilityState={{ disabled: !canPlay }}
          disabled={!canPlay}
          onPress={() => void togglePlay()}
          style={[styles.play, { backgroundColor: theme.action, opacity: canPlay ? 1 : 0.5 }]}
        >
          <VisitorIcon name={playRequested ? 'pause' : 'play'} color={theme.onAction} size={28} />
          <Text style={[styles.playLabel, theme.type.bold, { color: theme.onAction }]}>
            {playRequested ? t('ui.audio.pause', 'Tạm dừng') : t('ui.audio.play', 'Phát')}
          </Text>
        </Pressable>
        <RoundControl
          icon="play-forward-outline"
          label={t('ui.mobile.audio.seek-forward', 'Tiến 10 giây')}
          onPress={() => void seekBy(SKIP_MS)}
          disabled={!canControl}
        />
      </View>

      {track?.subtitle?.url ? (
        <SubtitlePanel url={track.subtitle.url} language={toBcp47(locale)} positionMillis={positionMillis}
          onSeek={canControl ? (millis) => void seekBy(millis - positionMillis) : undefined} />
      ) : null}

      <View style={styles.speedRow}>
        <Text style={[styles.caption, theme.type.label, { color: theme.muted }]}>
          {t('ui.mobile.audio.speed', 'Tốc độ phát')}
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('ui.mobile.audio.speed', 'Tốc độ phát')} style={styles.speeds}>
          {PLAYBACK_RATES.map((value) => {
            const selected = value === rate;
            const text = `${formatNumber(value, appLocale)}×`;
            return (
              <Pressable
                key={value}
                testID={`audio-rate-${value}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={t('ui.mobile.audio.speed-option', 'Tốc độ {rate}', { rate: text })}
                onPress={() => void setRate(value)}
                style={styles.speedTarget}
              >
                <View style={[styles.speedChip, selected
                  ? { backgroundColor: theme.bronzeSoft, borderColor: theme.bronze }
                  : { borderColor: theme.border }]}
                >
                  <Text style={[styles.speedText, theme.type.bold, { color: selected ? theme.bronzeText : theme.ink }]}>
                    {text}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {offline.canDownload ? (
        <View style={styles.feedback}>
          {offline.cachedUri ? (
            <Text style={[styles.caption, { color: theme.muted }]}>
              {t('ui.mobile.audio.downloaded', 'Đã tải bản thu về máy, nghe được khi offline.')}
            </Text>
          ) : offline.progress !== null ? (
            <Button
              label={t('ui.mobile.audio.downloading', 'Đang tải bản thu {percent}% — Hủy', {
                percent: Math.round(offline.progress * 100),
              })}
              accessibilityLabel={t('ui.mobile.audio.download-cancel-a11y', 'Hủy tải bản thu')}
              variant="secondary"
              onPress={offline.cancel}
            />
          ) : online ? (
            <Button
              label={t('ui.mobile.audio.download', 'Tải bản thu ({size}) để nghe offline', {
                size: formatBytes(offline.sizeBytes),
              })}
              variant="secondary"
              onPress={offline.start}
            />
          ) : null}
          {offline.error ? (
            <Text style={[styles.caption, { color: theme.error }]} accessibilityRole="alert">
              {downloadErrorText(t, offline.error)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function RoundControl({ icon, label, onPress, disabled }: {
  icon: VisitorIconName;
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  const theme = useCatalogueTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.round, { borderColor: theme.border, opacity: disabled ? 0.5 : 1 }]}
    >
      <VisitorIcon name={icon} color={theme.ink} size={22} />
    </Pressable>
  );
}

function downloadErrorText(t: Translator, code: AudioDownloadError): string {
  switch (code) {
    case 'network':
      return t('ui.mobile.audio.download-error.network', 'Mất kết nối khi tải bản thu. Thử lại khi có mạng.');
    case 'too-large':
      return t('ui.mobile.audio.download-error.too-large', 'Bản thu lớn hơn bộ nhớ đệm audio của ứng dụng.');
    case 'server':
      return t('ui.mobile.audio.download-error.server', 'Máy chủ không trả được bản thu. Vui lòng thử lại sau.');
    case 'invalid':
      return t('ui.mobile.audio.download-error.invalid', 'Tệp bản thu tải về không đúng. Vui lòng tải lại.');
    default:
      return t('ui.mobile.audio.download-error.storage', 'Không lưu được bản thu xuống máy. Kiểm tra dung lượng trống rồi thử lại.');
  }
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 4, padding: 16, gap: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  heading: { flexShrink: 1, fontSize: 22, lineHeight: 28 },
  segment: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, padding: 3, gap: 2 },
  segmentOption: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 999 },
  trackText: { fontSize: 15, lineHeight: 20 },
  caption: { fontSize: 14, lineHeight: 20 },
  feedback: { gap: 8 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  trackFill: { height: 4, borderRadius: 2 },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  round: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  play: { minWidth: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  playLabel: { fontSize: 11, lineHeight: 14 },
  speedRow: { gap: 6 },
  speeds: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  speedTarget: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  speedChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  speedText: { fontSize: 13, lineHeight: 18 },
});
