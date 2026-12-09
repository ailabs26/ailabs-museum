import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { ExhibitCatalogueCard } from './ExhibitCatalogueCard';

jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
});

const exhibit: PublicRoomExhibitPayload = {
  id: 'item', roomId: 'room', name: '一つのとても長い展示品の名前', description: 'Mô tả',
  displayOrder: 0, placeholderShape: 'box', placeholderColor: '#fff',
  image: { id: 'image', url: 'https://example.test/photo.png', mimeType: 'image/png' },
};

it('keeps one action and renders the complete exhibit image at 4:3', () => {
  const onSelect = jest.fn();
  render(<ExhibitCatalogueCard exhibit={exhibit} onSelect={onSelect} />);
  const button = screen.getByRole('button', { name: exhibit.name });
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(button.props.accessibilityHint).toBe('Xem chi tiết');
  const frame = screen.getByTestId('catalogue-image-frame', { includeHiddenElements: true });
  expect(StyleSheet.flatten(frame.props.style)).toMatchObject({ aspectRatio: 4 / 3 });
  const image = screen.getByTestId('catalogue-image', { includeHiddenElements: true });
  expect(image.props.contentFit).toBe('contain');
  fireEvent.press(button);
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenCalledWith(exhibit.id);
});

it('shows a placeholder after an error, preserves it on text changes, and resets it on a new URL', () => {
  const onSelect = jest.fn();
  const { rerender } = render(<ExhibitCatalogueCard exhibit={exhibit} onSelect={onSelect} />);
  fireEvent(screen.getByTestId('catalogue-image', { includeHiddenElements: true }), 'error');
  expect(screen.getByText('Chưa có ảnh hiện vật', { includeHiddenElements: true })).toBeOnTheScreen();
  rerender(<ExhibitCatalogueCard exhibit={{ ...exhibit, name: 'Vase' }} onSelect={onSelect} />);
  expect(screen.queryByTestId('catalogue-image', { includeHiddenElements: true })).toBeNull();
  rerender(<ExhibitCatalogueCard exhibit={{ ...exhibit, image: { ...exhibit.image!, url: 'https://example.test/new.png' } }} onSelect={onSelect} />);
  expect(screen.getByTestId('catalogue-image', { includeHiddenElements: true })).toBeOnTheScreen();
  rerender(<ExhibitCatalogueCard exhibit={{ ...exhibit, image: null }} onSelect={onSelect} />);
  expect(screen.getByText('Chưa có ảnh hiện vật', { includeHiddenElements: true })).toBeOnTheScreen();
});
