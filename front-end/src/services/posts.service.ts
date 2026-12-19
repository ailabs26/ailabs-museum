import { http } from '@/core/api/http-client';

/** Tài liệu JSON của trình soạn thảo khối (TipTap). Server làm sạch lại khi lưu. */
export interface PostNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PostNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}
export interface PostDoc extends PostNode {
  type: 'doc';
  content: PostNode[];
}

export type PostState = 'draft' | 'in_review' | 'rejected' | 'published';

export const POST_STATE_LABEL: Record<PostState, string> = {
  draft: 'Nháp',
  in_review: 'Chờ duyệt',
  rejected: 'Bị từ chối',
  published: 'Đã xuất bản',
};

export interface UserBrief { id: string; displayName: string }

export interface AdminPostSummary {
  id: string;
  slug: string;
  title: string;
  state: PostState;
  live: boolean;
  hasUnpublishedChanges: boolean;
  author: UserBrief | null;
  reviewer: UserBrief | null;
  reviewNote: string | null;
  coverUrl: string | null;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  publishedAt: string | null;
}

export interface AdminPost extends AdminPostSummary {
  excerpt: string | null;
  content: PostDoc;
  coverMediaId: string | null;
  readingMinutes: number;
}

export interface PostCounts {
  draft: number;
  in_review: number;
  rejected: number;
  published: number;
  live: number;
  pendingComments: number;
}

export interface PostInput {
  title?: string;
  slug?: string;
  excerpt?: string | null;
  content?: PostDoc;
  coverMediaId?: string | null;
}

export interface ListPostsParams {
  page?: number;
  pageSize?: number;
  state?: PostState;
  live?: boolean;
  q?: string;
}

export type CommentStatus = 'pending' | 'approved' | 'rejected';

export interface AdminComment {
  id: string;
  authorName: string;
  body: string;
  status: CommentStatus;
  createdAt: string;
  moderatedAt: string | null;
  moderatedBy: UserBrief | null;
  post: { id: string; slug: string; title: string } | null;
}

export interface PublicImage { url: string; width: number | null; height: number | null; alt: string | null }

export interface PublicPostCard {
  slug: string;
  title: string;
  excerpt: string;
  cover: PublicImage | null;
  author: string | null;
  publishedAt: string | null;
  readingMinutes: number;
  likeCount: number;
  commentCount: number;
}

export interface PublicPost extends PublicPostCard {
  content: PostDoc;
  viewCount: number;
  liked: boolean;
}

export interface PublicComment { id: string; authorName: string; body: string; createdAt: string }

export interface NewComment { visitorId: string; authorName: string; body: string; website?: string }

/** Bài viết phía CMS. */
export const postsService = {
  list: (params: ListPostsParams) => http.getPage<AdminPostSummary>('/posts', { params }),
  counts: () => http.get<PostCounts>('/posts/counts'),
  get: (id: string) => http.get<AdminPost>(`/posts/${id}`),
  create: (input: PostInput & { title: string }) => http.post<AdminPost>('/posts', input),
  update: (id: string, input: PostInput) => http.patch<AdminPost>(`/posts/${id}`, input),
  submit: (id: string) => http.post<AdminPost>(`/posts/${id}/submit`),
  publish: (id: string) => http.post<AdminPost>(`/posts/${id}/publish`),
  reject: (id: string, note: string) => http.post<AdminPost>(`/posts/${id}/reject`, { note }),
  unpublish: (id: string) => http.post<AdminPost>(`/posts/${id}/unpublish`),
  remove: (id: string) => http.delete<{ id: string }>(`/posts/${id}`),

  comments: (params: { page?: number; pageSize?: number; status?: CommentStatus; postId?: string }) =>
    http.getPage<AdminComment>('/post-comments', { params }),
  approveComment: (id: string) => http.post<AdminComment>(`/post-comments/${id}/approve`),
  rejectComment: (id: string) => http.post<AdminComment>(`/post-comments/${id}/reject`),
  removeComment: (id: string) => http.delete<{ id: string }>(`/post-comments/${id}`),
};

/** Bài viết phía khách (chỉ bản đã xuất bản). */
export const publicPostsService = {
  list: (page = 1, pageSize = 13) => http.getPage<PublicPostCard>('/public/posts', { params: { page, pageSize } }),
  get: (slug: string, visitorId?: string) =>
    http.get<PublicPost>(`/public/posts/${encodeURIComponent(slug)}`, { params: visitorId ? { visitorId } : undefined }),
  like: (slug: string, visitorId: string) =>
    http.post<{ liked: boolean; likeCount: number }>(`/public/posts/${encodeURIComponent(slug)}/like`, { visitorId }),
  view: (slug: string) => http.post<{ ok: true }>(`/public/posts/${encodeURIComponent(slug)}/view`),
  comments: (slug: string, page = 1) =>
    http.getPage<PublicComment>(`/public/posts/${encodeURIComponent(slug)}/comments`, { params: { page, pageSize: 50 } }),
  comment: (slug: string, input: NewComment) =>
    http.post<{ status: CommentStatus }>(`/public/posts/${encodeURIComponent(slug)}/comments`, input),
};

const VISITOR_KEY = 'aura.visitorId';
let sessionVisitorId: string | null = null;

/** Mã thiết bị ẩn danh (ngẫu nhiên, lưu ở trình duyệt) để mỗi máy tim một lần. Không gắn với danh tính. */
export function visitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing && /^[A-Za-z0-9-]{16,64}$/.test(existing)) return existing;
    const created = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    // Chế độ riêng tư chặn localStorage: dùng mã theo phiên trang.
    sessionVisitorId ??= crypto.randomUUID();
    return sessionVisitorId;
  }
}
