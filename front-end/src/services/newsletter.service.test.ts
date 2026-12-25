import { afterEach, describe, expect, it } from 'vitest';
import { newsletterLocaleOf, newsletterService } from './newsletter.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

let stub: ReturnType<typeof stubHttp> | undefined;

describe('newsletterService.subscribe', () => {
  afterEach(() => stub?.restore());

  it('gửi nguyên đồng ý và honeypot để back-end quyết định; khách dùng tiếng Hàn nhận bản tiếng Anh', async () => {
    stub = stubHttp(() => ({ body: envelope({ status: 'pending_confirmation' }) }));
    const input = { email: 'a@example.test', locale: newsletterLocaleOf('ko'), consent: false, website: 'bot' };
    expect(await newsletterService.subscribe(input)).toEqual({ status: 'pending_confirmation' });
    expect(stub.seen[0]).toMatchObject({ method: 'POST', url: '/public/newsletter/subscribe', body: { email: 'a@example.test', locale: 'en', consent: false, website: 'bot' } });
  });

  it('liên kết xác nhận hết hạn → giữ thông điệp để trang hướng dẫn đăng ký lại', async () => {
    stub = stubHttp(() => failure(410, 'Liên kết đã hết hạn'));
    await expect(newsletterService.confirm('t')).rejects.toMatchObject({ status: 410, message: 'Liên kết đã hết hạn' });
  });
});
