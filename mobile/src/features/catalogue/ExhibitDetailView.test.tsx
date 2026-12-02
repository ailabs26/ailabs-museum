import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { ExhibitDetailView } from './ExhibitDetailView';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

// expo-image render thành View có accessibility để assert alt text.
jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
});

const wrap = (node: React.ReactNode) => <ThemeProvider>{node}</ThemeProvider>;

const baseExhibit: PublicRoomExhibitPayload = {
  id: 'e1',
  roomId: 'r1',
  displayOrder: 0,
  name: 'Trống đồng',
  description: 'Hiện vật tiêu biểu.',
  placeholderShape: 'box',
  placeholderColor: '#8b7355',
  transcript: 'Lời thuyết minh chi tiết.',
  image: {
    id: 'img1',
    url: 'https://cdn/x.jpg',
    mimeType: 'image/jpeg',
    altText: { vi: 'Ảnh trống đồng' },
  },
};

describe('ExhibitDetailView', () => {
  it('hiển thị tên, mô tả, transcript và ảnh có alt text', () => {
    render(wrap(<ExhibitDetailView exhibit={baseExhibit} loading={false} />));
    expect(screen.getByRole('header', { name: 'Trống đồng' })).toBeOnTheScreen();
    expect(screen.getByText('Hiện vật tiêu biểu.')).toBeOnTheScreen();
    expect(screen.getByText('Lời thuyết minh chi tiết.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Ảnh trống đồng')).toBeOnTheScreen();
  });

  it('chạm ảnh mở trình xem phóng to kèm alt text và đóng lại được', async () => {
    render(wrap(<ExhibitDetailView exhibit={baseExhibit} loading={false} />));
    expect(screen.queryByTestId('image-viewer')).toBeNull();
    fireEvent.press(screen.getByRole('imagebutton', { name: 'Ảnh trống đồng' }));
    await act(async () => {});
    expect(screen.getByTestId('image-viewer')).toBeOnTheScreen();
    expect(screen.getByLabelText('Ảnh: Ảnh trống đồng')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Đóng ảnh phóng to' }));
    expect(screen.queryByTestId('image-viewer')).toBeNull();
  });

  it('dùng tên hiện vật làm alt khi ảnh thiếu alt text', () => {
    const noAlt = { ...baseExhibit, image: { ...baseExhibit.image!, altText: undefined } };
    render(wrap(<ExhibitDetailView exhibit={noAlt} loading={false} />));
    expect(screen.getByLabelText('Trống đồng')).toBeOnTheScreen();
  });

  it('báo trạng thái loading', () => {
    render(wrap(<ExhibitDetailView exhibit={undefined} loading />));
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
  });

  it('hiện lỗi kèm nút thử lại', () => {
    const onRetry = jest.fn();
    render(
      wrap(
        <ExhibitDetailView
          exhibit={undefined}
          loading={false}
          errorMessage="Mất mạng"
          onRetry={onRetry}
        />,
      ),
    );
    expect(screen.getByText('Mất mạng')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeOnTheScreen();
  });

  it('báo không tìm thấy khi exhibit undefined và không lỗi', () => {
    render(wrap(<ExhibitDetailView exhibit={undefined} loading={false} />));
    expect(screen.getByRole('header', { name: 'Không tìm thấy hiện vật' })).toBeOnTheScreen();
  });
});
