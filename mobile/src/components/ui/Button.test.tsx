import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { Button } from './Button';

const wrap = (node: React.ReactNode) => <ThemeProvider>{node}</ThemeProvider>;

describe('Button', () => {
  it('gọi onPress khi chạm', () => {
    const onPress = jest.fn();
    render(wrap(<Button label="Lưu" onPress={onPress} />));
    fireEvent.press(screen.getByRole('button', { name: 'Lưu' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('không gọi onPress và báo busy khi loading', () => {
    const onPress = jest.fn();
    render(wrap(<Button label="Gửi" onPress={onPress} loading />));
    const btn = screen.getByRole('button', { name: 'Gửi' });
    fireEvent.press(btn);
    expect(onPress).not.toHaveBeenCalled();
    expect(btn.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
  });

  it('disabled chặn onPress', () => {
    const onPress = jest.fn();
    render(wrap(<Button label="Xóa" onPress={onPress} disabled />));
    fireEvent.press(screen.getByRole('button', { name: 'Xóa' }));
    expect(onPress).not.toHaveBeenCalled();
  });
});
