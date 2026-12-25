import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { IconArrowLeft, IconCheck, IconHeart, IconHeartFilled, IconMessageCircle, IconShare3 } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiException } from '@/core/api/api-error';
import { usePublicErrorText, usePublicLocale } from '@/core/i18n/public-locale';
import { usePageTitle, useSocialMeta } from '@/hooks/usePageTitle';
import { PostContent } from '@/shared/components/posts/PostContent';
import { publicPostsService, visitorId, type PublicPost } from '@/services/posts.service';
import { formatPostDate } from './PostsListPage';
import classes from './PostsPage.module.css';

const VIEWED_KEY = 'aura.viewedPosts';

/** Mỗi phiên trình duyệt chỉ tính một lượt đọc cho mỗi bài. */
function markViewed(slug: string): boolean {
  try {
    const seen = new Set<string>(JSON.parse(sessionStorage.getItem(VIEWED_KEY) ?? '[]'));
    if (seen.has(slug)) return false;
    seen.add(slug);
    sessionStorage.setItem(VIEWED_KEY, JSON.stringify([...seen].slice(-100)));
    return true;
  } catch {
    return true;
  }
}

export function PostDetailPage() {
  const { slug = '' } = useParams();
  const { locale, t } = usePublicLocale();
  const errorText = usePublicErrorText();
  const queryClient = useQueryClient();
  const me = visitorId();
  const key = ['public-post', slug] as const;

  const post = useQuery({ queryKey: key, queryFn: () => publicPostsService.get(slug, me), retry: false });
  const comments = useQuery({ queryKey: ['public-post-comments', slug], queryFn: () => publicPostsService.comments(slug), enabled: post.isSuccess });

  usePageTitle(post.data?.title ?? t('ui.posts.title', 'Bài viết'));
  useSocialMeta(post.data?.title ?? '', post.data?.excerpt ?? '');

  useEffect(() => {
    if (post.isSuccess && markViewed(slug)) void publicPostsService.view(slug).catch(() => undefined);
  }, [post.isSuccess, slug]);

  const like = useMutation({
    mutationFn: () => publicPostsService.like(slug, me),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<PublicPost>(key);
      if (prev) queryClient.setQueryData<PublicPost>(key, { ...prev, liked: !prev.liked, likeCount: Math.max(0, prev.likeCount + (prev.liked ? -1 : 1)) });
      return { prev };
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) queryClient.setQueryData(key, ctx.prev); },
    onSuccess: (res) => queryClient.setQueryData<PublicPost>(key, (cur) => (cur ? { ...cur, ...res } : cur)),
  });

  const [shared, setShared] = useState(false);
  const share = async () => {
    const url = window.location.href;
    const data = { title: post.data?.title, text: post.data?.excerpt, url };
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) { await navigator.share(data); return; }
      await navigator.clipboard.writeText(url);
      setShared(true);
      window.setTimeout(() => setShared(false), 2200);
    } catch {
      /* người dùng đóng hộp chia sẻ */
    }
  };

  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [trap, setTrap] = useState('');
  const send = useMutation({
    mutationFn: () => publicPostsService.comment(slug, { visitorId: me, authorName: name.trim(), body: body.trim(), website: trap || undefined }),
    onSuccess: () => setBody(''),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !body.trim() || send.isPending) return;
    send.mutate();
  };

  if (post.isLoading) return <div className={classes.page}><div className={classes.articleSkeleton} aria-busy="true" /></div>;
  if (post.isError || !post.data) {
    // Chỉ khi máy chủ trả lời là không có bài (404, hoặc 400 khi đường dẫn sai dạng) mới báo "không tìm thấy";
    // mất mạng hay lỗi máy chủ thì báo không tải được kèm nút Thử lại (issue #384).
    const notFound = !post.isError || (post.error instanceof ApiException && [400, 404].includes(post.error.status));
    return (
      <div className={classes.page}>
        <div className={classes.state} role={notFound ? undefined : 'alert'}>
          <h1>{notFound ? t('ui.posts.not-found', 'Không tìm thấy bài viết') : t('ui.exhibit.load-error', 'Không tải được nội dung')}</h1>
          {!notFound && post.error && <p>{errorText(post.error)}</p>}
          {!notFound && (
            <button type="button" className={classes.retry} disabled={post.isFetching} onClick={() => void post.refetch()}>
              {t('ui.common.retry', 'Thử lại')}
            </button>
          )}
          <p><Link to="/posts">{t('ui.posts.back', 'Về danh sách bài viết')}</Link></p>
        </div>
      </div>
    );
  }

  const p = post.data;
  const minutes = t('ui.posts.reading-minutes', '{n} phút đọc').replace('{n}', String(p.readingMinutes));
  return (
    <article className={classes.article}>
      <header className={classes.articleHead}>
        <Link to="/posts" className={classes.back}><IconArrowLeft size={15} stroke={1.6} aria-hidden="true" />{t('ui.posts.title', 'Bài viết')}</Link>
        <p className={classes.kicker}>{formatPostDate(p.publishedAt, locale)} · {minutes}</p>
        <h1>{p.title}</h1>
        {p.excerpt && <p className={classes.lede}>{p.excerpt}</p>}
        {p.author && <p className={classes.byline}>{t('ui.posts.by', 'Bài viết của')} <strong>{p.author}</strong></p>}
      </header>

      {p.cover && (
        <figure className={classes.hero}>
          <img src={p.cover.url} alt={p.cover.alt ?? ''} width={p.cover.width ?? undefined} height={p.cover.height ?? undefined} fetchPriority="high" />
        </figure>
      )}

      <PostContent doc={p.content} className={classes.body} />

      <div className={classes.actions} role="group" aria-label={t('ui.posts.actions', 'Tương tác với bài viết')}>
        <button type="button" className={classes.like} data-liked={p.liked || undefined} aria-pressed={p.liked}
          onClick={() => like.mutate()} disabled={like.isPending}>
          {p.liked ? <IconHeartFilled size={20} aria-hidden="true" /> : <IconHeart size={20} stroke={1.6} aria-hidden="true" />}
          <span>{p.liked ? t('ui.posts.liked', 'Đã tim') : t('ui.posts.like', 'Tim bài này')}</span>
          <strong>{p.likeCount}</strong>
        </button>
        <button type="button" className={classes.action} onClick={() => void share()}>
          {shared ? <IconCheck size={18} aria-hidden="true" /> : <IconShare3 size={18} stroke={1.6} aria-hidden="true" />}
          <span aria-live="polite">{shared ? t('ui.posts.copied', 'Đã chép đường link') : t('ui.posts.share', 'Chia sẻ')}</span>
        </button>
        <a href="#comments" className={classes.action}>
          <IconMessageCircle size={18} stroke={1.6} aria-hidden="true" />
          <span>{p.commentCount} {t('ui.posts.comments-lower', 'bình luận')}</span>
        </a>
      </div>

      <section id="comments" className={classes.comments} aria-labelledby="comments-title">
        <h2 id="comments-title">{t('ui.posts.comments', 'Bình luận')}</h2>
        {comments.data?.items.length ? (
          <ol className={classes.commentList}>
            {comments.data.items.map((c) => (
              <li key={c.id}>
                <p className={classes.commentHead}><strong>{c.authorName}</strong><time dateTime={c.createdAt}>{formatPostDate(c.createdAt, locale)}</time></p>
                <p className={classes.commentBody}>{c.body}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className={classes.muted}>{t('ui.posts.no-comments', 'Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nghĩ.')}</p>
        )}

        <form className={classes.commentForm} onSubmit={submit} noValidate>
          <h3>{t('ui.posts.leave-comment', 'Để lại bình luận')}</h3>
          <label>
            <span>{t('ui.posts.your-name', 'Tên của bạn')}</span>
            <input value={name} onChange={(e) => setName(e.currentTarget.value)} maxLength={80} required autoComplete="nickname" />
          </label>
          <label>
            <span>{t('ui.posts.your-comment', 'Nội dung bình luận')}</span>
            <textarea value={body} onChange={(e) => setBody(e.currentTarget.value)} maxLength={2000} rows={4} required />
          </label>
          {/* Ô bẫy: người dùng không thấy; bot tự điền sẽ bị bỏ qua lặng lẽ. */}
          <label className={classes.trap} aria-hidden="true">
            Website<input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.currentTarget.value)} />
          </label>
          <div className={classes.formFoot}>
            <small>{t('ui.posts.moderation-note', 'Bình luận sẽ hiển thị sau khi được bảo tàng duyệt.')} <Link to="/privacy">{t('ui.privacy.title', 'Chính sách riêng tư')}</Link></small>
            <button type="submit" disabled={!name.trim() || !body.trim() || send.isPending}>
              {send.isPending ? t('ui.posts.sending', 'Đang gửi…') : t('ui.posts.send', 'Gửi bình luận')}
            </button>
          </div>
          {send.isSuccess && <p className={classes.ok} role="status">{t('ui.posts.sent', 'Cảm ơn bạn! Bình luận đang chờ duyệt.')}</p>}
          {send.isError && <p className={classes.err} role="alert">{send.error instanceof Error ? errorText(send.error) : t('ui.posts.send-error', 'Chưa gửi được bình luận, hãy thử lại.')}</p>}
        </form>
      </section>
    </article>
  );
}
