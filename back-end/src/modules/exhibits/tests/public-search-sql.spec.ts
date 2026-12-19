import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { metadataExhibitsRepository, distinctPaginationSql } from './metadata-datasource';
import { AddExhibitPublicSearchText1794400000000 } from '../../../database/migrations/1794400000000-AddExhibitPublicSearchText';
import { PUBLIC_SEARCH_TEXT_EXPRESSION } from '../entities/exhibit-revision.entity';
import { SUPPORTED_LOCALES } from '../../translations/constants/locales';

// ============================================================================
// VT-077 — SQL-LEVEL test (không cần Postgres) trên metadata TypeORM THẬT.
// Mục tiêu: bắt đúng 2 lỗi reviewer báo mà fake QueryBuilder KHÔNG thấy, và chốt
// bản sửa ILIKE. Đây là bài học "who tests the tests": unit test mock cho GREEN giả.
//   - 🔴#1 SQL 500 trên Postgres: cột ORDER BY không được select → subquery distinctAlias hỏng.
//   - 🔴#2 lộ hiện vật phòng không ACTIVE: thiếu điều kiện theo room.
//   - 🟡 ILIKE khớp khóa JSON + không escape %/_.
// ============================================================================

/** Lấy các cột `"distinctAlias"."x"` mà ORDER BY ngoài tham chiếu. */
function distinctColsReferenced(outer: string): string[] {
  return [...outer.matchAll(/"distinctAlias"\."([a-z_]+)"/g)].map((m) => m[1]);
}
/** Lấy các cột được truy vấn TRONG select ra (alias sau AS). */
function innerColsProduced(inner: string): Set<string> {
  return new Set([...inner.matchAll(/ AS "([a-z_]+)"/g)].map((m) => m[1]));
}

describe('VT-077 searchPublicExhibits — SQL sinh ra (metadata thật, không DB)', () => {
  it('🔴#1 invariant: MỌI cột trong ORDER BY của subquery phân trang đều được select ở truy vấn trong', async () => {
    const repo = await metadataExhibitsRepository();
    // Có join (room, publishedRevision) + take ⇒ TypeORM dùng subquery distinctAlias.
    const qb = repo.buildPublicSearchIdQuery({ q: 'gốm' }).skip(20).take(20);
    const { inner, outer } = distinctPaginationSql(qb);

    const produced = innerColsProduced(inner);
    const referenced = distinctColsReferenced(outer);
    for (const col of referenced) {
      assert.ok(
        produced.has(col),
        `cột ORDER BY "${col}" KHÔNG được select ở truy vấn trong ⇒ Postgres: column "distinctAlias.${col}" does not exist (500). ` +
          `Inner select hiện có: ${[...produced].join(', ')}`,
      );
    }
    // Chốt cụ thể: display_order phải có mặt (regression của bản cũ `select(['exhibit.id'])`).
    assert.ok(produced.has('exhibit_display_order'), 'thiếu exhibit_display_order trong select');
  });

  it('🔴#2 ranh giới phòng: innerJoin rooms + lọc room ACTIVE và chưa xóa', async () => {
    const repo = await metadataExhibitsRepository();
    const qb = repo.buildPublicSearchIdQuery({});
    const sql = qb.getQuery();
    const params = qb.getParameters();

    assert.match(sql, /INNER JOIN "rooms"/, 'phải innerJoin rooms (hiện vật bắt buộc thuộc 1 phòng công khai)');
    assert.match(sql, /"room"\."status" = :roomStatus/);
    assert.match(sql, /"room"\."is_deleted" = :roomDeleted/);
    assert.equal(params.roomStatus, 'active');
    assert.equal(params.roomDeleted, false);
  });

  it('🟡 tìm kiếm: chỉ trường hiển thị, KHÔNG cast cả content sang text, có ESCAPE', async () => {
    const repo = await metadataExhibitsRepository();
    const sql = repo.buildPublicSearchIdQuery({ q: 'abc' }).getQuery();

    assert.doesNotMatch(
      sql,
      /CAST\(\s*"?publishedRevision"?\."?content"?\s+AS\s+text\)/i,
      'không được cast cả JSONB content sang text (khớp nhầm khóa JSON + trường nội bộ)',
    );
    // Văn bản hiện vật lấy từ cột generated có GIN trigram; `state` là literal để planner dùng được partial index.
    assert.match(
      sql,
      /"exhibit"\."published_revision_id" IN \(SELECT "r"\."id" FROM "exhibit_revisions" "r" WHERE "r"\."state" = 'approved' AND "r"\."public_search_text" LIKE lower\(:search\)/,
    );
    // Tên phòng + bản dịch tên phòng.
    assert.match(sql, /"exhibit"\."room_id" IN \(SELECT "rm"\."id" FROM "rooms" "rm" WHERE "rm"\."name" ILIKE :search/);
    assert.match(sql, /"rm"\."translations"->'name'->>'ja' ILIKE :search/);
    // Mọi mệnh đề LIKE/ILIKE đều kèm ESCAPE để %/_ không thành wildcard.
    const likeCount = (sql.match(/LIKE (lower\()?:search\)?/g) ?? []).length;
    const escapeCount = (sql.match(/LIKE (lower\()?:search\)? ESCAPE '\\'/g) ?? []).length;
    assert.ok(likeCount > 0 && likeCount === escapeCount, 'mọi LIKE/ILIKE phải có ESCAPE');
  });

  it('bỏ dấu ngăn trường U+001F khỏi q để không khớp vắt qua hai trường', async () => {
    const repo = await metadataExhibitsRepository();
    assert.equal(repo.buildPublicSearchIdQuery({ q: 'a\x1fb' }).getParameters().search, '%ab%');
  });

  it('migration tạo cột public_search_text đúng PUBLIC_SEARCH_TEXT_EXPRESSION, phủ mọi ngôn ngữ', async () => {
    const queries: { sql: string; params?: unknown[] }[] = [];
    const runner = { query: async (sql: string, params?: unknown[]) => { queries.push({ sql, params }); } };
    await new AddExhibitPublicSearchText1794400000000().up(runner as never);

    const alter = queries.find((q) => q.sql.includes('ADD "public_search_text"'));
    assert.ok(alter?.sql.includes(`GENERATED ALWAYS AS (${PUBLIC_SEARCH_TEXT_EXPRESSION}) STORED`), 'biểu thức cột lệch entity');
    const metadata = queries.find((q) => q.sql.includes('INSERT INTO "typeorm_metadata"'));
    assert.deepEqual(metadata?.params, [PUBLIC_SEARCH_TEXT_EXPRESSION], 'typeorm_metadata phải lưu đúng biểu thức');
    for (const lang of SUPPORTED_LOCALES) {
      assert.ok(PUBLIC_SEARCH_TEXT_EXPRESSION.includes(`"content"->'name'->>'${lang}'`), `thiếu tên ${lang}`);
      assert.ok(PUBLIC_SEARCH_TEXT_EXPRESSION.includes(`"content"->'description'->>'${lang}'`), `thiếu mô tả ${lang}`);
    }
  });

  it("🟡 escape wildcard: q='50%_off' được escape %/_ trong param", async () => {
    const repo = await metadataExhibitsRepository();
    const qb = repo.buildPublicSearchIdQuery({ q: '50%_off' });
    assert.equal(qb.getParameters().search, '%50\\%\\_off%', 'phải escape cả % và _');
  });

  it('AC-4 thứ tự ổn định: ORDER BY roomId, displayOrder, id (khớp index room_order_id)', async () => {
    const repo = await metadataExhibitsRepository();
    const sql = repo.buildPublicSearchIdQuery({}).getQuery();
    // Các cột order-by nằm trong SELECT nên TypeORM sắp theo alias; id ở CUỐI = tiebreaker duy nhất.
    assert.match(
      sql,
      /ORDER BY "exhibit_room_id" ASC, "exhibit_display_order" ASC, "exhibit_id" ASC/,
    );
  });
});
