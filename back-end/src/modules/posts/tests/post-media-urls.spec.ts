import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Media, MediaKind } from '../../media/entities/media.entity';
import type { MediaUrlService } from '../../media/services/media-url.service';
import type { PostDoc } from '../content/post-content';
import type { PostsRepository } from '../repositories/posts.repository';
import { PostMediaUrlsService } from '../services/post-media-urls.service';

const image = (id: string, overrides: Partial<Media> = {}) => Object.assign(new Media(), {
  id, kind: MediaKind.IMAGE, storageKey: `images/${id}.png`, width: 800, height: 600, altText: `alt ${id}`, ...overrides,
});

const docWith = (...ids: string[]): PostDoc => ({
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Mở đầu' }] },
    ...ids.map((mediaId) => ({ type: 'image', attrs: { mediaId, caption: 'Chú thích' } })),
  ],
});

function fixture(library: Media[], publicUrl: (key: string) => string | null = (key) => `https://cdn.test/${key}`) {
  const queries: string[][] = [];
  const posts = {
    findImages: (ids: string[]) => {
      queries.push(ids);
      return Promise.resolve(library.filter((media) => ids.includes(media.id)));
    },
  } as unknown as PostsRepository;
  const urls = {
    signedUrl: (key: string) => `https://api.test/${key}?sig=abc`,
    publicUrl,
  } as unknown as MediaUrlService;
  return { service: new PostMediaUrlsService(posts, urls), queries };
}

describe('PostMediaUrlsService', () => {
  it('gắn src + kích thước cho ảnh trong bài và ảnh bìa, chỉ một lượt truy vấn, id không lặp', async () => {
    const { service, queries } = fixture([image('a'), image('b')]);
    const result = await service.resolve(docWith('a', 'b', 'a'), 'a', 'public');

    assert.deepEqual(queries, [['a', 'b']]);
    assert.deepEqual(result.cover, { url: 'https://cdn.test/images/a.png', width: 800, height: 600, alt: 'alt a' });
    assert.deepEqual(result.content.content[1].attrs, {
      mediaId: 'a', caption: 'Chú thích', src: 'https://cdn.test/images/a.png', naturalWidth: 800, naturalHeight: 600,
    });
  });

  it('chế độ signed dùng URL ký, public thì không lộ chữ ký', async () => {
    const { service } = fixture([image('a')]);
    assert.match((await service.resolve(docWith(), 'a', 'signed')).cover!.url, /\?sig=/);
    assert.doesNotMatch((await service.resolve(docWith(), 'a', 'public')).cover!.url, /sig=/);
  });

  it('media đã mất, không phải ảnh hoặc không phân phối được → bỏ khỏi bài, ảnh bìa null', async () => {
    const audio = image('audio', { kind: MediaKind.AUDIO });
    const { service } = fixture([audio, image('blocked')], () => null);
    const result = await service.resolve(docWith('gone', 'audio', 'blocked'), 'audio', 'public');
    assert.equal(result.cover, null);
    assert.deepEqual(result.content.content.map((node) => node.type), ['paragraph']);
  });

  it('không sửa tài liệu gốc (bản đang lưu không bị nhét src)', async () => {
    const { service } = fixture([image('a')]);
    const doc = docWith('a');
    const before = structuredClone(doc);
    await service.resolve(doc, null, 'public');
    assert.deepEqual(doc, before);
  });

  it('covers: bỏ null, gộp id trùng', async () => {
    const { service, queries } = fixture([image('a')]);
    const covers = await service.covers([null, 'a', 'a', 'gone'], 'signed');
    assert.deepEqual(queries, [['a', 'gone']]);
    assert.deepEqual([...covers.keys()], ['a']);
  });
});
