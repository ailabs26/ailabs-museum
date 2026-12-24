import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { ExhibitStage } from './ExhibitStage';

jest.mock('expo-router', () => ({ Link: ({ children }: { children: ReactNode }) => children }));

const exhibit = (id: string, name: string) => ({ id, roomId: 'r', name, description: '', displayOrder: 0 }) as unknown as PublicRoomExhibitPayload;
const exhibits = [exhibit('a', 'Bình gốm'), exhibit('b', 'Trống đồng'), exhibit('c', 'Tượng Chăm')];

it('steps through the exhibits and wraps around at both ends', () => {
  render(<ExhibitStage exhibits={exhibits} roomSlug="phong" canVisit3d />);
  expect(screen.getByLabelText('Bước 1/3')).toHaveTextContent('01 / 03');
  fireEvent.press(screen.getByTestId('stage-previous'));
  expect(screen.getByLabelText('Bước 3/3')).toBeOnTheScreen();
  expect(screen.getByLabelText('Xem chi tiết Tượng Chăm')).toBeOnTheScreen();
  fireEvent.press(screen.getByTestId('stage-next'));
  fireEvent.press(screen.getByTestId('stage-thumb-b'));
  expect(screen.getByTestId('stage-thumb-b')).toBeSelected();
  expect(screen.getByLabelText('Xem chi tiết Trống đồng')).toBeOnTheScreen();
});

it('keeps a valid exhibit when the refreshed list is shorter', () => {
  const view = render(<ExhibitStage exhibits={exhibits} roomSlug="phong" canVisit3d={false} />);
  fireEvent.press(screen.getByTestId('stage-thumb-c'));
  view.rerender(<ExhibitStage exhibits={exhibits.slice(0, 1)} roomSlug="phong" canVisit3d={false} />);
  expect(screen.getByLabelText('Xem chi tiết Bình gốm')).toBeOnTheScreen();
  expect(screen.queryByTestId('stage-next')).toBeNull();
});

it('offers compare and the 2D tour only when the screen supports them', () => {
  const onToggleCompare = jest.fn();
  const onStartTour = jest.fn();
  const view = render(<ExhibitStage exhibits={exhibits} roomSlug="phong" canVisit3d={false}
    isComparing={(id) => id === 'a'} onToggleCompare={onToggleCompare} onStartTour={onStartTour} />);
  fireEvent.press(screen.getByRole('button', { name: 'Bỏ so sánh Bình gốm' }));
  expect(onToggleCompare).toHaveBeenCalledWith(exhibits[0]);
  fireEvent.press(screen.getByTestId('stage-start-tour'));
  expect(onStartTour).toHaveBeenCalledTimes(1);
  view.rerender(<ExhibitStage exhibits={exhibits} roomSlug="phong" canVisit3d={false} />);
  expect(screen.queryByTestId('stage-compare')).toBeNull();
  expect(screen.queryByTestId('stage-start-tour')).toBeNull();
});
