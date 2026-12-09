import { fireEvent, render, screen } from '@testing-library/react-native';
import { CatalogueFeedback } from './CatalogueFeedback';

it('exposes loading as progress, a retry for errors, and no retry while offline', () => {
  const retry = jest.fn();
  const { rerender } = render(<CatalogueFeedback kind="loading" title="Đang tải" />);
  expect(screen.getByRole('progressbar', { name: 'Đang tải' })).toBeOnTheScreen();
  rerender(<CatalogueFeedback kind="error" title="Không tải được" description="Kiểm tra mạng" onRetry={retry} />);
  expect(screen.getByRole('alert', { name: 'Không tải được' })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  expect(retry).toHaveBeenCalledTimes(1);
  rerender(<CatalogueFeedback kind="offline" title="Chưa tải" onRetry={retry} />);
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByText('Chưa tải')).toBeOnTheScreen();
});
