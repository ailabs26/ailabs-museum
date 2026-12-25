import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AuthContext, type AuthContextValue } from './auth.context';
import { RequirePermission } from './RequirePermission';
import { useAuth } from './use-auth';

function render(granted: string[], props: { anyOf?: string[]; allOf?: string[]; fallback?: string }) {
  const auth = {
    hasPermission: (code: string) => granted.includes(code),
    hasAnyPermission: (codes: string[]) => codes.some((code) => granted.includes(code)),
  } as AuthContextValue;
  return renderToStaticMarkup(createElement(AuthContext.Provider, { value: auth },
    createElement(RequirePermission, { ...props, children: 'nút xóa' })));
}

describe('RequirePermission', () => {
  it.each([
    ['anyOf: có một quyền là đủ', ['b'], { anyOf: ['a', 'b'] }, true],
    ['anyOf: không có quyền nào', ['c'], { anyOf: ['a', 'b'] }, false],
    ['allOf: đủ mọi quyền', ['a', 'b'], { allOf: ['a', 'b'] }, true],
    ['allOf: thiếu một quyền', ['a'], { allOf: ['a', 'b'] }, false],
    ['cả hai: đạt anyOf nhưng thiếu allOf', ['a'], { anyOf: ['a'], allOf: ['b'] }, false],
    ['cả hai: đạt allOf nhưng thiếu anyOf', ['b'], { anyOf: ['a'], allOf: ['b'] }, false],
    ['không yêu cầu quyền', [], {}, true],
    ['danh sách yêu cầu rỗng coi như không yêu cầu', [], { anyOf: [], allOf: [] }, true],
  ] as [string, string[], { anyOf?: string[]; allOf?: string[] }, boolean][])('%s', (_name, granted, props, visible) => {
    expect(render(granted, props)).toBe(visible ? 'nút xóa' : '');
  });

  it('thiếu quyền thì hiện fallback thay cho nội dung', () => {
    expect(render([], { allOf: ['a'], fallback: 'không có quyền' })).toBe('không có quyền');
  });
});

describe('useAuth', () => {
  it('dùng ngoài AuthProvider thì báo lỗi rõ ràng thay vì coi như có quyền', () => {
    const Outside = () => { useAuth(); return null; };
    expect(() => renderToStaticMarkup(createElement(Outside))).toThrow('AuthProvider');
  });
});
