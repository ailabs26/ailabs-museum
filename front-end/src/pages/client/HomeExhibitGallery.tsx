import { useLayoutEffect, useRef, useState } from 'react';
import { IconArrowRight, IconPhoto } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { usePublicLocale } from '@/core/i18n/public-locale';
import type { HomeHeroSlide } from '@/helpers/homeHeroSlides';
import { ExhibitImage } from '@/shared/components/media/ExhibitImage';
import { IMAGE_SIZES } from '@/shared/components/media/responsive-image';
import classes from './HomePage.module.css';

const MOTION_QUERY = '(min-width: 64em) and (min-height: 42em) and (prefers-reduced-motion: no-preference)';

export function HomeExhibitGallery({ exhibits }: { exhibits: readonly HomeHeroSlide[] }) {
  const { t } = usePublicLocale();
  const stageRef = useRef<HTMLDivElement>(null);
  const [loadedImageUrl, setLoadedImageUrl] = useState<string>();
  const [primary] = exhibits;
  const galleryKey = JSON.stringify(exhibits.map(({ key, imageUrl }) => [key, imageUrl]));
  const canAnimate = !!primary && loadedImageUrl === primary.imageUrl;

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || !canAnimate) return;

    const media = window.matchMedia(MOTION_QUERY);
    let stopMotion: (() => void) | undefined;
    let disposed = false;

    const syncMotion = async () => {
      if (!media.matches) {
        stopMotion?.();
        stopMotion = undefined;
        return;
      }

      const { startHomeGalleryMotion } = await import('./homeGalleryMotion');
      if (!disposed && media.matches && !stopMotion) stopMotion = startHomeGalleryMotion(stage);
    };
    // Leave the static gallery and its links usable if the animation chunk fails to load.
    const updateMotion = () => { void syncMotion().catch(() => {}); };
    media.addEventListener('change', updateMotion);
    updateMotion();

    return () => {
      disposed = true;
      media.removeEventListener('change', updateMotion);
      stopMotion?.();
    };
  }, [canAnimate, galleryKey]);

  return (
    <div ref={stageRef} className={classes.galleryStage} data-gallery-stage>
      <div className={classes.galleryGrid} data-count={exhibits.length}>
        {exhibits.map((exhibit, index) => (
          <div key={exhibit.key} className={classes.galleryTile} data-gallery-photo={index === 0 ? 'primary' : 'supporting'}>
            <ExhibitImage
              image={{ url: exhibit.imageUrl, alt: exhibit.imageAlt, ...exhibit.imageResponsive }}
              sizes={index === 0 ? IMAGE_SIZES.hero : IMAGE_SIZES.heroSupporting}
              shape={exhibit.shape} color={exhibit.color} className={classes.galleryImage}
              loading={index === 0 ? 'eager' : 'lazy'} fetchPriority={index === 0 ? 'high' : 'low'}
              onLoad={index === 0 ? () => setLoadedImageUrl(exhibit.imageUrl) : undefined}
              onError={index === 0 ? () => setLoadedImageUrl(undefined) : undefined}
            />
          </div>
        ))}
        {!primary && <div className={classes.galleryEmpty}>
          <IconPhoto size={36} stroke={1.2} aria-hidden="true" />
          {t('ui.preview.no-image', 'Chưa có ảnh')}
        </div>}
      </div>

      {primary && <>
        <div className={classes.galleryTarget} data-gallery-target aria-hidden="true" />
        <div className={classes.galleryCaption} data-gallery-caption>
          <h2 className={classes.galleryTitle}>{primary.name}</h2>
          <Link className={classes.galleryDetailLink} to={primary.detailHref}
            aria-label={t('ui.collection.details-aria', 'Xem chi tiết {name}', { name: primary.name })}>
            {t('ui.collection.details', 'Xem chi tiết')} <IconArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </>}
    </div>
  );
}
