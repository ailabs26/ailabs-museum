import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import type { LoadedGlbAsset } from './glbLoader';
import type { RoomModelState } from './roomModelManager';
import { RoomModelNotice } from './RoomModelNotice';

const ready: RoomModelState = { status: 'ready', asset: {} as LoadedGlbAsset };
const loading: RoomModelState = { status: 'loading', progress: 0.3 };
const failed: RoomModelState = { status: 'error', message: '', category: 'network' };

function setup(states: RoomModelState[]) {
  const onRetry = jest.fn();
  const onShowList = jest.fn();
  render(
    <ThemeProvider>
      <RoomModelNotice states={new Map(states.map((state, i) => [String(i), state]))} onRetry={onRetry} onShowList={onShowList} />
    </ThemeProvider>,
  );
  return { onRetry, onShowList };
}

it('đang tải thì hiện tiến độ, chưa báo lỗi dù đã có mô hình lỗi', () => {
  setup([ready, loading, failed]);
  expect(screen.getByRole('progressbar', { name: 'Đang tải mô hình 2/3' })).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('thiếu một phần: nói rõ số lượng và cho thử lại, không mời rời khung 3D', () => {
  const { onRetry } = setup([ready, ready, failed]);
  expect(screen.getByRole('alert')).toHaveTextContent('Chưa tải được 1/3 mô hình.');
  expect(screen.queryByRole('button', { name: 'Xem 2D' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it('hỏng hết: thử lại hoặc xem 2D', () => {
  const { onShowList } = setup([failed, failed]);
  expect(screen.getByRole('button', { name: 'Thử lại' })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Xem 2D' }));
  expect(onShowList).toHaveBeenCalledTimes(1);
});

it('tải xong hoặc phòng không có mô hình thì không chiếm chỗ', () => {
  setup([ready, ready]);
  expect(screen.toJSON()).toBeNull();
});
