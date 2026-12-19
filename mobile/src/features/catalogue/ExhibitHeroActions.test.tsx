import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { ToastProvider } from '@/components/feedback/ToastProvider';
import { triggerSelectionFeedback } from '@/core/haptics/haptics';
import { ExhibitHeroActions } from './ExhibitHeroActions';
import { shareExhibit } from './shareExhibit';

jest.mock('./shareExhibit', () => ({ shareExhibit: jest.fn() }));
jest.mock('@/core/haptics/haptics', () => ({ triggerSelectionFeedback: jest.fn() }));

const id = '10000000-0000-4000-8000-000000000001';

beforeEach(() => jest.clearAllMocks());

it('shares the exhibit with a localized message from a 48dp glass button', async () => {
  jest.mocked(shareExhibit).mockResolvedValue('shared');
  render(<ExhibitHeroActions exhibitId={id} name="Trống đồng" />);
  const share = screen.getByRole('button', { name: 'Chia sẻ Trống đồng' });
  expect(StyleSheet.flatten(share.props.style)).toMatchObject({ width: 48, height: 48 });
  await act(async () => { fireEvent.press(share); });
  expect(shareExhibit).toHaveBeenCalledWith({
    exhibitId: id, name: 'Trống đồng', message: 'Khám phá Trống đồng tại Aura Museum',
  });
  expect(screen.queryByRole('button', { name: /Lưu/ })).toBeNull();
});

it('tells the visitor when the link was copied or sharing failed', async () => {
  jest.mocked(shareExhibit).mockResolvedValueOnce('copied').mockResolvedValueOnce('failed');
  render(<ToastProvider><ExhibitHeroActions exhibitId={id} name="Trống đồng" /></ToastProvider>);
  await act(async () => { fireEvent.press(screen.getByTestId('exhibit-share')); });
  expect(screen.getByText('Đã chép liên kết hiện vật.')).toBeOnTheScreen();
  await act(async () => { fireEvent.press(screen.getByTestId('exhibit-share')); });
  expect(screen.getByText('Không chia sẻ được. Vui lòng thử lại.')).toBeOnTheScreen();
});

it('toggles saving with selected state and a light haptic', () => {
  const onToggleSave = jest.fn();
  const { rerender } = render(<ExhibitHeroActions exhibitId={id} name="Trống đồng" onToggleSave={onToggleSave} />);
  const save = screen.getByRole('button', { name: 'Lưu Trống đồng' });
  expect(save).not.toBeSelected();
  fireEvent.press(save);
  expect(onToggleSave).toHaveBeenCalledTimes(1);
  expect(triggerSelectionFeedback).toHaveBeenCalledTimes(1);
  rerender(<ExhibitHeroActions exhibitId={id} name="Trống đồng" saved onToggleSave={onToggleSave} />);
  expect(screen.getByRole('button', { name: 'Bỏ lưu Trống đồng' })).toBeSelected();
});
