import { render, screen } from '@testing-library/react-native';
import { Text, View } from 'react-native';
import { Stack } from './Stack';
import { spacing } from '@/theme/tokens';

describe('Stack', () => {
  it('mặc định xếp dọc với gap md từ thang spacing', () => {
    render(
      <Stack testID="stack">
        <Text>A</Text>
      </Stack>,
    );
    const style = screen.getByTestId('stack').props.style;
    const flat = Array.isArray(style) ? Object.assign({}, ...style.flat()) : style;
    expect(flat.flexDirection).toBe('column');
    expect(flat.gap).toBe(spacing.md);
  });

  it('nhận direction row và gap là số tùy ý', () => {
    render(
      <Stack testID="stack" direction="row" gap={3} align="center">
        <View />
      </Stack>,
    );
    const style = screen.getByTestId('stack').props.style;
    const flat = Array.isArray(style) ? Object.assign({}, ...style.flat()) : style;
    expect(flat.flexDirection).toBe('row');
    expect(flat.gap).toBe(3);
    expect(flat.alignItems).toBe('center');
  });
});
