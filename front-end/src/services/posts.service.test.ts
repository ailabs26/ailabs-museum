import { afterEach, describe, expect, it } from 'vitest';
import { publicPostsService } from './posts.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

let stub: ReturnType<typeof stubHttp> | undefined;

describe('publicPostsService', () => {
  afterEach(() => stub?.restore());

  it('mọi đường dẫn theo slug đều mã hóa để slug lạ không trỏ sang endpoint khác', async () => {
    stub = stubHttp(() => ({ body: envelope([]) }));
    const slug = '../posts?x=1#y';
    await publicPostsService.like(slug, 'v');
    await publicPostsService.view(slug);
    await publicPostsService.comments(slug);
    await publicPostsService.comment(slug, { visitorId: 'v', authorName: 'Lan', body: 'Hay' });
    const encoded = '/public/posts/..%2Fposts%3Fx%3D1%23y';
    expect(stub.seen.map((request) => request.url)).toEqual([`${encoded}/like`, `${encoded}/view`, `${encoded}/comments`, `${encoded}/comments`]);
  });

  it('bình luận phân trang 50 mỗi lần, mặc định trang 1', async () => {
    stub = stubHttp(() => ({ body: envelope([{ id: 'c1' }], { page: 2, pageSize: 50, total: 51 }) }));
    expect(await publicPostsService.comments('gom', 2)).toEqual({ items: [{ id: 'c1' }], page: 2, pageSize: 50, total: 51 });
    await publicPostsService.comments('gom');
    expect(stub.seen.map((request) => request.params)).toEqual([{ page: 2, pageSize: 50 }, { page: 1, pageSize: 50 }]);
  });

  it('gửi bình luận kèm honeypot để back-end chặn bot; bị giới hạn tốc độ thì báo 429', async () => {
    stub = stubHttp(() => failure(429, 'Bạn bình luận quá nhanh'));
    const input = { visitorId: 'v', authorName: 'Lan', body: 'Hay', website: 'http://spam.test' };
    await expect(publicPostsService.comment('gom', input)).rejects.toMatchObject({ status: 429, message: 'Bạn bình luận quá nhanh' });
    expect(stub.seen[0]).toMatchObject({ method: 'POST', body: input });
  });
});
