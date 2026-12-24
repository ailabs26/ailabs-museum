import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ApiException } from '@/core/api/api-error';
import { postsApi, type Post } from './postsApi';

export const postKeys = {
  list: ['posts', 'list'] as const,
  latest: ['posts', 'latest'] as const,
  detail: (slug: string) => ['posts', 'detail', slug] as const,
  comments: (slug: string) => ['posts', 'comments', slug] as const,
};

export function usePostList() {
  return useInfiniteQuery({
    queryKey: postKeys.list,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => postsApi.list(pageParam, signal),
    getNextPageParam: (last) => (last.items.length > 0 && last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
}

/** Vài bài mới nhất cho trang chủ. */
export function useLatestPosts() {
  return useQuery({ queryKey: postKeys.latest, queryFn: ({ signal }) => postsApi.list(1, signal, 3) });
}

// Mỗi lần mở app chỉ tính một lượt đọc cho mỗi bài.
const viewed = new Set<string>();

export function usePost(slug: string | undefined) {
  const query = useQuery({
    queryKey: postKeys.detail(slug ?? ''),
    queryFn: ({ signal }) => postsApi.get(slug as string, signal),
    enabled: Boolean(slug),
  });
  const loaded = query.isSuccess;
  useEffect(() => {
    if (!slug || !loaded || viewed.has(slug)) return;
    viewed.add(slug);
    void postsApi.view(slug).catch(() => undefined);
  }, [slug, loaded]);
  return query;
}

export function usePostComments(slug: string, enabled: boolean) {
  return useQuery({ queryKey: postKeys.comments(slug), queryFn: ({ signal }) => postsApi.comments(slug, signal), enabled });
}

/** Tim/bỏ tim: đổi ngay trên màn hình, trả lại như cũ nếu máy chủ từ chối. */
export function useLikePost(slug: string) {
  const client = useQueryClient();
  const key = postKeys.detail(slug);
  return useMutation({
    mutationFn: () => postsApi.like(slug),
    onMutate: async () => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<Post>(key);
      if (previous) {
        client.setQueryData<Post>(key, {
          ...previous, liked: !previous.liked, likeCount: Math.max(0, previous.likeCount + (previous.liked ? -1 : 1)),
        });
      }
      return { previous };
    },
    onError: (_error, _input, context) => { if (context?.previous) client.setQueryData(key, context.previous); },
    onSuccess: (result) => client.setQueryData<Post>(key, (current) => (current ? { ...current, ...result } : current)),
  });
}

/** 404, hoặc 400 khi đường dẫn sai dạng: bài không tồn tại. Lỗi khác là chưa tải được. */
export function isPostMissing(error: unknown): boolean {
  return error instanceof ApiException && (error.status === 404 || error.status === 400);
}
