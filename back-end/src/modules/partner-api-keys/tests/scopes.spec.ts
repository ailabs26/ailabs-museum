import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { API_SCOPES, hasScope } from '../constants/scopes';

describe('hasScope', () => {
  it('public:read bao trùm mọi scope nội dung nhưng KHÔNG gồm analytics', () => {
    for (const scope of ['public:read', 'rooms:read', 'exhibits:read', 'media:read', 'tour:embed'] as const) {
      assert.equal(hasScope(['public:read'], scope), true, scope);
    }
    assert.equal(hasScope(['public:read'], 'analytics:read'), false);
  });

  it('scope hẹp không suy ngược thành scope khác; danh sách rỗng không có quyền gì', () => {
    for (const granted of API_SCOPES.filter((scope) => scope !== 'public:read')) {
      for (const required of API_SCOPES) assert.equal(hasScope([granted], required), granted === required, `${granted} → ${required}`);
    }
    for (const required of API_SCOPES) assert.equal(hasScope([], required), false);
  });
});
