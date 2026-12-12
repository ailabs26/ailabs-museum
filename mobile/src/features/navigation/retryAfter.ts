import { useEffect, useState } from 'react';
import { ApiException } from '@/core/api/api-error';

export function getRetryDeadline(error: unknown, errorUpdatedAt: number): number {
  return error instanceof ApiException && error.retryAfterMs !== null ? errorUpdatedAt + error.retryAfterMs : 0;
}

export function useRetryAllowed(deadline: number): boolean {
  const [clock, tick] = useState(0);
  useEffect(() => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return;
    const timer = setTimeout(() => tick((value) => value + 1), Math.min(remaining, 2147483647));
    return () => clearTimeout(timer);
  }, [deadline, clock]);

  return Date.now() >= deadline;
}
