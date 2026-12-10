type SearchStatus = 'idle' | 'debouncing' | 'loading' | 'offline' | 'error' | 'empty' | 'ready';

export function getSearchStatus({ raw, committed, isRestoring, online, query }: {
  raw: string;
  committed: string;
  isRestoring: boolean;
  online: boolean;
  query: {
    data?: { pages: readonly { items: readonly unknown[] }[] };
    isPending: boolean;
    isError: boolean;
  };
}): SearchStatus {
  const term = raw.trim();
  if (!term) return 'idle';
  if (term !== committed) return 'debouncing';
  if (!query.data) {
    if (isRestoring) return 'loading';
    if (!online) return 'offline';
    if (query.isPending) return 'loading';
    if (query.isError) return 'error';
  }
  return query.data?.pages.some((page) => page.items.length > 0) ? 'ready' : 'empty';
}
