/**
 * Ảnh responsive từ ảnh thu nhỏ WebP do back-end sinh (`<url>?w=<độ rộng>`): trình duyệt chọn bản vừa khung hiển thị
 * thay vì luôn tải ảnh gốc (tới 2 MB).
 */

/** Phần responsive của một ảnh: kích thước ảnh gốc + độ rộng các bản thu nhỏ có sẵn. */
export interface ResponsiveSource {
  width?: number | null;
  variantWidths?: readonly number[];
}

export interface ResponsiveImage extends ResponsiveSource {
  url: string;
  alt: string;
}

/**
 * `sizes` theo bố cục từng nơi hiển thị (ước lượng độ rộng CSS; trình duyệt nhân thêm mật độ điểm ảnh).
 * Ước dư chỉ tải bản lớn hơn một chút, ước thiếu làm ảnh mờ — nên làm tròn lên.
 */
export const IMAGE_SIZES = {
  /** Thẻ trong lưới 1 → 2 → 3 cột. */
  card: '(min-width: 62em) 33vw, (min-width: 48em) 50vw, 100vw',
  /** Ảnh chủ đạo có thể mở gần hết màn hình trên desktop. */
  hero: '(min-width: 64em) 96vw, (min-width: 48em) 70vw, 100vw',
  heroSupporting: '(min-width: 48em) 34vw, 50vw',
  /** Ảnh chính trang chi tiết hiện vật. */
  detail: '(min-width: 62em) 50vw, 100vw',
  /** Panel cạnh cảnh 3D / cột so sánh (tối đa ~420 px). */
  panel: '(min-width: 48em) 420px, 100vw',
} as const;

/** URL bản thu nhỏ rộng `width` px (giữ nguyên query sẵn có, ví dụ chữ ký `exp`/`sig` của URL xem trước). */
export function mediaVariantUrl(url: string, width: number): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('w', String(width));
    return parsed.toString();
  } catch {
    return `${url}${url.includes('?') ? '&' : '?'}w=${width}`;
  }
}

/** Bản thu nhỏ bé nhất (ảnh gốc nếu chưa có): đủ cho nền làm mờ và ảnh thumbnail. */
export function smallestImageUrl(url: string, { width, variantWidths }: ResponsiveSource): string {
  const smallest = variantWidths?.length ? Math.min(...variantWidths) : undefined;
  return smallest && width && smallest < width ? mediaVariantUrl(url, smallest) : url;
}

/** `srcset` gồm các bản thu nhỏ + ảnh gốc ở độ rộng thật; `undefined` khi ảnh chưa có bản thu nhỏ. */
export function imageSrcSet(url: string, source: ResponsiveSource): string | undefined {
  const { width, variantWidths } = source;
  if (!width || !variantWidths?.length) return undefined;
  const candidates = variantWidths
    .filter((variant) => variant < width)
    .map((variant) => `${mediaVariantUrl(url, variant)} ${variant}w`);
  return candidates.length ? [...candidates, `${url} ${width}w`].join(', ') : undefined;
}

/** Trường responsive để gắn vào object ảnh; rỗng khi không có bản thu nhỏ (giữ nguyên shape cũ). */
export function responsiveFields(image: ResponsiveSource | null | undefined): ResponsiveSource {
  return image?.width && image.variantWidths?.length
    ? { width: image.width, variantWidths: image.variantWidths }
    : {};
}
