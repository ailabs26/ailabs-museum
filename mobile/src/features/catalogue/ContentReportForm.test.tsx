import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { ToastProvider } from '@/components/feedback/ToastProvider';
import { ContentReportForm } from './ContentReportForm';
import * as api from './content-report-api';

const wrap = (node: React.ReactNode) => (
  <ThemeProvider>
    <ToastProvider>{node}</ToastProvider>
  </ThemeProvider>
);

describe('ContentReportForm', () => {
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
      expect(screen.getByText('Gửi báo cáo thất bại. Thử lại sau.')).toBeOnTheScreen(),
    );
  });
});
