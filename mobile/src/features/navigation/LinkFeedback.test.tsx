import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { LinkFeedback } from './LinkFeedback';

const mockReplace = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return {
    Link: ({ children, href, replace }: { children: ReactNode; href: unknown; replace?: boolean }) =>
      <Slot onPress={() => mockReplace(href, replace)}>{children}</Slot>,
  };
});

it('makes invalid and missing links recoverable with a Rooms or Home replacement', () => {
  const { rerender } = render(<LinkFeedback kind="invalid" />);
  expect(screen.getByRole('alert', { name: 'Liên kết không hợp lệ' })).toBeOnTheScreen();
  const rooms = screen.getByRole('link', { name: 'Danh sách phòng' });
  expect(rooms).toHaveStyle({ minHeight: 48 });
  fireEvent.press(rooms);
  expect(mockReplace).toHaveBeenLastCalledWith('/rooms', true);

  rerender(<LinkFeedback kind="not-found" fallback="home" />);
  fireEvent.press(screen.getByRole('link', { name: 'Trang chủ' }));
  expect(mockReplace).toHaveBeenLastCalledWith('/', true);
});

it('announces lookup loading and offers Retry only when the caller allows it', () => {
  const { rerender } = render(<LinkFeedback kind="loading" location />);
  expect(screen.getByRole('progressbar', { name: 'Đang tìm phòng trưng bày…' })).toBeOnTheScreen();
  expect(screen.queryByRole('link')).toBeNull();
  rerender(<LinkFeedback kind="error" location />);
  expect(screen.getByRole('alert', { name: 'Không xác định được phòng trưng bày' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
  const retry = jest.fn();
  rerender(<LinkFeedback kind="error" location onRetry={retry} />);
  fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  expect(retry).toHaveBeenCalledTimes(1);
});
