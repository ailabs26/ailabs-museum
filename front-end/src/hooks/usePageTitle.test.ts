import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanupHooks, installDom, renderHook } from './renderHook.testHelper';
import { usePageDescription, usePageTitle, useSocialMeta } from './usePageTitle';

/** `<head>` tối thiểu: chỉ hiểu selector `meta[thuộc-tính="giá trị"]` mà hook dùng. */
class FakeMeta {
  content = '';
  attributes: Record<string, string> = {};
  constructor(private readonly list: FakeMeta[]) {}
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  remove() { this.list.splice(this.list.indexOf(this), 1); }
}

describe('Tiêu đề và thẻ meta theo trang', () => {
  let dom: ReturnType<typeof installDom>;
  let metas: FakeMeta[];

  beforeEach(() => {
    dom = installDom();
    metas = [];
    const querySelector = (selector: string) => {
      const [, name, value] = /^meta\[(\w+)="(.+)"\]$/.exec(selector) ?? [];
      return metas.find((meta) => meta.attributes[name] === value) ?? null;
    };
    Object.assign(dom.document, {
      querySelector, head: { querySelector, appendChild: (meta: FakeMeta) => { metas.push(meta); } }, createElement: () => new FakeMeta(metas),
    });
  });
  afterEach(cleanupHooks);

  const addMeta = (attribute: string, name: string, content: string) => {
    const meta = new FakeMeta(metas);
    meta.setAttribute(attribute, name);
    meta.content = content;
    metas.push(meta);
    return meta;
  };
  const contentOf = (name: string) => metas.find((meta) => Object.values(meta.attributes).includes(name))?.content;

  it('tiêu đề đổi theo trang, trang chủ có tiêu đề riêng, rời trang trả lại tiêu đề cũ', () => {
    dom.document.title = 'Ban đầu';
    const view = renderHook((page: string | null) => usePageTitle(page), { props: 'Bộ sưu tập' as string | null });
    expect(dom.document.title).toBe('Bộ sưu tập — Aura Museum');
    view.rerender(null);
    expect(dom.document.title).toBe('Aura Museum — Nghệ thuật và di sản');
    view.unmount();
    expect(dom.document.title).toBe('Ban đầu');
  });

  it('thẻ chia sẻ: sửa thẻ có sẵn, tạo thẻ còn thiếu; rời trang thì trả giá trị cũ và gỡ thẻ đã tạo', () => {
    addMeta('property', 'og:title', 'Aura');
    dom.window.location.href = 'http://localhost/posts/gom';
    const view = renderHook((title: string) => useSocialMeta(title, 'Mô tả'), { props: 'Gốm' });
    expect(metas).toHaveLength(5);
    expect(['og:title', 'twitter:title', 'og:description', 'twitter:description', 'og:url'].map(contentOf))
      .toEqual(['Gốm', 'Gốm', 'Mô tả', 'Mô tả', 'http://localhost/posts/gom']);
    view.rerender('Đồng');
    expect([metas.length, contentOf('og:title')]).toEqual([5, 'Đồng']);
    view.unmount();
    expect(metas.map((meta) => meta.content)).toEqual(['Aura']);
  });

  it('mô tả trang: khôi phục khi rời trang; index.html thiếu thẻ thì bỏ qua, không lỗi', () => {
    const missing = renderHook(() => usePageDescription(), { props: undefined });
    expect(metas).toHaveLength(0);
    missing.unmount();
    addMeta('name', 'description', 'Tĩnh');
    const view = renderHook(() => usePageDescription(), { props: undefined });
    expect(contentOf('description')).toContain('Khám phá nghệ thuật');
    view.unmount();
    expect(contentOf('description')).toBe('Tĩnh');
  });
});
