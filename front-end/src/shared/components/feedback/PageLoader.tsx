import { Center, Loader } from '@mantine/core';

/** Chỉ báo đang tải trang (fallback của `Suspense` khi tải chunk route lazy). */
export function PageLoader({ label = 'Đang tải trang' }: { label?: string }) {
  return (
    <Center py={80} role="status" aria-label={label}>
      <Loader />
    </Center>
  );
}
