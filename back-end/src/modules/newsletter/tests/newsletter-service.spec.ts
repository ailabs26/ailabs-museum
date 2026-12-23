import 'reflect-metadata';
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { NewsletterSubscriber, SubscriberStatus } from '../entities/newsletter-subscriber.entity';
import type { NewExhibitRow, NewsletterRepository } from '../repositories/newsletter.repository';
import type { MailMessage, MailService } from '../services/mail.service';
import {
  CONFIRM_RESEND_COOLDOWN_MS,
  CONFIRM_TTL_MS,
  groupDigestRooms,
  hashToken,
  NewsletterService,
  PENDING_RETENTION_MS,
  SUBSCRIBE_ACCEPTED,
} from '../services/newsletter.service';

/** Repository giả trong bộ nhớ: đủ hành vi mà service dựa vào. */
class FakeRepo {
  rows: NewsletterSubscriber[] = [];
  newExhibits: NewExhibitRow[] = [];
  announced = new Set<string>();
  private seq = 0;

  findByEmail(email: string) { return Promise.resolve(this.rows.find((r) => r.email === email) ?? null); }
  findByConfirmTokenHash(hash: string) { return Promise.resolve(this.rows.find((r) => r.confirmTokenHash === hash) ?? null); }
  findByUnsubscribeToken(token: string) { return Promise.resolve(this.rows.find((r) => r.unsubscribeToken === token) ?? null); }
  create(data: Partial<NewsletterSubscriber>) { return Object.assign(new NewsletterSubscriber(), data); }
  insertIfAbsent(sub: NewsletterSubscriber) {
    if (this.rows.some((r) => r.email === sub.email)) return Promise.resolve(false);
    sub.id = `00000000-0000-4000-8000-${String(++this.seq).padStart(12, '0')}`;
    sub.createdAt = new Date();
    this.rows.push(sub);
    return Promise.resolve(true);
  }
  update(id: string, data: Partial<NewsletterSubscriber>) {
    Object.assign(this.rows.find((r) => r.id === id)!, data);
    return Promise.resolve();
  }
  deleteById(id: string) { this.rows = this.rows.filter((r) => r.id !== id); return Promise.resolve(); }
  countByStatus(status: SubscriberStatus) { return Promise.resolve(this.rows.filter((r) => r.status === status).length); }
  activeBatch(afterId: string | null, size: number) {
    return Promise.resolve(
      this.rows
        .filter((r) => r.status === SubscriberStatus.ACTIVE && (!afterId || r.id > afterId))
        .sort((a, b) => a.id.localeCompare(b.id))
        .slice(0, size),
    );
  }
  deleteStalePending(cutoff: Date) {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => !(r.status === SubscriberStatus.PENDING && r.createdAt < cutoff));
    return Promise.resolve(before - this.rows.length);
  }
  findNewPublicExhibits(limit: number) {
    return Promise.resolve(this.newExhibits.filter((e) => !this.announced.has(e.exhibitId)).slice(0, limit));
  }
  countNewPublicExhibits() { return Promise.resolve(this.newExhibits.filter((e) => !this.announced.has(e.exhibitId)).length); }
  claimExhibits(ids: string[]) {
    const won = ids.filter((id) => !this.announced.has(id));
    won.forEach((id) => this.announced.add(id));
    return Promise.resolve(won);
  }
}

class FakeMail {
  sent: MailMessage[] = [];
  failFor = new Set<string>();
  isLive = false;
  canSend = true;
  send(message: MailMessage) {
    if (this.failFor.has(message.to)) return Promise.reject(new Error('smtp down'));
    this.sent.push(message);
    return Promise.resolve();
  }
}

const config = { getOrThrow: () => 'https://museum.example/' } as unknown as ConfigService;
const tokenFrom = (mail: MailMessage) => /token=([\w-]+)/.exec(mail.text)![1];
const NOW = new Date('2026-12-21T01:00:00Z');

describe('NewsletterService', () => {
  let repo: FakeRepo;
  let mail: FakeMail;
  let service: NewsletterService;

  beforeEach(() => {
    repo = new FakeRepo();
    mail = new FakeMail();
    service = new NewsletterService(repo as unknown as NewsletterRepository, mail as unknown as MailService, config);
  });

  async function activeSubscriber(email: string, locale: 'vi' | 'en' = 'vi') {
    await service.subscribe({ email, locale, consent: true }, NOW);
    await service.confirm(tokenFrom(mail.sent.at(-1)!), NOW);
  }

  it('đăng ký mới → pending, lưu hash token (không lưu token), gửi mail xác nhận về origin đã bỏ "/"', async () => {
    const result = await service.subscribe({ email: '  Khach@Example.COM ', consent: true }, NOW);
    assert.deepEqual(result, SUBSCRIBE_ACCEPTED);
    const [row] = repo.rows;
    assert.equal(row.email, 'khach@example.com');
    assert.equal(row.status, SubscriberStatus.PENDING);
    assert.equal(row.locale, 'vi');
    const token = tokenFrom(mail.sent[0]);
    assert.equal(row.confirmTokenHash, hashToken(token));
    assert.notEqual(row.confirmTokenHash, token);
    assert.equal(row.confirmExpiresAt!.getTime(), NOW.getTime() + CONFIRM_TTL_MS);
    assert.deepEqual(row.confirmSentAt, NOW);
    assert.ok(mail.sent[0].text.includes('https://museum.example/newsletter/confirm?token='));
  });

  it('honeypot có giá trị → trả như thường nhưng không lưu, không gửi', async () => {
    assert.deepEqual(await service.subscribe({ email: 'bot@x.com', consent: true, website: 'spam.biz' }, NOW), SUBSCRIBE_ACCEPTED);
    assert.equal(repo.rows.length, 0);
    assert.equal(mail.sent.length, 0);
  });

  it('email đã active → cùng câu trả lời, không gửi thêm mail', async () => {
    await activeSubscriber('a@x.com');
    const sentBefore = mail.sent.length;
    assert.deepEqual(await service.subscribe({ email: 'a@x.com', consent: true }, NOW), SUBSCRIBE_ACCEPTED);
    assert.equal(mail.sent.length, sentBefore);
  });

  it('không gửi lại mail xác nhận trong thời gian chờ; quá thời gian thì gửi token mới', async () => {
    await service.subscribe({ email: 'a@x.com', consent: true }, NOW);
    const firstToken = tokenFrom(mail.sent[0]);
    await service.subscribe({ email: 'a@x.com', consent: true }, new Date(NOW.getTime() + CONFIRM_RESEND_COOLDOWN_MS - 1));
    assert.equal(mail.sent.length, 1);
    await service.subscribe({ email: 'a@x.com', consent: true, locale: 'en' }, new Date(NOW.getTime() + CONFIRM_RESEND_COOLDOWN_MS));
    assert.equal(mail.sent.length, 2);
    assert.equal(repo.rows.length, 1);
    assert.equal(repo.rows[0].locale, 'en');
    await assert.rejects(service.confirm(firstToken, NOW), BadRequestException);
  });

  it('gửi mail lỗi → 503 và không tính cooldown (khách thử lại ngay được)', async () => {
    mail.failFor.add('a@x.com');
    await assert.rejects(service.subscribe({ email: 'a@x.com', consent: true }, NOW), ServiceUnavailableException);
    assert.equal(repo.rows[0].confirmSentAt ?? null, null);
    mail.failFor.clear();
    await service.subscribe({ email: 'a@x.com', consent: true }, NOW);
    assert.equal(mail.sent.length, 1);
  });

  it('xác nhận: active, token dùng một lần; sai hoặc hết hạn → 400', async () => {
    await service.subscribe({ email: 'a@x.com', consent: true }, NOW);
    const token = tokenFrom(mail.sent[0]);
    await assert.rejects(service.confirm(token, new Date(NOW.getTime() + CONFIRM_TTL_MS)), BadRequestException);
    assert.deepEqual(await service.confirm(token, NOW), { status: 'confirmed' });
    assert.equal(repo.rows[0].status, SubscriberStatus.ACTIVE);
    assert.equal(repo.rows[0].confirmTokenHash, null);
    await assert.rejects(service.confirm(token, NOW), BadRequestException);
    await assert.rejects(service.confirm('khong-co-token-nay-dau-nhe', NOW), BadRequestException);
  });

  it('hủy đăng ký xóa hẳn email; token lạ vẫn trả thành công', async () => {
    await activeSubscriber('a@x.com');
    assert.deepEqual(await service.unsubscribe(repo.rows[0].unsubscribeToken), { status: 'unsubscribed' });
    assert.equal(repo.rows.length, 0);
    assert.deepEqual(await service.unsubscribe('token-khong-ton-tai-123456'), { status: 'unsubscribed' });
  });

  it('bản tin: không có hiện vật mới → không gửi gì', async () => {
    await activeSubscriber('a@x.com');
    const sentBefore = mail.sent.length;
    assert.deepEqual(await service.sendDigest(), { exhibits: 0, recipients: 0, failed: 0 });
    assert.equal(mail.sent.length, sentBefore);
  });

  it('bản tin gửi mỗi người active đúng ngôn ngữ, bỏ qua pending, lỗi một người không chặn người khác, không gửi lại lần sau', async () => {
    await activeSubscriber('vi@x.com', 'vi');
    await activeSubscriber('en@x.com', 'en');
    await activeSubscriber('down@x.com', 'vi');
    await service.subscribe({ email: 'pending@x.com', consent: true }, NOW);
    repo.newExhibits = [
      { exhibitId: 'e1', roomSlug: 'lich-su', roomName: 'Lịch sử', roomNameEn: 'History', exhibitName: { vi: 'Trống đồng', en: 'Bronze drum' } },
      { exhibitId: 'e2', roomSlug: 'lich-su', roomName: 'Lịch sử', roomNameEn: 'History', exhibitName: 'Bình gốm' },
    ];
    mail.failFor.add('down@x.com');
    const sentBefore = mail.sent.length;

    assert.deepEqual(await service.sendDigest(), { exhibits: 2, recipients: 2, failed: 1 });
    const digests = mail.sent.slice(sentBefore);
    assert.deepEqual(digests.map((m) => m.to).sort(), ['en@x.com', 'vi@x.com']);
    const en = digests.find((m) => m.to === 'en@x.com')!;
    assert.ok(en.text.includes('History') && en.text.includes('Bronze drum') && en.text.includes('Bình gốm'));
    const vi = digests.find((m) => m.to === 'vi@x.com')!;
    assert.ok(vi.text.includes('Lịch sử') && vi.text.includes('Trống đồng'));
    const viToken = repo.rows.find((r) => r.email === 'vi@x.com')!.unsubscribeToken;
    assert.ok(vi.text.includes(`token=${viToken}`));

    assert.deepEqual(await service.sendDigest(), { exhibits: 0, recipients: 0, failed: 0 });
  });

  it('không có người đăng ký → hiện vật vẫn được đánh dấu, không gửi dồn về sau', async () => {
    repo.newExhibits = [{ exhibitId: 'e1', roomSlug: 's', roomName: 'P', roomNameEn: null, exhibitName: 'X' }];
    assert.deepEqual(await service.sendDigest(), { exhibits: 1, recipients: 0, failed: 0 });
    assert.ok(repo.announced.has('e1'));
  });

  it('chưa gửi được mail → đăng ký báo 503 và không lưu email', async () => {
    mail.canSend = false;
    await assert.rejects(service.subscribe({ email: 'a@x.com', consent: true }, NOW), ServiceUnavailableException);
    assert.equal(repo.rows.length, 0);
    assert.equal(mail.sent.length, 0);
  });

  it('chưa có SMTP → không giành hiện vật; cấu hình lại thì bản tin vẫn gửi đủ', async () => {
    await activeSubscriber('a@x.com');
    repo.newExhibits = [{ exhibitId: 'e1', roomSlug: 's', roomName: 'P', roomNameEn: null, exhibitName: 'X' }];
    mail.canSend = false;
    await assert.rejects(service.sendDigest(), ServiceUnavailableException);
    await service.handleDigestCron();
    assert.equal(repo.announced.size, 0);

    mail.canSend = true;
    mail.isLive = true;
    const sentBefore = mail.sent.length;
    await service.handleDigestCron();
    assert.equal(mail.sent.length, sentBefore + 1);
    assert.ok(repo.announced.has('e1'));
  });

  it('cron bỏ qua khi chỉ bật xem trước trong log', async () => {
    repo.newExhibits = [{ exhibitId: 'e1', roomSlug: 's', roomName: 'P', roomNameEn: null, exhibitName: 'X' }];
    await service.handleDigestCron();
    assert.equal(repo.announced.size, 0);
  });

  it('hai lần gửi chồng nhau trong cùng tiến trình → lần sau bị từ chối 409', async () => {
    repo.newExhibits = [{ exhibitId: 'e1', roomSlug: 's', roomName: 'P', roomNameEn: null, exhibitName: 'X' }];
    const first = service.sendDigest();
    await assert.rejects(service.sendDigest(), ConflictException);
    await first;
  });

  it('thống kê đếm theo trạng thái và hiện vật chờ', async () => {
    await activeSubscriber('a@x.com');
    await service.subscribe({ email: 'b@x.com', consent: true }, NOW);
    repo.newExhibits = [{ exhibitId: 'e1', roomSlug: 's', roomName: 'P', roomNameEn: null, exhibitName: 'X' }];
    assert.deepEqual(await service.stats(), { activeSubscribers: 1, pendingSubscribers: 1, newExhibits: 1, mailLive: false });
  });

  it('dọn đăng ký pending quá hạn, giữ người active', async () => {
    await activeSubscriber('a@x.com');
    await service.subscribe({ email: 'b@x.com', consent: true }, NOW);
    repo.rows.forEach((r) => { r.createdAt = NOW; });
    assert.equal(await service.handleCleanupCron(new Date(NOW.getTime() + PENDING_RETENTION_MS - 1)), 0);
    assert.equal(await service.handleCleanupCron(new Date(NOW.getTime() + PENDING_RETENTION_MS + 1)), 1);
    assert.deepEqual(repo.rows.map((r) => r.email), ['a@x.com']);
  });

  it('groupDigestRooms: tên thiếu bản tiếng Anh thì về tiếng Việt', () => {
    const rooms = groupDigestRooms(
      [
        { exhibitId: 'e1', roomSlug: 'a', roomName: 'Phòng A', roomNameEn: null, exhibitName: { vi: 'Tượng' } },
        { exhibitId: 'e2', roomSlug: 'b', roomName: 'Phòng B', roomNameEn: 'Room B', exhibitName: { vi: 'Bình', en: 'Vase' } },
      ],
      'en',
    );
    assert.deepEqual(rooms, [
      { slug: 'a', name: 'Phòng A', exhibits: [{ id: 'e1', name: 'Tượng' }] },
      { slug: 'b', name: 'Room B', exhibits: [{ id: 'e2', name: 'Vase' }] },
    ]);
  });
});
