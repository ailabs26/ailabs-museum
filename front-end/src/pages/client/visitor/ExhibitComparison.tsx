import { Button, Group, Modal, Paper, Stack, Text, Title } from '@mantine/core';
import { useState } from 'react';
import type { VisitorExhibitRef } from '@/helpers/visitorState';
import { exhibitRefKey } from '@/helpers/visitorState';
import { collectMediaCredits } from '@/helpers/mediaCredits';
import { useResolvedVisitorExhibits } from '@/hooks/useResolvedVisitorExhibits';
import type { RoomSummary } from '@/validations/roomSchema';
import { ExhibitImage } from '@/shared/components/media/ExhibitImage';
import { IMAGE_SIZES, responsiveFields } from '@/shared/components/media/responsive-image';
import { MediaCreditList } from '@/components/museum/MediaCreditList';
import classes from './ExhibitComparison.module.css';
import { usePublicLocale } from '@/core/i18n/public-locale';

export function ExhibitComparison({ selection, rooms, message, onRemove, onClear }: {
  selection: readonly VisitorExhibitRef[]; rooms: readonly RoomSummary[]; message: string;
  onRemove: (target: VisitorExhibitRef) => void; onClear: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const { t } = usePublicLocale();
  const { entries, isLoading, hasError } = useResolvedVisitorExhibits(selection, rooms);
  const available = entries.flatMap(entry => entry ? [entry] : []);
  const isEmpty = selection.length === 0;
  // Chưa chọn gì thì chỉ giữ vùng thông báo cho trình đọc màn hình, không chiếm chỗ trên trang.
  return <Paper component="section" aria-labelledby={isEmpty ? undefined : 'comparison-tray-title'} withBorder={!isEmpty} p="sm"
    className={isEmpty ? classes.trayEmpty : classes.tray}>
    {!isEmpty && <div className={classes.trayHeader}>
      <div>
        <Title order={2} size="h4" id="comparison-tray-title">{t('ui.compare.title', 'Lựa chọn so sánh')}</Title>
        <Text size="sm" c="dimmed">{t('ui.compare.hint', 'Chọn 2–3 hiện vật, có thể từ các phòng khác nhau.')}</Text>
      </div>
      <Group gap="xs">
        <Button size="xs" disabled={isLoading || available.length < 2}
          onClick={() => setIsOpen(true)}>{t('ui.compare.open', 'Mở so sánh ({count})', { count: selection.length })}</Button>
        <Button size="xs" variant="default"
          onClick={onClear}>{t('ui.compare.clear', 'Xóa lựa chọn so sánh')}</Button>
      </Group>
    </div>}
    <Text role="status" aria-label={t('ui.compare.status-aria', 'Trạng thái so sánh')} size="sm">{message}</Text>
    {!isEmpty && <Stack gap="xs" mt="sm">
      {selection.map((ref, index) => {
        const name = entries[index]?.exhibit.name ?? (isLoading ? t('ui.compare.verifying', 'Đang xác minh hiện vật') : t('ui.compare.unavailable', 'Hiện vật không khả dụng'));
        return <Group key={exhibitRefKey(ref)} justify="space-between" wrap="wrap">
          <Text className={classes.name}>{name}</Text>
          <Button variant="subtle" aria-label={t('ui.compare.remove-aria', 'Bỏ so sánh {name}', { name })} onClick={() => onRemove(ref)}>{t('ui.compare.remove', 'Bỏ')}</Button>
        </Group>;
      })}
    </Stack>}
    {hasError && <Text c="dimmed">{t('ui.compare.partial-error', 'Không tải được một số nội dung. Dùng Làm mới để thử lại.')}</Text>}
    <Modal opened={isOpen} onClose={() => setIsOpen(false)} title={t('ui.compare.modal-title', 'So sánh hiện vật')} size="min(70rem, 100%)"
      closeButtonProps={{ 'aria-label': t('ui.compare.close-aria', 'Đóng so sánh') }}>
      {isLoading ? <Text role="status">{t('ui.compare.checking', 'Đang kiểm tra nội dung so sánh…')}</Text>
        : available.length < 2 ? <Text role="status">{t('ui.compare.not-enough', 'Không còn đủ 2 hiện vật công khai để so sánh.')}</Text>
          : <div className={classes.scroll} role="region" aria-label={t('ui.compare.scroll-aria', 'Nội dung so sánh, cuộn ngang trên màn hình nhỏ')} tabIndex={0}>
            <div className={classes.columns} style={{ gridTemplateColumns: `repeat(${available.length}, minmax(15rem, 1fr))` }}>
              {available.map(({ room, exhibit }) => <article className={classes.column} key={exhibitRefKey({ roomId: room.id, exhibitId: exhibit.id })}>
                <Title order={3} className={classes.name}>{exhibit.name}</Title>
                <Text size="sm" c="dimmed" my="sm">{room.name}</Text>
                <ExhibitImage image={exhibit.image
                  ? { url: exhibit.image.url, alt: exhibit.image.altText.vi || exhibit.name, ...responsiveFields(exhibit.image) }
                  : null} sizes={IMAGE_SIZES.panel}
                  shape={exhibit.placeholderShape} color={exhibit.placeholderColor} className={classes.preview} />
                <Title order={4} mt="md" size="h5">{t('ui.compare.description', 'Mô tả')}</Title>
                <Text className={classes.description}>{exhibit.description || t('ui.common.no-description', 'Chưa có mô tả.')}</Text>
                <MediaCreditList credits={collectMediaCredits(exhibit)} className={classes.description} />
              </article>)}
            </div>
          </div>}
    </Modal>
  </Paper>;
}
