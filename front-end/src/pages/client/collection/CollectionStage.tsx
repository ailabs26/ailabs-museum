import { Title } from '@mantine/core';
import { IconArrowUpRight } from '@tabler/icons-react';
import { useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { IMAGE_SIZES, imageSrcSet, smallestImageUrl } from '@/shared/components/media/responsive-image';
import type { RoomDetail } from '@/validations/roomSchema';
import classes from './CollectionStage.module.css';

type Exhibit = RoomDetail['exhibits'][number];
type Lit = Exhibit & { image: NonNullable<Exhibit['image']> };

/** Tải trước ảnh lớn khi khách vừa chạm tới thumbnail, để ánh sáng mở ra ngay lúc bấm. */
function preload({ image }: Lit) {
  const loader = new Image();
  loader.referrerPolicy = 'no-referrer';
  loader.sizes = IMAGE_SIZES.hero;
  loader.srcset = imageSrcSet(image.url, image) ?? '';
  loader.src = image.url;
}

/** Từ cuối đi liền mũi tên để mũi tên không rớt xuống dòng một mình. */
function StageName({ name }: { name: string }) {
  const cut = name.trimEnd().lastIndexOf(' ') + 1;
  return <>{name.slice(0, cut)}<span className={classes.nameEnd}>{name.slice(cut)}<IconArrowUpRight stroke={1.2} aria-hidden="true" /></span></>;
}

/** Một lớp ánh sáng: ảnh hiện vật tan viền vào nền, nền là chính ảnh đó phóng to và làm mờ. */
function StageLayer({ exhibit, onSettled }: { exhibit: Lit; onSettled?: () => void }) {
  const [isReady, setIsReady] = useState(false);
  const { image } = exhibit;
  const srcSet = imageSrcSet(image.url, image);
  const ratio = image.width && image.height ? image.width / image.height : 4 / 3;
  return (
    // Chỉ mở sáng khi ảnh đã tải xong (hoặc lỗi), để lớp cũ không bị thay bằng khung đen.
    <div className={classes.layer} data-ready={isReady || undefined}
      onAnimationEnd={(event) => { if (event.target === event.currentTarget) onSettled?.(); }}>
      <img className={classes.ambient} src={smallestImageUrl(image.url, image)} alt="" referrerPolicy="no-referrer" />
      <div className={classes.art}>
        <img className={classes.photo} style={{ '--ratio': ratio } as CSSProperties}
          sizes={srcSet ? IMAGE_SIZES.hero : undefined} srcSet={srcSet} src={image.url} alt="" referrerPolicy="no-referrer"
          fetchPriority="high" onLoad={() => setIsReady(true)} onError={() => setIsReady(true)} />
      </div>
    </div>
  );
}

/**
 * Sân khấu mở đầu trang Bộ sưu tập: một hiện vật được chiếu sáng gần kín màn hình.
 * Chọn ảnh nhỏ thì ánh sáng mở ra từ đúng vị trí ảnh đó. `isCompact` (đang tìm kiếm) thu gọn để lộ kết quả.
 */
export function CollectionStage({ room, exhibits, countLabel, isCompact, actions }: {
  room: RoomDetail;
  exhibits: readonly Exhibit[];
  countLabel: string;
  isCompact: boolean;
  actions: ReactNode;
}) {
  const { t } = usePublicLocale();
  const lit = exhibits.filter((item): item is Lit => item.image !== null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [settledId, setSettledId] = useState<string | null>(null);
  const active = lit.find((item) => item.id === activeId) ?? lit[0];
  const settled = settledId === active?.id ? undefined : lit.find((item) => item.id === settledId);
  const hasArt = Boolean(active) && !isCompact;

  /** Ghi thẳng vào biến CSS để ánh sáng theo con trỏ mà không re-render React. */
  const followPointer = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return;
    const stage = event.currentTarget;
    const rect = stage.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    stage.style.setProperty('--mx', `${x * 100}%`);
    stage.style.setProperty('--my', `${y * 100}%`);
    stage.style.setProperty('--shift-x', String(0.5 - x));
    stage.style.setProperty('--shift-y', String(0.5 - y));
  };
  const select = (thumb: HTMLElement, id: string) => {
    const stage = thumb.closest('section')!;
    const from = thumb.getBoundingClientRect();
    const rect = stage.getBoundingClientRect();
    stage.style.setProperty('--ox', `${from.left + from.width / 2 - rect.left}px`);
    stage.style.setProperty('--oy', `${from.top + from.height / 2 - rect.top}px`);
    setActiveId(id);
  };

  return (
    <section className={classes.stage} data-stage data-art={hasArt || undefined} aria-labelledby="collection-room-title"
      onPointerMove={hasArt ? followPointer : undefined}>
      {hasArt && active && <div className={classes.scene} aria-hidden="true">
        {settled && <StageLayer key={settled.id} exhibit={settled} />}
        <StageLayer key={active.id} exhibit={active} onSettled={() => setSettledId(active.id)} />
      </div>}
      <div className={classes.copy}>
        <div className={classes.room}>
          <Title order={2} id="collection-room-title" className={classes.roomTitle}>{room.name}</Title>
          <p id="collection-room-count" className={classes.count}>{countLabel}</p>
        </div>
        {hasArt && active && <Link key={active.id} className={classes.name} data-motion="enter"
          data-long={active.name.length > 26 || undefined}
          to={`/collection/${encodeURIComponent(room.slug)}/exhibits/${encodeURIComponent(active.id)}`}>
          <StageName name={active.name} />
        </Link>}
        <div className={classes.controls}>
          {hasArt && lit.length > 1 && <div className={classes.thumbs} role="group" aria-label={t('ui.collection.grid-aria', 'Hiện vật trong bộ sưu tập')}>
            {lit.map((item) => (
              <button key={item.id} type="button" className={classes.thumb} aria-label={item.name} title={item.name}
                aria-pressed={item.id === active?.id} onPointerEnter={() => preload(item)} onFocus={() => preload(item)}
                onClick={(event) => select(event.currentTarget, item.id)}>
                <img src={smallestImageUrl(item.image.url, item.image)} alt="" referrerPolicy="no-referrer" />
              </button>
            ))}
          </div>}
          <div className={classes.actions}>{actions}</div>
        </div>
      </div>
    </section>
  );
}
