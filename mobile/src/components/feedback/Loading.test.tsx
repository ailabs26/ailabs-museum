import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { Loading } from './Loading';
import { EmptyState } from './EmptyState';

const wrap = (node: React.ReactNode) => <ThemeProvider>{node}</ThemeProvider>;

describe('Loading', () => {
  it('hiển thị message mặc định với role progressbar', () => {
    render(wrap(<Loading />));
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
    expect(screen.getByText('Đang tải…')).toBeOnTheScreen();
  });
});

describe('EmptyState', () => {
  it('hiển thị title + description và nút hành động', () => {
    const onAction = jest.fn();
    render(
      wrap(
        <EmptyState
          title="Chưa có phòng"
          description="Danh sách trống"
          actionLabel="Tải lại"
          onAction={onAction}
        />,
      ),
    );
    expect(screen.getByRole('header', { name: 'Chưa có phòng' })).toBeOnTheScreen();
    expect(screen.getByText('Danh sách trống')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeOnTheScreen();
  });

  it('ẩn nút khi thiếu actionLabel/onAction', () => {
    render(wrap(<EmptyState title="Trống" />));
    expect(screen.queryByRole('button')).toBeNull();
  });
});
