import { render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { Ionicons } from './ionicons';
import { VisitorIcon } from './VisitorIcon';

jest.mock('./ionicons', () => {
  const { Text } = jest.requireActual('react-native');
  return { Ionicons: Object.assign(() => <Text>glyph</Text>, { loadFont: jest.fn() }) };
});

it('retains an accessible tab label when the local font fails', async () => {
  jest.mocked(Ionicons.loadFont).mockRejectedValueOnce(new Error('Font unavailable'));
  render(<Pressable accessibilityRole="tab">
    <VisitorIcon color="black" name="home" />
    <Text>Trang chủ</Text>
  </Pressable>);
  await waitFor(() => expect(Ionicons.loadFont).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('tab', { name: 'Trang chủ' })).toBeTruthy();
  expect(screen.queryByText('glyph', { includeHiddenElements: true })).toBeNull();
});
