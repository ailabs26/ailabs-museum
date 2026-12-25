import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHooks } from '@/hooks/renderHook.testHelper';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { makeDisplay } from './componentTree.testHelper';
import { cleanupScenes, installSceneDom, mountScene } from './scene.testHelper';
import { XrDetailsPanel } from './XrDetailsPanel';

describe('XrDetailsPanel: bảng chữ trong kính VR', () => {
  let drawn: string[];
  beforeEach(() => {
    const { document } = installSceneDom();
    drawn = [];
    // Bút vẽ giả: mỗi ký tự rộng 20 px, ghi lại chữ khách sẽ đọc được trên bảng.
    const context = { measureText: (text: string) => ({ width: text.length * 20 }), fillRect: () => { drawn = []; }, strokeRect: () => {}, fillText: (text: string) => { drawn.push(text); } };
    Object.assign(document, { createElement: () => ({ getContext: () => context }) });
  });
  afterEach(() => { cleanupScenes(); cleanupHooks(); });

  function mount(display: MuseumDisplay | undefined, activeHotspotId?: string) {
    const onPageCount = vi.fn();
    const element = (page: number) => createElement(XrDetailsPanel, { display, activeHotspotId, page, onPageCount });
    const scene = mountScene(element(0));
    /** Phần nội dung của trang, bỏ hàng nút ở cuối bảng. */
    const read = (page: number) => { scene.rerender(element(page)); return { lines: drawn.slice(0, -4), counter: drawn.at(-3) }; };
    return { read, pages: () => onPageCount.mock.lastCall![0] as number };
  }

  it('nội dung dài được ngắt dòng và chia trang, đọc hết các trang thì không mất chữ nào', () => {
    const description = Array.from({ length: 300 }, (_, index) => `từ${index}`).join(' ');
    const view = mount(makeDisplay('a', { title: 'Tượng', description, transcript: 'LờiThuyếtMinhKhôngCóDấuCách'.repeat(10) }));
    expect(view.pages()).toBeGreaterThan(1);
    const pages = Array.from({ length: view.pages() }, (_, page) => view.read(page));
    expect(pages.map((page) => page.counter)).toEqual(pages.map((_, index) => `${index + 1}/${pages.length}`));
    const lines = pages.flatMap((page) => page.lines);
    expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(46);
    expect(lines.join('')).toBe(`Tượng${description}${'LờiThuyếtMinhKhôngCóDấuCách'.repeat(10)}`);
  });

  it('đang mở câu chuyện thì chỉ hiện câu chuyện đó; đóng lại thì hiện mô tả và mọi điểm chú ý', () => {
    const display = makeDisplay('a', { title: 'Tượng', description: 'Mô tả', hotspots: [{ id: 'mắt', label: 'Mắt', body: 'Khảm trai' }, { id: 'tay', label: 'Tay', body: 'Gỗ' }] });
    expect(mount(display, 'tay').read(0).lines.filter(Boolean)).toEqual(['Tượng', 'Tay', 'Gỗ']);
    expect(mount(display).read(0).lines.filter(Boolean)).toEqual(['Tượng', 'Mô tả', 'Mắt: Khảm trai', 'Tay: Gỗ']);
  });

  it('chưa chọn hiện vật thì hướng dẫn cách đi và chọn; số trang vượt quá thì hiện trang cuối', () => {
    const view = mount(undefined);
    expect(view.read(0).lines.join(' ')).toContain('Tham quan VR');
    expect(mount(makeDisplay('a')).read(9)).toMatchObject({ counter: '1/1', lines: expect.arrayContaining(['Mô tả a']) });
  });
});
