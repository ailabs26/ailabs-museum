
import { useInfiniteQuery, useIsRestoring, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiException } from '@/core/api/api-error';
import { retryDelay, shouldRetry } from '@/core/api/retry';
import type { AppLocale } from '@/core/i18n/locales';
import { searchExhibits, type SearchItem } from './search-api';

export const MAX_SEARCH_LENGTH = 120;

function toSearchText(text: string) {
  return text.slice(0, MAX_SEARCH_LENGTH).replace(/[\uD800-\uDBFF]$/, '');
}

function canAutomaticallyFetch(error: unknown, errorUpdatedAt: number) {
  if (!(error instanceof ApiException)) return true;
  if ([400, 401, 404, 429].includes(error.status)) return false;
  return error.retryAfterMs === null || Date.now() >= errorUpdatedAt + error.retryAfterMs;
}

export function useExhibitSearch({ locale, roomId, focused }: {
  locale: AppLocale;
  roomId: string | null;
  focused: boolean;
}) {
  const client = useQueryClient();
  const isRestoring = useIsRestoring();
  const [raw, setInput] = useState('');
  const [committed, setCommitted] = useState('');
  const trimmed = raw.trim();
  const isDebouncing = Boolean(trimmed && trimmed !== committed);
  const key = useMemo(() => ['visitor-search', locale, roomId, committed] as const, [locale, roomId, committed]);
  const enabled = focused && !isRestoring && Boolean(committed) && trimmed === committed;

  useEffect(() => {
    if (!focused || !isDebouncing) return;
    const timer = setTimeout(() => setCommitted(trimmed), 300);
    return () => clearTimeout(timer);
  }, [focused, isDebouncing, trimmed]);

  useEffect(() => {
    if (!enabled) return;
    return () => { void client.cancelQueries({ queryKey: key, exact: true }); };
  }, [client, enabled, key]);

  const query = useInfiniteQuery({
    queryKey: key,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => searchExhibits({ q: committed, locale, roomId }, pageParam, signal),
    getNextPageParam: (last) => last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    enabled: (entry) => enabled && canAutomaticallyFetch(entry.state.error, entry.state.errorUpdatedAt),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 60000,
    gcTime: 120000,
    meta: { persist: false },
    retry: (count, error) => count < 1 && !(error instanceof ApiException && error.status === 429) && shouldRetry(count, error),
    retryDelay,
  });

  const items = useMemo(() => {
    const seen = new Map<string, SearchItem>();
    if (trimmed && trimmed === committed) {
      for (const page of query.data?.pages ?? []) {
        for (const item of page.items) if (!seen.has(item.id)) seen.set(item.id, item);
      }
    }
    return [...seen.values()];
  }, [query.data, trimmed, committed]);

  const retryAt = query.error instanceof ApiException && query.error.retryAfterMs !== null
    ? query.errorUpdatedAt + query.error.retryAfterMs : 0;
  const nextInFlight = useRef<readonly unknown[]>();
  const loadMore = async () => {
    if (!enabled || !query.hasNextPage || query.isFetching || nextInFlight.current === key || retryAt > Date.now()) return;
    nextInFlight.current = key;
    try {
      await query.fetchNextPage({ cancelRefetch: false });
    } finally {
      if (nextInFlight.current === key) nextInFlight.current = undefined;
    }
  };

  const setRaw = (value: string) => {
    const next = toSearchText(value);
    setInput(next);
    if (!next.trim()) setCommitted('');
  };
  const clear = () => setRaw('');
  const commit = () => {
    if (focused) setCommitted(trimmed);
  };
  /** Điền và tìm ngay một từ khóa (chạm tìm kiếm gần đây), không chờ debounce. */
  const submit = (term: string) => {
    const next = toSearchText(term);
    setInput(next);
    if (focused) setCommitted(next.trim());
  };

  return { raw, setRaw, commit, submit, clear, committed, isDebouncing, query, items, loadMore, retryAt };
}
