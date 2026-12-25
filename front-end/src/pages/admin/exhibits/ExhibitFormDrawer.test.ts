import { describe, expect, it } from 'vitest';
import {
  getAutosaveStatusText,
  getExhibitFormGuard,
  getExhibitFormTitle,
} from './ExhibitFormDrawer';

describe('ExhibitFormDrawer state helpers', () => {
  it('resolves loading, error, BR-26 in_review, permission guard, and ready states in priority order', () => {
    expect(
      getExhibitFormGuard({ editLoadState: 'loading', editing: null, canCreate: false, canUpdate: false }),
    ).toBe('loading');
    expect(
      getExhibitFormGuard({ editLoadState: 'error', editing: { revisionState: 'in_review' }, canCreate: true, canUpdate: true }),
    ).toBe('error');
    expect(
      getExhibitFormGuard({ editLoadState: 'ready', editing: { revisionState: 'in_review' }, canCreate: true, canUpdate: true }),
    ).toBe('in_review');
    expect(
      getExhibitFormGuard({ editLoadState: 'ready', editing: { revisionState: 'draft' }, canCreate: true, canUpdate: false }),
    ).toBe('forbidden');
    expect(
      getExhibitFormGuard({ editLoadState: 'ready', editing: null, canCreate: false, canUpdate: true }),
    ).toBe('forbidden');
    expect(
      getExhibitFormGuard({ editLoadState: 'ready', editing: { revisionState: 'draft' }, canCreate: false, canUpdate: true }),
    ).toBe('ready');
    expect(
      getExhibitFormGuard({ editLoadState: 'ready', editing: null, canCreate: true, canUpdate: false }),
    ).toBe('ready');
  });

  it('formats create vs edit drawer titles with 8-char exhibit id prefix', () => {
    expect(getExhibitFormTitle(null)).toBe('Thêm hiện vật mới');
    expect(getExhibitFormTitle({ id: '12345678-aaaa-bbbb-cccc-1234567890ab' })).toBe(
      'Chỉnh sửa hiện vật #12345678',
    );
  });

  it('produces Vietnamese autosave status copy and omits idle/conflict from the inline line', () => {
    expect(getAutosaveStatusText({ status: 'idle', savedAt: null })).toBeNull();
    expect(getAutosaveStatusText({ status: 'conflict', savedAt: null })).toBeNull();
    expect(getAutosaveStatusText({ status: 'saving', savedAt: null })).toBe('Đang tự động lưu…');
    expect(getAutosaveStatusText({ status: 'error', savedAt: null })).toBe('Tự động lưu thất bại — sẽ thử lại.');
    const savedAt = new Date('2026-06-01T10:20:30Z');
    expect(getAutosaveStatusText({ status: 'saved', savedAt })).toBe(
      `Đã lưu nháp lúc ${savedAt.toLocaleTimeString('vi-VN')}`,
    );
  });
});
