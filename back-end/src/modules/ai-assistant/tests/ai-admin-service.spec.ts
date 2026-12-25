import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadGatewayException, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiProvider, AiProviderKind } from '../entities/ai-provider.entity';
import type { AiSettings } from '../entities/ai-settings.entity';
import type { AiRepository } from '../repositories/ai.repository';
import { AiAdminService, originOf, vnDate, vnMidnight } from '../services/ai-admin.service';
import type { AiIndexService } from '../services/ai-index.service';
import { AiSecretService } from '../services/ai-secret.service';
import { EmbeddingError } from '../services/embedding.client';
import { LlmClient, LlmError } from '../services/llm.client';

const secrets = new AiSecretService(new ConfigService({ ai: { secretKey: 'unit-test-key' } }));

const provider = (overrides: Partial<AiProvider> = {}) => Object.assign(new AiProvider(), {
  id: 'p1', name: 'Ollama', kind: AiProviderKind.OPENROUTER, baseUrl: 'https://llm.test/v1', model: 'm',
  apiKeySealed: null, apiKeyLast4: null, temperature: 0.3, maxTokens: 800, isActive: false,
  createdAt: new Date(0), updatedAt: new Date(0), ...overrides,
});

const settingsOf = () => ({ enabled: false, dailyLimit: 100, topK: 5, minScore: 0.4, extraInstructions: 'cũ' }) as AiSettings;

function admin(repo: Record<string, unknown>, index: Record<string, unknown> = {}, llm: unknown = new LlmClient()) {
  return new AiAdminService(repo as unknown as AiRepository, index as unknown as AiIndexService, llm as LlmClient, secrets);
}

describe('AiSecretService', () => {
  it('mở lại đúng khóa đã niêm phong; hai lần niêm phong khác nhau; bị sửa hoặc sai khóa → lỗi', () => {
    const sealed = secrets.seal('khóa bí mật');
    assert.equal(secrets.open(sealed), 'khóa bí mật');
    assert.notEqual(secrets.seal('khóa bí mật'), sealed);
    assert.ok(!sealed.includes('khóa'));
    const parts = sealed.split('.');
    parts[3] = Buffer.from('nội dung giả').toString('base64url');
    assert.throws(() => secrets.open(parts.join('.')));
    assert.throws(() => new AiSecretService(new ConfigService({ ai: { secretKey: 'other' } })).open(sealed));
    assert.throws(() => secrets.open('không-đúng-định-dạng'), /không hợp lệ/);
  });
});

describe('AiAdminService — nhà cung cấp', () => {
  it('xóa/bật/thử/sửa nhà cung cấp không tồn tại → 404, không ghi gì', async () => {
    const writes: string[] = [];
    const service = admin({
      findProvider: () => Promise.resolve(null), findProviderWithKey: () => Promise.resolve(null),
      deleteProvider: () => writes.push('delete'), activateProvider: () => writes.push('activate'),
    });
    await assert.rejects(service.deleteProvider('x'), NotFoundException);
    await assert.rejects(service.activateProvider('x'), NotFoundException);
    await assert.rejects(service.testProvider('x'), NotFoundException);
    await assert.rejects(service.updateProvider('x', { name: 'n' }), NotFoundException);
    assert.deepEqual(writes, []);
  });

  it('bật nhà cung cấp trả isActive=true và gọi đúng id', async () => {
    const activated: string[] = [];
    const service = admin({
      findProvider: () => Promise.resolve(provider()), activateProvider: (id: string) => { activated.push(id); return Promise.resolve(); },
    });
    assert.equal((await service.activateProvider('p1')).isActive, true);
    assert.deepEqual(activated, ['p1']);
  });

  it('nhà cung cấp thứ hai không tự bật', async () => {
    const service = admin({
      createProvider: (data: Partial<AiProvider>) => provider(data),
      saveProvider: (saved: AiProvider) => Promise.resolve(saved),
      listProviders: () => Promise.resolve([provider(), provider({ id: 'p2' })]),
      activateProvider: () => assert.fail('không được tự bật'),
    });
    const view = await service.createProvider({ name: 'B', kind: AiProviderKind.OPENROUTER, baseUrl: 'https://b.test', model: 'm' });
    assert.deepEqual([view.isActive, view.hasApiKey, view.temperature, view.maxTokens], [false, false, 0.3, 800]);
  });

  it('sửa temperature = 0 được giữ (không bị coi là "không gửi")', async () => {
    const stored = provider();
    const service = admin({ findProviderWithKey: () => Promise.resolve(stored), saveProvider: (saved: AiProvider) => Promise.resolve(saved) });
    assert.equal((await service.updateProvider('p1', { temperature: 0 })).temperature, 0);
  });

  it('thử kết nối thành công: gửi khóa đã giải mã, cắt câu trả lời 200 ký tự, kết quả không chứa khóa', async () => {
    let usedKey: string | null = null;
    const service = admin(
      { findProviderWithKey: () => Promise.resolve(provider({ apiKeySealed: secrets.seal('khoa-1234') })) }, {},
      { chat: (target: { apiKey: string }) => { usedKey = target.apiKey; return Promise.resolve({ text: 'x'.repeat(500), latencyMs: 12 }); } },
    );
    const result = await service.testProvider('p1');
    assert.equal(usedKey, 'khoa-1234');
    assert.deepEqual([result.ok, result.latencyMs, result.reply?.length, result.error], [true, 12, 200, null]);
    assert.ok(!JSON.stringify(result).includes('khoa-1234'));
  });

  it('khóa không giải mã được → ok=false, không gọi LLM; LlmError → ok=false; lỗi lạ → ném tiếp', async () => {
    const repo = (apiKeySealed: string | null) => ({ findProviderWithKey: () => Promise.resolve(provider({ apiKeySealed })) });
    const broken = await admin(repo('v1.hỏng'), {}, { chat: () => assert.fail('không được gọi') }).testProvider('p1');
    assert.equal(broken.ok, false);
    assert.match(broken.error!, /nhập lại khóa/);
    const failed = await admin(repo(null), {}, { chat: () => Promise.reject(new LlmError('hết quota')) }).testProvider('p1');
    assert.deepEqual([failed.ok, failed.error], [false, 'hết quota']);
    await assert.rejects(admin(repo(null), {}, { chat: () => Promise.reject(new TypeError('bug')) }).testProvider('p1'), TypeError);
  });
});

describe('AiAdminService — cài đặt & chỉ mục', () => {
  it('chưa có khóa embedding thì không bật được trợ lý, nhưng tắt và sửa thứ khác vẫn được', async () => {
    const stored = settingsOf();
    const service = admin(
      { getSettings: () => Promise.resolve(stored), saveSettings: (value: AiSettings) => Promise.resolve(value) },
      { status: { embeddingConfigured: false } },
    );
    await assert.rejects(service.updateSettings({ enabled: true }), BadRequestException);
    assert.equal(stored.enabled, false);
    assert.equal((await service.updateSettings({ enabled: false, dailyLimit: 0, minScore: 0 })).dailyLimit, 0);
    assert.equal(stored.minScore, 0);
    assert.equal(stored.topK, 5);
  });

  it('extraInstructions: cắt khoảng trắng; chuỗi trắng → null; không gửi → giữ nguyên', async () => {
    const service = admin(
      { getSettings: () => Promise.resolve(settingsOf()), saveSettings: (value: AiSettings) => Promise.resolve(value) },
      { status: { embeddingConfigured: true } },
    );
    assert.equal((await service.updateSettings({ enabled: true })).extraInstructions, 'cũ');
    assert.equal((await service.updateSettings({ extraInstructions: '  mới  ' })).extraInstructions, 'mới');
    assert.equal((await service.updateSettings({ extraInstructions: '   ' })).extraInstructions, null);
  });

  it('lập chỉ mục: lỗi embedding → 502; lỗi khác (409 đang chạy) giữ nguyên', async () => {
    await assert.rejects(admin({}, { rebuild: () => Promise.reject(new EmbeddingError('quota')) }).rebuildIndex(), BadGatewayException);
    await assert.rejects(admin({}, { rebuild: () => Promise.reject(new ConflictException()) }).rebuildIndex(), ConflictException);
  });
});

describe('AiAdminService — thống kê & bộ lọc ngày', () => {
  const statsRepo = (daily: unknown[]) => ({
    statsTotals: () => Promise.resolve({}), statsDaily: () => Promise.resolve(daily), statsByModel: () => Promise.resolve([]),
    statsByLocale: () => Promise.resolve([]), statsTopSources: () => Promise.resolve([]), countLlmCallsToday: () => Promise.resolve(4),
    getSettings: () => Promise.resolve(settingsOf()),
  });

  it('vnDate/vnMidnight theo giờ Việt Nam: 17:00 UTC đã sang ngày hôm sau', () => {
    assert.equal(vnDate(new Date('2026-12-31T16:59:59Z')), '2026-12-31');
    assert.equal(vnDate(new Date('2026-12-31T17:00:00Z')), '2027-01-01');
    assert.equal(vnMidnight('2027-01-01').toISOString(), '2026-12-31T17:00:00.000Z');
  });

  it('ngày không có câu hỏi được lấp 0; CSV thống kê đủ số dòng, có BOM', async () => {
    const today = vnDate();
    const row = { day: today, total: 5, answered: 3, noContext: 1, failed: 1, tokens: 900 };
    const service = admin(statsRepo([row]));
    const stats = await service.stats(3);
    assert.equal(stats.daily.length, 3);
    assert.deepEqual(stats.daily[2], row);
    assert.equal(stats.daily[0].total, 0);
    assert.deepEqual(stats.today, { llmCalls: 4, dailyLimit: 100 });

    const csv = await service.exportStatsCsv(3);
    assert.equal(csv.charCodeAt(0), 0xfeff);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    assert.equal(lines.length, 4);
    assert.ok(lines[3].includes(today) && lines[3].includes('900'));
  });

  it('lọc câu hỏi: ngày kết thúc tính trọn ngày; mặc định trang 1 cỡ 20', async () => {
    let args: unknown[] = [];
    const service = admin({ listQuestions: (...input: unknown[]) => { args = input; return Promise.resolve([]); } });
    await service.listQuestions({ from: '2026-12-01', to: '2026-12-01' } as never);
    const [filter, page, pageSize] = args as [{ from: Date; to: Date }, number, number];
    assert.equal(filter.to.getTime() - filter.from.getTime(), 86_400_000);
    assert.deepEqual([page, pageSize], [1, 20]);
  });

  it('originOf phân biệt cổng/giao thức; URL hỏng so nguyên chuỗi', () => {
    assert.equal(originOf('https://a.test/v1'), originOf('https://a.test/khác'));
    assert.notEqual(originOf('http://a.test'), originOf('https://a.test'));
    assert.notEqual(originOf('https://a.test'), originOf('https://a.test:8443'));
    assert.equal(originOf(' Hỏng '), 'hỏng');
  });
});
