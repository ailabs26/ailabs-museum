import { lazy, type ComponentType } from 'react';

/**
 * `React.lazy` cho module export có tên (các trang dùng `export function XxxPage`):
 * mỗi trang thành một chunk riêng, chỉ tải khi route được mở.
 * `preload()` tải trước chunk (vd. lúc trình duyệt rảnh) để lần mở route sau không phải chờ mạng;
 * gọi nhiều lần vẫn chỉ tải một lần nhờ cache module của trình duyệt.
 */
export function lazyPage<M extends Record<string, unknown>, K extends keyof M>(
  loader: () => Promise<M>,
  name: K,
) {
  return Object.assign(
    lazy(async () => ({ default: (await loader())[name] as ComponentType })),
    // Lỗi mạng khi tải trước bỏ qua: mở route thật sẽ tải lại và báo lỗi qua ErrorBoundary/Suspense như cũ.
    { preload: () => { loader().catch(() => undefined); } },
  );
}
