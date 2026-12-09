import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { formatDuration } from '@/shared/format-duration';
import { useAudioGuide } from './useAudioGuide';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useIsOnline } from '@/core/network/online-status';
import { LOCALES, type AppLocale } from '@/core/i18n/locales';
import { toBcp47 } from '@/core/i18n/format';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { resolveAudioTrackLocale, type AudioTrackLocale } from './audioLocale';
import { useCatalogueTheme } from './catalogueTheme';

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
}: {
  exhibitId: string;
  audio: NonNullable<PublicRoomExhibitPayload['audio']>;
  active?: boolean;
  sessionKey?: string;
}) {
  const theme = useCatalogueTheme();
  const [retryKey, setRetryKey] = useState(0);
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
  const locale = hasOverride ? override.trackLocale : resolveAudioTrackLocale(tracks, appLocale);
  const track = locale ? tracks[locale] : null;
  const { isLoaded, playRequested, positionMillis, durationMillis, error, togglePlay, seekBy } =
    useAudioGuide(track?.audio.url.trim() || undefined, {
      active: active && online,
      sessionKey: `${sessionKey}:${locale ?? ''}`,
      retryKey,
    });

  if (!locale) return null;

  const progress = durationMillis > 0 ? Math.max(0, Math.min(positionMillis / durationMillis, 1)) : 0;
  const canControl = isLoaded && !error;

  return (
    <View style={[styles.panel, { backgroundColor: theme.paper, borderColor: theme.border }]}>
      <Text accessibilityRole="header" style={[styles.heading, { color: theme.ink, fontFamily: theme.headingFont }]}>
        {t('ui.audio.default-label', 'Thuyết minh audio')}
      </Text>

      {available.length > 1 ? (
        <View
          accessibilityRole="radiogroup"
          style={styles.controls}
        >
          {available.map(({ code, label }) => {
            const selected = code === locale;
            return (
              <Pressable
                key={code}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={label}
                accessibilityLanguage={toBcp47(code)}
                onPress={() => setOverride({ exhibitId, appLocale, trackLocale: code })}
                style={[styles.track, {
                  borderColor: theme.action,
                  backgroundColor: selected ? theme.action : theme.paper,
                }]}
              >
                <Text style={[styles.trackText, { color: selected ? theme.onAction : theme.action }]}>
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

      {!online ? (
        <Text style={[styles.caption, { color: theme.muted }]} accessibilityLiveRegion="polite">
          {t('ui.mobile.audio.offline', 'Cần kết nối mạng để nghe thuyết minh.')}
        </Text>
      ) : error ? (
        <View style={styles.feedback}>
          <Text style={[styles.caption, { color: theme.error }]} accessibilityRole="alert">
            {t('ui.audio.status.error', 'Không phát được audio. Vui lòng thử lại.')}
          </Text>
          <Button label={t('ui.common.retry', 'Thử lại')} onPress={() => setRetryKey((value) => value + 1)} variant="secondary" />
        </View>
      ) : active && !isLoaded ? (
        <Text style={[styles.caption, { color: theme.muted }]} accessibilityLiveRegion="polite">
          {t('ui.audio.status.loading', 'Đang mở audio…')}
        </Text>
      ) : null}

      {/* Thanh tiến độ hiển thị (không kéo) — tua bằng nút ±10s cho đơn giản, không cần slider. */}
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('ui.mobile.detail.audio-progress', 'Tiến độ thuyết minh')}
        accessibilityValue={durationMillis > 0 ? { now: Math.round(progress * 100), min: 0, max: 100 } : undefined}
        style={{ height: 4, borderRadius: 2, backgroundColor: theme.border }}
      >
        <View
          style={{
            width: `${progress * 100}%`,
            height: 4,
            borderRadius: 2,
            backgroundColor: theme.action,
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={[styles.caption, { color: theme.muted }]}>
          {formatDuration(positionMillis)}
        </Text>
        <Text style={[styles.caption, { color: theme.muted }]}>
          {durationMillis > 0 ? formatDuration(durationMillis) : '—'}
        </Text>
      </View>

      <View style={styles.controls}>
        <Button
          label={t('ui.mobile.audio.seek-back', 'Lùi 10 giây')}
          variant="secondary"
          onPress={() => void seekBy(-SKIP_MS)}
          disabled={!canControl}
        />
        <Button
          label={playRequested ? t('ui.audio.pause', 'Tạm dừng') : t('ui.audio.play', 'Phát')}
          accessibilityLabel={
            playRequested
              ? t('ui.mobile.audio.pause-a11y', 'Tạm dừng audio')
              : t('ui.mobile.audio.play-a11y', 'Phát audio')
          }
          onPress={() => void togglePlay()}
          disabled={!canControl}
        />
        <Button
          label={t('ui.mobile.audio.seek-forward', 'Tiến 10 giây')}
          variant="secondary"
          onPress={() => void seekBy(SKIP_MS)}
          disabled={!canControl}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  heading: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  controls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  track: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 24, borderWidth: 1 },
  trackText: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  caption: { fontSize: 14, lineHeight: 20 },
  feedback: { gap: 8 },
});
