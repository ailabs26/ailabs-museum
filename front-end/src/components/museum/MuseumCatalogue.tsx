import { Button, Card, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { EmptyState } from '@/shared/components/data/EmptyState';
import { ExhibitImage } from '@/shared/components/media/ExhibitImage';
import { IMAGE_SIZES } from '@/shared/components/media/responsive-image';
import classes from './MuseumCatalogue.module.css';
import { usePublicT } from '@/core/i18n/public-locale';

export function MuseumCatalogue({ displays, selectedId, onSelect }: {
  displays: readonly MuseumDisplay[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const t = usePublicT();
  return (
    <section aria-labelledby="catalogue-title" id="museum-catalogue" tabIndex={-1}>
      <Stack gap="md">
        <Title order={2} id="catalogue-title" className={classes.heading} data-motion="reveal">{t('ui.catalogue.title', 'Trong phòng trưng bày')}</Title>
        <Text c="dimmed" className={classes.hint} data-motion="reveal">{displays.some(display => display.model) ? t('ui.catalogue.models-hint', 'Các mô hình hiện vật có thể khám phá trong phòng 3D. Danh mục vẫn đọc được khi không dùng 3D.') : t('ui.catalogue.shapes-hint', 'Chưa có ảnh hoặc mô hình 3D; đang hiển thị hình khối thay thế.')}</Text>
        {displays.some((display) => display.isOutsideRoom) && <Text role="status" c="orange.8">{t('ui.catalogue.outside-note', 'Một số hiện vật chỉ có thể đọc trong danh mục bên dưới vì nằm ngoài phạm vi phòng 3D.')}</Text>}
        {displays.length === 0 && <EmptyState text={t('ui.rooms.no-exhibits', 'Phòng này chưa có hiện vật được xuất bản.')} />}
        <SimpleGrid component="ul" aria-label={t('ui.catalogue.list-aria', 'Các hiện vật')} cols={{ base: 1, sm: 2, lg: 3 }} p={0} m={0} style={{ listStyle: 'none' }}
          className={classes.grid}>
          {displays.map((display, index) => (
            <Card component="li" key={display.id} withBorder padding="lg" className={classes.card} data-motion="reveal" data-selected={selectedId === display.id}>
              {/* Fixed 4:3 frame (like ExhibitCard) so titles and actions line up across a row. */}
              <div className={classes.media} data-zoom-origin data-motion-media>
                <ExhibitImage image={display.image} sizes={IMAGE_SIZES.panel} shape={display.shape} color={display.color} className={classes.preview} />
              </div>
              <span className={classes.index} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <Title order={3} size="h4" mb="xs">{display.title}</Title>
              <Text size="sm" c="dimmed" mb="md" lineClamp={3}>{display.description}</Text>
              {display.isOutsideRoom && <Text size="sm" c="orange.8" mb="md">{t('ui.catalogue.outside-item', 'Hiện vật này nằm ngoài phạm vi phòng 3D. Bạn có thể đọc thông tin tại đây.')}</Text>}
              <Button className={classes.detailButton} variant={selectedId === display.id ? 'filled' : 'light'} color="teal.9"
                aria-label={t('ui.collection.details-aria', 'Xem chi tiết {name}', { name: display.title })} aria-pressed={selectedId === display.id}
                onClick={() => onSelect(display.id)}>{selectedId === display.id ? t('ui.catalogue.viewing', 'Đang xem chi tiết') : t('ui.collection.details', 'Xem chi tiết')}</Button>
            </Card>
          ))}
        </SimpleGrid>
      </Stack>
    </section>
  );
}
