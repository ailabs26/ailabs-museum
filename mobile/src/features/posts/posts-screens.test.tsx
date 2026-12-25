import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ApiException } from '@/core/api/api-error';
import { PostListScreen } from './PostListScreen';
import { PostScreen } from './PostScreen';
import { postsApi, type Post, type PostNode } from './postsApi';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: ReactNode }) => children,
  useRouter: () => ({ push: mockPush }),
}));
jest.mock('./postsApi', () => ({
  ...jest.requireActual('./postsApi'),
  postsApi: { list: jest.fn(), get: jest.fn(), comments: jest.fn(), view: jest.fn(), like: jest.fn(), comment: jest.fn() },
}));
const api = jest.mocked(postsApi);

const paragraph = (text: string, marks?: PostNode['marks']): PostNode => ({ type: 'paragraph', content: [{ type: 'text', text, marks }] });
const post = (slug: string, extra: Partial<Post> = {}): Post => ({
  slug, title: `Bài ${slug}`, excerpt: 'Trích', cover: null, author: 'An', publishedAt: '2026-12-01T00:00:00Z',
  readingMinutes: 5, likeCount: 2, commentCount: 1, liked: false, content: { type: 'doc', content: [paragraph('Mở đầu')] }, ...extra,
});
const show = (node: ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>{node}</QueryClientProvider>,
);

beforeEach(() => {
  jest.clearAllMocks();
  api.comments.mockResolvedValue([]);
  api.view.mockResolvedValue(undefined);
});

it('loads the next page at the end of the list and drops duplicates', async () => {
  api.list.mockImplementation(async (page) => ({ page, pageSize: 2, total: 3, items: page === 1 ? [post('a'), post('b')] : [post('b'), post('c')] }));
  show(<PostListScreen />);
  expect(await screen.findByTestId('post-a')).toBeOnTheScreen();
  await act(async () => { screen.getByTestId('post-list').props.onEndReached(); });
  expect(await screen.findByTestId('post-c')).toBeOnTheScreen();
  expect(screen.getAllByTestId('post-b')).toHaveLength(1);
  await act(async () => { screen.getByTestId('post-list').props.onEndReached(); });
  expect(api.list).toHaveBeenCalledTimes(2);
});

it('offers retry when the list cannot load', async () => {
  api.list.mockRejectedValue(new ApiException('x', 500));
  show(<PostListScreen />);
  expect(await screen.findByText('Chưa tải được bài viết. Hãy thử lại sau.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Thử lại' })).toBeOnTheScreen();
});

it('tells a missing post apart from a failed load', async () => {
  api.get.mockRejectedValueOnce(new ApiException('x', 404));
  const missing = show(<PostScreen slug="mat" />);
  expect(await screen.findByText('Không tìm thấy bài viết')).toBeOnTheScreen();
  missing.unmount();
  api.get.mockRejectedValueOnce(new ApiException('x', 503));
  show(<PostScreen slug="loi" />);
  expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeOnTheScreen();
  expect(api.view).not.toHaveBeenCalled();
});

it('counts one view, likes at once and rolls back when the server refuses', async () => {
  api.get.mockResolvedValue(post('tim'));
  show(<PostScreen slug="tim" />);
  const like = await screen.findByRole('button', { name: 'Tim bài này · 2' });
  await waitFor(() => expect(api.view).toHaveBeenCalledTimes(1));
  let refuse!: (error: Error) => void;
  api.like.mockReturnValueOnce(new Promise((_resolve, reject) => { refuse = reject; }));
  fireEvent.press(like);
  expect(await screen.findByRole('button', { name: 'Đã tim · 3' })).toBeOnTheScreen();
  await act(async () => refuse(new ApiException('x', 429)));
  expect(await screen.findByRole('button', { name: 'Tim bài này · 2' })).toBeOnTheScreen();
});

it('renders editor content natively, opens internal links in the app and ignores unsafe ones', async () => {
  api.get.mockResolvedValue(post('noi-dung', { content: { type: 'doc', content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Nguồn gốc' }] },
    paragraph('xem bài', [{ type: 'link', attrs: { href: '/posts/khac' } }]),
    paragraph('nguy hiểm', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]),
    { type: 'orderedList', attrs: { start: 3 }, content: [{ type: 'listItem', content: [paragraph('mục')] }] },
    { type: 'youtube', attrs: { src: 'https://youtu.be/dQw4w9WgXcQ' } },
    { type: 'loại-lạ' },
  ] } }));
  show(<PostScreen slug="noi-dung" />);
  expect(await screen.findByRole('header', { name: 'Nguồn gốc' })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('link', { name: 'xem bài' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/posts/[slug]', params: { slug: 'khac' } });
  expect(screen.queryByRole('link', { name: 'nguy hiểm' })).toBeNull();
  expect(screen.getByText('3.')).toBeOnTheScreen();
  expect(screen.getByTestId('post-video')).toBeOnTheScreen();
});

it('sends a trimmed comment, keeps the name and explains moderation', async () => {
  api.get.mockResolvedValue(post('binh-luan'));
  api.comment.mockRejectedValueOnce(new ApiException('x', 429)).mockResolvedValueOnce(undefined);
  show(<PostScreen slug="binh-luan" />);
  const send = await screen.findByTestId('comment-send');
  expect(send).toBeDisabled();
  fireEvent.changeText(screen.getByTestId('comment-name'), ' Lan ');
  fireEvent.changeText(screen.getByTestId('comment-body'), ' Hay quá ');
  fireEvent.press(send);
  expect(await screen.findByRole('alert')).toHaveTextContent(/thao tác hơi nhanh/);
  expect(screen.getByTestId('comment-body')).toHaveProp('value', ' Hay quá ');
  fireEvent.press(screen.getByTestId('comment-send'));
  expect(await screen.findByText('Cảm ơn bạn! Bình luận đang chờ duyệt.')).toBeOnTheScreen();
  expect(api.comment).toHaveBeenLastCalledWith('binh-luan', { authorName: 'Lan', body: 'Hay quá' });
  expect(screen.getByTestId('comment-body')).toHaveProp('value', '');
});
