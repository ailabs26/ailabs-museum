import { Injectable } from '@nestjs/common';
import { MediaKind } from '../../media/entities/media.entity';
import { MediaUrlService } from '../../media/services/media-url.service';
import { ImageSource, PostDoc, imageMediaIds, withImageUrls } from '../content/post-content';
import { PostsRepository } from '../repositories/posts.repository';

/** Cách dựng URL ảnh: CMS dùng URL ký (xem được cả ảnh của bản nháp), trang khách dùng URL công khai. */
export type UrlMode = 'signed' | 'public';

export interface ResolvedImages {
  content: PostDoc;
  cover: (ImageSource & { alt: string | null }) | null;
}

/** Gắn URL ảnh (ảnh trong bài + ảnh bìa) vào bài theo một lượt truy vấn media. */
@Injectable()
export class PostMediaUrlsService {
  constructor(
    private readonly posts: PostsRepository,
    private readonly urls: MediaUrlService,
  ) {}

  async resolve(content: PostDoc, coverMediaId: string | null, mode: UrlMode): Promise<ResolvedImages> {
    const sources = await this.sources([...imageMediaIds(content), ...(coverMediaId ? [coverMediaId] : [])], mode);
    const cover = coverMediaId ? sources.get(coverMediaId) ?? null : null;
    return { content: withImageUrls(content, sources), cover };
  }

  /** Ảnh bìa của nhiều bài cùng lúc (danh sách). */
  async covers(ids: (string | null)[], mode: UrlMode) {
    return this.sources(ids.filter((id): id is string => !!id), mode);
  }

  private async sources(ids: string[], mode: UrlMode): Promise<Map<string, ImageSource & { alt: string | null }>> {
    const map = new Map<string, ImageSource & { alt: string | null }>();
    for (const media of await this.posts.findImages([...new Set(ids)])) {
      if (media.kind !== MediaKind.IMAGE) continue;
      const url = mode === 'signed' ? this.urls.signedUrl(media.storageKey) : this.urls.publicUrl(media.storageKey);
      if (url) map.set(media.id, { url, width: media.width, height: media.height, alt: media.altText });
    }
    return map;
  }
}
