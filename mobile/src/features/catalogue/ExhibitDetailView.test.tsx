import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { night } from '@/theme/tokens';
import { ExhibitDetailView } from './ExhibitDetailView';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('@/features/ai/aiApi', () => ({ aiApi: { status: async () => ({ enabled: false }) } }));
// expo-image render thành View có accessibility để assert alt text.
jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
});

const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
const wrap = (node: React.ReactNode) => (
  <QueryClientProvider client={client}><ThemeProvider>{node}</ThemeProvider></QueryClientProvider>
);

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
  it('chừa chỗ cho bàn phím để ô ghi chú không bị che trên iPhone', () => {
    render(wrap(<ExhibitDetailView exhibit={baseExhibit} loading={false} />));
    expect(screen.getByTestId('exhibit-detail-scroll')).toHaveProp('automaticallyAdjustKeyboardInsets', true);
  });

  it('hiển thị tên, mô tả, transcript và ảnh có alt text', () => {
    render(wrap(<ExhibitDetailView exhibit={baseExhibit} loading={false} />));
    expect(screen.getByRole('header', { name: 'Trống đồng' })).toBeOnTheScreen();
    // Tên nằm trong tủ kính nền đêm nên phải dùng chữ sáng, kể cả khi máy ở giao diện sáng.
    expect(screen.getByRole('header', { name: 'Trống đồng' })).toHaveStyle({ color: night.ink });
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

  describe('bố cục editorial', () => {
    const rich = {
      ...baseExhibit,
      model: { url: 'https://cdn/m.glb' },
      hotspots: [{ id: 'h1', label: 'Mặt trống', body: 'Hoa văn', positionX: 0, positionY: 0, positionZ: 0, displayOrder: 0 }],
    } as unknown as PublicRoomExhibitPayload;
    const sibling: PublicRoomExhibitPayload = { ...baseExhibit, id: 'e2', displayOrder: 1, name: 'Chuông đồng' };
    const room = { id: 'r1', slug: 'dong', name: 'Phòng đồng', description: null, exhibits: [rich, sibling] };

    it('hiện breadcrumb phòng, badge năng lực và hành động 3D/AR', () => {
      const onOpenAr = jest.fn();
      render(wrap(<ExhibitDetailView exhibit={rich} room={room} canVisit3d onOpenAr={onOpenAr} />));
      expect(screen.getByRole('link', { name: 'Phòng đồng' })).toBeOnTheScreen();
      expect(screen.getByTestId('media-badge-3d')).toBeOnTheScreen();
      expect(screen.getByLabelText('1 điểm khám phá')).toBeOnTheScreen();
      expect(screen.getByRole('link', { name: 'Tham quan 3D' })).toBeOnTheScreen();
      fireEvent.press(screen.getByTestId('exhibit-open-ar'));
      expect(onOpenAr).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('exhibit-share')).toBeOnTheScreen();
    });

    it('ẩn nút AR khi hiện vật không có mô hình hoặc route không cho mở AR', () => {
      const { rerender } = render(wrap(<ExhibitDetailView exhibit={baseExhibit} room={room} onOpenAr={jest.fn()} />));
      expect(screen.queryByTestId('exhibit-open-ar')).toBeNull();
      rerender(wrap(<ExhibitDetailView exhibit={rich} room={room} />));
      expect(screen.queryByTestId('exhibit-open-ar')).toBeNull();
    });

    it('gợi ý hiện vật cùng phòng và báo hiện vật được chọn', () => {
      const onSelectRelated = jest.fn();
      render(wrap(<ExhibitDetailView exhibit={rich} room={room} onSelectRelated={onSelectRelated} />));
      expect(screen.getByText('Hiện vật khác trong phòng này')).toBeOnTheScreen();
      fireEvent.press(screen.getByText('Chuông đồng'));
      expect(onSelectRelated).toHaveBeenCalledWith('e2');
    });

    it('hiện nút lưu khi có onToggleSave', () => {
      const onToggleSave = jest.fn();
      render(wrap(<ExhibitDetailView exhibit={baseExhibit} onToggleSave={onToggleSave} />));
      fireEvent.press(screen.getByTestId('exhibit-save'));
      expect(onToggleSave).toHaveBeenCalledTimes(1);
    });
  });
});
