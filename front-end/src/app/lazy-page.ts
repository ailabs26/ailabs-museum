import { lazy, type ComponentType } from 'react';

/**
 * `React.lazy` cho module export có tên (các trang dùng `export function XxxPage`):
 * mỗi trang thành một chunk riêng, chỉ tải khi route được mở.
 */
export function lazyPage<M extends Record<string, unknown>, K extends keyof M>(
  loader: () => Promise<M>,
  name: K,
) {
  return lazy(async () => ({ default: (await loader())[name] as ComponentType }));
}
