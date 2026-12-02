import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDuration } from '@/shared/format-duration';
import { useAudioGuide } from './useAudioGuide';
import type { PublicExhibitAudioTrack } from '@/features/scene3d/museumTypes';

type Locale = 'vi' | 'en';
const LOCALE_LABEL: Record<Locale, string> = { vi: 'Tiếng Việt', en: 'English' };
const SKIP_MS = 10_000;

/**
 * Trình phát audio guide (MOB-E5-02): play/pause, tua ±10s, hiển thị tiến độ,
 * và đổi ngôn ngữ track khi hiện vật có nhiều bản audio. Đổi locale nạp lại track tương ứng.
 */
export function AudioGuidePlayer({
  audio,
}: {
  audio: { vi: PublicExhibitAudioTrack | null; en: PublicExhibitAudioTrack | null };
}) {
  const theme = useTheme();
  const available = useMemo(
    () => (['vi', 'en'] as Locale[]).filter((locale) => audio[locale]),
    [audio],
  );
  const [locale, setLocale] = useState<Locale>(available[0] ?? 'vi');
  const track = audio[locale] ?? null;

  const { isLoaded, isPlaying, positionMillis, durationMillis, error, togglePlay, seekBy } =
    useAudioGuide(track?.audio.url);

  if (available.length === 0) return null;

  const progress = durationMillis > 0 ? Math.min(positionMillis / durationMillis, 1) : 0;

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <AppText variant="heading">Audio guide</AppText>

      {available.length > 1 ? (
        <View
          accessibilityRole="radiogroup"
          style={{ flexDirection: 'row', gap: theme.spacing.sm }}
        >
          {available.map((item) => {
            const selected = item === locale;
            return (
              <Pressable
                key={item}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={LOCALE_LABEL[item]}
                onPress={() => setLocale(item)}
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
                  {LOCALE_LABEL[item]}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {error ? (
        <AppText variant="label" color="danger" accessibilityRole="alert">
          Không phát được audio.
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

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Button label="−10s" variant="secondary" onPress={() => void seekBy(-SKIP_MS)} disabled={!isLoaded} />
        <Button
          label={isPlaying ? 'Tạm dừng' : 'Phát'}
          accessibilityLabel={isPlaying ? 'Tạm dừng audio' : 'Phát audio'}
          onPress={() => void togglePlay()}
          disabled={!isLoaded}
        />
        <Button label="+10s" variant="secondary" onPress={() => void seekBy(SKIP_MS)} disabled={!isLoaded} />
      </View>
    </View>
  );
}
