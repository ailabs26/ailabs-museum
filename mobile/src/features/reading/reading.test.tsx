import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ReadingControls } from './ReadingControls';
import { readingText, resetReading } from './readingStore';

beforeEach(async () => { await act(async () => { await resetReading(); }); });

it('shows size steps only in reading mode and stops at both ends', async () => {
  render(<ReadingControls />);
  await act(async () => undefined);
  expect(screen.queryByRole('button', { name: 'Tăng cỡ chữ' })).toBeNull();
  await act(async () => { fireEvent(screen.getByTestId('reading-switch'), 'valueChange', true); });
  expect(screen.getByRole('button', { name: 'Giảm cỡ chữ' })).toBeDisabled();
  for (let step = 0; step < 3; step += 1) await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Tăng cỡ chữ' })); });
  expect(screen.getByLabelText('Cỡ chữ 150%')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Tăng cỡ chữ' })).toBeDisabled();
});

it('scales text only while reading mode is on', () => {
  expect(readingText({ enabled: false, fontScale: 1.5 }).fontSize).toBe(16);
  expect(readingText({ enabled: true, fontScale: 1.5 }).fontSize).toBe(28.5);
});
