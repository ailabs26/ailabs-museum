import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated } from 'react-native';
import { Skeleton, SkeletonCard } from './Skeleton';

afterEach(() => jest.restoreAllMocks());

it('pulses while motion is allowed and stays hidden from screen readers', () => {
  const loop = jest.spyOn(Animated, 'loop');
  render(<Skeleton testID="bone" width={120} height={20} />);
  const bone = screen.getByTestId('bone', { includeHiddenElements: true });
  expect(bone.props.accessibilityElementsHidden).toBe(true);
  expect(loop).toHaveBeenCalledTimes(1);
});

it('stops the pulse when reduce motion is on', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const stop = jest.fn();
  jest.spyOn(Animated, 'loop').mockReturnValue({ start: jest.fn(), stop, reset: jest.fn() });
  render(<Skeleton testID="bone" />);
  await act(async () => undefined);
  expect(stop).toHaveBeenCalled();
});

it('renders a card silhouette with image and copy blocks', () => {
  render(<SkeletonCard testID="card" />);
  expect(screen.getByTestId('card', { includeHiddenElements: true })).toBeTruthy();
});
