import { Container, Title } from '@mantine/core';
import { IconArrowRight, IconArrowUpRight, IconCube, IconHeadphones } from '@tabler/icons-react';
import type { CSSProperties, PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import galleryImage from '@/assets/aura-gallery.webp';
import galleryImageSmall from '@/assets/aura-gallery-small.webp';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { localizeRoom } from '@/helpers/localizeExhibit';
import { useHomeHeroSlides } from '@/hooks/useHomeHeroSlides';
import { usePageTitle, useSocialMeta } from '@/hooks/usePageTitle';
import { useMuseumRooms } from '@/hooks/useMuseumRooms';
import { LOCALES } from '@/services/translations.service';
import { HomeExhibitGallery } from './HomeExhibitGallery';
import { HomeFeaturedExhibits } from './HomeFeaturedExhibits';
import classes from './HomePage.module.css';

/** Chữ "di sản" bằng các ngôn ngữ trang hỗ trợ: chỉ để trang trí dải chữ chạy. */
const MARQUEE_WORDS = ['Di sản', 'Heritage', 'Patrimoine', '遗产', '유산', '遺産'];

/** Ánh sáng theo con trỏ trên thẻ: ghi vị trí chuột vào biến CSS, không re-render React. */
function trackSpotlight(event: PointerEvent<HTMLElement>) {
  const card = event.currentTarget;
  const rect = card.getBoundingClientRect();
  card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
  card.style.setProperty('--my', `${event.clientY - rect.top}px`);
}

/** Tách tiêu đề thành từng từ để chạy hiệu ứng hiện lần lượt; từ cuối được nhấn nghiêng màu vàng đồng. */
function HeroTitle({ text }: { text: string }) {
  const words = text.trim().split(/\s+/);
  return words.map((word, index) => (
    <span key={`${word}-${index}`} className={index === words.length - 1 ? classes.titleAccent : classes.titleWord}
      style={{ '--i': index } as CSSProperties}>
      {word}{index < words.length - 1 ? ' ' : ''}
    </span>
  ));
}

export function HomePage() {
  const { locale, t } = usePublicLocale();
  const { rooms, room, selectedRoom } = useMuseumRooms(null);
  const detail = rooms.isSuccess && selectedRoom && room.isSuccess ? room.data : undefined;
  const featured = detail ? [...detail.exhibits]
    .sort((left, right) => left.displayOrder - right.displayOrder || left.id.localeCompare(right.id))
    .slice(0, 3) : [];
  const heroSlides = useHomeHeroSlides({ rooms, room, selectedRoom });
  const collectionLabel = t('ui.home.cta.collection', 'Xem Danh mục Bộ sưu tập');
  const roomList = rooms.isSuccess ? rooms.data.map((item) => localizeRoom(item, locale)) : [];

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
            <p className={classes.heroEyebrow} data-motion="enter">
              <span className={classes.heroEyebrowLine} aria-hidden="true" />
              {t('ui.home.hero.eyebrow', 'Bảo tàng số · Mở cửa mọi lúc')}
            </p>
            <Title order={1} id="home-title" className={classes.title}>
              <HeroTitle text={t('ui.home.title.first', 'Chạm vào di sản.')} />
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
          <dl className={classes.heroStats} data-motion="enter" data-motion-delay="2">
            {roomList.length > 0 && <div>
              <dt>{t('ui.home.stats.rooms', 'Phòng trưng bày ảo')}</dt>
              <dd>{String(roomList.length).padStart(2, '0')}</dd>
            </div>}
            <div>
              <dt>{t('ui.home.stats.languages', 'Ngôn ngữ')}</dt>
              <dd>{String(LOCALES.length).padStart(2, '0')}</dd>
            </div>
            <div>
              <dt>{t('ui.home.stats.modes', 'Cách tham quan')}</dt>
              <dd>3D<span aria-hidden="true">·</span>2D</dd>
            </div>
          </dl>
          <span className={classes.scrollCue} aria-hidden="true">
            {t('ui.home.scroll', 'Cuộn để khám phá')}
            <span className={classes.scrollCueLine} />
          </span>
        </div>
        <HomeExhibitGallery exhibits={rooms.isSuccess && room.isSuccess ? heroSlides : []} />
      </section>

      <section className={classes.featured} aria-labelledby="featured-title">
        <Container size={1440}>
          <div className={classes.sectionHead} data-motion="reveal">
            <span className={classes.sectionIndex} aria-hidden="true">01</span>
            <div className={classes.featuredHeader}>
              <p className={classes.eyebrow}>{t('ui.home.featured.eyebrow', 'Từ bộ sưu tập')}</p>
              <Title order={2} id="featured-title" className={classes.sectionTitle}>{t('ui.home.featured.title', 'Hiện vật nổi bật')}</Title>
              <p className={classes.featuredIntro}>{t('ui.home.featured.description', 'Một số hiện vật theo thứ tự trưng bày')}</p>
            </div>
          </div>
          <HomeFeaturedExhibits rooms={rooms} room={room} detail={detail} exhibits={featured} />
        </Container>
      </section>

      <div className={classes.marquee} aria-hidden="true">
        <div className={classes.marqueeTrack}>
          {[0, 1].map((copy) => (
            <span key={copy} className={classes.marqueeGroup}>
              {MARQUEE_WORDS.map((word, index) => (
                <span key={word} className={index % 2 ? classes.marqueeSolid : classes.marqueeOutline}>{word}<i>✦</i></span>
              ))}
            </span>
          ))}
        </div>
      </div>

      {roomList.length > 0 && <section className={classes.rooms} aria-labelledby="rooms-title">
        <Container size={1440}>
          <div className={classes.sectionHead} data-motion="reveal">
            <span className={classes.sectionIndex} aria-hidden="true">02</span>
            <div>
              <p className={classes.eyebrow}>{t('ui.home.rooms.eyebrow', 'Chỉ mục triển lãm')}</p>
              <Title order={2} id="rooms-title" className={classes.sectionTitle}>{t('ui.home.rooms.title', 'Các phòng trưng bày')}</Title>
            </div>
          </div>
          <ol className={classes.roomList}>
            {roomList.map((item, index) => (
              <li key={item.id} data-motion="reveal">
                <Link to={`/collection?${new URLSearchParams({ room: item.slug })}`} className={classes.roomRow}>
                  <span className={classes.roomNumber} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <span className={classes.roomName}>{item.name}</span>
                  {item.description && <span className={classes.roomDescription}>{item.description}</span>}
                  <span className={classes.roomArrow} aria-hidden="true"><IconArrowUpRight size={26} stroke={1.5} /></span>
                </Link>
              </li>
            ))}
          </ol>
        </Container>
      </section>}

      <section className={classes.immersive} aria-labelledby="immersive-title">
        <Container size={1440}>
          <div className={classes.sectionHead} data-motion="reveal">
            <span className={classes.sectionIndex} aria-hidden="true">{roomList.length > 0 ? '03' : '02'}</span>
            <div>
              <Title order={2} id="immersive-title" className={classes.immersiveTitle}>
                {t('ui.home.story.title', 'Hai cách khám phá di sản')}
              </Title>
              <p className={classes.immersiveIntro}>
                {t('ui.home.story.intro', 'Chọn tham quan 3D hoặc xem bộ sưu tập hiện vật ở dạng 2D.')}
              </p>
            </div>
          </div>
          <ul className={classes.storyPoints}>
            <li className={`${classes.storyCard} ${classes.storyCardImage}`} onPointerMove={trackSpotlight} data-motion="reveal">
              <img className={classes.storyArtwork} src={galleryImageSmall} alt="" width={780} height={439} loading="lazy" />
              <span className={classes.storyIcon}><IconCube size={26} stroke={1.5} aria-hidden="true" /></span>
              <h3 className={classes.storyPointTitle}>{t('ui.home.story.tour.title', 'Tham quan trong không gian 3D')}</h3>
              <p className={classes.storyPointText}>{t('ui.home.story.tour.text', 'Khám phá các phòng và hiện vật qua trang Tham quan 3D.')}</p>
              <Link to="/tour" className={classes.ctaPrimary}>
                <IconCube size={18} aria-hidden="true" />
                {t('ui.home.story.cta.tour', 'Vào tham quan 3D')}
              </Link>
            </li>
            <li className={classes.storyCard} onPointerMove={trackSpotlight} data-motion="reveal">
              <span className={classes.storyIcon}><IconHeadphones size={26} stroke={1.5} aria-hidden="true" /></span>
              <span className={classes.storyWave} aria-hidden="true">
                {Array.from({ length: 28 }, (_, index) => <i key={index} style={{ '--i': index, '--h': `${22 + ((index * 37) % 76)}%` } as CSSProperties} />)}
              </span>
              <h3 className={classes.storyPointTitle}>{t('ui.home.story.audio.title', 'Lắng nghe thuyết minh')}</h3>
              <p className={classes.storyPointText}>{t('ui.home.story.audio.text', 'Một số hiện vật có thuyết minh âm thanh trên trang chi tiết.')}</p>
              <Link to="/collection" className={classes.textLink}>
                {t('ui.home.story.cta.collection', 'Xem bộ sưu tập 2D')}
                <IconArrowRight size={18} aria-hidden="true" />
              </Link>
            </li>
          </ul>
        </Container>
      </section>
    </div>
  );
}
