import { PixelRatio } from 'react-native';

export type ImageVariantSource = {
  url: string;
  /** Bề rộng bản gốc (px) và các bản thu nhỏ API đã tạo sẵn; API cũ không có hai trường này. */
  width?: number | null;
  variantWidths?: readonly number[] | null;
};

/** URL của bản rộng `width` px, giữ nguyên query đã có (ví dụ `?version=`). */
export function mediaVariantUrl(url: string, width: number): string {
  const [base, hash] = url.split('#', 2) as [string, string?];
  return `${base}${base.includes('?') ? '&' : '?'}w=${width}${hash ? `#${hash}` : ''}`;
}

/**
 * Chọn bản thu nhỏ bé nhất vẫn đủ nét cho khung `layoutWidth` (dp); không có bản nào đủ thì dùng ảnh gốc.
 * Mật độ điểm ảnh chặn ở 2 lần: trên đó mắt khó phân biệt mà dung lượng tăng hơn gấp đôi.
 */
export function pickImageUrl(image: ImageVariantSource, layoutWidth: number, density = PixelRatio.get()): string {
  const url = image.url.trim();
  const original = image.width ?? 0;
  if (!original || !image.variantWidths?.length || layoutWidth <= 0) return url;
  const needed = layoutWidth * Math.min(density, 2);
  const variant = [...image.variantWidths].sort((a, b) => a - b).find((width) => width >= needed && width < original);
  return variant ? mediaVariantUrl(url, variant) : url;
}
