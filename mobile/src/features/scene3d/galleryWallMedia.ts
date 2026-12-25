import { mediaVariantUrl } from '@/components/ui/imageVariant';
import type { MuseumDisplay } from './museumTypes';
import type { GalleryTheme } from './galleryTheme';

// Reviewed public image IDs, in wall order. See docs/tasks/grand-gallery/media.json.
const MEDIA: Partial<Record<GalleryTheme['motif'], readonly (string | undefined)[]>> = {
  orbit: ['5163beb1-c0c6-42f8-830d-9ee990c6445e', '8b442180-df29-4a59-b2ec-1b7da1ff3d04',
    '788e7aa3-50d5-4b0b-9031-628321044325', '09b13812-b141-4c01-999a-df44c9ddec09'],
  imperial: ['460c3e7a-fe52-4264-84a5-f3f60c85a3c3', undefined,
    '174b6f0e-8820-47db-b56a-0ef5eaebf0dd'],
};

export function wallStories(theme: GalleryTheme, displays: readonly MuseumDisplay[], low: boolean, apiUrl: string) {
  const base = apiUrl.replace(/\/api\/?$/, '').replace(/\/$/, '');
  const prefix = base + '/media/uploads/images/';
  // The local dev API publishes localhost media even when adb reverse uses 127.0.0.1.
  const localPrefix = prefix.replace(/^http:\/\/127\.0\.0\.1:/, 'http://localhost:');
  return (MEDIA[theme.motif] ?? []).flatMap((id, index) => {
    if (!id || !base) return [];
    const display = displays.find(d => d.image?.id === id);
    const image = display?.image;
    const credit = image?.rights;
    if (!display || !image || !credit?.author || !(theme.motif === 'orbit'
      ? credit.license?.startsWith('NASA Images and Media Usage Guidelines')
      : /^CC0( 1\.0)?$/.test(credit.license ?? ''))) return [];
    const width = !low && image.variantWidths?.includes(640) ? 640 : 320;
    if (!image.variantWidths?.includes(width)) return [];
    const path = [prefix, localPrefix].find(start => image.url.startsWith(start));
    const file = path && image.url.slice(path.length);
    if (!file || !/^[\w-]+\.(?:png|jpe?g|webp)$/i.test(file)) return [];
    return [{ id: 'wall-' + index, url: mediaVariantUrl(prefix + file, width), title: display.title, author: credit.author }];
  });
}
