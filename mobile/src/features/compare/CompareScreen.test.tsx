import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import type { ExhibitRef } from '@/features/saved/savedStore';
import { publicRoomApi } from '@/features/scene3d/publicRoomApi';
import { CompareScreen } from './CompareScreen';
import { clearCompare, toggleCompare } from './compareStore';

jest.mock('expo-router', () => ({ Link: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/features/scene3d/publicRoomApi', () => ({ publicRoomApi: { detail: jest.fn() } }));

const detail = publicRoomApi.detail as jest.Mock;
const NOT_ENOUGH = 'Không còn đủ 2 hiện vật công khai để so sánh.';
const OFFLINE = 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.';
const FAILED = 'Không tải được nội dung';
const pick = (exhibitId: string) => ({ exhibitId, roomSlug: 'gom', name: exhibitId }) as unknown as ExhibitRef;

let client: QueryClient;
const open = () => render(<QueryClientProvider client={client}><CompareScreen /></QueryClientProvider>);

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  detail.mockReset();
  act(() => { clearCompare(); toggleCompare(pick('a')); toggleCompare(pick('b')); });
});
afterEach(() => { act(() => onlineManager.setOnline(true)); client.clear(); });

it('báo offline thay vì nói hiện vật không còn công khai', async () => {
  onlineManager.setOnline(false);
  open();
  expect(await screen.findByText(OFFLINE)).toBeOnTheScreen();
  expect(screen.queryByText(NOT_ENOUGH)).toBeNull();
});

it('tải lỗi thì chỉ báo lỗi và cho thử lại', async () => {
  detail.mockRejectedValue(new Error('500'));
  open();
  expect(await screen.findByText(FAILED)).toBeOnTheScreen();
  expect(screen.queryByText(NOT_ENOUGH)).toBeNull();
  detail.mockResolvedValue({ slug: 'gom', name: 'Gốm', exhibits: [] });
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: /thử lại/i })); });
  expect(await screen.findByText(NOT_ENOUGH)).toBeOnTheScreen();
  expect(screen.queryByText(FAILED)).toBeNull();
});
