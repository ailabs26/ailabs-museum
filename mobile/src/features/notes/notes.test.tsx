import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { NoteEditor } from './NoteEditor';
import { NOTE_LIMIT, notesStore, saveNote } from './notesStore';

const id = (n: number) => `71fa8b1e-c99c-40d7-a9c7-${String(n).padStart(12, '0')}`;
const ref = (n: number) => ({ exhibitId: id(n), roomSlug: 'gom', name: `Bình ${n}` });

beforeEach(async () => {
  await AsyncStorage.clear();
  act(() => notesStore.resetForTests());
  await act(async () => { await notesStore.hydrate(); });
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

it('autosaves after typing stops and keeps the text when the screen closes early', async () => {
  jest.useFakeTimers();
  const view = render(<NoteEditor exhibit={ref(1)} />);
  fireEvent.changeText(screen.getByTestId('note-input'), 'Men lam');
  expect(notesStore.get()).toEqual([]);
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(notesStore.get()[0]).toMatchObject({ ...ref(1), text: 'Men lam' });
  fireEvent.changeText(screen.getByTestId('note-input'), 'Men lam đẹp');
  await act(async () => { view.unmount(); });
  expect(notesStore.get()[0]!.text).toBe('Men lam đẹp');
});

it('reports a failed save and saves again on retry', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('đầy'));
  render(<NoteEditor exhibit={ref(1)} />);
  fireEvent.changeText(screen.getByTestId('note-input'), 'A');
  await act(async () => { fireEvent(screen.getByTestId('note-input'), 'blur'); });
  expect(await screen.findByText('Ghi chú chưa được lưu trên máy.')).toBeOnTheScreen();
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Thử lưu lại ghi chú' })); });
  expect(screen.queryByText('Ghi chú chưa được lưu trên máy.')).toBeNull();
});

it('asks before deleting', async () => {
  await act(async () => { saveNote(ref(1), 'A'); });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  render(<NoteEditor exhibit={ref(1)} />);
  fireEvent.press(screen.getByTestId('note-delete'));
  expect(notesStore.get()).toHaveLength(1);
  await act(async () => { alert.mock.calls[0]![2]![1]!.onPress!(); });
  expect(notesStore.get()).toEqual([]);
  expect(screen.getByTestId('note-input')).toHaveProp('value', '');
});

it('refuses a note beyond the limit but still edits existing ones', async () => {
  await act(async () => { for (let n = 0; n < NOTE_LIMIT; n += 1) saveNote(ref(n), 'x'); });
  expect(saveNote(ref(999), 'mới')).toBe(false);
  await act(async () => { expect(saveNote(ref(0), 'sửa')).toBe(true); });
  expect(notesStore.get()).toHaveLength(NOTE_LIMIT);
});

it('offers a retry when the stored notes cannot be read, then shows the old note', async () => {
  await act(async () => { saveNote(ref(1), 'Men lam'); });
  act(() => notesStore.resetForTests());
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('bận'));
  render(<NoteEditor exhibit={ref(1)} />);
  const retry = await screen.findByTestId('note-load-retry');
  expect(screen.queryByTestId('note-input')).toBeNull();
  await act(async () => { fireEvent.press(retry); });
  expect(screen.getByTestId('note-input')).toHaveProp('value', 'Men lam');
});

it('follows the store when the note changes elsewhere, but never over unsaved typing', async () => {
  await act(async () => { saveNote(ref(1), 'A'); });
  render(<NoteEditor exhibit={ref(1)} />);
  await act(async () => { saveNote(ref(1), 'B'); });
  expect(screen.getByTestId('note-input')).toHaveProp('value', 'B');
  fireEvent.changeText(screen.getByTestId('note-input'), 'đang gõ');
  await act(async () => { saveNote(ref(1), 'C'); });
  expect(screen.getByTestId('note-input')).toHaveProp('value', 'đang gõ');
});
