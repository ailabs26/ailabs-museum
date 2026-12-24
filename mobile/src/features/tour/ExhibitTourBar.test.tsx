import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ExhibitTourBar } from './ExhibitTourBar';
import { GuidedTourProvider, useGuidedTour, type GuidedTourContextValue } from './GuidedTourProvider';

const room = { id: 'r', slug: 'gom', exhibits: ['a', 'b'].map((id, displayOrder) => ({ id, displayOrder })) };
let tour: GuidedTourContextValue;
function Probe() { tour = useGuidedTour(); return null; }
const onNavigate = jest.fn();
const tree = (exhibitId: string, current = room) => (
  <GuidedTourProvider><Probe /><ExhibitTourBar room={current} exhibitId={exhibitId} nameOf={(id) => `Tên ${id}`} onNavigate={onNavigate} /></GuidedTourProvider>
);
beforeEach(() => onNavigate.mockClear());

it('walks the room, finishes and restarts from the first exhibit', () => {
  const view = render(tree('a'));
  expect(screen.queryByTestId('tour-2d-bar')).toBeNull();
  act(() => tour.start(room));
  expect(screen.getByText('Bước 1/2')).toBeOnTheScreen();
  expect(screen.getByTestId('tour-2d-previous')).toBeDisabled();
  fireEvent.press(screen.getByTestId('tour-2d-next'));
  expect(onNavigate).toHaveBeenLastCalledWith('b');
  view.rerender(tree('b'));
  fireEvent.press(screen.getByTestId('tour-2d-next'));
  expect(screen.getByText('Hoàn thành')).toBeOnTheScreen();
  expect(onNavigate).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId('tour-2d-restart'));
  expect(onNavigate).toHaveBeenLastCalledWith('a');
  fireEvent.press(screen.getByTestId('tour-2d-exit'));
  expect(screen.queryByTestId('tour-2d-bar')).toBeNull();
});

it('offers the way back after wandering off and hides in another room', () => {
  const view = render(tree('a'));
  act(() => tour.start(room));
  view.rerender(tree('b'));
  fireEvent.press(screen.getByTestId('tour-2d-return'));
  expect(onNavigate).toHaveBeenCalledWith('a');
  view.rerender(tree('b', { ...room, id: 'khac' }));
  expect(screen.queryByTestId('tour-2d-bar')).toBeNull();
});
