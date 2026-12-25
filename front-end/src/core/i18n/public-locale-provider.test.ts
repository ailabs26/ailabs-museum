import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHooks, installDom, renderHook, waitUntil } from '@/hooks/renderHook.testHelper';
import { publicLocaleStore } from '@/helpers/publicLocale';
import { envelope, failure, stubHttp, type StubReply } from '@/services/stubHttp.testHelper';
import en from './ui-strings/en.json';
import fr from './ui-strings/fr.json';
import { PublicLocaleProvider, usePublicErrorText, usePublicLocale, usePublicT } from './public-locale';

const KEY = 'ui.guided.start';
const VI = 'Bắt đầu tham quan có hướng dẫn';

describe('PublicLocaleProvider', () => {
  let client: QueryClient;
  let stub: ReturnType<typeof stubHttp>;
  let cms: (locale: string) => StubReply;
  let dom: ReturnType<typeof installDom>;

  beforeEach(() => {
    dom = installDom();
    publicLocaleStore.update(() => 'vi');
    client = new QueryClient();
    cms = () => ({ body: envelope({}) });
    stub = stubHttp(({ params }) => cms((params as { locale: string }).locale));
  });
  afterEach(() => {
    cleanupHooks();
    stub.restore();
    client.clear();
  });

  const mount = () => renderHook(() => ({ ...usePublicLocale(), errorText: usePublicErrorText() }), {
    props: undefined,
    wrapper: ({ children }) => createElement(QueryClientProvider, { client }, createElement(PublicLocaleProvider, null, children)),
  });

  it('CMS lỗi → vẫn hiện bản dịch dựng sẵn của ngôn ngữ đang chọn', async () => {
    cms = () => failure(500, 'Lỗi');
    const { result } = mount();
    act(() => result.current.setLocale('en'));
    await waitUntil(() => result.current.t(KEY, VI) !== VI, 'từ điển tiếng Anh');
    expect(result.current.t(KEY, VI)).toBe(en[KEY]);
  });

  it('đổi ngôn ngữ: gọi CMS đúng locale, chữ và <html lang> đổi theo, lưu lại cho lần sau', async () => {
    cms = (locale) => ({ body: envelope(locale === 'fr' ? { 'ui.custom': 'Bonjour {name}' } : {}) });
    const { result } = mount();
    expect(dom.document.documentElement.lang).toBe('vi');
    act(() => result.current.setLocale('fr'));
    await waitUntil(() => result.current.t('ui.custom', 'Chào {name}', { name: 'Lan' }) === 'Bonjour Lan', 'chuỗi CMS');
    await waitUntil(() => result.current.t(KEY, VI) === fr[KEY], 'từ điển tiếng Pháp');
    expect(dom.document.documentElement.lang).toBe('fr');
    expect(stub.seen.map((request) => request.params)).toEqual([{ locale: 'vi' }, { locale: 'fr' }]);
    expect(dom.storage.get('aura:visitor:locale:v1')).toBe('{"version":1,"value":"fr"}');
  });

  it('tiếng Việt cũng đọc chuỗi CMS để sửa chữ không cần deploy', async () => {
    cms = () => ({ body: envelope({ [KEY]: 'Đi thôi' }) });
    const { result } = mount();
    expect(result.current.t(KEY, VI)).toBe(VI);
    await waitUntil(() => result.current.t(KEY, VI) === 'Đi thôi', 'chuỗi CMS tiếng Việt');
  });

  it('rời phần công khai trả <html lang> về tiếng Việt cho trang quản trị', () => {
    const view = mount();
    act(() => view.result.current.setLocale('ja'));
    expect(dom.document.documentElement.lang).toBe('ja');
    view.unmount();
    expect(dom.document.documentElement.lang).toBe('vi');
  });

  it('lỗi từ service: tiếng Việt hiện câu chi tiết, ngôn ngữ khác không hiện tiếng Việt', async () => {
    const { result } = mount();
    const error = new Error('Không kết nối được máy chủ');
    expect(result.current.errorText(error)).toBe('Không kết nối được máy chủ');
    act(() => result.current.setLocale('en'));
    await waitUntil(() => result.current.errorText(error) === en['ui.common.load-failed-detail'], 'câu lỗi tiếng Anh');
  });
});

describe('usePublicT ngoài provider (trang quản trị)', () => {
  beforeEach(() => { installDom(); });
  afterEach(cleanupHooks);

  it('trả câu dự phòng đã điền tham số, không cần provider', () => {
    const { result } = renderHook(() => usePublicT(), { props: undefined });
    expect(result.current('ui.bat-ky', 'Phòng {name}', { name: 'Đồng' })).toBe('Phòng Đồng');
  });

  it('usePublicLocale ngoài provider thì báo lỗi', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => usePublicLocale(), { props: undefined })).toThrow('PublicLocaleProvider');
    vi.restoreAllMocks();
  });
});
