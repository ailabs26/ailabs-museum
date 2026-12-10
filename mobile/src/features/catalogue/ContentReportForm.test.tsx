import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { ToastProvider } from '@/components/feedback/ToastProvider';
import { ApiException } from '@/core/api/api-error';
import { useT, type Translator } from '@/core/i18n/I18nProvider';
import { ContentReportForm } from './ContentReportForm';
import * as api from './content-report-api';

jest.mock('@/core/i18n/I18nProvider', () => ({ useT: jest.fn() }));

const wrap = (node: React.ReactNode) => (
  <ThemeProvider>
    <ToastProvider>{node}</ToastProvider>
  </ThemeProvider>
);

describe('ContentReportForm', () => {
  beforeEach(() => jest.mocked(useT).mockReturnValue((_key, fallback) => fallback));
  afterEach(() => jest.restoreAllMocks());

  it('không gửi khi nội dung rỗng', () => {
    const spy = jest.spyOn(api, 'submitContentReport');
    render(wrap(<ContentReportForm exhibitId="e1" />));
    fireEvent.press(screen.getByRole('button', { name: 'Gửi báo cáo' }));
    expect(spy).not.toHaveBeenCalled();
  });

  it('gửi đúng category + message rồi gọi onSubmitted', async () => {
    const spy = jest.spyOn(api, 'submitContentReport').mockResolvedValue({});
    const onSubmitted = jest.fn();
    render(wrap(<ContentReportForm exhibitId="e1" onSubmitted={onSubmitted} />));

    fireEvent.press(screen.getByRole('radio', { name: 'Lỗi chính tả' }));
    fireEvent.changeText(screen.getByLabelText('Nội dung báo cáo'), '  Sai niên đại  ');
    fireEvent.press(screen.getByRole('button', { name: 'Gửi báo cáo' }));

    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    expect(spy).toHaveBeenCalledWith({
      exhibitId: 'e1',
      category: 'typo',
      message: '  Sai niên đại  ',
      reportedRevisionId: undefined,
    });
  });

  it('hiện toast lỗi khi submit thất bại', async () => {
    jest.spyOn(api, 'submitContentReport').mockRejectedValue(new Error('boom'));
    render(wrap(<ContentReportForm exhibitId="e1" />));
    fireEvent.changeText(screen.getByLabelText('Nội dung báo cáo'), 'Nội dung');
    fireEvent.press(screen.getByRole('button', { name: 'Gửi báo cáo' }));
    await waitFor(() =>
      expect(screen.getByText('Không gửi được báo cáo. Vui lòng thử lại.')).toBeOnTheScreen(),
    );
  });

  it('keeps all four categories accessible and blocks a same-frame duplicate submit', async () => {
    let finish!: (value: unknown) => void;
    const spy = jest.spyOn(api, 'submitContentReport').mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const onSubmitted = jest.fn();
    render(wrap(<ContentReportForm exhibitId="e1" onSubmitted={onSubmitted} />));
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(StyleSheet.flatten(screen.getAllByRole('radio')[0].props.style).minHeight).toBe(48);
    const field = screen.getByLabelText('Nội dung báo cáo');
    expect(field.props.maxLength).toBe(2000);
    fireEvent.changeText(field, 'a'.repeat(2001));
    expect(screen.getByRole('button', { name: 'Gửi báo cáo' })).toBeDisabled();
    fireEvent.changeText(field, 'Sai niên đại');
    const submit = screen.getByRole('button', { name: 'Gửi báo cáo' });
    act(() => { fireEvent.press(submit); fireEvent.press(submit); });
    expect(spy).toHaveBeenCalledTimes(1);
    await act(async () => finish({}));
    expect(onSubmitted).toHaveBeenCalledTimes(1);
  });

  const translate = (strings: Record<string, string>): Translator =>
    (key, fallback) => strings[key] ?? fallback;

  it.each([
    [undefined, 'Votre signalement a été envoyé'],
    [new ApiException('Offline', 0), 'Aucune connexion réseau. Veuillez réessayer plus tard.'],
    [new Error('Server'), 'Impossible d’envoyer le signalement. Veuillez réessayer.'],
  ])('keeps the draft and uses the latest translator when submission settles (%p)', async (error, toast) => {
    let finishRequest!: () => void;
    const request = new Promise((resolve, reject) => {
      finishRequest = () => (error ? reject(error) : resolve({}));
    });
    const spy = jest.spyOn(api, 'submitContentReport').mockReturnValue(request);
    const onSubmitted = jest.fn();
    const form = () => wrap(
      <ContentReportForm exhibitId="e1" reportedRevisionId="r1" onSubmitted={onSubmitted} />,
    );
    const { rerender } = render(form());

    expect(screen.getByRole('radio', { name: 'Sai thông tin', selected: true })).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('radio', { name: 'Lỗi chính tả' }));
    fireEvent.changeText(screen.getByLabelText('Nội dung báo cáo'), '  Sai niên đại  ');

    jest.mocked(useT).mockReturnValue(translate({
      'ui.report.category.typo': 'Spelling error',
      'ui.mobile.report.details-aria': 'Report details',
      'ui.mobile.report.placeholder': 'Describe the issue…',
      'ui.report.send': 'Send report',
      'ui.mobile.report.sending': 'Sending…',
    }));
    rerender(form());

    expect(screen.getByRole('radio', { name: 'Spelling error', selected: true })).toBeOnTheScreen();
    expect(screen.getByPlaceholderText('Describe the issue…')).toHaveProp('value', '  Sai niên đại  ');
    fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled();

    jest.mocked(useT).mockReturnValue(translate({
      'ui.report.sent': 'Votre signalement a été envoyé',
      'ui.mobile.report.network-error': 'Aucune connexion réseau. Veuillez réessayer plus tard.',
      'ui.report.send-failed': 'Impossible d’envoyer le signalement. Veuillez réessayer.',
    }));
    rerender(form());
    finishRequest();

    await waitFor(() => expect(screen.getByText(toast)).toBeOnTheScreen());
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({
      exhibitId: 'e1',
      reportedRevisionId: 'r1',
      category: 'typo',
      message: '  Sai niên đại  ',
    });
    expect(onSubmitted).toHaveBeenCalledTimes(error ? 0 : 1);
  });
});
