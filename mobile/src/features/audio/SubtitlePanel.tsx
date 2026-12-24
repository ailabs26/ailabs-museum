import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { formatDuration } from '@/shared/format-duration';
import { useSubtitles } from './useSubtitles';
import { activeCueIndex } from './webvtt';

/** Phụ đề chạy theo lời đọc; mở toàn bộ để đọc trước và chạm một câu để nghe từ câu đó. */
export function SubtitlePanel({ url, language, positionMillis, onSeek }: {
  url: string;
  language: string;
  positionMillis: number;
  /** Bỏ trống khi bản thu chưa sẵn sàng để tua. */
  onSeek?: (millis: number) => void;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const cues = useSubtitles(url);
  const [open, setOpen] = useState(false);
  if (!cues.length) return null;
  const active = activeCueIndex(cues, positionMillis);
  const label = open ? t('ui.mobile.subtitles.hide', 'Thu gọn lời thuyết minh') : t('ui.mobile.subtitles.show', 'Xem toàn bộ lời thuyết minh');
  return (
    <View testID="subtitle-panel" style={[styles.panel, { borderTopColor: theme.hairline }]}>
      {open ? cues.map((cue, index) => (
        <Pressable key={`${cue.startMillis}-${index}`} testID={`subtitle-cue-${index}`} accessibilityRole="button" accessibilityLanguage={language}
          accessibilityState={{ selected: index === active, disabled: !onSeek }} disabled={!onSeek}
          accessibilityLabel={`${formatDuration(cue.startMillis)}. ${cue.text}`} onPress={() => onSeek?.(cue.startMillis)}
          style={[styles.cue, { borderLeftColor: index === active ? theme.bronze : 'transparent' }]}>
          <Text style={[theme.type.body, styles.cueText, { color: index === active ? theme.ink : theme.muted }]}>{cue.text}</Text>
        </Pressable>
      )) : (
        <Text testID="subtitle-current" accessibilityLanguage={language} style={[theme.type.italic, styles.current, { color: theme.ink }]}>
          {cues[active]?.text ?? ' '}
        </Text>
      )}
      <Pressable testID="subtitle-toggle" accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)} style={styles.toggle}>
        <VisitorIcon name="document-text-outline" color={theme.bronzeText} size={18} />
        <Text style={[theme.type.label, styles.toggleText, { color: theme.bronzeText }]}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderTopWidth: 1, paddingTop: 12, gap: 4 },
  current: { fontSize: 19, lineHeight: 28, minHeight: 56 },
  cue: { minHeight: 48, justifyContent: 'center', borderLeftWidth: 2, paddingLeft: 12, paddingVertical: 6 },
  cueText: { fontSize: 16, lineHeight: 24 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, alignSelf: 'flex-start' },
  toggleText: { fontSize: 14, lineHeight: 20 },
});
