import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useI18n } from '@/core/i18n/I18nProvider';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { CatalogueAction } from './CatalogueSurface';
import { ImageViewerModal } from './ImageViewerModal';
import { useCatalogueTheme } from './catalogueTheme';
import { resolveAltText } from './exhibit-detail';
import { localizeExhibit } from './localizeContent';

/**
 * Hero ảnh full-bleed 4:3 của chi tiết hiện vật: ảnh `cover`, scrim trên cùng cho nút kính nổi
 * (`actions`), pill "Phóng to ảnh" góc dưới phải; chạm ảnh mở trình xem toàn màn hình (`contain`).
 */
export function ExhibitDetailMedia({ exhibit, active = true, actions }: {
  exhibit: PublicRoomExhibitPayload;
  active?: boolean;
  /** Nút nổi góc trên phải (Chia sẻ / Lưu), đặt ngoài vùng chạm ảnh. */
  actions?: ReactNode;
}) {
  const { locale } = useI18n();
  const uri = exhibit.image?.url.trim();
  const key = `${exhibit.roomId}:${exhibit.id}:${exhibit.revisionId ?? ''}:${exhibit.image?.id ?? ''}:${uri ?? ''}`;
  const alt = resolveAltText(exhibit.image, locale, localizeExhibit(exhibit, locale).name);
  return <MediaFrame key={key} identity={key} uri={uri} alt={alt} active={active} actions={actions} />;
}

function MediaFrame({ identity, uri, alt, active, actions }: {
  identity: string; uri?: string; alt: string; active: boolean; actions?: ReactNode;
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
  const scrim = (
    <LinearGradient
      pointerEvents="none"
      colors={['rgba(11,18,16,0.55)', 'rgba(11,18,16,0)']}
      style={styles.topScrim}
    />
  );
  const overlayActions = actions ? <View style={styles.actions}>{actions}</View> : null;

  if (!uri || failed) {
    return (
      <View style={styles.media}>
        <View style={styles.stage}>
          <View testID="exhibit-media-frame" style={frame}>
            <View style={[styles.mark, { borderColor: theme.bronze }]} />
            <Text style={[styles.label, theme.type.body, { color: theme.onCharcoal }]}>
              {t('ui.mobile.catalogue.image-missing', 'Chưa có ảnh hiện vật')}
            </Text>
          </View>
          {actions ? scrim : null}
          {overlayActions}
        </View>
        {failed ? (
          <View style={styles.retry}>
            <CatalogueAction label={t('ui.common.retry', 'Thử lại')} variant="outline" onPress={() => {
              currentGeneration.current += 1;
              setGeneration(currentGeneration.current);
              setFailed(false);
            }} />
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.media}>
      <View style={styles.stage}>
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={alt}
          accessibilityHint={t('ui.mobile.exhibit.image-hint', 'Mở ảnh toàn màn hình để phóng to')}
          accessibilityState={{ disabled: !active }}
          disabled={!active}
          onPress={() => setViewer(true)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          testID="exhibit-image"
        >
          <View testID="exhibit-media-frame" style={frame}>
            <Image
              key={generation}
              testID="exhibit-media-image"
              source={{ uri }}
              recyclingKey={`${identity}:${generation}`}
              accessible={false}
              contentFit="cover"
              cachePolicy="disk"
              transition={200}
              onError={() => {
                if (currentGeneration.current !== generation) return;
                setFailed(true);
                setViewer(false);
              }}
              style={StyleSheet.absoluteFill}
            />
            <View style={[styles.zoomPill, { backgroundColor: 'rgba(11, 18, 16, 0.72)', borderColor: theme.glassOnDarkBorder }]}>
              <VisitorIcon name="expand-outline" color={theme.onCharcoal} size={14} />
              <Text style={[styles.zoomLabel, theme.type.label, { color: theme.onCharcoal }]}>
                {t('ui.mobile.image.zoom-in', 'Phóng to ảnh')}
              </Text>
            </View>
            {focused ? <View testID="exhibit-image-focus" pointerEvents="none"
              style={[StyleSheet.absoluteFill, styles.focusRing, { borderColor: theme.focus }]} /> : null}
          </View>
        </Pressable>
        {actions ? scrim : null}
        {overlayActions}
      </View>
      {viewer && active ? <ImageViewerModal visible uri={uri} alt={alt} onClose={() => setViewer(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  media: { gap: 12 },
  stage: { position: 'relative' },
  frame: { width: '100%', aspectRatio: 4 / 3, overflow: 'hidden', gap: 12, justifyContent: 'center', alignItems: 'center' },
  topScrim: { position: 'absolute', top: 0, left: 0, right: 0, height: 96 },
  actions: { position: 'absolute', top: 8, right: 8 },
  label: { fontSize: 16, lineHeight: 24, textAlign: 'center', paddingHorizontal: 12 },
  mark: { width: 28, height: 28, borderWidth: 1, borderRadius: 4, transform: [{ rotate: '45deg' }] },
  zoomPill: {
    position: 'absolute', right: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1,
  },
  zoomLabel: { fontSize: 12, lineHeight: 16 },
  focusRing: { borderWidth: 3 },
  retry: { paddingHorizontal: 16 },
});
