import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ActionIcon, Alert, Anchor, Button, Drawer, FileButton, Group, Loader, Modal, Stack, Text, Textarea, TextInput,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconArrowLeft, IconChecks, IconExternalLink, IconEye, IconPhotoPlus, IconSend, IconTrash, IconWorldOff, IconX,
} from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiException } from '@/core/api/api-error';
import { handleCmsError, cmsErrorMessage } from '@/core/api/cms-error';
import { useAuth } from '@/core/auth/use-auth';
import { PERMISSIONS } from '@/core/auth/permissions';
import { notify, confirmAction } from '@/shared/components/feedback';
import { BlockEditor } from '@/shared/components/editor/BlockEditor';
import type { ImageUploader } from '@/shared/components/editor/PostImage';
import { PostContent } from '@/shared/components/posts/PostContent';
import { mediaService } from '@/services/media.service';
import { postsService, type AdminPost, type PostDoc, type PostInput } from '@/services/posts.service';
import { PostStateBadge } from './PostsPage';
import classes from './PostEditorPage.module.css';

const EMPTY: PostDoc = { type: 'doc', content: [{ type: 'paragraph' }] };
const AUTOSAVE_MS = 2500;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TITLE_REQUIRED = 'Bài viết cần có tiêu đề';
const DRAFT_NOT_SAVED = new Error('Chưa lưu được bản nháp');
const DRAFT_CHANGED = new Error('Bài vừa thay đổi trong khi lưu. Vui lòng thử lại.');

function validateSlug(slug: string, isExisting: boolean): string | null {
  if (!slug && !isExisting) return null;
  if (!slug) return 'Đường dẫn không được để trống';
  if (slug.length > 120) return 'Đường dẫn tối đa 120 ký tự';
  return SLUG.test(slug) ? null : 'Chỉ chữ thường không dấu, số và dấu gạch ngang';
}

interface Draft {
  title: string;
  slug: string;
  excerpt: string;
  content: PostDoc;
  coverMediaId: string | null;
}

type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

const fromPost = (post: AdminPost): Draft => ({
  title: post.title, slug: post.slug, excerpt: post.excerpt ?? '', content: post.content, coverMediaId: post.coverMediaId,
});

const uploadImage: ImageUploader = async (file) => {
  const item = await mediaService.upload(file, { kind: 'image' });
  return { mediaId: item.id, src: item.url ?? URL.createObjectURL(file), width: item.width, height: item.height };
};

function savedLabel(status: SaveStatus, at: Date | null): string {
  if (status === 'saving') return 'Đang lưu…';
  if (status === 'dirty') return 'Có thay đổi chưa lưu';
  if (status === 'error') return 'Chưa lưu được';
  if (at) return `Đã lưu lúc ${at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
  return '';
}

/**
 * Soạn/sửa bài. `/admin/posts/new` chưa có bài trên server: lần lưu đầu (khi đã có tiêu đề) tạo bài rồi
 * đổi URL sang `/admin/posts/:id` — cùng một route nên trình soạn thảo không bị dựng lại.
 */
export function PostEditorPage() {
  const { id: routeId = 'new' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const [postId, setPostId] = useState<string | null>(routeId === 'new' ? null : routeId);
  const canEdit = postId ? hasPermission(PERMISSIONS.POST_UPDATE) : hasPermission(PERMISSIONS.POST_CREATE);
  const [draft, setDraft] = useState<Draft | null>(routeId === 'new' ? { title: '', slug: '', excerpt: '', content: EMPTY, coverMediaId: null } : null);
  const [post, setPost] = useState<AdminPost | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [editorKey, setEditorKey] = useState(routeId);
  const [preview, previewCtl] = useDisclosure(false);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [titleRequired, setTitleRequired] = useState(false);
  const titleInput = useRef<HTMLTextAreaElement>(null);
  const version = useRef(0);
  const saving = useRef<Promise<AdminPost | null> | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const postIdRef = useRef(postId);
  postIdRef.current = postId;
  const slugTouchedRef = useRef(slugTouched);
  slugTouchedRef.current = slugTouched;

  // Đổi sang bài khác qua URL (không phải do vừa tạo bài) → nạp lại từ đầu.
  useEffect(() => {
    const next = routeId === 'new' ? null : routeId;
    if (next === postIdRef.current) return;
    setPostId(next);
    setPost(null);
    setDraft(next ? null : { title: '', slug: '', excerpt: '', content: EMPTY, coverMediaId: null });
    setCoverUrl(null);
    setSlugTouched(false);
    setTitleRequired(false);
    setStatus('idle');
    setEditorKey(routeId);
  }, [routeId]);

  const loaded = useQuery({
    queryKey: ['posts', 'detail', postId],
    queryFn: () => postsService.get(postId!),
    enabled: !!postId && !draft,
    staleTime: Infinity,
    gcTime: 0,
  });
  useEffect(() => {
    if (!loaded.data || draft) return;
    setPost(loaded.data);
    setDraft(fromPost(loaded.data));
    setCoverUrl(loaded.data.coverUrl);
  }, [loaded.data, draft]);

  const update = useCallback((patch: Partial<Draft>) => {
    version.current += 1;
    setDraft((d) => (d ? { ...d, ...patch } : d));
    if (patch.title?.trim()) setTitleRequired(false);
    setStatus('dirty');
  }, []);

  /** Lưu ngay bản hiện tại (gộp các lần gọi chồng nhau). Trả về bài đã lưu hoặc null nếu chưa đủ điều kiện/lỗi. */
  const save = useCallback(async ({ auto = false } = {}): Promise<AdminPost | null> => {
    if (!canEdit) return null;
    while (saving.current) await saving.current;
    const d = draftRef.current;
    if (!d) return null;
    if (!d.title.trim()) {
      setTitleRequired(true);
      setStatus((current) => (current === 'idle' ? current : 'error'));
      // Tự lưu chỉ báo, không giật con trỏ của người đang gõ nội dung.
      if (!auto) titleInput.current?.focus();
      return null;
    }
    const slugError = slugTouchedRef.current ? validateSlug(d.slug, !!postIdRef.current) : null;
    if (slugError) { setStatus('error'); notify.error(slugError); return null; }
    const sent = version.current;
    const input: PostInput = {
      title: d.title.trim(), excerpt: d.excerpt.trim() || null, content: d.content, coverMediaId: d.coverMediaId,
      ...(slugTouchedRef.current && SLUG.test(d.slug) ? { slug: d.slug } : {}),
    };
    setStatus('saving');
    const run = (async () => {
      try {
        const id = postIdRef.current;
        const saved = id ? await postsService.update(id, input) : await postsService.create({ ...input, title: input.title! });
        if (!id) {
          setPostId(saved.id);
          postIdRef.current = saved.id;
          navigate(`/admin/posts/${saved.id}`, { replace: true });
        }
        setPost(saved);
        if (!slugTouchedRef.current) setDraft((cur) => (cur ? { ...cur, slug: saved.slug } : cur));
        setSavedAt(new Date());
        setStatus(version.current === sent ? 'saved' : 'dirty');
        void queryClient.invalidateQueries({ queryKey: ['posts', 'list'] });
        void queryClient.invalidateQueries({ queryKey: ['posts', 'counts'] });
        return saved;
      } catch (error) {
        setStatus('error');
        handleCmsError(error);
        return null;
      } finally {
        saving.current = null;
      }
    })();
    saving.current = run;
    return run;
  }, [navigate, queryClient, canEdit]);

  // Tự lưu sau khi ngừng gõ.
  useEffect(() => {
    if (status !== 'dirty') return;
    const timer = window.setTimeout(() => void save({ auto: true }), AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }, [status, draft, save]);

  // Ctrl/Cmd+S lưu ngay; cảnh báo khi rời trang còn thay đổi chưa lưu.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void save(); }
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (status === 'dirty' || status === 'saving' || status === 'error') { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onLeave);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onLeave); };
  }, [save, status]);

  const transition = useMutation({
    mutationFn: async (action: 'submit' | 'publish' | 'unpublish' | { reject: string }) => {
      // Không gửi PATCH cho người chỉ có quyền kiểm duyệt. Nếu có sửa, phải lưu
      // thành công bản mới nhất trước khi gửi duyệt/xuất bản, không dùng id bản cũ.
      let id = postIdRef.current;
      if (canEdit && (!id || status === 'dirty' || status === 'saving' || status === 'error')) {
        const sent = version.current;
        const saved = await save();
        if (!saved) throw DRAFT_NOT_SAVED;
        if (version.current !== sent) throw DRAFT_CHANGED;
        id = saved.id;
      }
      if (!id) throw DRAFT_NOT_SAVED;
      if (typeof action === 'object') return postsService.reject(id, action.reject);
      return postsService[action](id);
    },
    onSuccess: (saved, action) => {
      setPost(saved);
      setRejecting(null);
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      const message = typeof action === 'object' ? 'Đã trả bài về cho tác giả'
        : action === 'submit' ? 'Đã gửi bài cho người duyệt'
          : action === 'publish' ? 'Bài đã được xuất bản' : 'Đã gỡ bài khỏi trang khách';
      notify.success(message);
    },
    onError: (error) => {
      if (error === DRAFT_NOT_SAVED) return; // save() đã thông báo lỗi cụ thể.
      if (error === DRAFT_CHANGED) notify.error(error.message);
      else handleCmsError(error);
    },
  });

  const remove = () => confirmAction({
    title: 'Xóa bài viết?',
    message: 'Bài sẽ bị xóa khỏi CMS và trang khách (nếu đang hiển thị). Ảnh vẫn còn trong thư viện media.',
    confirmLabel: 'Xóa bài',
    danger: true,
    onConfirm: async () => {
      try {
        if (postIdRef.current) await postsService.remove(postIdRef.current);
        version.current = 0;
        setStatus('idle');
        void queryClient.invalidateQueries({ queryKey: ['posts'] });
        notify.success('Đã xóa bài viết');
        navigate('/admin/posts');
      } catch (error) {
        handleCmsError(error);
      }
    },
  });

  const onCover = async (file: File | null) => {
    if (!file) return;
    setCoverUploading(true);
    try {
      const item = await mediaService.upload(file, { kind: 'image' });
      setCoverUrl(item.url ?? URL.createObjectURL(file));
      update({ coverMediaId: item.id });
    } catch (error) {
      handleCmsError(error);
    } finally {
      setCoverUploading(false);
    }
  };

  const onEditorError = useCallback((message: string) => notify.error(message), []);
  const onContent = useCallback((content: PostDoc) => update({ content }), [update]);

  const state = post?.state ?? 'draft';
  const changed = post ? post.hasUnpublishedChanges || status === 'dirty' || status === 'saving' || status === 'error' : true;
  const busy = transition.isPending;
  const slugError = draft && slugTouched ? validateSlug(draft.slug, !!postId) : null;

  const previewDoc = useMemo(() => draft?.content ?? EMPTY, [draft?.content]);

  if (loaded.isError) {
    return (
      <Alert color="red" title="Không mở được bài viết" icon={<IconX size={16} />}>
        {loaded.error instanceof ApiException ? cmsErrorMessage(loaded.error.status, loaded.error.message) : 'Có lỗi xảy ra'} — <Anchor component={Link} to="/admin/posts">về danh sách</Anchor>
      </Alert>
    );
  }
  if (!draft) return <Group justify="center" py={80}><Loader size="sm" /></Group>;

  return (
    <div className={classes.page}>
      <header className={classes.bar}>
        <Group gap="xs" wrap="nowrap" miw={0}>
          <ActionIcon component={Link} to="/admin/posts" variant="subtle" color="gray" aria-label="Về danh sách bài viết" title="Về danh sách">
            <IconArrowLeft size={18} />
          </ActionIcon>
          {post && <PostStateBadge post={{ ...post, hasUnpublishedChanges: changed }} />}
          <Text size="xs" c={status === 'error' ? undefined : 'dimmed'} className={classes.saved} data-status={status} aria-live="polite">{titleRequired && status === 'error' ? 'Chưa lưu được: bài viết cần có tiêu đề' : savedLabel(status, savedAt)}</Text>
        </Group>
        <Group gap={8} wrap="nowrap">
          <Button variant="subtle" color="gray" leftSection={<IconEye size={16} />} onClick={previewCtl.open}>Xem trước</Button>
          {post?.live && (
            <Button variant="subtle" color="gray" component="a" href={`/posts/${post.slug}`} target="_blank" rel="noopener"
              leftSection={<IconExternalLink size={16} />}>Xem trên trang</Button>
          )}
          {canEdit && (
            <Button variant="default" onClick={() => void save()} loading={status === 'saving'} disabled={busy || !!slugError}>
              Lưu nháp
            </Button>
          )}
          {hasPermission(PERMISSIONS.POST_SUBMIT) && (state === 'draft' || state === 'rejected') && !hasPermission(PERMISSIONS.POST_PUBLISH) && (
            <Button leftSection={<IconSend size={16} />} loading={busy} disabled={!!slugError || (post?.live && !changed)}
              onClick={() => transition.mutate('submit')}>Gửi duyệt</Button>
          )}
          {hasPermission(PERMISSIONS.POST_PUBLISH) && (state !== 'published' || changed) && (
            <Button color="teal" leftSection={<IconChecks size={16} />} loading={busy} disabled={!!slugError}
              onClick={() => transition.mutate('publish')}>{post?.live ? 'Cập nhật bản đăng' : 'Xuất bản'}</Button>
          )}
        </Group>
      </header>

      {post?.state === 'rejected' && post.reviewNote && (
        <Alert color="red" variant="light" title="Người duyệt yêu cầu sửa" mb="md">{post.reviewNote}</Alert>
      )}
      {post?.state === 'in_review' && hasPermission(PERMISSIONS.POST_REJECT) && (
        <Alert color="yellow" variant="light" mb="md" title="Bài đang chờ duyệt">
          <Group justify="space-between" gap="xs">
            <Text size="sm">{post.author ? `${post.author.displayName} đã gửi bài này.` : 'Bài đã được gửi duyệt.'} Đọc kỹ rồi xuất bản hoặc trả về kèm góp ý.</Text>
            <Button size="xs" variant="light" color="red" onClick={() => setRejecting('')}>Trả về cho tác giả</Button>
          </Group>
        </Alert>
      )}

      <div className={classes.layout}>
        <main className={classes.paper}>
          <Textarea
            ref={titleInput}
            classNames={{ input: classes.title }}
            variant="unstyled"
            autosize
            minRows={1}
            maxLength={200}
            placeholder="Tiêu đề bài viết"
            aria-label="Tiêu đề"
            value={draft.title}
            error={titleRequired ? TITLE_REQUIRED : null}
            readOnly={!canEdit || busy}
            onChange={(event) => update({ title: event.currentTarget.value.replace(/\n/g, ' ') })}
          />
          <BlockEditor key={editorKey} initialContent={draft.content} onChange={onContent} upload={uploadImage}
            onError={onEditorError} editable={canEdit && !busy} />
        </main>

        <aside className={classes.side} aria-label="Cài đặt bài viết">
          <section>
            <h3>Ảnh bìa</h3>
            <div className={classes.cover} data-empty={!coverUrl || undefined}>
              {coverUrl ? <img src={coverUrl} alt="" /> : <Text size="xs" c="dimmed">Ảnh hiện ở danh sách bài và đầu bài</Text>}
              {coverUploading && <Loader size="sm" className={classes.coverLoader} />}
            </div>
            {canEdit && (
              <Group gap={6} mt={8}>
                <FileButton accept="image/jpeg,image/png,image/webp,image/avif" onChange={(file) => void onCover(file)}>
                  {(props) => <Button {...props} size="xs" variant="default" leftSection={<IconPhotoPlus size={14} />}>{coverUrl ? 'Đổi ảnh' : 'Chọn ảnh'}</Button>}
                </FileButton>
                {coverUrl && <Button size="xs" variant="subtle" color="gray" onClick={() => { setCoverUrl(null); update({ coverMediaId: null }); }}>Bỏ ảnh</Button>}
              </Group>
            )}
          </section>

          <section>
            <h3>Tóm tắt</h3>
            <Textarea autosize minRows={3} maxRows={8} maxLength={400} readOnly={!canEdit || busy} value={draft.excerpt}
              placeholder="Để trống: tự lấy đoạn đầu bài" aria-label="Tóm tắt"
              onChange={(event) => update({ excerpt: event.currentTarget.value })}
              description={`${draft.excerpt.length}/400`} />
          </section>

          <section>
            <h3>Đường dẫn</h3>
            <TextInput leftSection={<Text size="xs" c="dimmed">/posts/</Text>} leftSectionWidth={52} value={draft.slug}
              readOnly={!canEdit || busy} maxLength={120} error={slugError} placeholder="tu-dong-theo-tieu-de" aria-label="Đường dẫn"
              onChange={(event) => { setSlugTouched(true); update({ slug: event.currentTarget.value.toLowerCase() }); }} />
          </section>

          {post && (
            <section className={classes.meta}>
              <h3>Thông tin</h3>
              <dl>
                {post.author && <><dt>Tác giả</dt><dd>{post.author.displayName}</dd></>}
                {post.publishedAt && <><dt>Đăng lần đầu</dt><dd>{new Date(post.publishedAt).toLocaleDateString('vi-VN')}</dd></>}
                <dt>Thời gian đọc</dt><dd>{post.readingMinutes} phút</dd>
                <dt>Lượt đọc · tim · bình luận</dt><dd>{post.viewCount} · {post.likeCount} · {post.commentCount}</dd>
              </dl>
            </section>
          )}

          {post && (
            <section className={classes.danger}>
              {post.live && hasPermission(PERMISSIONS.POST_PUBLISH) && (
                <Button size="xs" variant="subtle" color="orange" leftSection={<IconWorldOff size={14} />} loading={busy}
                  onClick={() => confirmAction({
                    title: 'Gỡ bài khỏi trang khách?', message: 'Khách sẽ không đọc được bài nữa; bài quay về nháp để sửa.',
                    confirmLabel: 'Gỡ bài', danger: true, onConfirm: () => transition.mutate('unpublish'),
                  })}>Gỡ khỏi trang khách</Button>
              )}
              {hasPermission(PERMISSIONS.POST_DELETE) && (
                <Button size="xs" variant="subtle" color="red" leftSection={<IconTrash size={14} />} onClick={remove}>Xóa bài</Button>
              )}
            </section>
          )}
        </aside>
      </div>

      <Drawer opened={preview} onClose={previewCtl.close} position="right" size="min(980px, 100%)" title="Xem trước như khách đọc"
        classNames={{ body: classes.previewBody }}>
        <article className={classes.preview}>
          {coverUrl && <img className={classes.previewCover} src={coverUrl} alt="" />}
          <h1>{draft.title || 'Chưa có tiêu đề'}</h1>
          {draft.excerpt.trim() && <p className={classes.previewLede}>{draft.excerpt}</p>}
          <PostContent doc={previewDoc} />
        </article>
      </Drawer>

      <Modal opened={rejecting !== null} onClose={() => setRejecting(null)} title="Trả bài về cho tác giả" centered>
        <Stack gap="md">
          <Textarea data-autofocus autosize minRows={3} maxLength={1000} label="Góp ý cần sửa" required
            value={rejecting ?? ''} onChange={(event) => setRejecting(event.currentTarget.value)} />
          <Group justify="flex-end" gap="xs">
            <Button variant="default" onClick={() => setRejecting(null)}>Hủy</Button>
            <Button color="red" loading={busy} disabled={!rejecting?.trim()}
              onClick={() => transition.mutate({ reject: rejecting!.trim() })}>Trả về</Button>
          </Group>
        </Stack>
      </Modal>
    </div>
  );
}
