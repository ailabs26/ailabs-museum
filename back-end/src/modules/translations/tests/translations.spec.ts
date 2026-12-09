import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  BadRequestException,
  ConflictException,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import { AllExceptionsFilter } from '../../../common/filters/all-exceptions.filter';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { ResponseInterceptor } from '../../../common/interceptors/response.interceptor';
import { appConfig, jwtConfig } from '../../../config';
import { TranslationsController } from '../controllers/translations.controller';
import { ListTranslationsQueryDto } from '../dto/list-translations-query.dto';
import { Translation, type TranslationCategory } from '../entities/translation.entity';
import type { ListTranslationsPageOptions } from '../repositories/translations.repository';
import { TranslationsRepository } from '../repositories/translations.repository';
import { TranslationsService } from '../services/translations.service';

const SECRET = 'translations-spec-jwt-secret-0123456789';
const ACTOR_ID = '11111111-1111-4111-8111-111111111111';
const ENTRY_ID = '22222222-2222-4222-8222-222222222222';
const MISSING_ID = '99999999-9999-4999-8999-999999999999';

function createInMemoryTranslationsRepo() {
  const store = new Map<string, Translation>();
  return {
    store,
    // Mô phỏng truy vấn keyset của repository thật: lọc → namespace > after → sắp xếp → LIMIT.
    listPage: async ({ limit, after, category, q, missing }: ListTranslationsPageOptions) => {
      const keyword = q?.trim().toLowerCase();
      return [...store.values()]
        .filter((item) => !category || item.category === category)
        .filter((item) => !missing || !(item.values[missing] ?? '').trim())
        .filter((item) => !keyword
          || `${item.namespace} ${item.context} ${item.values.vi ?? ''}`.toLowerCase().includes(keyword))
        .filter((item) => after === undefined || item.namespace > after)
        .sort((a, b) => (a.namespace < b.namespace ? -1 : a.namespace > b.namespace ? 1 : 0))
        .slice(0, limit);
    },
    stats: async () => {
      const items = [...store.values()];
      const translated: Record<string, number> = {};
      for (const locale of ['en', 'fr', 'zh', 'ko', 'ja']) {
        translated[locale] = items.filter((item) => (item.values[locale] ?? '').trim()).length;
      }
      return { total: items.length, translated };
    },
    findById: async (id: string) => store.get(id) ?? null,
    findByNamespace: async (namespace: string) =>
      [...store.values()].find((item) => item.namespace === namespace) ?? null,
    create: (data: Partial<Translation>) =>
      Object.assign(new Translation(), {
        id: ENTRY_ID,
        updatedAt: new Date('2026-10-25T10:00:00.000Z'),
        ...data,
      }),
    save: async (entity: Translation) => {
      entity.updatedAt = new Date('2026-10-25T12:00:00.000Z');
      store.set(entity.id, entity);
      return entity;
    },
    remove: async (entity: Translation) => {
      store.delete(entity.id);
    },
  };
}


function listQuery(overrides: Partial<ListTranslationsQueryDto> = {}): ListTranslationsQueryDto {
  return Object.assign(new ListTranslationsQueryDto(), overrides);
}

/** Nạp sẵn các chuỗi vào kho in-memory (mỗi chuỗi có id riêng). */
function seed(
  repo: ReturnType<typeof createInMemoryTranslationsRepo>,
  rows: { namespace: string; category: TranslationCategory; values: Record<string, string> }[],
) {
  rows.forEach((row, index) => {
    repo.store.set(`id-${index}`, Object.assign(new Translation(), {
      id: `id-${index}`, context: '', updatedAt: new Date('2026-10-25T10:00:00.000Z'), ...row,
    }));
  });
}

describe('TranslationsService — nghiệp vụ & làm sạch dữ liệu (#113)', () => {
  it('create() chuẩn hóa context, lọc bỏ locale lạ và lưu chuỗi hợp lệ', async () => {
    const repo = createInMemoryTranslationsRepo();
    const service = new TranslationsService(
      repo as unknown as TranslationsRepository,
    );

    const created = await service.create({
      namespace: 'exhibit.trong-dong.title',
      category: 'exhibit',
      context: '  Tiêu đề hiện vật  ',
      values: {
        vi: '  Trống đồng Ngọc Lũ  ',
        en: 'Ngoc Lu Bronze Drum',
        de: 'Nicht unterstützt',
      },
    });

    assert.equal(created.id, ENTRY_ID);
    assert.equal(created.namespace, 'exhibit.trong-dong.title');
    assert.equal(created.category, 'exhibit');
    assert.equal(created.context, 'Tiêu đề hiện vật');
    assert.deepEqual(created.values, {
      vi: 'Trống đồng Ngọc Lũ',
      en: 'Ngoc Lu Bronze Drum',
    });
  });

  it('create() ném 409 ConflictException khi namespace đã tồn tại', async () => {
    const repo = createInMemoryTranslationsRepo();
    const service = new TranslationsService(
      repo as unknown as TranslationsRepository,
    );

    await service.create({
      namespace: 'ui.cta.explore',
      category: 'ui',
      values: { vi: 'Khám phá' },
    });

    await assert.rejects(
      () =>
        service.create({
          namespace: 'ui.cta.explore',
          category: 'ui',
          values: { vi: 'Khám phá lại' },
        }),
      (err: unknown) =>
        err instanceof ConflictException &&
        /Namespace đã tồn tại/.test(err.message),
    );
  });

  it('updateValues() gộp bản dịch theo ngôn ngữ và báo 404 khi không tìm thấy', async () => {
    const repo = createInMemoryTranslationsRepo();
    const service = new TranslationsService(
      repo as unknown as TranslationsRepository,
    );

    await service.create({
      namespace: 'ui.banner.subtitle',
      category: 'ui',
      values: { vi: 'Bản gốc', en: 'Original' },
    });

    const updated = await service.updateValues(ENTRY_ID, {
      values: { en: '  Updated English  ', ja: '日本語' },
    });

    assert.deepEqual(updated.values, {
      vi: 'Bản gốc',
      en: 'Updated English',
      ja: '日本語',
    });

    await assert.rejects(
      () => service.updateValues(MISSING_ID, { values: { vi: 'Test' } }),
      (err: unknown) => err instanceof NotFoundException,
    );
  });

  it('remove() xóa bản ghi tồn tại và ném 404 khi ID không tồn tại', async () => {
    const repo = createInMemoryTranslationsRepo();
    const service = new TranslationsService(
      repo as unknown as TranslationsRepository,
    );

    await service.create({
      namespace: 'audio.intro.welcome',
      category: 'audio',
      values: { vi: 'Chào mừng' },
    });

    await service.remove(ENTRY_ID);
    assert.equal((await service.list(listQuery())).items.length, 0);

    await assert.rejects(
      () => service.remove(ENTRY_ID),
      (err: unknown) => err instanceof NotFoundException,
    );
  });

  it('list() phân trang keyset theo namespace: nextCursor dẫn tới trang sau, trang cuối trả null', async () => {
    const repo = createInMemoryTranslationsRepo();
    const service = new TranslationsService(repo as unknown as TranslationsRepository);
    seed(repo, ['ui.e', 'ui.a', 'ui.d', 'ui.b', 'ui.c'].map((namespace) => ({
      namespace, category: 'ui' as const, values: { vi: namespace },
    })));

    const first = await service.list(listQuery({ limit: 2 }));
    assert.deepEqual(first.items.map((item) => item.namespace), ['ui.a', 'ui.b']);
    assert.ok(first.nextCursor);

    const second = await service.list(listQuery({ limit: 2, cursor: first.nextCursor! }));
    assert.deepEqual(second.items.map((item) => item.namespace), ['ui.c', 'ui.d']);

    const last = await service.list(listQuery({ limit: 2, cursor: second.nextCursor! }));
    assert.deepEqual(last.items.map((item) => item.namespace), ['ui.e']);
    assert.equal(last.nextCursor, null);

    // Vừa đủ `limit` bản ghi ở trang cuối cũng không trả cursor thừa.
    const exact = await service.list(listQuery({ limit: 5 }));
    assert.equal(exact.items.length, 5);
    assert.equal(exact.nextCursor, null);
  });

  it('list() lọc theo category và từ khóa, ném 400 với cursor rác', async () => {
    const repo = createInMemoryTranslationsRepo();
    const service = new TranslationsService(repo as unknown as TranslationsRepository);
    seed(repo, [
      { namespace: 'exhibit.trong-dong.name', category: 'exhibit', values: { vi: 'Trống đồng' } },
      { namespace: 'room.a.name', category: 'room', values: { vi: 'Phòng trống đồng' } },
      { namespace: 'ui.cta', category: 'ui', values: { vi: 'Khám phá' } },
    ]);

    const rooms = await service.list(listQuery({ category: 'room' }));
    assert.deepEqual(rooms.items.map((item) => item.namespace), ['room.a.name']);

    const found = await service.list(listQuery({ q: 'trống đồng' }));
    assert.deepEqual(found.items.map((item) => item.namespace), ['exhibit.trong-dong.name', 'room.a.name']);

    await assert.rejects(
      () => service.list(listQuery({ cursor: '!!!not-base64url' })),
      (err: unknown) => err instanceof BadRequestException,
    );
  });

  it('list() lọc chuỗi còn thiếu bản dịch (rỗng hoặc toàn khoảng trắng) cho ngôn ngữ đích, kết hợp được với phân trang', async () => {
    const repo = createInMemoryTranslationsRepo();
    const service = new TranslationsService(repo as unknown as TranslationsRepository);
    seed(repo, [
      { namespace: 'ui.a', category: 'ui', values: { vi: 'A', en: 'A' } },
      { namespace: 'ui.b', category: 'ui', values: { vi: 'B' } },
      { namespace: 'ui.c', category: 'ui', values: { vi: 'C', en: '   ' } },
      { namespace: 'ui.d', category: 'ui', values: { vi: 'D', fr: 'D' } },
    ]);

    const missingEn = await service.list(listQuery({ missing: 'en' }));
    assert.deepEqual(missingEn.items.map((item) => item.namespace), ['ui.b', 'ui.c', 'ui.d']);

    const first = await service.list(listQuery({ missing: 'en', limit: 2 }));
    assert.deepEqual(first.items.map((item) => item.namespace), ['ui.b', 'ui.c']);
    const second = await service.list(listQuery({ missing: 'en', limit: 2, cursor: first.nextCursor! }));
    assert.deepEqual(second.items.map((item) => item.namespace), ['ui.d']);
    assert.equal(second.nextCursor, null);

    const missingFr = await service.list(listQuery({ missing: 'fr' }));
    assert.deepEqual(missingFr.items.map((item) => item.namespace), ['ui.a', 'ui.b', 'ui.c']);
  });

  it('stats() trả tổng số chuỗi và số chuỗi đã dịch theo ngôn ngữ đích', async () => {
    const repo = createInMemoryTranslationsRepo();
    const service = new TranslationsService(repo as unknown as TranslationsRepository);
    seed(repo, [
      { namespace: 'ui.a', category: 'ui', values: { vi: 'A', en: 'A' } },
      { namespace: 'ui.b', category: 'ui', values: { vi: 'B', en: 'B', fr: 'B' } },
    ]);

    const stats = await service.stats();
    assert.equal(stats.total, 2);
    assert.equal(stats.translated.en, 2);
    assert.equal(stats.translated.fr, 1);
    assert.equal(stats.translated.ja, 0);
  });
});

describe('TranslationsController — HTTP RBAC & DTO Validation (#111, #113)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const repo = createInMemoryTranslationsRepo();
  const previousSecret = process.env.JWT_ACCESS_SECRET;

  function signToken(permissions: readonly string[]) {
    return jwt.signAsync(
      {
        sub: ACTOR_ID,
        email: 'editor@aura.local',
        displayName: 'Editor',
        roles: [],
        permissions,
      },
      { secret: SECRET, expiresIn: '5m' },
    );
  }

  before(async () => {
    process.env.JWT_ACCESS_SECRET = SECRET;
    const { Test } = await import('@nestjs/testing');
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [appConfig, jwtConfig],
        }),
        JwtModule.register({}),
      ],
      controllers: [TranslationsController],
      providers: [
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
        TranslationsService,
        { provide: TranslationsRepository, useValue: repo },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    jwt = app.get(JwtService);
  });

  after(async () => {
    await app?.close();
    if (previousSecret === undefined) delete process.env.JWT_ACCESS_SECRET;
    else process.env.JWT_ACCESS_SECRET = previousSecret;
  });

  it('chặn 401 khi không có JWT và chặn 403 khi chỉ có quyền exhibit:* (không cho phép fallback)', async () => {
    const server = app.getHttpServer();
    await request(server).get('/translations').expect(401);

    const exhibitOnlyToken = await signToken([
      PERMISSIONS.EXHIBIT_READ,
      PERMISSIONS.EXHIBIT_UPDATE,
    ]);
    await request(server)
      .get('/translations')
      .set('Authorization', `Bearer ${exhibitOnlyToken}`)
      .expect(403);

    await request(server)
      .post('/translations')
      .set('Authorization', `Bearer ${exhibitOnlyToken}`)
      .send({
        namespace: 'exhibit.test.name',
        category: 'exhibit',
        values: { vi: 'Hiện vật' },
      })
      .expect(403);
  });

  it('cho phép GET với translation:read nhưng chặn POST/PATCH/DELETE nếu thiếu translation:manage', async () => {
    const server = app.getHttpServer();
    const readOnlyToken = await signToken([PERMISSIONS.TRANSLATION_READ]);

    await request(server)
      .get('/translations')
      .set('Authorization', `Bearer ${readOnlyToken}`)
      .expect(200);

    await request(server)
      .post('/translations')
      .set('Authorization', `Bearer ${readOnlyToken}`)
      .send({
        namespace: 'exhibit.test.name',
        category: 'exhibit',
        values: { vi: 'Hiện vật' },
      })
      .expect(403);

    await request(server)
      .patch(`/translations/${ENTRY_ID}`)
      .set('Authorization', `Bearer ${readOnlyToken}`)
      .send({ values: { en: 'Artifact' } })
      .expect(403);

    await request(server)
      .delete(`/translations/${ENTRY_ID}`)
      .set('Authorization', `Bearer ${readOnlyToken}`)
      .expect(403);
  });

  it('GET /translations kiểm tra query (limit > 100, category lạ → 400) và GET /translations/stats cần translation:read', async () => {
    const server = app.getHttpServer();
    const readOnlyToken = await signToken([PERMISSIONS.TRANSLATION_READ]);
    const exhibitOnlyToken = await signToken([PERMISSIONS.EXHIBIT_READ]);

    await request(server).get('/translations?limit=101')
      .set('Authorization', `Bearer ${readOnlyToken}`).expect(400);
    await request(server).get('/translations?category=unknown')
      .set('Authorization', `Bearer ${readOnlyToken}`).expect(400);
    // `missing` chỉ nhận ngôn ngữ đích: nguồn `vi` hay mã lạ đều 400.
    for (const missing of ['vi', 'de', "en' OR '1'='1"]) {
      await request(server).get('/translations').query({ missing })
        .set('Authorization', `Bearer ${readOnlyToken}`).expect(400);
    }
    await request(server).get('/translations?missing=ja')
      .set('Authorization', `Bearer ${readOnlyToken}`).expect(200);

    const page = await request(server).get('/translations?limit=5&category=ui&q=abc')
      .set('Authorization', `Bearer ${readOnlyToken}`).expect(200);
    assert.ok(Array.isArray(page.body.data.items));
    assert.equal(page.body.data.nextCursor, null);

    await request(server).get('/translations/stats')
      .set('Authorization', `Bearer ${exhibitOnlyToken}`).expect(403);
    const stats = await request(server).get('/translations/stats')
      .set('Authorization', `Bearer ${readOnlyToken}`).expect(200);
    assert.equal(typeof stats.body.data.total, 'number');
  });

  it('kiểm tra DTO validation (namespace sai định dạng, category không hợp lệ) và luồng CRUD với translation:manage', async () => {
    const server = app.getHttpServer();
    const manageToken = await signToken([
      PERMISSIONS.TRANSLATION_READ,
      PERMISSIONS.TRANSLATION_MANAGE,
    ]);

    // Namespace không hợp lệ (viết hoa / thiếu dấu chấm) -> 400
    await request(server)
      .post('/translations')
      .set('Authorization', `Bearer ${manageToken}`)
      .send({
        namespace: 'InvalidNamespace',
        category: 'ui',
        values: { vi: 'Lỗi' },
      })
      .expect(400);

    // Category không thuộc danh mục -> 400
    await request(server)
      .post('/translations')
      .set('Authorization', `Bearer ${manageToken}`)
      .send({
        namespace: 'ui.valid.key',
        category: 'unknown-category',
        values: { vi: 'Lỗi' },
      })
      .expect(400);

    // Tạo mới hợp lệ -> 201
    const created = await request(server)
      .post('/translations')
      .set('Authorization', `Bearer ${manageToken}`)
      .send({
        namespace: 'ui.header.title',
        category: 'ui',
        context: 'Tiêu đề thanh điều hướng',
        values: { vi: 'Bảo tàng Aura', en: 'Aura Museum' },
      })
      .expect(201);
    assert.equal(created.body.data.namespace, 'ui.header.title');

    // Tạo trùng namespace -> 409
    await request(server)
      .post('/translations')
      .set('Authorization', `Bearer ${manageToken}`)
      .send({
        namespace: 'ui.header.title',
        category: 'ui',
        values: { vi: 'Trùng' },
      })
      .expect(409);

    // Cập nhật bản dịch -> 200
    const patched = await request(server)
      .patch(`/translations/${ENTRY_ID}`)
      .set('Authorization', `Bearer ${manageToken}`)
      .send({ values: { fr: 'Musée Aura' } })
      .expect(200);
    assert.equal(patched.body.data.values.fr, 'Musée Aura');

    // Xóa chuỗi dịch -> 204
    await request(server)
      .delete(`/translations/${ENTRY_ID}`)
      .set('Authorization', `Bearer ${manageToken}`)
      .expect(204);
  });
});
