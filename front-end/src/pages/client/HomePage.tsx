import { Container, Title } from '@mantine/core';
import { IconArrowRight, IconCube, IconHeadphones } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import galleryImage from '@/assets/aura-gallery.webp';
import galleryImageSmall from '@/assets/aura-gallery-small.webp';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { useHomeHeroSlides } from '@/hooks/useHomeHeroSlides';
import { usePageTitle, useSocialMeta } from '@/hooks/usePageTitle';
import { useMuseumRooms } from '@/hooks/useMuseumRooms';
import { HomeExhibitGallery } from './HomeExhibitGallery';
import { HomeFeaturedExhibits } from './HomeFeaturedExhibits';
import classes from './HomePage.module.css';

export function HomePage() {
  const { t } = usePublicLocale();
  const { rooms, room, selectedRoom } = useMuseumRooms(null);
  const detail = rooms.isSuccess && selectedRoom && room.isSuccess ? room.data : undefined;
  const featured = detail ? [...detail.exhibits]
    .sort((left, right) => left.displayOrder - right.displayOrder || left.id.localeCompare(right.id))
    .slice(0, 3) : [];
  const heroSlides = useHomeHeroSlides({ rooms, room, selectedRoom });
  const collectionLabel = t('ui.home.cta.collection', 'Xem Danh mục Bộ sưu tập');

  usePageTitle(null);
  useSocialMeta(
    t('ui.meta.home-title', 'Aura Museum — Nghệ thuật và di sản'),
    t('ui.meta.description', 'Khám phá nghệ thuật và di sản cùng Aura Museum. Mỗi hiện vật mở ra một câu chuyện trong không gian bảo tàng số.'),
  );

  return (
    <div className={classes.page}>
      <section className={classes.hero} aria-labelledby="home-title">
        <div className={classes.heroCover} data-motion-depth>
          <img className={classes.coverImage} srcSet={`${galleryImageSmall} 780w, ${galleryImage} 1600w`}
            sizes="100vw" src={galleryImage} width={1600} height={900} alt="" fetchPriority="high" />
          <div className={classes.heroIntro}>
            <Title order={1} id="home-title" className={classes.title} data-motion="enter">
              {t('ui.home.title.first', 'Chạm vào di sản.')}
            </Title>
            <div className={classes.heroActions}>
              <p className={classes.introduction} data-motion="enter" data-motion-delay="1">
                {t('ui.home.intro', 'Khám phá các hiện vật đã xuất bản và chọn cách trải nghiệm phù hợp với bạn.')}
              </p>
              <div className={classes.ctaRow} data-motion="enter" data-motion-delay="2">
                <Link to="/tour" className={classes.ctaPrimary}>
                  <IconCube size={19} aria-hidden="true" />
                  {t('ui.nav.tour', 'Tham quan 3D')}
                </Link>
                <Link to="/collection" className={classes.ctaSecondary}>
                  {collectionLabel === 'Xem Danh mục Bộ sưu tập' ? 'Xem bộ sưu tập' : collectionLabel}
                  <IconArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
        <HomeExhibitGallery exhibits={rooms.isSuccess && room.isSuccess ? heroSlides.slice(0, 3) : []} />
      </section>

      <section className={classes.featured} aria-labelledby="featured-title">
        <Container size={1440}>
          <div className={classes.featuredHeader} data-motion="reveal">
            <p className={classes.eyebrow}>{t('ui.home.featured.eyebrow', 'Từ bộ sưu tập')}</p>
            <Title order={2} id="featured-title" className={classes.sectionTitle}>{t('ui.home.featured.title', 'Hiện vật nổi bật')}</Title>
            <p className={classes.featuredIntro}>{t('ui.home.featured.description', 'Một số hiện vật theo thứ tự trưng bày')}</p>
          </div>
          <HomeFeaturedExhibits rooms={rooms} room={room} detail={detail} exhibits={featured} />
        </Container>
      </section>

      <Container size={1440} className={classes.content}>
        <section className={classes.immersive} aria-labelledby="immersive-title">
          <div className={classes.immersiveGrid}>
            <div className={classes.immersiveCopy} data-motion="reveal">
              <Title order={2} id="immersive-title" className={classes.immersiveTitle}>
                {t('ui.home.story.title', 'Hai cách khám phá di sản')}
              </Title>
              <p className={classes.immersiveIntro}>
                {t('ui.home.story.intro', 'Chọn tham quan 3D hoặc xem bộ sưu tập hiện vật ở dạng 2D.')}
              </p>
              <ul className={classes.storyPoints}>
                <li className={classes.storyPoint}>
                  <IconCube size={22} aria-hidden="true" />
                  <div>
                    <h3 className={classes.storyPointTitle}>{t('ui.home.story.tour.title', 'Tham quan trong không gian 3D')}</h3>
                    <p className={classes.storyPointText}>{t('ui.home.story.tour.text', 'Khám phá các phòng và hiện vật qua trang Tham quan 3D.')}</p>
                  </div>
                </li>
                <li className={classes.storyPoint}>
                  <IconHeadphones size={22} aria-hidden="true" />
                  <div>
                    <h3 className={classes.storyPointTitle}>{t('ui.home.story.audio.title', 'Lắng nghe thuyết minh')}</h3>
                    <p className={classes.storyPointText}>{t('ui.home.story.audio.text', 'Một số hiện vật có thuyết minh âm thanh trên trang chi tiết.')}</p>
                  </div>
                </li>
              </ul>
              <div className={classes.storyActions}>
                <Link to="/tour" className={classes.ctaPrimary}>
                  <IconCube size={18} aria-hidden="true" />
                  {t('ui.home.story.cta.tour', 'Vào tham quan 3D')}
                </Link>
                <Link to="/collection" className={classes.textLink}>
                  {t('ui.home.story.cta.collection', 'Xem bộ sưu tập 2D')}
                  <IconArrowRight size={18} aria-hidden="true" />
                </Link>
              </div>
            </div>
            <img className={classes.storyArtwork} data-motion="reveal" src={galleryImageSmall} alt="" width={780} height={439} loading="lazy" />
          </div>
        </section>
      </Container>
    </div>
  );
}
