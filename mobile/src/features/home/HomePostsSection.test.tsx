import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react-native';
import { postsApi } from '@/features/posts/postsApi';
import { HomePostsSection } from './HomePostsSection';

jest.mock('expo-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/features/posts/postsApi', () => ({ postsApi: { list: jest.fn() } }));
const list = jest.mocked(postsApi.list);
const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}><HomePostsSection index={4} /></QueryClientProvider>,
);
const card = { slug: 'gom-co', title: 'Gốm cổ', excerpt: null, cover: null, author: null, publishedAt: null, readingMinutes: 2, likeCount: 0, commentCount: 0 };

it('lists the latest articles', async () => {
  list.mockResolvedValue({ items: [card], meta: undefined } as never);
  show();
  expect(await screen.findByText('Gốm cổ')).toBeOnTheScreen();
  expect(screen.getByText('Chuyện từ bảo tàng')).toBeOnTheScreen();
});

it.each([['empty', () => list.mockResolvedValue({ items: [] } as never)], ['unavailable', () => list.mockRejectedValue(new Error('x'))]])(
  'leaves no gap when articles are %s', async (_name, arrange) => {
    arrange();
    show();
    await act(async () => undefined);
    expect(screen.queryByTestId('home-posts')).toBeNull();
  });
