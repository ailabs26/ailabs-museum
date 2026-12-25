import { useQueries } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { MuseumImage } from '@/components/ui/MuseumImage';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useI18n } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { resolveAltText } from '@/features/catalogue/exhibit-detail';
import { localizeExhibit, localizeRoom } from '@/features/catalogue/localizeContent';
import { MediaCreditList } from '@/features/catalogue/MediaCreditList';
import { isWaitingForNetwork, roomKeys } from '@/features/catalogue/room-queries';
import { publicRoomApi } from '@/features/scene3d/publicRoomApi';
import { COMPARE_MINIMUM, removeCompare, useCompareSelection } from './compareStore';

/** Đặt 2–3 hiện vật cạnh nhau: vuốt ngang giữa các cột, cuộn dọc để đọc hết. */
export function CompareScreen() {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const { width } = useWindowDimensions();
  const selection = useCompareSelection();
  const slugs = [...new Set(selection.map((item) => item.roomSlug))];
  const rooms = useQueries({
    queries: slugs.map((slug) => ({
      queryKey: roomKeys.detail(slug),
      queryFn: ({ signal }: { signal: AbortSignal }) => publicRoomApi.detail(slug, signal),
    })),
  });

  const columns = selection.map((item) => {
    const query = rooms[slugs.indexOf(item.roomSlug)];
    const room = query?.data;
    const exhibit = room?.exhibits.find((entry) => entry.id === item.exhibitId);
    return { item, room, exhibit, pending: Boolean(query?.isPending && query.fetchStatus !== 'paused') };
  });
  const available = columns.filter((column) => column.exhibit).length;
  const pending = columns.some((column) => column.pending);
  const offline = rooms.some(isWaitingForNetwork);
  const failed = rooms.some((query) => query.data === undefined && query.isError);
  const columnWidth = Math.min(Math.max(width * 0.7, 240), 340);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {pending ? <CatalogueFeedback kind="loading" title={t('ui.compare.checking', 'Đang kiểm tra nội dung so sánh…')} /> : null}
      {offline ? (
        <CatalogueFeedback kind="offline"
          title={t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')} />
      ) : null}
      {!pending && !offline && !failed && available < COMPARE_MINIMUM ? (
        <View style={styles.notice}>
          <CatalogueFeedback kind="empty"
            title={t('ui.compare.not-enough', 'Không còn đủ 2 hiện vật công khai để so sánh.')} />
          <EditorialButton href="/collection" variant="primary" iconRight="arrow-forward"
            label={t('ui.mobile.home.explore', 'Khám phá bộ sưu tập')} />
        </View>
      ) : null}
      {failed && !offline ? (
        <CatalogueFeedback kind="error" title={t('ui.exhibit.load-error', 'Không tải được nội dung')}
          onRetry={() => rooms.forEach((query) => { if (query.data === undefined) void query.refetch(); })} />
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.columns}
        snapToInterval={columnWidth + 12} decelerationRate="fast"
        accessibilityLabel={t('ui.compare.modal-title', 'So sánh hiện vật')}>
        {columns.map(({ item, room, exhibit: source, pending: loading }) => {
          const exhibit = source && localizeExhibit(source, locale);
          const name = exhibit?.name ?? item.name;
          return (
            <View key={item.exhibitId} testID={`compare-column-${item.exhibitId}`}
              style={[styles.column, { width: columnWidth, backgroundColor: theme.paper, borderColor: theme.hairline }]}>
              <View style={styles.head}>
                <Text accessibilityRole="header" style={[styles.name, theme.type.heading, { color: theme.ink }]}>{name}</Text>
                <Pressable accessibilityRole="button" onPress={() => removeCompare(item.exhibitId)} style={styles.remove}
                  accessibilityLabel={t('ui.compare.remove-aria', 'Bỏ so sánh {name}', { name })}>
                  <VisitorIcon name="close" color={theme.muted} size={20} />
                </Pressable>
              </View>
              {exhibit && room ? (
                <>
                  <Text style={[styles.room, theme.type.label, { color: theme.bronzeText }]}>{localizeRoom(room, locale).name}</Text>
                  <MuseumImage image={exhibit.image} layoutWidth={columnWidth} contentFit="contain" backdrop
                    alt={resolveAltText(exhibit.image, locale, exhibit.name)} style={styles.image} />
                  <Text accessibilityRole="header" style={[styles.label, theme.type.label, { color: theme.ink }]}>
                    {t('ui.compare.description', 'Mô tả')}
                  </Text>
                  <Text style={[styles.body, theme.type.body, { color: theme.ink }]}>
                    {exhibit.description.trim() || t('ui.common.no-description', 'Chưa có mô tả.')}
                  </Text>
                  <MediaCreditList exhibit={exhibit} />
                  <Link href={{ pathname: '/exhibit/[exhibitId]', params: { exhibitId: exhibit.id, slug: room.slug } }} asChild>
                    <Pressable accessibilityRole="link" style={styles.link}
                      accessibilityLabel={t('ui.mobile.room.details-label', 'Xem chi tiết {name}', { name })}>
                      <Text style={[styles.body, theme.type.label, { color: theme.action }]}>
                        {t('ui.mobile.catalogue.open-detail', 'Xem chi tiết')} ›
                      </Text>
                    </Pressable>
                  </Link>
                </>
              ) : !loading && !room ? null : (
                <Text style={[styles.body, theme.type.body, { color: theme.muted }]}>
                  {loading
                    ? t('ui.compare.verifying', 'Đang xác minh hiện vật')
                    : t('ui.compare.unavailable', 'Hiện vật không khả dụng')}
                </Text>
              )}
            </View>
          );
        })}
      </ScrollView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 16, paddingVertical: 16, paddingBottom: 40 },
  notice: { gap: 12, paddingHorizontal: 16 },
  columns: { gap: 12, paddingHorizontal: 16, alignItems: 'flex-start' },
  column: { borderWidth: 1, borderRadius: 4, padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  name: { flex: 1, fontSize: 21, lineHeight: 27, paddingTop: 10 },
  remove: { width: 48, height: 48, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
  room: { fontSize: 12, lineHeight: 17, letterSpacing: 0.6 },
  image: { width: '100%', aspectRatio: 1, borderRadius: 2 },
  label: { fontSize: 14, lineHeight: 20 },
  body: { fontSize: 15, lineHeight: 23 },
  link: { minHeight: 48, justifyContent: 'center' },
});
