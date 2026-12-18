import { ActionIcon, Title } from '@mantine/core';
import { IconFlag, IconLayoutColumns } from '@tabler/icons-react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { localizedAltText } from '@/helpers/localizeExhibit';
import { ExhibitImage } from '@/shared/components/media/ExhibitImage';
import { IMAGE_SIZES, responsiveFields, smallestImageUrl } from '@/shared/components/media/responsive-image';
import type { RoomDetail } from '@/validations/roomSchema';
import { FavoriteButton } from '../visitor/FavoriteButton';
import classes from './CollectionWall.module.css';

type Exhibit = RoomDetail['exhibits'][number];

/** Tường tranh: chỉ ảnh và tên. Mô tả nằm ở trang chi tiết, các thao tác thu về nút biểu tượng. */
export function CollectionWall({ exhibits, room, isCompared, onCompare, onReport, onUnfavorite }: {
  exhibits: readonly Exhibit[];
  room: Pick<RoomDetail, 'id' | 'slug'>;
  isCompared: (exhibit: Exhibit) => boolean;
  onCompare: (exhibit: Exhibit) => void;
  onReport: (exhibit: Exhibit) => void;
  onUnfavorite?: () => void;
}) {
  const { locale, t } = usePublicLocale();
  return (
    <div className={classes.container}>
      <ul className={classes.wall} aria-label={t('ui.collection.grid-aria', 'Hiện vật trong bộ sưu tập')}>
        {exhibits.map((exhibit) => {
          const { image } = exhibit;
          const ratio = image?.width && image.height ? image.width / image.height : 4 / 3;
          const reportLabel = t('ui.common.report-content', 'Báo nội dung');
          return (
            <li key={exhibit.id} className={classes.tile} data-motion="reveal">
              <div className={classes.frame} data-motion-media>
                {image && <img className={classes.ambient} src={smallestImageUrl(image.url, image)} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                <div className={classes.art} style={{ '--ratio': ratio } as CSSProperties}>
                  <ExhibitImage image={image
                    ? { url: image.url, alt: localizedAltText(image.altText, locale, exhibit.name), ...responsiveFields(image) }
                    : null} sizes={IMAGE_SIZES.card}
                    shape={exhibit.placeholderShape} color={exhibit.placeholderColor} className={classes.preview} />
                </div>
              </div>
              <Title order={3} className={classes.name}>{exhibit.name}</Title>
              <Link className={classes.link}
                to={`/collection/${encodeURIComponent(room.slug)}/exhibits/${encodeURIComponent(exhibit.id)}`}
                aria-label={t('ui.collection.details-aria', 'Xem chi tiết {name}', { name: exhibit.name })} />
              <div className={classes.actions}>
                <FavoriteButton isIcon target={{ roomId: room.id, exhibitId: exhibit.id }} name={exhibit.name} onRemove={onUnfavorite} />
                <ActionIcon variant="default" size={40} radius="xl" title={t('ui.collection.compare', 'So sánh')}
                  aria-label={t('ui.collection.compare-aria', 'So sánh {name}', { name: exhibit.name })}
                  aria-pressed={isCompared(exhibit)} onClick={() => onCompare(exhibit)}>
                  <IconLayoutColumns size={18} aria-hidden="true" />
                </ActionIcon>
                <ActionIcon variant="default" size={40} radius="xl" title={reportLabel} aria-label={reportLabel} onClick={() => onReport(exhibit)}>
                  <IconFlag size={18} aria-hidden="true" />
                </ActionIcon>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
