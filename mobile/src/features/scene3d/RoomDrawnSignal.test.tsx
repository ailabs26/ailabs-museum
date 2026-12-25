import { render } from '@testing-library/react-native';
import { RoomDrawnSignal } from './RoomDrawnSignal';

let mockFrame: () => void = () => {};
const mockInvalidate = jest.fn();
jest.mock('@react-three/fiber/native', () => ({
  useThree: (select: (state: unknown) => unknown) => select({ invalidate: mockInvalidate }),
  useFrame: (callback: () => void) => { mockFrame = callback; },
}));

it('báo phòng đã vẽ sau khung đầu tiên và rút lại khi gỡ', () => {
  const onChange = jest.fn();
  const view = render(<RoomDrawnSignal onChange={onChange} />);
  expect(mockInvalidate).toHaveBeenCalledTimes(1);
  mockFrame();
  expect(onChange).not.toHaveBeenCalled();
  expect(mockInvalidate).toHaveBeenCalledTimes(2);
  mockFrame();
  mockFrame();
  expect(onChange.mock.calls).toEqual([[true]]);
  view.unmount();
  expect(onChange).toHaveBeenLastCalledWith(false);
});
