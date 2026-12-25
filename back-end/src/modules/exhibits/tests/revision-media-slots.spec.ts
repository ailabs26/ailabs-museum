import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getMetadataArgsStorage } from 'typeorm';
import { REVISION_MEDIA_RELATIONS, REVISION_MEDIA_SLOTS, revisionMediaRefs } from '../constants/revision-media-slots';
import { ExhibitRevision } from '../entities/exhibit-revision.entity';

describe('REVISION_MEDIA_SLOTS', () => {
  it('mỗi slot khớp cột và quan hệ thật của entity (đổi tên một bên là phát hiện ngay)', () => {
    const storage = getMetadataArgsStorage();
    const columns = new Map(storage.columns.filter((c) => c.target === ExhibitRevision).map((c) => [c.propertyName, c.options.name]));
    const relations = new Set(storage.relations.filter((r) => r.target === ExhibitRevision).map((r) => r.propertyName));
    for (const slot of REVISION_MEDIA_SLOTS) {
      assert.equal(columns.get(slot.column), slot.dbColumn, slot.key);
      assert.ok(relations.has(slot.relation), slot.relation);
    }
  });

  it('khóa, cột, trường DTO không trùng; REVISION_MEDIA_RELATIONS đủ 6 quan hệ', () => {
    for (const field of ['key', 'column', 'relation', 'dbColumn', 'dtoField'] as const) {
      assert.equal(new Set(REVISION_MEDIA_SLOTS.map((slot) => slot[field])).size, 6, field);
    }
    assert.equal(Object.keys(REVISION_MEDIA_RELATIONS).length, 6);
  });

  it('revisionMediaRefs chỉ trả slot có media, giữ thứ tự slot; cùng media ở hai slot vẫn tính hai', () => {
    assert.deepEqual(revisionMediaRefs({}), []);
    assert.deepEqual(revisionMediaRefs({ modelMediaId: null, imageMediaId: undefined }), []);
    const refs = revisionMediaRefs({ audioEnMediaId: 'a', modelMediaId: 'm', audioMediaId: 'a' });
    assert.deepEqual(refs.map((ref) => [ref.slot.key, ref.mediaId]), [['model', 'm'], ['audioVi', 'a'], ['audioEn', 'a']]);
  });
});
