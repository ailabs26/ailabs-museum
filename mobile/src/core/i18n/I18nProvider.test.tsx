import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { LOCALE_STORAGE_KEY } from './locale-storage';
import { getLatestT, I18nProvider, useI18n, useT } from './I18nProvider';
import { fetchUiStrings, translationsQueryKey } from './translations-api';

jest.mock('./translations-api', () => ({
  ...jest.requireActual('./translations-api'),
  fetchUiStrings: jest.fn(),
}));

const fetchMock = fetchUiStrings as jest.Mock;
const STRINGS: Record<string, Record<string, string>> = {
  vi: {},
  en: { 'ui.greeting': 'Hello {name}' },
  ja: { 'ui.greeting': 'こんにちは {name}' },
};

function Probe() {
  const { locale, setLocale, t } = useI18n();
  return (
    <>
      <Text testID="locale">{locale}</Text>
      <Text testID="greeting">{t('ui.greeting', 'Xin chào {name}', { name: 'Lan' })}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="to-ja"
        onPress={() => setLocale('ja')}
      />
      <Pressable accessibilityLabel="to-fr" onPress={() => setLocale('fr')} />
      <Pressable accessibilityLabel="to-vi" onPress={() => setLocale('vi')} />
      <Pressable accessibilityLabel="to-en" onPress={() => setLocale('en')} />
    </>
  );
}

async function renderProvider(props: { initialLocale?: 'vi' | 'en' } = {}, client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })) {
  render(
    <QueryClientProvider client={client}>
      <I18nProvider {...props}>
        <Probe />
      </I18nProvider>
    </QueryClientProvider>,
  );
  await act(async () => {});
}

beforeEach(async () => {
  await AsyncStorage.clear();
  fetchMock.mockReset().mockImplementation(async (locale: string) => STRINGS[locale] ?? {});
});

it('dùng chuỗi CMS theo locale và đổi ngôn ngữ runtime không cần khởi động lại', async () => {
  await renderProvider({ initialLocale: 'en' });
  await waitFor(() => expect(screen.getByTestId('greeting')).toHaveTextContent('Hello Lan'));
  fireEvent.press(screen.getByLabelText('to-ja'));
  expect(screen.getByTestId('locale')).toHaveTextContent('ja');
  await waitFor(() => expect(screen.getByTestId('greeting')).toHaveTextContent('こんにちは Lan'));
  await expect(AsyncStorage.getItem(LOCALE_STORAGE_KEY)).resolves.toBe('ja');
});

it('khôi phục ngôn ngữ đã lưu khi mở lại app', async () => {
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'en');
  await renderProvider();
  await waitFor(() => expect(screen.getByTestId('locale')).toHaveTextContent('en'));
  await waitFor(() => expect(screen.getByTestId('greeting')).toHaveTextContent('Hello Lan'));
});

it('dùng chữ dự phòng khi CMS lỗi hoặc thiếu key', async () => {
  fetchMock.mockRejectedValue(new Error('offline'));
  await renderProvider({ initialLocale: 'en' });
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('en', expect.anything()));
  expect(screen.getByTestId('greeting')).toHaveTextContent('Xin chào Lan');
});

it('useT ngoài provider vẫn trả chữ dự phòng', () => {
  function Bare() {
    const t = useT();
    return <Text testID="bare">{t('x', 'Điểm {n}', { n: 2 })}</Text>;
  }
  render(<Bare />);
  expect(screen.getByTestId('bare')).toHaveTextContent('Điểm 2');
});

it('keeps cached offline copy for its own locale and falls back for an uncached locale', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  client.setQueryData(translationsQueryKey('en'), { 'ui.greeting': 'Hello {name}' });
  client.setQueryData(translationsQueryKey('vi'), { 'ui.greeting': '  ' });
  fetchMock.mockRejectedValue(new Error('offline'));
  await renderProvider({ initialLocale: 'en' }, client);
  expect(screen.getByTestId('greeting')).toHaveTextContent('Hello Lan');
  fireEvent.press(screen.getByLabelText('to-fr'));
  expect(screen.getByTestId('greeting')).toHaveTextContent('Xin chào Lan');
  fireEvent.press(screen.getByLabelText('to-vi'));
  expect(screen.getByTestId('greeting')).toHaveTextContent('Xin chào Lan');
  fireEvent.press(screen.getByLabelText('to-en'));
  expect(screen.getByTestId('greeting')).toHaveTextContent('Hello Lan');
});

it('ignores a late EN response after switching through FR and stores the last locale', async () => {
  let finishEnglish!: (strings: Record<string, string>) => void;
  fetchMock.mockImplementation((locale: string) => locale === 'en'
    ? new Promise((resolve) => { finishEnglish = resolve; })
    : Promise.resolve(locale === 'fr' ? { 'ui.greeting': 'Bonjour {name}' } : {}));
  await renderProvider({ initialLocale: 'en' });
  fireEvent.press(screen.getByLabelText('to-fr'));
  await waitFor(() => expect(screen.getByTestId('greeting')).toHaveTextContent('Bonjour Lan'));
  await act(async () => { finishEnglish({ 'ui.greeting': 'Hello {name}' }); });
  expect(screen.getByTestId('greeting')).toHaveTextContent('Bonjour Lan');
  fireEvent.press(screen.getByLabelText('to-vi'));
  expect(screen.getByTestId('greeting')).toHaveTextContent('Xin chào Lan');
  await expect(AsyncStorage.getItem(LOCALE_STORAGE_KEY)).resolves.toBe('vi');
});

it('màn lỗi nằm ngoài provider vẫn dịch được sau khi provider bị gỡ', async () => {
  await renderProvider({ initialLocale: 'en' });
  await waitFor(() => expect(screen.getByTestId('greeting')).toHaveTextContent('Hello Lan'));
  screen.unmount();
  expect(getLatestT()('ui.greeting', 'Xin chào {name}', { name: 'Lan' })).toBe('Hello Lan');
});
