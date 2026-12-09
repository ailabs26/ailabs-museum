import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

const wrap = (node: React.ReactNode) => <ThemeProvider>{node}</ThemeProvider>;

describe('AppText', () => {
  it('variant title gán role header và font lớn', () => {
    render(wrap(<AppText variant="title">Aura</AppText>));
    const node = screen.getByRole('header', { name: 'Aura' });
    const flat = Object.assign({}, ...[node.props.style].flat());
    expect(flat.fontSize).toBe(32);
    expect(flat.fontWeight).toBe('700');
  });

  it('variant body mặc định không có role header', () => {
    render(wrap(<AppText>Nội dung</AppText>));
    expect(screen.queryByRole('header')).toBeNull();
    expect(screen.getByText('Nội dung')).toBeOnTheScreen();
  });

  it('áp màu theo key trong theme', () => {
    render(wrap(<AppText color="danger">Lỗi</AppText>));
    const flat = Object.assign({}, ...[screen.getByText('Lỗi').props.style].flat());
    expect(flat.color).toBe('#DC2626');
  });
});
