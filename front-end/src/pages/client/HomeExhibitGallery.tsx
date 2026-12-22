import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActionIcon } from '@mantine/core';
import { IconArrowRight, IconChevronLeft, IconChevronRight, IconPhoto, IconPlayerPause, IconPlayerPlay } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { env } from '@/core/config/env';
import { usePublicLocale } from '@/core/i18n/public-locale';
import type { HomeHeroSlide } from '@/helpers/homeHeroSlides';
import { ExhibitImage } from '@/shared/components/media/ExhibitImage';
import { IMAGE_SIZES } from '@/shared/components/media/responsive-image';
import classes from './HomePage.module.css';

const MOTION_QUERY = '(min-width: 64em) and (min-height: 42em) and (prefers-reduced-motion: no-preference)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
/** Thời gian mỗi lượt trượt, cấu hình qua VITE_HOME_GALLERY_INTERVAL_SECONDS. */
const AUTOPLAY_MS = env.homeGalleryIntervalSeconds * 1000;

type Direction = 'next' | 'prev';

/**
 * Sắp ảnh vào 3 ô cố định theo `offset`: ô giữa = slides[offset], ô trái = ảnh kế tiếp,
 * ô phải = ảnh trước đó. Tăng offset làm mọi ảnh "trượt sang phải": trái → giữa → phải.
 * Các ô giữ nguyên phần tử DOM để hiệu ứng cuộn (Flip) vẫn đo đúng ô chính.
 */
function arrangeSlots(slides: readonly HomeHeroSlide[], offset: number) {
  const count = slides.length;
  if (count <= 1) return slides;
  const at = (shift: number) => slides[(((offset + shift) % count) + count) % count];
  return count === 2 ? [at(0), at(1)] : [at(0), at(1), at(-1)];
}

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

function usePageVisible() {
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

export function HomeExhibitGallery({ exhibits: allExhibits }: { exhibits: readonly HomeHeroSlide[] }) {
  const { t } = usePublicLocale();
  const stageRef = useRef<HTMLDivElement>(null);
  // Thể loại = phòng trưng bày có ảnh trên dải; chọn một phòng thì chỉ trượt ảnh của phòng đó.
  const categories = [...new Map(allExhibits.map((exhibit) => [exhibit.roomSlug, exhibit.roomName])).entries()];
  const [category, setCategory] = useState<string | null>(null);
  const activeCategory = category && categories.some(([slug]) => slug === category) ? category : null;
  const exhibits = activeCategory ? allExhibits.filter((exhibit) => exhibit.roomSlug === activeCategory) : allExhibits;
  const galleryKey = JSON.stringify(exhibits.map(({ key, imageUrl }) => [key, imageUrl]));
  // URL ảnh đã tải ở ô chính. Motion chỉ cần ảnh đầu của bộ đã tải một lần; xoay ảnh không dựng lại motion.
  const [loadedUrls, setLoadedUrls] = useState<readonly string[]>([]);
  // Vị trí trượt gắn với bộ ảnh hiện tại; bộ ảnh đổi thì quay về ảnh đầu.
  const [rotation, setRotation] = useState<{ key: string; offset: number; direction: Direction; moved: boolean }>(
    { key: galleryKey, offset: 0, direction: 'next', moved: false });
  const current = rotation.key === galleryKey ? rotation : { key: galleryKey, offset: 0, direction: 'next' as Direction, moved: false };
  const slots = arrangeSlots(exhibits, current.offset);
  const [primary] = slots;
  const canAnimate = !!primary && loadedUrls.includes(exhibits[0].imageUrl);
  const canSlide = exhibits.length > 1;

  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const pageVisible = usePageVisible();
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const autoplay = canSlide && !reducedMotion && !userPaused;
  const running = autoplay && pageVisible && !hovered && !focused;

  const go = (direction: Direction) => setRotation({
    key: galleryKey,
    offset: current.offset + (direction === 'next' ? 1 : -1),
    direction,
    moved: true,
  });

  useEffect(() => {
    if (!running) return;
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        const stage = stageRef.current;
        const headerHeight = document.querySelector('header')?.offsetHeight ?? 81;
        // Đang cuộn để phóng to ảnh chính (stage bị ghim) thì giữ nguyên ảnh, chờ lượt sau.
        if (stage?.dataset.galleryMotion && stage.getBoundingClientRect().top < headerHeight - 2) schedule();
        else setRotation((state) => ({
          key: galleryKey,
          offset: (state.key === galleryKey ? state.offset : 0) + 1,
          direction: 'next',
          moved: true,
        }));
      }, AUTOPLAY_MS);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [running, galleryKey, current.offset]);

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
    <div ref={stageRef} className={classes.galleryStage} data-gallery-stage
      onFocus={() => setFocused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false); }}>
      {/* Quầng màu lấy từ chính ảnh đang xem, hòa dần mỗi khi đổi ảnh. */}
      {primary && <div key={primary.key} className={classes.galleryAmbient} aria-hidden="true"
        style={{ backgroundImage: `url("${primary.imageUrl.replace(/"/g, '%22')}")` }} />}
      {categories.length > 1 && <div className={classes.galleryCategories} role="group"
        aria-label={t('ui.home.gallery.categories', 'Khám phá theo phòng')}>
        <span className={classes.galleryCategoriesLabel} aria-hidden="true">{t('ui.home.gallery.categories', 'Khám phá theo phòng')}</span>
        {[[null, t('ui.home.gallery.all', 'Tất cả')] as const, ...categories].map(([slug, name]) => (
          <button key={slug ?? 'all'} type="button" className={classes.galleryCategory} aria-pressed={activeCategory === slug}
            onClick={(event) => {
              setCategory(slug);
              // Điện thoại: hàng phòng vuốt ngang, đưa phòng vừa chọn vào giữa để thấy cả phòng kế bên.
              event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reducedMotion ? 'auto' : 'smooth' });
            }}>{name}</button>
        ))}
      </div>}
      <div className={classes.galleryGrid} data-count={slots.length}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true); }}
        onPointerLeave={() => setHovered(false)}>
        {slots.map((exhibit, index) => (
          <div key={index} className={classes.galleryTile} data-gallery-photo={index === 0 ? 'primary' : 'supporting'}>
            {/* Key theo hiện vật: đổi ảnh thì phần tử mới mount và chạy hiệu ứng trượt vào. */}
            <div key={exhibit.key} className={classes.gallerySlide}
              data-slide-enter={current.moved && !reducedMotion ? current.direction : undefined}>
              <ExhibitImage
                image={{ url: exhibit.imageUrl, alt: exhibit.imageAlt, ...exhibit.imageResponsive }}
                sizes={index === 0 ? IMAGE_SIZES.hero : IMAGE_SIZES.heroSupporting}
                shape={exhibit.shape} color={exhibit.color} className={classes.galleryImage}
                loading={index === 0 || current.moved ? 'eager' : 'lazy'} fetchPriority={index === 0 ? 'high' : 'low'}
                onLoad={index === 0 ? () => setLoadedUrls((urls) => urls.includes(exhibit.imageUrl) ? urls : [...urls, exhibit.imageUrl]) : undefined}
                onError={index === 0 ? () => setLoadedUrls((urls) => urls.filter((url) => url !== exhibit.imageUrl)) : undefined}
              />
            </div>
          </div>
        ))}
        {!primary && <div className={classes.galleryEmpty}>
          <IconPhoto size={36} stroke={1.2} aria-hidden="true" />
          {t('ui.preview.no-image', 'Chưa có ảnh')}
        </div>}
      </div>

      {primary && <>
        <div className={classes.galleryTarget} data-gallery-target aria-hidden="true" />
        <div className={classes.galleryCaption} data-gallery-caption aria-live={running ? 'off' : 'polite'}>
          <p className={classes.galleryMeta}>
            <span className={classes.galleryCount} aria-hidden="true">
              {String(exhibits.indexOf(primary) + 1).padStart(2, '0')}<span> / {String(exhibits.length).padStart(2, '0')}</span>
            </span>
            {primary.roomName}
          </p>
          <h2 className={classes.galleryTitle}>{primary.name}</h2>
          <Link className={classes.galleryDetailLink} to={primary.detailHref}
            aria-label={t('ui.collection.details-aria', 'Xem chi tiết {name}', { name: primary.name })}>
            {t('ui.collection.details', 'Xem chi tiết')} <IconArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        {canSlide && <div className={classes.galleryControls} role="group"
          aria-label={t('ui.home.gallery.controls', 'Điều khiển trình chiếu hiện vật')}>
          <ActionIcon variant="default" size={44} radius="xl" className={classes.galleryControl} onClick={() => go('prev')}
            aria-label={t('ui.home.gallery.previous', 'Ảnh trước')}>
            <IconChevronLeft size={20} aria-hidden="true" />
          </ActionIcon>
          {!reducedMotion && <ActionIcon variant="default" size={44} radius="xl" className={classes.galleryControl}
            onClick={() => setUserPaused((paused) => !paused)} aria-pressed={userPaused}
            aria-label={userPaused ? t('ui.home.gallery.play', 'Tiếp tục trình chiếu') : t('ui.home.gallery.pause', 'Tạm dừng trình chiếu')}>
            {userPaused ? <IconPlayerPlay size={18} aria-hidden="true" /> : <IconPlayerPause size={18} aria-hidden="true" />}
          </ActionIcon>}
          <ActionIcon variant="default" size={44} radius="xl" className={classes.galleryControl} onClick={() => go('next')}
            aria-label={t('ui.home.gallery.next', 'Ảnh tiếp theo')}>
            <IconChevronRight size={20} aria-hidden="true" />
          </ActionIcon>
          <span className={classes.galleryDots} aria-hidden="true">
            {exhibits.map((exhibit) => (
              <span key={exhibit.key} className={classes.galleryDot} data-active={exhibit.key === primary.key || undefined} />
            ))}
          </span>
        </div>}
      </>}
    </div>
  );
}
