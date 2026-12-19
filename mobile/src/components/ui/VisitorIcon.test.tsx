
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { VisitorIcon } from './VisitorIcon';

jest.mock('@expo/vector-icons/Ionicons', () => {
  const { Text } = jest.requireActual('react-native');
  return Object.assign(({ name }: { name: string }) => <Text>{name}</Text>, { loadFont: jest.fn() });
});

it('loads the local font once and leaves labels visible before it is ready', async () => {
  let finish!: () => void;
  jest.mocked(Ionicons.loadFont).mockImplementation(() => new Promise<void>((resolve) => {
    finish = resolve;
  }));
  render(<>
    <Text>Trang chủ</Text>
    <VisitorIcon color="black" name="home" focused />
    <VisitorIcon color="black" name="easel" focused={false} />
    <VisitorIcon color="black" name="easel" focused />
  </>);
  expect(screen.getByText('Trang chủ')).toBeTruthy();
  expect(screen.queryByText('home')).toBeNull();
  expect(Ionicons.loadFont).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  expect(screen.getByText('home', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText('home')).toBeNull();
  expect(screen.getByText('easel', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('easel-outline', { includeHiddenElements: true })).toBeTruthy();
});

it('renders the editorial action glyphs as-is regardless of focus', async () => {
  jest.mocked(Ionicons.loadFont).mockResolvedValue(undefined);
  render(<>
    <VisitorIcon color="black" name="qr-code-outline" />
    <VisitorIcon color="black" name="heart" focused={false} />
    <VisitorIcon color="black" name="cube-outline" focused />
  </>);
  expect(await screen.findByText('qr-code-outline', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('heart', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('cube-outline', { includeHiddenElements: true })).toBeTruthy();
});
