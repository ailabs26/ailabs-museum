import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, ScrollView, StyleSheet } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { AppText, Button, Card, Stack } from '@/components/ui';
import type { resolveHotspotStory } from './hotspotStory';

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
  const t = useT();
  const { hotspot, hotspots, index } = story;
  const label = hotspot.label.trim() ? hotspot.label : exhibitTitle;
  const previous = hotspots[index - 1];
  const next = hotspots[index + 1];
  const current = index + 1;
  const total = hotspots.length;
  const spokenProgress = t('ui.mobile.story.spoken-progress', '{current} trên {total} điểm khám phá', { current, total });
  const announcement = `${spokenProgress}. ${label}`;
  const isAndroid = Platform.OS === 'android';
  const [liveRegionReady, setLiveRegionReady] = useState(false);
  const announced = useRef<string>();

  useEffect(() => {
    if (Platform.OS === 'ios' && announced.current !== announcement) {
      announced.current = announcement;
      if (AccessibilityInfo.announceForAccessibilityWithOptions) {
        AccessibilityInfo.announceForAccessibilityWithOptions(announcement, { queue: true });
      } else {
        AccessibilityInfo.announceForAccessibility(announcement);
      }
    }
  }, [announcement]);

  return (
    <Card testID="hotspot-story-panel" padding="sm" style={styles.panel}>
      <ScrollView style={styles.scroll}>
        <Stack gap="sm">
          <Stack gap="xs">
            <AppText variant="label">{exhibitTitle}</AppText>
            <AppText variant="heading">{t('ui.hotspot-story.title', 'Khám phá chi tiết hiện vật')}</AppText>
            <AppText
              testID={`story-progress-${current}-of-${total}`}
              accessible
              accessibilityLiveRegion={isAndroid ? 'polite' : undefined}
              accessibilityLabel={isAndroid && liveRegionReady ? announcement : spokenProgress}
              // Update the label once the native live region is laid out so opening the panel also announces.
              onLayout={isAndroid && !liveRegionReady ? () => setLiveRegionReady(true) : undefined}
              color="textMuted"
              variant="label"
            >
              {t('ui.hotspot-story.progress', '{current}/{total} điểm khám phá', { current, total })}
            </AppText>
          </Stack>
          <AppText testID={`story-hotspot-${hotspot.id}`} variant="heading">{label}</AppText>
          <AppText>{hotspot.body.trim() ? hotspot.body : t('ui.hotspot-story.empty', 'Chưa có nội dung cho điểm này.')}</AppText>
          <Stack direction="row" wrap gap="xs">
            <Button
              testID="story-previous"
              label={t('ui.hotspot-story.previous', 'Điểm trước')}
              variant="secondary"
              disabled={!previous}
              onPress={() => previous && onSelect(previous.id)}
            />
            <Button
              testID="story-next"
              label={t('ui.hotspot-story.next', 'Điểm tiếp theo')}
              disabled={!next}
              onPress={() => next && onSelect(next.id)}
            />
          </Stack>
          <Button testID="story-close" label={t('ui.hotspot-story.close', 'Thông tin hiện vật')} variant="ghost" onPress={onClose} />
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
