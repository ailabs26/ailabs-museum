import { describe, expect, it } from 'vitest';
import en from './ui-strings/en.json';
import { fillParams, translate } from './public-locale';

describe('fillParams', () => {
  it('thay tham số, giữ nguyên tham số không có; không truyền thì trả nguyên chuỗi', () => {
    expect(fillParams('Khám phá {name} ({count})', { name: 'Phòng A', count: 2 })).toBe('Khám phá Phòng A (2)');
    expect(fillParams('Khám phá {name}', {})).toBe('Khám phá {name}');
    expect(fillParams('Khám phá {name}')).toBe('Khám phá {name}');
  });
});

describe('translate (chuỗi giao diện công khai)', () => {
  it('ưu tiên chuỗi CMS, rồi từ điển dựng sẵn, cuối cùng câu tiếng Việt trong code', () => {
    const cms = { 'ui.a': 'CMS' };
    const bundled = { 'ui.a': 'Bundled', 'ui.b': 'Bundled {name}' };
    expect(translate([cms, bundled], 'ui.a', 'Việt')).toBe('CMS');
    expect(translate([cms, bundled], 'ui.b', 'Việt {name}', { name: 'Lan' })).toBe('Bundled Lan');
    expect(translate([cms, bundled], 'ui.c', 'Việt {name}', { name: 'Lan' })).toBe('Việt Lan');
  });

  it('CMS chưa tải hoặc lỗi thì vẫn ra đúng ngôn ngữ nhờ từ điển dựng sẵn', () => {
    expect(translate([undefined, en], 'ui.guided.start', 'Bắt đầu tham quan có hướng dẫn')).toBe(en['ui.guided.start']);
    expect(en['ui.guided.start']).not.toMatch(/Bắt đầu/);
  });

  it('bỏ qua chuỗi rỗng (ngôn ngữ chưa dịch trong CMS)', () => {
    expect(translate([{ 'ui.a': '' }, { 'ui.a': 'Bundled' }], 'ui.a', 'Việt')).toBe('Bundled');
  });
});
