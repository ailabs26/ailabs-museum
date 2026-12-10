
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SearchRoomFilter } from './SearchRoomFilter';

jest.mock('@/components/ui/VisitorIcon', () => ({ VisitorIcon: () => null }));

it('selects a real room ID without repeating requests for the current selection', () => {
  const onSelect = jest.fn();
  const rooms = [{ id: 'published-room', name: 'Phòng gốm' }];
  const { rerender } = render(<SearchRoomFilter rooms={rooms} selectedRoomId={null} onSelect={onSelect} status="ready" />);
  fireEvent.press(screen.getByRole('button', { name: 'Tất cả phòng', selected: true }));
  expect(onSelect).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Phòng gốm' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Lọc theo phòng', expanded: false }));
  fireEvent.press(screen.getByRole('button', { name: 'Phòng gốm' }));
  expect(screen.queryByRole('button', { name: 'Phòng gốm' })).toBeNull();
  expect(onSelect).toHaveBeenCalledWith('published-room');
  rerender(<SearchRoomFilter rooms={[]} selectedRoomId="published-room" onSelect={onSelect} status="error" />);
  expect(screen.getByText('Không tải được danh sách phòng')).toBeTruthy();
  expect(onSelect).toHaveBeenCalledTimes(1);
});
