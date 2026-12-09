import { Image } from 'expo-image';
import { useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { CatalogueAction } from './CatalogueSurface';
import { ImageViewerModal } from './ImageViewerModal';
import { useCatalogueTheme } from './catalogueTheme';
import { resolveAltText } from './exhibit-detail';
import { localizeExhibit } from './localizeContent';

export function ExhibitDetailMedia({ exhibit, active = true }: {
  exhibit: PublicRoomExhibitPayload;
  active?: boolean;
}) {
  const { locale } = useI18n();
  const uri = exhibit.image?.url.trim();
  const key = `${exhibit.roomId}:${exhibit.id}:${exhibit.revisionId ?? ''}:${exhibit.image?.id ?? ''}:${uri ?? ''}`;
  const alt = resolveAltText(exhibit.image, locale, localizeExhibit(exhibit, locale).name);
  return <MediaFrame key={key} identity={key} uri={uri} alt={alt} active={active} />;
}

function MediaFrame({ identity, uri, alt, active }: {
  identity: string; uri?: string; alt: string; active: boolean;
}) {
  const { t } = useI18n();
  const theme = useCatalogueTheme();
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0);
  const currentGeneration = useRef(0);
  const [viewer, setViewer] = useState(false);
  const [focused, setFocused] = useState(false);

  useLayoutEffect(() => {
    if (!active) setViewer(false);
  }, [active]);

  const frame = [styles.frame, { backgroundColor: theme.charcoal }];
  const openLabel = t('ui.mobile.image.zoom-in', 'Phóng to ảnh');
  if (!uri || failed) {
    return (
      <View style={styles.media}>
        <View style={[styles.trigger, { borderColor: theme.border }]}>
          <View testID="exhibit-media-frame" style={frame}>
            <View style={[styles.mark, { borderColor: theme.bronze }]} />
            <Text style={[styles.label, { color: theme.onCharcoal }]}>
              {t('ui.mobile.catalogue.image-missing', 'Chưa có ảnh hiện vật')}
            </Text>
          </View>
        </View>
        {failed ? (
          <CatalogueAction label={t('ui.common.retry', 'Thử lại')} variant="outline" onPress={() => {
            currentGeneration.current += 1;
            setGeneration(currentGeneration.current);
            setFailed(false);
          }} />
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.media}>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={alt}
        accessibilityHint={t('ui.mobile.exhibit.image-hint', 'Mở ảnh toàn màn hình để phóng to')}
        accessibilityState={{ disabled: !active }}
        disabled={!active}
        onPress={() => setViewer(true)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.trigger, { borderColor: focused ? theme.focus : theme.border }]}
        testID="exhibit-image"
      >
        <View testID="exhibit-media-frame" style={frame}>
          <Image
            key={generation}
            testID="exhibit-media-image"
            source={{ uri }}
            recyclingKey={`${identity}:${generation}`}
            accessible={false}
            contentFit="contain"
            onError={() => {
              if (currentGeneration.current !== generation) return;
              setFailed(true);
              setViewer(false);
            }}
            style={StyleSheet.absoluteFill}
          />
        </View>
        <Text style={[styles.actionLabel, { color: theme.action }]}>{openLabel}</Text>
      </Pressable>
      {viewer && active ? <ImageViewerModal visible uri={uri} alt={alt} onClose={() => setViewer(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  media: { gap: 8 },
  frame: { width: '100%', aspectRatio: 4 / 3, overflow: 'hidden', borderRadius: 14, gap: 12, justifyContent: 'center', alignItems: 'center' },
  trigger: { borderWidth: 2, borderRadius: 16, overflow: 'hidden' },
  label: { fontSize: 16, lineHeight: 24, textAlign: 'center', paddingHorizontal: 12 },
  actionLabel: { fontSize: 16, lineHeight: 24, fontWeight: '700', textAlign: 'center', paddingHorizontal: 12, paddingVertical: 12 },
  mark: { width: 28, height: 28, borderWidth: 1, borderRadius: 4, transform: [{ rotate: '45deg' }] },
});
