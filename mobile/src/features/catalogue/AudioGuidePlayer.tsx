import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDuration } from '@/shared/format-duration';
import { useAudioGuide } from './useAudioGuide';
import { useI18n } from '@/core/i18n/I18nProvider';
import { LOCALES, type AppLocale } from '@/core/i18n/locales';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { resolveAudioTrackLocale, type AudioTrackLocale } from './audioLocale';

const SKIP_MS = 10_000;

/**
 * Trình phát audio guide (MOB-E5-02): play/pause, tua ±10s, hiển thị tiến độ,
 * và đổi ngôn ngữ track khi hiện vật có nhiều bản audio. Đổi locale nạp lại track tương ứng.
 */
export function AudioGuidePlayer({
  exhibitId,
  audio,
}: {
  exhibitId: string;
  audio: NonNullable<PublicRoomExhibitPayload['audio']>;
}) {
  const theme = useTheme();
  const { locale: appLocale, t } = useI18n();
  const available = LOCALES.flatMap(({ code, label }) =>
    (code === 'vi' || code === 'en') && audio[code] ? [{ code, label }] : [],
  );
  const [override, setOverride] = useState<{
    exhibitId: string;
    appLocale: AppLocale;
    trackLocale: AudioTrackLocale;
  } | null>(null);
  const hasOverride = override &&
    override.exhibitId === exhibitId && override.appLocale === appLocale && audio[override.trackLocale];

  // Discard an invalid override so it cannot return with an old scope or track.
  if (override && !hasOverride) setOverride(null);
  const locale = hasOverride ? override.trackLocale : resolveAudioTrackLocale(audio, appLocale);
  const track = locale ? audio[locale] : null;
  const { isLoaded, isPlaying, positionMillis, durationMillis, error, togglePlay, seekBy } =
    useAudioGuide(track?.audio.url);

  if (!locale) return null;

  const progress = durationMillis > 0 ? Math.min(positionMillis / durationMillis, 1) : 0;

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <AppText variant="heading">{t('ui.audio.default-label', 'Thuyết minh audio')}</AppText>

      {available.length > 1 ? (
        <View
          accessibilityRole="radiogroup"
          style={{ flexDirection: 'row', gap: theme.spacing.sm }}
        >
          {available.map(({ code, label }) => {
            const selected = code === locale;
            return (
              <Pressable
                key={code}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={label}
                accessibilityLanguage={code}
                onPress={() => setOverride({ exhibitId, appLocale, trackLocale: code })}
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  paddingHorizontal: theme.spacing.md,
                  borderRadius: theme.radius.pill,
                  borderWidth: 1,
                  borderColor: selected ? theme.colors.primary : theme.colors.border,
                  backgroundColor: selected ? theme.colors.primary : theme.colors.surface,
                }}
              >
                <AppText variant="label" color={selected ? 'primaryText' : 'text'}>
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {locale !== appLocale ? (
        <AppText variant="caption" color="textMuted">
          {t('ui.mobile.audio.language-fallback', 'Ngôn ngữ bản thu: {language}', {
            language: available.find(({ code }) => code === locale)?.label ?? locale,
          })}
        </AppText>
      ) : null}

      {error ? (
        <AppText variant="label" color="danger" accessibilityRole="alert">
          {t('ui.audio.status.error', 'Không phát được audio. Vui lòng thử lại.')}
        </AppText>
      ) : null}

      {/* Thanh tiến độ hiển thị (không kéo) — tua bằng nút ±10s cho đơn giản, không cần slider. */}
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ now: Math.round(progress * 100), min: 0, max: 100 }}
        style={{ height: 4, borderRadius: 2, backgroundColor: theme.colors.border }}
      >
        <View
          style={{
            width: `${progress * 100}%`,
            height: 4,
            borderRadius: 2,
            backgroundColor: theme.colors.primary,
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <AppText variant="caption" color="textMuted">
          {formatDuration(positionMillis)}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {formatDuration(durationMillis)}
        </AppText>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        <Button
          label={t('ui.mobile.audio.seek-back', 'Lùi 10 giây')}
          variant="secondary"
          onPress={() => void seekBy(-SKIP_MS)}
          disabled={!isLoaded}
        />
        <Button
          label={isPlaying ? t('ui.audio.pause', 'Tạm dừng') : t('ui.audio.play', 'Phát')}
          accessibilityLabel={
            isPlaying
              ? t('ui.mobile.audio.pause-a11y', 'Tạm dừng audio')
              : t('ui.mobile.audio.play-a11y', 'Phát audio')
          }
          onPress={() => void togglePlay()}
          disabled={!isLoaded}
        />
        <Button
          label={t('ui.mobile.audio.seek-forward', 'Tiến 10 giây')}
          variant="secondary"
          onPress={() => void seekBy(SKIP_MS)}
          disabled={!isLoaded}
        />
      </View>
    </View>
  );
}
