import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { AppText, Button, Card, Stack } from '@/components/ui';
import type { resolveHotspotStory } from './hotspotStory';

// Fallback tiếng Việt theo mobile hiện tại. MOB-E10 sẽ dùng ui.hotspot-story.*.
const copy = {
  title: 'Khám phá chi tiết hiện vật',
  previous: 'Điểm trước',
  next: 'Điểm tiếp theo',
  close: 'Thông tin hiện vật',
  empty: 'Chưa có nội dung cho điểm này.',
  progress: (current: number, total: number) => `${current}/${total} điểm khám phá`,
  spokenProgress: (current: number, total: number) => `${current} trên ${total} điểm khám phá`,
};

type HotspotStoryPanelProps = {
  story: NonNullable<ReturnType<typeof resolveHotspotStory>>;
  exhibitTitle: string;
  onSelect: (hotspotId: string) => void;
  onClose: () => void;
  children?: ReactNode;
};

export function HotspotStoryPanel({
  story,
  exhibitTitle,
  onSelect,
  onClose,
  children,
}: HotspotStoryPanelProps) {
  const { hotspot, hotspots, index } = story;
  const label = hotspot.label.trim() ? hotspot.label : exhibitTitle;
  const previous = hotspots[index - 1];
  const next = hotspots[index + 1];

  return (
    <Card testID="hotspot-story-panel" padding="sm" style={styles.panel}>
      <ScrollView style={styles.scroll}>
        <Stack gap="sm">
          <Stack gap="xs">
            <AppText variant="label">{exhibitTitle}</AppText>
            <AppText variant="heading">{copy.title}</AppText>
            <AppText
              accessible
              accessibilityLabel={copy.spokenProgress(index + 1, hotspots.length)}
              color="textMuted"
              variant="label"
            >
              {copy.progress(index + 1, hotspots.length)}
            </AppText>
          </Stack>
          <AppText variant="heading">{label}</AppText>
          <AppText>{hotspot.body.trim() ? hotspot.body : copy.empty}</AppText>
          <Stack direction="row" wrap gap="xs">
            <Button
              label={copy.previous}
              variant="secondary"
              disabled={!previous}
              onPress={() => previous && onSelect(previous.id)}
            />
            <Button
              label={copy.next}
              disabled={!next}
              onPress={() => next && onSelect(next.id)}
            />
          </Stack>
          <Button label={copy.close} variant="ghost" onPress={onClose} />
          {children}
        </Stack>
      </ScrollView>
    </Card>
  );
}

const styles = StyleSheet.create({
  panel: { maxHeight: '48%', flexShrink: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
});
