import { useState, type ComponentProps } from 'react';
import { ExhibitPreview } from '@/shared/components/data/ExhibitPreview';
import { imageSrcSet, type ResponsiveImage } from './responsive-image';

/** The validated published image is independent of the WebGL asset pipeline. */
export function ExhibitImage({ image, sizes, shape, color, className, loading = 'lazy', fetchPriority, onLoad, onError }: ComponentProps<typeof ExhibitPreview> & {
  image?: ResponsiveImage | null;
  /** `sizes` cho `srcset` (xem `IMAGE_SIZES`); chỉ có tác dụng khi ảnh có bản thu nhỏ. */
  sizes?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
  onLoad?: () => void;
  onError?: () => void;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const srcSet = image ? imageSrcSet(image.url, image) : undefined;
  // React 18 gán thuộc tính theo thứ tự prop: `loading`/`sizes`/`srcSet` phải đứng trước `src`, nếu không trình duyệt
  // có thể bắt đầu tải ảnh gốc ngay (bỏ qua lazy hoặc tải thêm một bản trước khi biết srcset).
  return image && failedUrl !== image.url
    ? <img className={className} loading={loading} sizes={srcSet ? sizes : undefined} srcSet={srcSet} src={image.url}
      alt={image.alt} referrerPolicy="no-referrer"
      fetchPriority={fetchPriority} style={{ display: 'block', width: '100%', maxWidth: '100%', objectFit: 'contain' }}
      onLoad={onLoad} onError={() => { setFailedUrl(image.url); onError?.(); }} />
    : <ExhibitPreview shape={shape} color={color} className={className} />;
}
