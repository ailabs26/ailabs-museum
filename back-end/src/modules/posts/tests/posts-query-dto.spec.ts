import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, Type, ValidationPipe } from '@nestjs/common';
import { ListReportsQueryDto } from '../../content-reports/dto/list-reports-query.dto';
import { ListCommentsQueryDto, ListPostsQueryDto } from '../dto/list-posts-query.dto';

/** Cùng cấu hình ValidationPipe với main.ts; query string luôn là chuỗi. */
const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
const parse = <T>(metatype: Type<T>, query: Record<string, string>): Promise<T> =>
  pipe.transform(query, { type: 'query', metatype }) as Promise<T>;

describe('Query DTO danh sách bài viết / bình luận / báo cáo', () => {
  it('mặc định trang 1, 20 dòng; không tự thêm bộ lọc', async () => {
    const dto = await parse(ListPostsQueryDto, {});
    assert.deepEqual([dto.page, dto.pageSize, dto.skip, dto.live, dto.state], [1, 20, 0, undefined, undefined]);
  });

  it('live: "true" → true, "false" → false (không bị ép thành true)', async () => {
    assert.equal((await parse(ListPostsQueryDto, { live: 'true' })).live, true);
    assert.equal((await parse(ListPostsQueryDto, { live: 'false' })).live, false);
  });

  it('page/pageSize dạng chuỗi được đổi sang số và tính skip', async () => {
    const dto = await parse(ListCommentsQueryDto, { page: '3', pageSize: '10' });
    assert.deepEqual([dto.page, dto.pageSize, dto.skip], [3, 10, 20]);
  });

  for (const [name, query] of Object.entries({
    'page = 0': { page: '0' },
    'page âm': { page: '-1' },
    'page lẻ': { page: '1.5' },
    'page không phải số': { page: 'abc' },
    'pageSize = 101': { pageSize: '101' },
    'tham số lạ': { isDeleted: 'true' },
  })) {
    it(`${name} → 400`, async () => {
      for (const dto of [ListPostsQueryDto, ListCommentsQueryDto, ListReportsQueryDto]) {
        await assert.rejects(parse<object>(dto, query as unknown as Record<string, string>), BadRequestException);
      }
    });
  }

  it('enum và uuid: giá trị đúng qua, giá trị lạ → 400', async () => {
    assert.equal((await parse(ListPostsQueryDto, { state: 'in_review' })).state, 'in_review');
    assert.equal((await parse(ListCommentsQueryDto, { status: 'pending' })).status, 'pending');
    assert.equal((await parse(ListReportsQueryDto, { status: 'open' })).status, 'open');
    await assert.rejects(parse(ListPostsQueryDto, { state: 'deleted' }), BadRequestException);
    await assert.rejects(parse(ListCommentsQueryDto, { status: 'spam' }), BadRequestException);
    await assert.rejects(parse(ListCommentsQueryDto, { postId: "1' OR 1=1" }), BadRequestException);
    await assert.rejects(parse(ListReportsQueryDto, { status: 'closed' }), BadRequestException);
  });
});
