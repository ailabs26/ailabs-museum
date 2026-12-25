import { z } from 'zod';
import { ApiException } from '@/core/api/api-error';
import { http } from '@/core/api/http-client';
import { getVisitorId } from '@/core/storage/visitorId';

const coverSchema = z.object({
  url: z.string().min(1),
  width: z.number().positive().nullable().optional().catch(null),
  height: z.number().positive().nullable().optional().catch(null),
  alt: z.string().nullable().optional().catch(null),
});
const cardSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  excerpt: z.string().nullable().catch(null),
  // Ảnh hỏng chỉ làm mất ảnh, không làm hỏng cả danh sách.
  cover: coverSchema.nullable().catch(null),
  author: z.string().nullable().catch(null),
  publishedAt: z.string().nullable().catch(null),
  readingMinutes: z.number().int().nonnegative().catch(1),
  likeCount: z.number().int().nonnegative().catch(0),
  commentCount: z.number().int().nonnegative().catch(0),
});

/** Khối nội dung của trình soạn thảo (TipTap JSON). */
export interface PostNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PostNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}
const nodeSchema: z.ZodType<PostNode> = z.lazy(() => z.object({
  type: z.string(),
  attrs: z.record(z.unknown()).optional(),
  content: z.array(nodeSchema).optional(),
  text: z.string().optional(),
  marks: z.array(z.object({ type: z.string(), attrs: z.record(z.unknown()).optional() })).optional(),
}));
const postSchema = cardSchema.extend({ liked: z.boolean().catch(false), content: nodeSchema });
const commentSchema = z.object({ id: z.string(), authorName: z.string(), body: z.string(), createdAt: z.string() });

export type PostCard = z.infer<typeof cardSchema>;
export type Post = z.infer<typeof postSchema>;
export type PostComment = z.infer<typeof commentSchema>;

export const POSTS_PAGE_SIZE = 12;

function parse<S extends z.ZodTypeAny>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiException('Dữ liệu bài viết từ API không hợp lệ.', 502);
  return result.data;
}
const path = (slug: string, tail = '') => `/public/posts/${encodeURIComponent(slug)}${tail}`;

export const postsApi = {
  async list(page: number, signal?: AbortSignal, pageSize = POSTS_PAGE_SIZE) {
    const result = await http.getPage<unknown>('/public/posts', { params: { page, pageSize }, signal });
    return { ...result, items: parse(z.array(cardSchema), result.items) };
  },
  async get(slug: string, signal?: AbortSignal): Promise<Post> {
    const visitorId = await getVisitorId();
    return parse(postSchema, await http.get<unknown>(path(slug), { params: { visitorId }, signal }));
  },
  async comments(slug: string, signal?: AbortSignal): Promise<PostComment[]> {
    const result = await http.getPage<unknown>(path(slug, '/comments'), { signal });
    return parse(z.array(commentSchema), result.items);
  },
  view: (slug: string) => http.post<unknown>(path(slug, '/view')),
  async like(slug: string) {
    return parse(z.object({ liked: z.boolean(), likeCount: z.number() }),
      await http.post<unknown>(path(slug, '/like'), { visitorId: await getVisitorId() }));
  },
  async comment(slug: string, input: { authorName: string; body: string }) {
    return http.post<unknown>(path(slug, '/comments'), { visitorId: await getVisitorId(), ...input });
  },
};
