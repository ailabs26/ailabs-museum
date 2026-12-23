/** Đọc biến môi trường Vite, có mặc định an toàn cho dev. */
export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3001/api',
  mediaBaseUrl: import.meta.env.VITE_MEDIA_BASE_URL ?? 'http://localhost:3001/media',
  /** Địa chỉ trang khách in trên mã QR; trống thì dùng địa chỉ đang mở (cùng origin với CMS). */
  publicSiteUrl: import.meta.env.VITE_PUBLIC_SITE_URL ?? '',
  /** Số giây mỗi ảnh hiển thị trước khi gallery trang chủ tự trượt. */
  homeGalleryIntervalSeconds: parseIntervalSeconds(import.meta.env.VITE_HOME_GALLERY_INTERVAL_SECONDS, 4),
} as const;

/** Số giây hợp lệ trong khoảng 2–60; rỗng hoặc sai định dạng thì dùng mặc định. */
function parseIntervalSeconds(raw: string | undefined, fallback: number) {
  const value = Number(raw?.trim());
  if (!raw?.trim() || !Number.isFinite(value)) return fallback;
  return Math.min(60, Math.max(2, value));
}
