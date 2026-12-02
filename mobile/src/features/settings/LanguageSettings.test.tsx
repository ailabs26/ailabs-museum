import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nProvider } from '@/core/i18n/I18nProvider';
import { LOCALE_STORAGE_KEY } from '@/core/i18n/locale-storage';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { LanguageSettings } from './LanguageSettings';

jest.mock('@/core/i18n/translations-api', () => ({
  ...jest.requireActual('@/core/i18n/translations-api'),
  fetchUiStrings: jest.fn(async () => ({})),
}));

it('liệt kê 6 ngôn ngữ, đánh dấu ngôn ngữ đang dùng và đổi ngay khi chọn', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      <I18nProvider initialLocale="vi">
        <ThemeProvider>
          <LanguageSettings />
        </ThemeProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
  await act(async () => {});
  expect(screen.getAllByRole('radio')).toHaveLength(6);
  expect(screen.getByRole('radio', { name: 'Tiếng Việt' })).toBeChecked();

  fireEvent.press(screen.getByRole('radio', { name: 'English' }));
  expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Tiếng Việt' })).not.toBeChecked();
  await act(async () => {});
  await expect(AsyncStorage.getItem(LOCALE_STORAGE_KEY)).resolves.toBe('en');
});
