import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ApiException } from '@/core/api/api-error';
import { AssistantButton } from './AssistantButton';
import { aiApi } from './aiApi';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('./aiApi', () => ({ aiApi: { status: jest.fn(), ask: jest.fn() } }));
const api = jest.mocked(aiApi);
const show = (scope?: { type: 'post'; id: string }) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}><AssistantButton scope={scope} /></QueryClientProvider>,
);

it('stays hidden while the museum has the assistant turned off', async () => {
  api.status.mockResolvedValue({ enabled: false });
  show();
  await act(async () => undefined);
  expect(screen.queryByTestId('ask-assistant')).toBeNull();
});

it('asks about the current page and opens a cited source in the app', async () => {
  api.status.mockResolvedValue({ enabled: true });
  api.ask.mockResolvedValue({ status: 'answered', answer: 'Men lam [1].', sources: [{ type: 'post', id: '1', title: 'Gốm cổ', url: '/posts/gom-co' }] });
  show({ type: 'post', id: 'bai' });
  fireEvent.press(await screen.findByTestId('ask-assistant'));
  fireEvent.press(screen.getByRole('button', { name: 'Kể cho tôi nghe về nội dung trang này' }));
  expect(await screen.findByText('Men lam [1].')).toBeOnTheScreen();
  expect(api.ask).toHaveBeenCalledWith('Kể cho tôi nghe về nội dung trang này', 'vi', { type: 'post', id: 'bai' });
  fireEvent.press(screen.getByRole('link', { name: 'Gốm cổ' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/posts/[slug]', params: { slug: 'gom-co' } });
});

it('keeps the conversation and explains limits and failures', async () => {
  api.status.mockResolvedValue({ enabled: true });
  api.ask.mockResolvedValueOnce({ status: 'limited', answer: null, sources: [] }).mockRejectedValueOnce(new ApiException('x', 429));
  show();
  fireEvent.press(await screen.findByTestId('ask-assistant'));
  const ask = (text: string) => { fireEvent.changeText(screen.getByTestId('assistant-input'), text); fireEvent.press(screen.getByTestId('assistant-send')); };
  ask('Câu một');
  expect(await screen.findByText(/quay lại vào ngày mai/)).toBeOnTheScreen();
  ask('Câu hai');
  expect(await screen.findByRole('alert')).toHaveTextContent(/Bạn hỏi hơi nhanh/);
  expect(screen.getByText('Câu một')).toBeOnTheScreen();
});
