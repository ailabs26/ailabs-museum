import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { useOptionalGlobalAudio } from './GlobalAudioProvider';
import { useSubtitles } from './useSubtitles';
import { activeCueIndex } from './webvtt';

/**
 * Thanh nghe thuyết minh nổi ngay trên tab bar (Phase 5): hiện khi khách đã bấm phát một bản thu
 * (đang phát hoặc tạm dừng). Chạm thân thanh mở lại trang hiện vật; có nút Phát/Tạm dừng và Đóng.
 */
export function MiniAudioBar() {
  const audio = useOptionalGlobalAudio();
  const theme = useCatalogueTheme();
  const t = useT();
  const router = useRouter();
  const cues = useSubtitles(audio?.started ? audio.activeTrack?.subtitleUrl : null);

  if (!audio?.activeTrack || !audio.started) return null;
  const { activeTrack: track, state, needsNetwork } = audio;
  const progress = state.durationMillis > 0 ? Math.max(0, Math.min(state.positionMillis / state.durationMillis, 1)) : 0;
  const playing = state.playRequested;
  const line = playing ? cues[activeCueIndex(cues, state.positionMillis)]?.text : undefined;
  // Mất mạng mà bản thu chưa tải về: còn tạm dừng được phần đã đệm, nhưng không phát lại từ stream.
  const canControl = state.isLoaded && !state.error && (playing || !needsNetwork);

  return (
    <View testID="mini-audio-bar" style={styles.outer}>
      <View style={[styles.bar, theme.cardShadow, { backgroundColor: theme.charcoal }]}>
        <View style={[styles.track, { backgroundColor: theme.glassOnDarkBorder }]}>
          <View testID="mini-audio-progress"
            style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: theme.bronze }]} />
        </View>
        <Pressable
          testID="mini-audio-open"
          accessibilityRole="button"
          accessibilityLabel={t('ui.mobile.audio.mini-open', 'Mở {name}', { name: track.exhibitTitle })}
          onPress={() => router.push({
            pathname: '/exhibit/[exhibitId]',
            params: track.roomSlug ? { exhibitId: track.exhibitId, slug: track.roomSlug } : { exhibitId: track.exhibitId },
          })}
          style={styles.body}
        >
          {track.imageUrl ? (
            <Image source={{ uri: track.imageUrl }} contentFit="cover" cachePolicy="disk" accessible={false}
              style={[styles.thumb, { backgroundColor: theme.sand }]} />
          ) : (
            <View style={[styles.thumb, styles.thumbIcon, { backgroundColor: theme.bronzeSoft }]}>
              <VisitorIcon name="headset-outline" color={theme.bronzeText} size={20} />
            </View>
          )}
          <View style={styles.copy}>
            <Text numberOfLines={1} style={[styles.eyebrow, theme.type.label, { color: theme.champagne }]}>
              {needsNetwork
                ? t('ui.mobile.audio.offline', 'Cần kết nối mạng để nghe thuyết minh.')
                : state.error
                  ? t('ui.audio.status.error', 'Không phát được audio. Vui lòng thử lại.')
                  : t('ui.audio.default-label', 'Thuyết minh audio')}
            </Text>
            <Text numberOfLines={1} style={[styles.title, theme.type.title, { color: theme.onCharcoal }]}>
              {line ?? track.exhibitTitle}
            </Text>
          </View>
        </Pressable>
        <Pressable
          testID="mini-audio-toggle"
          accessibilityRole="button"
          accessibilityLabel={playing
            ? t('ui.mobile.audio.pause-a11y', 'Tạm dừng audio')
            : t('ui.mobile.audio.play-a11y', 'Phát audio')}
          accessibilityState={{ disabled: !canControl }}
          disabled={!canControl}
          onPress={() => void audio.togglePlay()}
          style={[styles.control, { opacity: canControl ? 1 : 0.5 }]}
        >
          <VisitorIcon name={playing ? 'pause' : 'play'} color={theme.onCharcoal} size={24} />
        </Pressable>
        <Pressable
          testID="mini-audio-close"
          accessibilityRole="button"
          accessibilityLabel={t('ui.mobile.audio.mini-close', 'Đóng trình phát thuyết minh')}
          onPress={audio.stop}
          style={styles.control}
        >
          <VisitorIcon name="close" color={theme.onCharcoal} size={22} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { paddingHorizontal: 12, paddingBottom: 8 },
  bar: { minHeight: 60, borderRadius: 4, flexDirection: 'row', alignItems: 'center', paddingRight: 4, overflow: 'hidden' },
  track: { position: 'absolute', top: 0, left: 0, right: 0, height: 2 },
  fill: { height: 2 },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingLeft: 10 },
  thumb: { width: 40, height: 40, borderRadius: 2 },
  thumbIcon: { alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
  eyebrow: { fontSize: 11, lineHeight: 14, letterSpacing: 0.8, textTransform: 'uppercase' },
  title: { fontSize: 15, lineHeight: 20 },
  control: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
