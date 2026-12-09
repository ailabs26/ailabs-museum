import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { useI18n } from '@/core/i18n/I18nProvider';
import { formatPercent } from '@/core/i18n/format';
import { fillParams } from '@/core/i18n/locales';
import { ImageViewerModal } from './ImageViewerModal';

jest.mock('@/core/i18n/I18nProvider', () => ({ useI18n: jest.fn() }));

beforeEach(() => {
  jest.mocked(useI18n).mockReturnValue({
    locale: 'vi',
    setLocale: jest.fn(),
    loading: false,
    t: (_key, fallback, params) => fillParams(fallback, params),
  });
});

jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: (props: Record<string, unknown>) => <View testID="mock-image" {...props} /> };
});

async function renderViewer(props: Partial<Parameters<typeof ImageViewerModal>[0]> = {}) {
  const onClose = jest.fn();
  const viewer = (alt = 'Trống đồng Ngọc Lũ') => (
    <ThemeProvider>
      <ImageViewerModal
        visible
        uri="https://cdn/x.jpg"
        alt={alt}
        onClose={onClose}
        {...props}
      />
    </ThemeProvider>
  );
  const { rerender } = render(viewer());
  // useReducedMotion đọc cài đặt OS bất đồng bộ — chờ để tránh cảnh báo act().
  await act(async () => {});
  return { onClose, updateAlt: (alt: string) => rerender(viewer(alt)) };
}

const zoomText = () => screen.getByTestId('image-viewer-zoom');

it('đọc alt text làm nhãn và hiển thị thành chú thích', async () => {
  await renderViewer();
  expect(screen.getByLabelText('Ảnh: Trống đồng Ngọc Lũ')).toBeOnTheScreen();
  expect(screen.getByTestId('image-viewer-caption')).toHaveTextContent('Trống đồng Ngọc Lũ');
  expect(zoomText()).toHaveTextContent('100%');
});

it('dùng nhãn mặc định và ẩn chú thích khi ảnh thiếu alt', async () => {
  await renderViewer({ alt: '' });
  expect(screen.getByLabelText('Ảnh hiện vật')).toBeOnTheScreen();
  expect(screen.queryByTestId('image-viewer-caption')).toBeNull();
});

it('nút +/− phóng thu trong giới hạn và nút Đóng gọi onClose', async () => {
  const { onClose } = await renderViewer();
  expect(screen.getByRole('button', { name: 'Thu nhỏ ảnh' })).toBeDisabled();
  fireEvent.press(screen.getByRole('button', { name: 'Phóng to ảnh' }));
  expect(zoomText()).toHaveTextContent('150%');
  fireEvent.press(screen.getByRole('button', { name: 'Thu nhỏ ảnh' }));
  expect(zoomText()).toHaveTextContent('100%');
  fireEvent.press(screen.getByRole('button', { name: 'Đóng ảnh phóng to' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('hỗ trợ accessibility action tăng/giảm cho trình đọc màn hình', async () => {
  await renderViewer();
  const stage = screen.getByTestId('image-viewer-stage');
  fireEvent(stage, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  fireEvent(stage, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  expect(stage).toHaveAccessibilityValue({ text: '200%' });
  fireEvent(stage, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  expect(zoomText()).toHaveTextContent('150%');
});

it('keeps 200% zoom when viewer controls and the supplied alt change locale', async () => {
  const { updateAlt } = await renderViewer();
  const stage = () => screen.getByTestId('image-viewer-stage');
  for (let step = 0; step < 2; step += 1) {
    fireEvent(stage(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  }

  const localized = [
    ['fr', 'Tambour en bronze', 'Image :', 'Fermer', 'Fermer l’image agrandie', 'Agrandir', 'Réduire', 'Balayez vers le haut.'],
    ['ja', '銅鼓', '画像：', '閉じる', '拡大した画像を閉じる', '画像を拡大', '画像を縮小', '上にスワイプします。'],
  ] as const;

  for (const [locale, alt, prefix, close, closeAria, zoomIn, zoomOut, hint] of localized) {
    const label = locale === 'fr' ? `${prefix} ${alt}` : `${prefix}${alt}`;
    const strings: Record<string, string> = {
      'ui.mobile.image.label': locale === 'fr' ? `${prefix} {alt}` : `${prefix}{alt}`,
      'ui.mobile.image.zoom-hint': hint,
      'ui.mobile.image.zoom-in': zoomIn,
      'ui.mobile.image.zoom-out': zoomOut,
      'ui.mobile.image.close': close,
      'ui.mobile.image.close-aria': closeAria,
    };
    jest.mocked(useI18n).mockReturnValue({
      locale,
      setLocale: jest.fn(),
      loading: false,
      t: (key, fallback, params) => fillParams(strings[key] ?? fallback, params),
    });
    updateAlt(alt);

    const percent = formatPercent(2, locale);
    expect(zoomText()).toHaveProp('children', percent);
    expect(stage()).toHaveAccessibilityValue({ text: percent });
    expect(stage()).toHaveProp('accessibilityHint', hint);
    expect(stage()).toHaveProp('accessibilityActions', [
      { name: 'increment', label: zoomIn },
      { name: 'decrement', label: zoomOut },
    ]);
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
    expect(screen.getByText(close)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: closeAria })).toBeOnTheScreen();
    expect(screen.getByTestId('image-viewer-caption')).toHaveTextContent(alt);
  }
});

it('resets zoom for a different image and lets the visitor retry a viewer image failure', async () => {
  const onClose = jest.fn();
  const viewer = (uri: string, visible = true) => <ImageViewerModal visible={visible} uri={uri} alt="Ảnh" onClose={onClose} />;
  const { rerender } = render(viewer('https://cdn/a.jpg'));
  await act(async () => {});
  fireEvent.press(screen.getByRole('button', { name: 'Phóng to ảnh' }));
  expect(zoomText()).toHaveTextContent('150%');
  rerender(viewer('https://cdn/b.jpg'));
  expect(zoomText()).toHaveTextContent('100%');
  fireEvent(screen.getByTestId('mock-image'), 'error');
  expect(screen.getByText('Chưa có ảnh hiện vật')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Phóng to ảnh' })).toBeDisabled();
  fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  expect(screen.getByTestId('mock-image')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Phóng to ảnh' }));
  rerender(viewer('https://cdn/b.jpg', false));
  rerender(viewer('https://cdn/b.jpg'));
  expect(zoomText()).toHaveTextContent('100%');
});
