import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ApiException } from '@/core/api/api-error';
import { http } from '@/core/api/http-client';
import { NewsletterForm } from './NewsletterForm';

jest.mock('@/core/api/http-client', () => ({ http: { post: jest.fn() } }));
const post = jest.mocked(http.post);

it('requires a valid email and consent, explains rate limits, then asks to check the inbox', async () => {
  render(<QueryClientProvider client={new QueryClient()}><NewsletterForm /></QueryClientProvider>);
  const submit = () => fireEvent.press(screen.getByTestId('newsletter-submit'));
  fireEvent.changeText(screen.getByTestId('newsletter-email'), 'sai');
  submit();
  expect(screen.getByRole('alert')).toHaveTextContent('Vui lòng nhập email hợp lệ.');
  fireEvent.changeText(screen.getByTestId('newsletter-email'), ' khach@example.com ');
  submit();
  expect(screen.getByRole('alert')).toHaveTextContent(/đồng ý nhận tin/);
  expect(post).not.toHaveBeenCalled();
  fireEvent(screen.getByTestId('newsletter-consent'), 'valueChange', true);
  post.mockRejectedValueOnce(new ApiException('x', 429)).mockResolvedValueOnce(undefined);
  submit();
  expect(await screen.findByText(/thao tác hơi nhanh/)).toBeOnTheScreen();
  submit();
  expect(await screen.findByTestId('newsletter-sent')).toBeOnTheScreen();
  expect(post).toHaveBeenLastCalledWith('/public/newsletter/subscribe', { email: 'khach@example.com', locale: 'vi', consent: true, website: '' });
});
