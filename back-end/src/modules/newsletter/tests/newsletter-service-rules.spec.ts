import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { NewsletterSubscriber, SubscriberStatus } from '../entities/newsletter-subscriber.entity';
import type { NewExhibitRow, NewsletterRepository } from '../repositories/newsletter.repository';
import type { MailMessage, MailService } from '../services/mail.service';
import { groupDigestRooms, NewsletterService, SUBSCRIBE_ACCEPTED } from '../services/newsletter.service';

const CONFIG = { getOrThrow: () => 'https://museum.example///' } as unknown as ConfigService;
const NOW = new Date('2026-12-21T01:00:00Z');

describe('NewsletterService — tranh chấp đăng ký, phân lô người nhận và chịu lỗi cron', () => {
  it('subscribe: tranh chấp đồng thời (insertIfAbsent = false) trả accepted nhưng không gửi mail trùng; honeypot chỉ khoảng trắng vẫn đăng ký bình thường', async () => {
    const sent: MailMessage[] = [];
    const updates: Array<{ id: string; data: Partial<NewsletterSubscriber> }> = [];
    let insertResult = false;
    const repo = {
      findByEmail: async () => null,
      create: (data: Partial<NewsletterSubscriber>) => Object.assign(new NewsletterSubscriber(), { id: 'sub-1', ...data }),
      insertIfAbsent: async () => insertResult,
      update: async (id: string, data: Partial<NewsletterSubscriber>) => { updates.push({ id, data }); },
    } as unknown as NewsletterRepository;
    const mail = {
      canSend: true,
      isLive: true,
      send: async (msg: MailMessage) => { sent.push(msg); },
    } as unknown as MailService;
    const svc = new NewsletterService(repo, mail, CONFIG);

    assert.deepEqual(await svc.subscribe({ email: 'race@x.com', consent: true }, NOW), SUBSCRIBE_ACCEPTED);
    assert.equal(sent.length, 0);
    assert.equal(updates.length, 0);

    insertResult = true;
    assert.deepEqual(await svc.subscribe({ email: 'human@x.com', consent: true, website: '   ' }, NOW), SUBSCRIBE_ACCEPTED);
    assert.equal(sent.length, 1);
    assert.equal(updates.length, 1);
  });

  it('confirm: bản ghi có confirmExpiresAt = null vẫn bị từ chối 400 dù khớp hash', async () => {
    const repo = {
      findByConfirmTokenHash: async () => Object.assign(new NewsletterSubscriber(), {
        id: 'sub-1',
        status: SubscriberStatus.PENDING,
        confirmExpiresAt: null,
      }),
    } as unknown as NewsletterRepository;
    const svc = new NewsletterService(repo, { canSend: true, isLive: true } as unknown as MailService, CONFIG);

    await assert.rejects(svc.confirm('any-token', NOW), BadRequestException);
  });

  it('sendDigest: duyệt nhiều lô người nhận bằng con trỏ afterId; chỉ gửi hiện vật thực sự giành được; nhả khóa digestRunning sau lỗi', async () => {
    const batchA = Array.from({ length: 100 }, (_, i) =>
      Object.assign(new NewsletterSubscriber(), {
        id: `0000-${String(i).padStart(3, '0')}`,
        email: `u${i}@x.com`,
        locale: 'vi',
        status: SubscriberStatus.ACTIVE,
        unsubscribeToken: `unsub-${i}`,
      }),
    );
    const batchB = [
      Object.assign(new NewsletterSubscriber(), {
        id: '0000-100',
        email: 'u100@x.com',
        locale: 'en',
        status: SubscriberStatus.ACTIVE,
        unsubscribeToken: 'unsub-100',
      }),
    ];
    const cursors: Array<string | null> = [];
    const sent: MailMessage[] = [];
    let failClaim = true;

    const repo = {
      findNewPublicExhibits: async (): Promise<NewExhibitRow[]> => [
        { exhibitId: 'e1', roomSlug: 'r1', roomName: 'Phòng 1', roomNameEn: 'Room 1', exhibitName: 'Vật 1' },
        { exhibitId: 'e2', roomSlug: 'r1', roomName: 'Phòng 1', roomNameEn: 'Room 1', exhibitName: 'Vật 2' },
      ],
      claimExhibits: async () => {
        if (failClaim) throw new Error('db temporary error');
        // Chỉ giành được e2 (e1 đã có worker khác giành trước).
        return ['e2'];
      },
      activeBatch: async (afterId: string | null) => {
        cursors.push(afterId);
        if (afterId === null) return batchA;
        if (afterId === '0000-099') return batchB;
        return [];
      },
    } as unknown as NewsletterRepository;
    const mail = {
      canSend: true,
      isLive: true,
      send: async (msg: MailMessage) => { sent.push(msg); },
    } as unknown as MailService;
    const svc = new NewsletterService(repo, mail, CONFIG);

    // Lần 1 gặp lỗi DB: phải nhả khóa digestRunning trong finally để lần 2 chạy được thay vì kẹt 409.
    await assert.rejects(svc.sendDigest(), /db temporary error/);

    failClaim = false;
    const res = await svc.sendDigest();
    assert.deepEqual(res, { exhibits: 1, recipients: 101, failed: 0 });
    assert.deepEqual(cursors, [null, '0000-099', '0000-100']);
    assert.ok(sent[0].text.includes('Vật 2'));
    assert.ok(!sent[0].text.includes('Vật 1'));
  });

  it('handleDigestCron và handleCleanupCron nuốt lỗi hạ tầng để không làm sập lịch cron', async () => {
    const repo = {
      findNewPublicExhibits: async () => { throw new Error('query timeout'); },
      deleteStalePending: async () => { throw new Error('delete lock'); },
    } as unknown as NewsletterRepository;
    const svc = new NewsletterService(repo, { canSend: true, isLive: true } as unknown as MailService, CONFIG);

    await assert.doesNotReject(svc.handleDigestCron());
    assert.equal(await svc.handleCleanupCron(NOW), 0);
  });

  it('groupDigestRooms: gom nhiều hiện vật chung phòng, tên thiếu fallback "—" và locale vi bỏ qua roomNameEn', () => {
    const rooms = groupDigestRooms(
      [
        { exhibitId: 'e1', roomSlug: 'r1', roomName: 'Phòng Gốm', roomNameEn: 'Pottery', exhibitName: '' },
        { exhibitId: 'e2', roomSlug: 'r1', roomName: 'Phòng Gốm', roomNameEn: 'Pottery', exhibitName: { vi: 'Bình', en: 'Vase' } },
      ],
      'vi',
    );
    assert.deepEqual(rooms, [
      {
        slug: 'r1',
        name: 'Phòng Gốm',
        exhibits: [
          { id: 'e1', name: '—' },
          { id: 'e2', name: 'Bình' },
        ],
      },
    ]);
  });
});
