import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import type { ExhibitRef } from '@/features/saved/savedStore';
import { clearCompare, removeCompare, toggleCompare, useCompareSelection } from './compareStore';
import { CompareTray } from './CompareTray';

jest.mock('expo-router', () => ({ Link: ({ children }: { children: ReactNode }) => children }));

const ref = (exhibitId: string) => ({ exhibitId, slug: 'phong', name: exhibitId }) as unknown as ExhibitRef;
beforeEach(() => act(clearCompare));

it('adds up to three exhibits, refuses a fourth and toggles existing ones off', () => {
  const { result } = renderHook(useCompareSelection);
  act(() => { expect(['a', 'b', 'c', 'd'].map((id) => toggleCompare(ref(id)))).toEqual(['added', 'added', 'added', 'full']); });
  expect(result.current.map((item) => item.exhibitId)).toEqual(['a', 'b', 'c']);
  act(() => { expect(toggleCompare(ref('b'))).toBe('removed'); });
  act(() => removeCompare('a'));
  expect(result.current.map((item) => item.exhibitId)).toEqual(['c']);
});

it('shows the tray from the first choice, and the open link once two are chosen', () => {
  render(<CompareTray />);
  expect(screen.queryByTestId('compare-tray')).toBeNull();
  act(() => { toggleCompare(ref('a')); });
  expect(screen.getByText('Chọn 2–3 hiện vật, có thể từ các phòng khác nhau.')).toBeOnTheScreen();
  act(() => { toggleCompare(ref('b')); });
  expect(screen.getByRole('link', { name: 'Mở so sánh (2)' })).toBeOnTheScreen();
  fireEvent.press(screen.getByTestId('compare-clear'));
  expect(screen.queryByTestId('compare-tray')).toBeNull();
});
