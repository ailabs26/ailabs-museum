import { useState } from 'react';
import { Link } from 'react-router-dom';
import { IconHeart, IconMessageCircle } from '@tabler/icons-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { usePageTitle, useSocialMeta } from '@/hooks/usePageTitle';
import { publicPostsService, type PublicPostCard } from '@/services/posts.service';
import classes from './PostsPage.module.css';

const PAGE_SIZE = 13;

export function formatPostDate(iso: string | null, locale: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return new Date(iso).toLocaleDateString('vi-VN');
  }
}

function Card({ post, featured, locale, t }: {
  post: PublicPostCard; featured?: boolean; locale: string; t: (key: string, fallback: string) => string;
}) {
  const minutes = t('ui.posts.reading-minutes', '{n} phút đọc').replace('{n}', String(post.readingMinutes));
  return (
    <article className={classes.card} data-featured={featured || undefined} data-motion="reveal">
      <Link to={`/posts/${post.slug}`} className={classes.cardLink}>
        <span className={classes.cardMedia} data-empty={!post.cover || undefined}>
          {post.cover && (
            <img src={post.cover.url} alt={post.cover.alt ?? ''} loading={featured ? 'eager' : 'lazy'} decoding="async"
              width={post.cover.width ?? undefined} height={post.cover.height ?? undefined} />
          )}
        </span>
        <span className={classes.cardBody}>
          <span className={classes.kicker}>{formatPostDate(post.publishedAt, locale)} · {minutes}</span>
          <h2 className={classes.cardTitle}>{post.title}</h2>
          {post.excerpt && <p className={classes.cardExcerpt}>{post.excerpt}</p>}
          <span className={classes.cardMeta}>
            {post.author && <span>{post.author}</span>}
            <span className={classes.counts}>
              <span aria-label={t('ui.posts.likes', 'Lượt tim')}><IconHeart size={14} stroke={1.6} aria-hidden="true" />{post.likeCount}</span>
              <span aria-label={t('ui.posts.comments', 'Bình luận')}><IconMessageCircle size={14} stroke={1.6} aria-hidden="true" />{post.commentCount}</span>
            </span>
          </span>
        </span>
      </Link>
    </article>
  );
}

/** Tạp chí của bảo tàng: bài mới nhất nổi bật ở đầu, các bài sau xếp lưới. */
export function PostsListPage() {
  const { locale, t } = usePublicLocale();
  const [page, setPage] = useState(1);
  const title = t('ui.posts.title', 'Bài viết');
  usePageTitle(title);
  useSocialMeta(title, t('ui.posts.intro', 'Câu chuyện phía sau hiện vật, ghi chép từ các phòng trưng bày và tin tức của bảo tàng.'));

  const list = useQuery({
    queryKey: ['public-posts', page],
    queryFn: () => publicPostsService.list(page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
  const items = list.data?.items ?? [];
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / PAGE_SIZE)) : 1;
  const [first, ...rest] = items;

  return (
    <div className={classes.page}>
      <header className={classes.masthead}>
        <p className={classes.eyebrow}>Aura Museum</p>
        <h1>{title}</h1>
        <p className={classes.intro}>{t('ui.posts.intro', 'Câu chuyện phía sau hiện vật, ghi chép từ các phòng trưng bày và tin tức của bảo tàng.')}</p>
      </header>

      {list.isLoading && (
        <div className={classes.grid} aria-busy="true" aria-label={t('ui.page.loading', 'Đang tải trang')}>
          {[0, 1, 2].map((i) => <div key={i} className={classes.skeleton} />)}
        </div>
      )}
      {list.isError && (
        <div className={classes.state} role="alert">
          <p>{t('ui.posts.error', 'Chưa tải được bài viết. Hãy thử lại sau.')}</p>
          <button type="button" className={classes.retry} disabled={list.isFetching} onClick={() => void list.refetch()}>
            {t('ui.common.retry', 'Thử lại')}
          </button>
        </div>
      )}
      {list.isSuccess && !items.length && <p className={classes.state}>{t('ui.posts.empty', 'Chưa có bài viết nào. Hãy quay lại sau nhé.')}</p>}

      {first && page === 1 && <Card post={first} featured locale={locale} t={t} />}
      {items.length > 0 && (
        <div className={classes.grid}>
          {(page === 1 ? rest : items).map((post) => <Card key={post.slug} post={post} locale={locale} t={t} />)}
        </div>
      )}

      {pages > 1 && (
        <nav className={classes.pager} aria-label={t('ui.posts.pages', 'Trang bài viết')}>
          <button type="button" disabled={page <= 1} onClick={() => { setPage((p) => p - 1); window.scrollTo({ top: 0 }); }}>
            {t('ui.posts.newer', '← Mới hơn')}
          </button>
          <span>{page} / {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => { setPage((p) => p + 1); window.scrollTo({ top: 0 }); }}>
            {t('ui.posts.older', 'Cũ hơn →')}
          </button>
        </nav>
      )}
    </div>
  );
}
