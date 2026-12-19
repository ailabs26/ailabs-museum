import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import {
  autoExcerpt,
  imageMediaIds,
  readingMinutes,
  safeHref,
  sanitizePostContent,
  slugify,
  withImageUrls,
  youtubeId,
} from '../content/post-content';

const MEDIA = 'a1111111-1111-4111-8111-111111111111';
const p = (text: string, marks?: unknown[]) => ({ type: 'paragraph', content: [{ type: 'text', text, ...(marks ? { marks } : {}) }] });

describe('sanitizePostContent', () => {
  it('giữ nguyên tài liệu hợp lệ (đoạn, tiêu đề, danh sách, trích dẫn, code, ảnh, video)', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2, textAlign: 'center' }, content: [{ type: 'text', text: 'Mở đầu' }] },
        p('Đậm', [{ type: 'bold' }, { type: 'link', attrs: { href: 'https://example.org/a' } }]),
        { type: 'bulletList', content: [{ type: 'listItem', content: [p('Một')] }] },
        { type: 'blockquote', content: [p('Trích')] },
        { type: 'codeBlock', attrs: { language: 'ts' }, content: [{ type: 'text', text: 'const a = 1;' }] },
        { type: 'image', attrs: { mediaId: MEDIA, alt: 'Trống đồng', caption: 'Ảnh bảo tàng', width: 'wide' } },
        { type: 'youtube', attrs: { src: 'https://youtu.be/dQw4w9WgXcQ' } },
        { type: 'horizontalRule' },
      ],
    };
    const clean = sanitizePostContent(doc);
    assert.equal(clean.content.length, 8);
    assert.deepEqual(clean.content[0], { type: 'heading', attrs: { level: 2, textAlign: 'center' }, content: [{ type: 'text', text: 'Mở đầu' }] });
    assert.deepEqual(clean.content[5].attrs, { mediaId: MEDIA, width: 'wide', alt: 'Trống đồng', caption: 'Ảnh bảo tàng' });
    assert.deepEqual(clean.content[6].attrs, { src: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  });

  it('bỏ node/mark/thuộc tính lạ thay vì lưu chúng', () => {
    const clean = sanitizePostContent({
      type: 'doc',
      content: [
        { type: 'script', content: [{ type: 'text', text: 'alert(1)' }] },
        { type: 'paragraph', attrs: { style: 'color:red', onclick: 'x()' }, content: [{ type: 'text', text: 'ok', marks: [{ type: 'textStyle', attrs: { color: 'red' } }] }] },
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'H1 thành H2' }] },
      ],
    });
    assert.deepEqual(clean.content, [
      { type: 'paragraph', content: [{ type: 'text', text: 'ok' }] },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'H1 thành H2' }] },
    ]);
  });

  it('chặn link javascript:/data: và ảnh không có mediaId (ảnh ngoài, src tùy ý)', () => {
    const clean = sanitizePostContent({
      type: 'doc',
      content: [
        p('x', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]),
        p('y', [{ type: 'link', attrs: { href: 'data:text/html,<b>' } }]),
        { type: 'image', attrs: { src: 'https://tracker.example/pixel.gif' } },
        { type: 'image', attrs: { mediaId: MEDIA, src: 'https://evil.example/x.png' } },
      ],
    });
    assert.deepEqual(clean.content[0], p('x'));
    assert.deepEqual(clean.content[1], p('y'));
    assert.equal(clean.content.length, 3);
    assert.equal(clean.content[2].attrs?.src, undefined, 'src gửi lên luôn bị bỏ — server tự dựng URL');
  });

  it('chỉ nhận video YouTube', () => {
    const clean = sanitizePostContent({ type: 'doc', content: [{ type: 'youtube', attrs: { src: 'https://vimeo.com/1' } }] });
    assert.deepEqual(clean.content, [{ type: 'paragraph' }]);
  });

  it('400 khi không phải tài liệu hoặc quá lớn', () => {
    assert.throws(() => sanitizePostContent({ type: 'paragraph' }), BadRequestException);
    assert.throws(() => sanitizePostContent('<p>html</p>'), BadRequestException);
    const huge = { type: 'doc', content: Array.from({ length: 6000 }, () => ({ type: 'horizontalRule' })) };
    assert.throws(() => sanitizePostContent(huge), BadRequestException);
    let nested: Record<string, unknown> = p('đáy');
    for (let i = 0; i < 20; i += 1) nested = { type: 'blockquote', content: [nested] };
    assert.throws(() => sanitizePostContent({ type: 'doc', content: [nested] }), BadRequestException);
  });
});

describe('tiện ích nội dung', () => {
  it('safeHref / youtubeId', () => {
    assert.equal(safeHref('/collection'), '/collection');
    assert.equal(safeHref('//evil.example'), null);
    assert.equal(safeHref('mailto:a@b.vn'), 'mailto:a@b.vn');
    assert.equal(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3'), 'dQw4w9WgXcQ');
    assert.equal(youtubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(youtubeId('https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ'), null);
  });

  it('slugify bỏ dấu tiếng Việt', () => {
    assert.equal(slugify('Trống đồng Đông Sơn — câu chuyện!'), 'trong-dong-dong-son-cau-chuyen');
    assert.equal(slugify('!!!'), 'bai-viet');
  });

  it('đoạn trích, thời gian đọc, ảnh', () => {
    const doc = sanitizePostContent({ type: 'doc', content: [p('một '.repeat(500)), { type: 'image', attrs: { mediaId: MEDIA } }] });
    assert.ok(autoExcerpt(doc).endsWith('…'));
    assert.ok(autoExcerpt(doc).length <= 221);
    assert.equal(readingMinutes(doc), 2);
    assert.deepEqual(imageMediaIds(doc), [MEDIA]);
    const resolved = withImageUrls(doc, new Map([[MEDIA, { url: 'https://cdn/x.webp', width: 800, height: 600 }]]));
    assert.equal(resolved.content[1].attrs?.src, 'https://cdn/x.webp');
    assert.equal(withImageUrls(doc, new Map()).content.length, 1, 'ảnh mất nguồn bị bỏ khỏi bản trả về');
  });
});
