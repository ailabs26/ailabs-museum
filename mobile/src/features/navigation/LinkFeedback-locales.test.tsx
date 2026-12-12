import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text, View } from 'react-native';
import { I18nProvider, useI18n } from '@/core/i18n/I18nProvider';
import type { AppLocale } from '@/core/i18n/locales';
import { fetchUiStrings } from '@/core/i18n/translations-api';
import { LinkFeedback } from './LinkFeedback';

jest.mock('@/core/i18n/translations-api', () => ({
  ...jest.requireActual('@/core/i18n/translations-api'),
  fetchUiStrings: jest.fn(),
}));
jest.mock('@/core/i18n/locale-storage', () => ({
  loadStoredLocale: jest.fn(async () => null),
  saveStoredLocale: jest.fn(async () => undefined),
}));
jest.mock('expo-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => children }));

const translations: Record<AppLocale, string> = {
  vi: 'Liên kết không hợp lệ',
  en: 'This link is invalid',
  fr: 'Lien non valide',
  zh: '链接无效',
  ko: '잘못된 링크',
  ja: '無効なリンク',
};

function LocaleProbe() {
  const { setLocale } = useI18n();
  return <View>
    <LinkFeedback kind="invalid" />
    {(Object.keys(translations) as AppLocale[]).map((locale) => (
      <Pressable key={locale} accessibilityRole="button" accessibilityLabel={locale} onPress={() => setLocale(locale)}>
        <Text>{locale}</Text>
      </Pressable>
    ))}
  </View>;
}

it('uses the CMS translation for each locale while the feedback remains mounted', async () => {
  jest.mocked(fetchUiStrings).mockImplementation(async (locale) => ({ 'ui.mobile.links.invalid': translations[locale] }));
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const view = render(<QueryClientProvider client={client}><I18nProvider initialLocale="vi"><LocaleProbe /></I18nProvider></QueryClientProvider>);
  try {
    expect(await screen.findByRole('alert', { name: translations.vi })).toBeOnTheScreen();
    for (const locale of ['en', 'fr', 'zh', 'ko', 'ja'] as const) {
      fireEvent.press(screen.getByRole('button', { name: locale }));
      expect(await screen.findByRole('alert', { name: translations[locale] })).toBeOnTheScreen();
    }
  } finally {
    view.unmount();
    client.clear();
  }
});

it('shows a 48dp return link for offline feedback without a loading indicator', () => {
  render(<LinkFeedback kind="offline" />);
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.getByRole('link', { name: 'Danh sách phòng' })).toHaveStyle({ minHeight: 48 });
});
