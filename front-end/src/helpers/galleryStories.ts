import { env } from '@/core/config/env';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { mediaVariantUrl } from '@/shared/components/media/responsive-image';
import { lotusPetals } from './rotundaTextures';
import type { GalleryTheme } from './galleryTheme';

// Reviewed public image IDs, in wall order. See docs/tasks/grand-gallery/media.json.
const MEDIA: Partial<Record<GalleryTheme['motif'], readonly string[]>> = {
  orbit: ['5163beb1-c0c6-42f8-830d-9ee990c6445e', '8b442180-df29-4a59-b2ec-1b7da1ff3d04',
    '788e7aa3-50d5-4b0b-9031-628321044325', '09b13812-b141-4c01-999a-df44c9ddec09'],
  imperial: ['46121036-aa4a-42b7-bde9-1c9e524f0e2d', '460c3e7a-fe52-4264-84a5-f3f60c85a3c3',
    '174b6f0e-8820-47db-b56a-0ef5eaebf0dd'],
  lotus: ['55305428-7dbb-4bfc-af15-d0ba5f29eaa9', 'b0e240ce-bd3e-4905-ae74-2680561d7057',
    'a76ebaab-155e-4c68-9e4e-7b48f5fb91da', '3234aff3-4a18-41bd-9264-0a7f72c9ac68'],
};

export function wallStory(theme: GalleryTheme, index: number, displays: readonly MuseumDisplay[], low: boolean) {
  const id = MEDIA[theme.motif]?.[index];
  const exhibit = id && displays.find(d => d.imageId === id);
  if (!exhibit || !exhibit.image) return;
  const credit = exhibit.credits?.find(c => c.key === 'ui.credits.image');
  if (!credit?.author || !(theme.motif === 'orbit' ? credit.license?.startsWith('NASA Images and Media Usage Guidelines')
    : /^CC0( 1\.0)?$/.test(credit.license ?? ''))) return;
  const { url, variantWidths } = exhibit.image;
  const base = new URL(env.mediaBaseUrl, window.location.href);
  const image = new URL(url);
  if (image.origin !== base.origin || !image.pathname.startsWith(base.pathname.replace(/\/$/, '') + '/uploads/images/')) return;
  const width = !low && variantWidths?.includes(640) ? 640 : 320;
  if (!variantWidths?.includes(width)) return;
  return { url: mediaVariantUrl(url, width), title: exhibit.title, author: credit.author };
}

/** Original decorative prints. No simulated archives or historical captions. */
export function drawPrint(ctx: CanvasRenderingContext2D, theme: GalleryTheme, index: number, height: number) {
  const cool = theme.motif === 'wing' || theme.motif === 'orbit';
  const dark = cool || theme.motif === 'relief';
  const ink = dark ? theme.accent : theme.panel;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, dark ? theme.panel : '#f3dfba');
  sky.addColorStop(.67, dark ? theme.wall : theme.metal);
  sky.addColorStop(1, theme.panel);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, height);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  const y = height * .36;
  const x = index % 2 ? 315 : 184;
  ctx.globalAlpha = .85;
  ctx.beginPath();
  ctx.arc(x, y, 92, 0, Math.PI * 2);
  ctx.fill();
  if (index < 2 && theme.motif === 'relief') {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = theme.panel;
    for (let i = 0; i < 32; i++) {
      ctx.rotate(Math.PI / 16);
      ctx.fillRect(-2, 60, 4, i % 4 ? 18 : 29);
    }
    ctx.rotate(index ? .6 : -.6);
    ctx.fill(new Path2D('M0 -62L14 0L0 62L-14 0Z'));
    ctx.restore();
  }
  if (cool) {
    ctx.lineWidth = 2;
    for (let i = 0; i < 11; i++) {
      ctx.beginPath();
      ctx.ellipse(x, y, 192 + i * 28, 95 + i * 21, (index + 1) * .59, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = theme.panel;
    for (let i = -85; i < 91; i += 7) {
      const dx = Math.sqrt(92 ** 2 - i ** 2);
      ctx.beginPath(); ctx.moveTo(x - dx, y + i); ctx.lineTo(x + dx, y + i); ctx.stroke();
    }
    if (theme.motif === 'wing' && index < 2) {
      ctx.save(); ctx.translate(256, height * .63); ctx.rotate(index % 2 ? .34 : -.34);
      ctx.fillStyle = '#f5fbff';
      ctx.fill(new Path2D('M0 -85 L220 32 L125 32 L0 -8 L-125 32 L-220 32 Z'));
      ctx.restore();
    }
  } else {
    if (index < 2 && theme.motif === 'lotus') {
      ctx.save(); ctx.translate(x, y + 70); ctx.scale(.48, .48); lotusPetals(ctx); ctx.restore();
    }
    for (let row = 0; row < 7; row++) {
      ctx.fillStyle = row % 2 ? theme.panel : ink;
      ctx.globalAlpha = .28 + row * .09;
      ctx.beginPath(); ctx.moveTo(0, height);
      for (let u = 0; u <= 512; u += 2) {
        const t = u / 80 + row * 9 + index * 2.3;
        ctx.lineTo(u, height * (.49 + row * .068) + 53 * Math.sin(t) + 19 * Math.sin(3 * t) + 4 * Math.cos(15 * t));
      }
      ctx.lineTo(512, height); ctx.fill();
    }
    ctx.strokeStyle = theme.light;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath(); ctx.ellipse(x, height * .85 + i * 11, 90 + i * 24, 7 + i * 2, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = theme.light;
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 480, height - 32);
}

export function drawWallImage(ctx: CanvasRenderingContext2D, theme: GalleryTheme, image: HTMLImageElement,
  story: { title: string; author: string }) {
  const scale = Math.min(458 / image.naturalWidth, 408 / image.naturalHeight);
  const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
  ctx.fillStyle = theme.panel;
  ctx.fillRect(0, 0, 512, 640);
  ctx.strokeStyle = theme.metal; ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, 488, 616);
  ctx.drawImage(image, (512 - w) / 2, 245 - h / 2, w, h);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(207, 475, 98, 3);
  ctx.textAlign = 'center';
  ctx.font = '26px Georgia, serif';
  ctx.fillStyle = theme.light;
  const cut = story.title.lastIndexOf(' ', Math.ceil(story.title.length / 2));
  const lines = ctx.measureText(story.title).width > 430 && cut > 0
    ? [story.title.slice(0, cut), story.title.slice(cut + 1)] : [story.title];
  lines.forEach((line, i) => ctx.fillText(line, 256, 524 + i * 32, 452));
  ctx.font = '18px Georgia, serif';
  ctx.fillText(story.author, 256, 598, 440);
}
