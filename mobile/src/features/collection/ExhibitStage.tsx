import { Link } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { MuseumImage } from '@/components/ui/MuseumImage';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { VitrineSurface } from '@/components/ui/VitrineSurface';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { resolveAltText } from '@/features/catalogue/exhibit-detail';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

const THUMB = 64;
const THUMB_GAP = 8;

type StageProps = {
  /** Đã bản địa hóa và sắp theo thứ tự trưng bày. */
  exhibits: readonly PublicRoomExhibitPayload[];
  roomSlug: string;
  canVisit3d: boolean;
  onStartTour?: () => void;
  isComparing?: (exhibitId: string) => boolean;
  onToggleCompare?: (exhibit: PublicRoomExhibitPayload) => void;
};

/** Sân khấu nền đêm: một hiện vật lớn, chỉ số "01/09", nút trước/sau và dải ảnh nhỏ để chọn nhanh. */
export function ExhibitStage(props: StageProps) {
  return <VitrineSurface testID="collection-stage"><StageContent {...props} /></VitrineSurface>;
}

function StageContent({ exhibits, roomSlug, canVisit3d, onStartTour, isComparing, onToggleCompare }: StageProps) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const strip = useRef<FlatList<PublicRoomExhibitPayload>>(null);
  // Danh sách có thể ngắn lại sau khi làm mới dữ liệu.
  const position = Math.min(index, exhibits.length - 1);
  const exhibit = exhibits[position];
  if (!exhibit) return null;

  const go = (next: number) => {
    const target = (next + exhibits.length) % exhibits.length;
    setIndex(target);
    strip.current?.scrollToOffset({ offset: Math.max(0, target * (THUMB + THUMB_GAP) - width / 3), animated: true });
  };
  const pad = (value: number) => String(value).padStart(2, '0');
  const open = t('ui.mobile.room.details-label', 'Xem chi tiết {name}', { name: exhibit.name });
  const comparing = isComparing?.(exhibit.id) ?? false;

  return (
    <View style={styles.stage}>
      <Link href={{ pathname: '/exhibit/[exhibitId]', params: { exhibitId: exhibit.id, slug: roomSlug } }} asChild>
        <Pressable testID="stage-open" accessibilityRole="link" accessibilityLabel={open}>
          <MuseumImage key={exhibit.id} testID="stage-image" image={exhibit.image} layoutWidth={Math.min(width, 600)}
            contentFit="contain" backdrop alt={resolveAltText(exhibit.image, locale)} style={styles.image} />
        </Pressable>
      </Link>
      <View style={styles.caption}>
        <View style={styles.counterRow}>
          <Text accessibilityLiveRegion="polite" style={[styles.counter, theme.type.italic, { color: theme.bronzeText }]}
            accessibilityLabel={t('ui.guided2d.progress', 'Bước {current}/{total}', { current: position + 1, total: exhibits.length })}>
            {pad(position + 1)}<Text style={{ color: theme.muted }}> / {pad(exhibits.length)}</Text>
          </Text>
          {onToggleCompare ? (
            <StageButton icon="git-compare-outline" testID="stage-compare" selected={comparing} onPress={() => onToggleCompare(exhibit)}
              label={comparing
                ? t('ui.compare.remove-aria', 'Bỏ so sánh {name}', { name: exhibit.name })
                : t('ui.collection.compare-aria', 'So sánh {name}', { name: exhibit.name })} />
          ) : null}
          {exhibits.length > 1 ? (
            <>
              <StageButton icon="arrow-back" testID="stage-previous" onPress={() => go(position - 1)}
                label={t('ui.home.hero.carousel.previous', 'Hiện vật trước')} />
              <StageButton icon="arrow-forward" testID="stage-next" onPress={() => go(position + 1)}
                label={t('ui.home.hero.carousel.next', 'Hiện vật tiếp theo')} />
            </>
          ) : null}
        </View>
        <Text numberOfLines={2} style={[styles.name, theme.type.display, { color: theme.ink }]}>{exhibit.name}</Text>
      </View>
      {exhibits.length > 1 ? (
        <FlatList
          ref={strip}
          horizontal
          data={exhibits}
          keyExtractor={(item) => item.id}
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_data, at) => ({ length: THUMB + THUMB_GAP, offset: at * (THUMB + THUMB_GAP), index: at })}
          contentContainerStyle={styles.strip}
          renderItem={({ item, index: at }) => {
            const selected = at === position;
            return (
              <Pressable testID={`stage-thumb-${item.id}`} accessibilityRole="button" accessibilityState={{ selected }}
                accessibilityLabel={`${pad(at + 1)} · ${item.name}`} onPress={() => go(at)}
                style={[styles.thumb, { borderColor: selected ? theme.bronze : 'transparent', opacity: selected ? 1 : 0.6 }]}>
                <MuseumImage image={item.image} layoutWidth={THUMB} style={styles.thumbImage} />
              </Pressable>
            );
          }}
        />
      ) : null}
      {onStartTour || canVisit3d ? (
        <View style={styles.actions}>
          {onStartTour ? (
            <EditorialButton grow testID="stage-start-tour" variant="champagne" iconLeft="walk-outline"
              label={t('ui.guided2d.start', 'Bắt đầu tham quan 2D')} onPress={onStartTour} />
          ) : null}
          {canVisit3d ? (
            <EditorialButton grow variant={onStartTour ? 'glass' : 'champagne'} iconLeft="cube-outline"
              label={t('ui.mobile.catalogue.open-3d', 'Tham quan 3D')}
              href={{ pathname: '/room/[slug]', params: { slug: roomSlug } }} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function StageButton({ icon, label, onPress, selected, testID }: {
  icon: VisitorIconName; label: string; onPress: () => void; selected?: boolean; testID: string;
}) {
  const theme = useCatalogueTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }}
      onPress={onPress} style={[styles.round, {
        borderColor: selected ? theme.bronze : theme.controlBorder, backgroundColor: selected ? theme.bronzeSoft : 'transparent',
      }]}>
      <VisitorIcon name={icon} color={selected ? theme.bronze : theme.ink} size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stage: { gap: 16, paddingBottom: 20 },
  image: { width: '100%', aspectRatio: 1 },
  caption: { gap: 6, paddingHorizontal: 16 },
  counterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  counter: { flex: 1, fontSize: 20, lineHeight: 26 },
  round: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 26, lineHeight: 32, letterSpacing: -0.4 },
  strip: { gap: THUMB_GAP, paddingHorizontal: 16 },
  thumb: { width: THUMB, height: THUMB, borderWidth: 2, borderRadius: 4, padding: 2 },
  thumbImage: { flex: 1, borderRadius: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 },
});
