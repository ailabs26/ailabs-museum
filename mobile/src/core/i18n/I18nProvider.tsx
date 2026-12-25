import { useQuery } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { loadStoredLocale, saveStoredLocale } from './locale-storage';
import {
  detectLocale,
  fillParams,
  readDeviceLanguages,
  SOURCE_LOCALE,
  type AppLocale,
  type TranslationParams,
} from './locales';
import { fetchUiStrings, translationsQueryKey } from './translations-api';

/** Hàm dịch: `t(key, chữ dự phòng tiếng Việt, tham số?)` — cùng chữ ký với web. */
export type Translator = (key: string, fallback: string, params?: TranslationParams) => string;

export interface I18nContextValue {
  locale: AppLocale;
  setLocale: (next: AppLocale) => void;
  t: Translator;
  /** Đang tải chuỗi lần đầu cho locale hiện tại (đã có chữ dự phòng nên UI không phải chờ). */
  loading: boolean;
}

const fallbackT: Translator = (_key, fallback, params) => fillParams(fallback, params);

let latestT: Translator = fallbackT;

/**
 * Hàm dịch gần nhất của app, cho nơi nằm ngoài provider như màn lỗi toàn cục. Provider bị gỡ khi
 * layout gốc hỏng, nên phải giữ ngoài cây React; app chưa kịp dựng thì trả chữ dự phòng.
 */
export function getLatestT(): Translator {
  return latestT;
}

const I18nContext = createContext<I18nContextValue>({
  locale: SOURCE_LOCALE,
  setLocale: () => undefined,
  t: fallbackT,
  loading: false,
});

/**
 * Ngôn ngữ toàn app (MOB-E10-02): ưu tiên lựa chọn đã lưu, rồi ngôn ngữ máy, cuối cùng tiếng Việt.
 * Đổi ngôn ngữ cập nhật ngay mọi màn qua context, không cần khởi động lại. Chuỗi CMS đi qua
 * react-query nên được persist → offline vẫn hiện bản dịch đã tải.
 */
export function I18nProvider({
  children,
  initialLocale,
}: {
  children: ReactNode;
  /** Ép ngôn ngữ ban đầu (test/preview) — bỏ qua storage và ngôn ngữ máy. */
  initialLocale?: AppLocale;
}) {
  const [locale, setLocaleState] = useState<AppLocale>(
    () => initialLocale ?? detectLocale(readDeviceLanguages()),
  );
  const userChose = useRef(false);

  useEffect(() => {
    if (initialLocale) return undefined;
    let active = true;
    void loadStoredLocale().then((stored) => {
      // Không ghi đè lựa chọn người dùng vừa bấm trong lúc storage còn đang đọc.
      if (active && stored && !userChose.current) setLocaleState(stored);
    });
    return () => {
      active = false;
    };
  }, [initialLocale]);

  const setLocale = useCallback((next: AppLocale) => {
    userChose.current = true;
    setLocaleState(next);
    void saveStoredLocale(next);
  }, []);

  const strings = useQuery({
    queryKey: translationsQueryKey(locale),
    queryFn: ({ signal }) => fetchUiStrings(locale, signal),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  // Cả tiếng Việt cũng đọc từ CMS để sửa chữ không cần phát hành app; lỗi thì dùng chữ dự phòng.
  const t = useMemo<Translator>(
    () => (key, fallback, params) => {
      const value = strings.data?.[key];
      return fillParams(value?.trim() ? value : fallback, params);
    },
    [strings.data],
  );

  useEffect(() => {
    latestT = t;
  }, [t]);

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, t, loading: strings.isPending }),
    [locale, setLocale, t, strings.isPending],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

/** Chỉ cần hàm dịch. Ngoài provider vẫn chạy (trả chữ dự phòng) để component dùng lại dễ test. */
export function useT(): Translator {
  return useContext(I18nContext).t;
}
