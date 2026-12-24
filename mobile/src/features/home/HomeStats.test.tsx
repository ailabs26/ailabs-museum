import { render, screen } from '@testing-library/react-native';
import { rooms } from './homeFixtures';
import { HomeStats } from './HomeStats';

it('adds up published exhibits and hides numbers the API has not sent', () => {
  const view = render(<HomeStats rooms={rooms.slice(0, 2).map((room, index) => ({ ...room, exhibitCount: index + 3 }))} />);
  expect(screen.getByLabelText('2 Phòng trưng bày ảo')).toBeOnTheScreen();
  expect(screen.getByLabelText('7 Hiện vật')).toBeOnTheScreen();
  expect(screen.getByLabelText('6 Ngôn ngữ')).toBeOnTheScreen();
  view.rerender(<HomeStats />);
  expect(screen.queryByText('Hiện vật')).toBeNull();
  expect(screen.queryByText('0')).toBeNull();
});
