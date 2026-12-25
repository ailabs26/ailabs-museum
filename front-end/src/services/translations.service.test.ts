import { afterEach, describe, expect, it } from 'vitest';
import { LOCALES, OPTIONAL_CONTENT_LOCALES, SOURCE_LOCALE, TARGET_LOCALES, translationsService } from './translations.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

let stub: ReturnType<typeof stubHttp> | undefined;

describe('Danh mục ngôn ngữ', () => {
  it('chỉ có một ngôn ngữ nguồn là tiếng Việt; ngôn ngữ đích không gồm nguồn', () => {
    expect(LOCALES.filter((locale) => locale.source).map((locale) => locale.code)).toEqual([SOURCE_LOCALE]);
    expect(TARGET_LOCALES.map((locale) => locale.code)).toEqual(['en', ...OPTIONAL_CONTENT_LOCALES]);
  });
});

describe('translationsService', () => {
  afterEach(() => stub?.restore());

  it('list gửi cursor và bộ lọc, trả nguyên nextCursor để tải trang sau', async () => {
    stub = stubHttp(({ params }) => ({ body: envelope({ items: [], nextCursor: (params as { cursor?: string }).cursor ? null : 'c2' }) }));
    const first = await translationsService.list({ limit: 20, missing: 'fr', category: 'ui' });
    expect(first.nextCursor).toBe('c2');
    expect((await translationsService.list({ limit: 20, cursor: first.nextCursor! })).nextCursor).toBeNull();
    expect(stub.seen.map((request) => request.params)).toEqual([{ limit: 20, missing: 'fr', category: 'ui' }, { limit: 20, cursor: 'c2' }]);
  });

  it('tạo chuỗi trùng khóa → giữ lỗi 409 của back-end', async () => {
    const input = { namespace: 'ui.a', context: '', category: 'ui' as const, values: { vi: 'A' } };
    stub = stubHttp(() => failure(409, 'Khóa đã tồn tại'));
    await expect(translationsService.create(input)).rejects.toMatchObject({ status: 409, message: 'Khóa đã tồn tại' });
    expect(stub.seen[0]).toMatchObject({ method: 'POST', url: '/translations', body: input });
  });
});
