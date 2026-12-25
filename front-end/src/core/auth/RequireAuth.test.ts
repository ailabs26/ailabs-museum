import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MantineProvider } from '@mantine/core';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanupHooks, installDom, renderHook } from '@/hooks/renderHook.testHelper';
import { AuthContext, type AuthContextValue } from './auth.context';
import { RequireAuth } from './RequireAuth';

/** Trang quản trị nằm sau guard; trang đăng nhập ở ngoài. */
function app(auth: Partial<AuthContextValue>, admin: ReactNode, login: ReactNode) {
  const value = { isAuthenticated: false, isLoading: false, restoreError: null, ...auth } as AuthContextValue;
  return createElement(MemoryRouter, { initialEntries: ['/admin/users?page=2'] },
    createElement(AuthContext.Provider, { value },
      createElement(Routes, null,
        createElement(Route, { element: createElement(RequireAuth) }, createElement(Route, { path: '/admin/users', element: admin })),
        createElement(Route, { path: '/admin/login', element: login }))));
}
const markup = (auth: Partial<AuthContextValue>) => renderToStaticMarkup(
  createElement(MantineProvider, null, app(auth, 'TRANG QUẢN TRỊ', 'ĐĂNG NHẬP')));

describe('RequireAuth', () => {
  afterEach(cleanupHooks);

  it('đã đăng nhập → vào thẳng trang', () => {
    expect(markup({ isAuthenticated: true })).toContain('TRANG QUẢN TRỊ');
  });

  it('đang khôi phục phiên → chưa hiện trang, cũng chưa chuyển về đăng nhập', () => {
    const html = markup({ isLoading: true });
    expect(html).toContain('mantine-Loader');
    expect(html).not.toMatch(/TRANG QUẢN TRỊ|ĐĂNG NHẬP/);
  });

  it('khôi phục phiên lỗi tạm thời → báo lỗi và cho thử lại, không lộ trang', () => {
    const html = markup({ restoreError: 'Không kết nối được máy chủ' });
    expect(html).toContain('Không kết nối được máy chủ');
    expect(html).toContain('Thử lại');
    expect(html).not.toContain('TRANG QUẢN TRỊ');
  });

  it('chưa đăng nhập → về /admin/login và nhớ trang đang định vào (kèm query)', () => {
    installDom();
    const { result } = renderHook(() => useLocation(), {
      props: undefined, wrapper: ({ children }) => app({}, children, children),
    });
    expect(result.current.pathname).toBe('/admin/login');
    expect(result.current.state).toMatchObject({ from: { pathname: '/admin/users', search: '?page=2' } });
  });
});
