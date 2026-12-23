
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SearchResultCard } from './SearchResultCard';

jest.mock('@/components/ui/VisitorIcon', () => ({ VisitorIcon: () => null }));
const item = {
  id: 'one', roomId: 'room', name: 'Bình gốm', description: 'Nội dung',
  image: { id: 'img', url: 'https://example.test/image.jpg' },
};
const hidden = { includeHiddenElements: true };

it('keeps a 76dp cover thumbnail and resets a failed image when the exhibit changes', () => {
  const onSelect = jest.fn();
  const { rerender } = render(<SearchResultCard item={item} roomName="Gốm" onSelect={onSelect} />);
  const image = screen.getByTestId('search-result-image', hidden);
  expect(image.props.contentFit).toBe('cover');
  expect(image.props.recyclingKey).toBe('one:https://example.test/image.jpg');
  expect(screen.getByTestId('search-image-frame', hidden)).toHaveStyle({ width: 76, height: 76 });
  fireEvent(image, 'error', { nativeEvent: { error: '404' } });
  expect(screen.getByText('Chưa có ảnh hiện vật', hidden)).toBeTruthy();
  rerender(<SearchResultCard item={{ ...item, id: 'two' }} onSelect={onSelect} />);
  expect(screen.getByTestId('search-result-image', hidden).props.recyclingKey).toBe('two:https://example.test/image.jpg');
  expect(screen.queryByText('Gốm')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Bình gốm' }));
  expect(onSelect).toHaveBeenCalledTimes(1);
});

it('shows the room in bronze and audio/3D badges when capabilities are known', () => {
  render(<SearchResultCard item={item} roomName="Gốm" onSelect={jest.fn()}
    capabilities={{ audio: true, model: true, hotspots: 0 }} />);
  expect(screen.getByRole('button', { name: 'Bình gốm, Gốm' })).toBeOnTheScreen();
  expect(screen.getByTestId('media-badge-audio')).toBeOnTheScreen();
  expect(screen.getByTestId('media-badge-3d')).toBeOnTheScreen();
});

it('omits badges without known capabilities', () => {
  render(<SearchResultCard item={item} onSelect={jest.fn()} capabilities={{ audio: false, model: false, hotspots: 2 }} />);
  expect(screen.queryByTestId('media-badge-audio')).toBeNull();
  expect(screen.queryByTestId('media-badge-3d')).toBeNull();
});
