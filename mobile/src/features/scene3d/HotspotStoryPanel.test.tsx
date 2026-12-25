import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { HotspotStoryPanel } from './HotspotStoryPanel';
import type { MuseumHotspotData } from './museumTypes';

jest.mock('react-native/Libraries/Components/AccessibilityInfo/AccessibilityInfo', () => ({
  __esModule: true,
  default: {
    announceForAccessibility: jest.fn(),
    announceForAccessibilityWithOptions: jest.fn(),
  },
}));

const exhibitTitle = 'Trống đồng';
const longBody = `Đường khắc trên đồng.\n\n${'Họa tiết hình chim. '.repeat(100)}`;
const points: readonly MuseumHotspotData[] = [
  { id: 'z', label: 'Vành ngoài', body: longBody, position: [0, 0, 0] },
  { id: 'a', label: 'Thân trống', body: 'Vết đúc.', position: [0, 0, 0] },
  { id: 'm', label: 'Mặt trống', body: 'Hoa văn.', position: [0, 0, 0] },
];

function panel(index: number, hotspots = points, onSelect = jest.fn(), onClose = jest.fn()) {
  return (
    <ThemeProvider>
      <HotspotStoryPanel
        exhibitTitle={exhibitTitle}
        story={{ hotspot: hotspots[index]!, hotspots, index }}
        onSelect={onSelect}
        onClose={onClose}
      />
    </ThemeProvider>
  );
}

const previous = () => screen.getByRole('button', { name: 'Điểm trước' });
const next = () => screen.getByRole('button', { name: 'Điểm tiếp theo' });

afterEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

it('renders the exhibit, headings, accessible progress and the complete multiline body', () => {
  render(panel(0));
  expect(screen.getByText(exhibitTitle)).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Khám phá chi tiết hiện vật' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Vành ngoài' })).toBeOnTheScreen();
  expect(screen.getByLabelText('1 trên 3 điểm khám phá')).toHaveTextContent('1/3 điểm khám phá');
  expect(screen.getByTestId('story-progress-1-of-3')).toHaveTextContent('1/3 điểm khám phá');
  expect(screen.getByTestId('story-hotspot-z')).toHaveTextContent('Vành ngoài');
  expect(screen.getByTestId('story-next')).toBe(next());
  const body = screen.getByText('Đường khắc trên đồng.', { exact: false });
  expect(body.props.children).toBe(longBody);
  expect(body.props.numberOfLines).toBeUndefined();
});

it.each(['', ' \n  '])('falls back to the exhibit heading and empty copy for body %j', (body) => {
  render(panel(0, [{ ...points[0]!, label: '', body }]));
  expect(screen.getByRole('header', { name: exhibitTitle })).toBeOnTheScreen();
  expect(screen.getByText('Chưa có nội dung cho điểm này.')).toBeOnTheScreen();
});

it('selects the neighboring IDs in resolved order and remains controlled', () => {
  const onSelect = jest.fn();
  const view = render(panel(1, points, onSelect));
  expect(screen.getByText('2/3 điểm khám phá')).toBeOnTheScreen();
  expect(previous()).toBeEnabled();
  expect(next()).toBeEnabled();
  fireEvent.press(previous());
  fireEvent.press(next());
  expect(onSelect.mock.calls).toEqual([['z'], ['m']]);
  expect(screen.getByText('2/3 điểm khám phá')).toBeOnTheScreen();
  view.rerender(panel(2));
  expect(screen.getByText('3/3 điểm khám phá')).toBeOnTheScreen();
});

it.each([
  [0, '1/3', points, true, false],
  [2, '3/3', points, false, true],
  [0, '1/1', points.slice(0, 1), true, true],
] as const)('enforces boundaries at index %i with progress %s', (index, progress, hotspots, prevDisabled, nextDisabled) => {
  const onSelect = jest.fn();
  render(panel(index, hotspots, onSelect));
  expect(screen.getByText(`${progress} điểm khám phá`)).toBeOnTheScreen();
  expect(previous().props.accessibilityState.disabled).toBe(prevDisabled);
  expect(next().props.accessibilityState.disabled).toBe(nextDisabled);
  if (prevDisabled) fireEvent.press(previous());
  if (nextDisabled) fireEvent.press(next());
  expect(onSelect).not.toHaveBeenCalled();
});

it('dispatches close exactly once through the exhibit information button', () => {
  const onClose = jest.fn();
  render(panel(0, points, jest.fn(), onClose));
  fireEvent.press(screen.getByRole('button', { name: 'Thông tin hiện vật' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('updates one Android polite live region on layout and navigation without a JS announcement', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  const announceWithOptions = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
  const view = render(panel(0));

  const progress = screen.getByLabelText('1 trên 3 điểm khám phá');
  expect(progress.props.accessibilityLiveRegion).toBe('polite');
  fireEvent(progress, 'layout');
  expect(screen.getByLabelText('1 trên 3 điểm khám phá. Vành ngoài')).toBeOnTheScreen();

  view.rerender(panel(1));
  const nextProgress = screen.getByLabelText('2 trên 3 điểm khám phá. Thân trống');
  expect(nextProgress.props.accessibilityLiveRegion).toBe('polite');
  view.rerender(panel(1, points.map((point) => ({ ...point, body: 'Cập nhật mô tả.' }))));
  expect(screen.getByLabelText('2 trên 3 điểm khám phá. Thân trống')).toBe(nextProgress);
  expect(announce).not.toHaveBeenCalled();
  expect(announceWithOptions).not.toHaveBeenCalled();
});

it('queues iOS announcements for changed progress and labels and skips unrelated updates', () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  const queued = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
  const view = render(panel(0));
  expect(screen.getByLabelText('1 trên 3 điểm khám phá').props.accessibilityLiveRegion).toBeUndefined();
  fireEvent.press(previous());
  view.rerender(panel(0, points.map((point) => ({ ...point, body: 'Cập nhật mô tả.' }))));
  expect(queued.mock.calls).toEqual([['1 trên 3 điểm khám phá. Vành ngoài', { queue: true }]]);

  view.rerender(panel(1));
  const renamed = points.map((point) => ({ ...point, label: `${point.label} mới` }));
  view.rerender(panel(1, renamed));
  view.rerender(panel(0, renamed));
  view.unmount();
  expect(queued.mock.calls).toEqual([
    ['1 trên 3 điểm khám phá. Vành ngoài', { queue: true }],
    ['2 trên 3 điểm khám phá. Thân trống', { queue: true }],
    ['2 trên 3 điểm khám phá. Thân trống mới', { queue: true }],
    ['1 trên 3 điểm khám phá. Vành ngoài mới', { queue: true }],
  ]);
  expect(announce).not.toHaveBeenCalled();
});
