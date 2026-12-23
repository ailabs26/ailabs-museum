import type { AxiosAdapter } from 'axios';
import { http } from '@/core/api/http-client';
import { fetchUiStrings, translationsQueryKey } from './translations-api';

const originalAdapter = http.raw.defaults.adapter;
let lastParams: unknown;

function respond(data: unknown) {
  const adapter: AxiosAdapter = async (config) => {
    lastParams = config.params;
    return { data: { success: true, data }, status: 200, statusText: 'OK', headers: {}, config };
  };
  http.raw.defaults.adapter = adapter;
}

afterEach(() => {
  http.raw.defaults.adapter = originalAdapter;
});

it('gọi endpoint public theo locale và trả map chuỗi', async () => {
  respond({ 'ui.common.retry': 'Retry', 'ui.home.title': 'Museum' });
  await expect(fetchUiStrings('en')).resolves.toEqual({
    'ui.common.retry': 'Retry',
    'ui.home.title': 'Museum',
  });
  expect(lastParams).toEqual({ locale: 'en' });
  expect(translationsQueryKey('en')).toEqual(['public-translations', 'en']);
});

it('bỏ giá trị rỗng/không phải chuỗi nhưng giữ phần hợp lệ', async () => {
  respond({ ok: 'Fine', empty: '', blank: ' \t\n ', bad: 42, nested: { a: 'b' } });
  await expect(fetchUiStrings('fr')).resolves.toEqual({ ok: 'Fine' });
});

it('payload không phải object thì trả bộ rỗng', async () => {
  respond(['x']);
  await expect(fetchUiStrings('ja')).resolves.toEqual({});
  respond(null);
  await expect(fetchUiStrings('ja')).resolves.toEqual({});
});
