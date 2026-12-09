import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from '@/components/ui/Button';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { ToastProvider, useToast } from './ToastProvider';

function Trigger() {
  const { show } = useToast();
  return <Button label="Hiện" onPress={() => show('Đã lưu', 'success', 1000)} />;
}

const wrap = () => (
  <ThemeProvider>
    <ToastProvider>
      <Trigger />
    </ToastProvider>
  </ThemeProvider>
);

describe('ToastProvider', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('hiện toast với role alert rồi tự ẩn sau duration', () => {
    render(wrap());
    expect(screen.queryByRole('alert')).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Hiện' }));
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(screen.getByText('Đã lưu')).toBeOnTheScreen();

    act(() => jest.advanceTimersByTime(1000));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('useToast ngoài provider ném lỗi', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Trigger />)).toThrow('useToast phải nằm trong');
    spy.mockRestore();
  });
});
