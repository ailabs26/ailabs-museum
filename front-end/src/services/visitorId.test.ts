import { afterEach, describe, expect, it, vi } from 'vitest';
import { visitorId } from './posts.service';

function storage(initial?: string, blocked = false) {
  const data = new Map(initial ? [['aura.visitorId', initial]] : []);
  const guard = () => { if (blocked) throw new Error('SecurityError'); };
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => { guard(); return data.get(key) ?? null; },
    setItem: (key: string, value: string) => { guard(); data.set(key, value); },
  });
  return data;
}

describe('visitorId', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tạo một lần rồi dùng lại', () => {
    const data = storage();
    const id = visitorId();
    expect(id).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(data.get('aura.visitorId')).toBe(id);
    expect(visitorId()).toBe(id);
  });

  it.each(['ngan', '<script>alert(1)</script>', 'a'.repeat(65)])('giá trị hỏng trong localStorage (%s) được thay mới', (bad) => {
    const data = storage(bad);
    expect(visitorId()).not.toBe(bad);
    expect(data.get('aura.visitorId')).not.toBe(bad);
  });

  it('localStorage bị chặn → mã ổn định trong phiên trang', () => {
    storage(undefined, true);
    expect(visitorId()).toBe(visitorId());
  });
});
