import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { ImageViewerModal } from './ImageViewerModal';

jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: (props: Record<string, unknown>) => <View testID="mock-image" {...props} /> };
});

async function renderViewer(props: Partial<Parameters<typeof ImageViewerModal>[0]> = {}) {
  const onClose = jest.fn();
  render(
    <ThemeProvider>
      <ImageViewerModal
        visible
        uri="https://cdn/x.jpg"
        alt="Trống đồng Ngọc Lũ"
        onClose={onClose}
        {...props}
      />
    </ThemeProvider>,
  );
  // useReducedMotion đọc cài đặt OS bất đồng bộ — chờ để tránh cảnh báo act().
  await act(async () => {});
  return { onClose };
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
