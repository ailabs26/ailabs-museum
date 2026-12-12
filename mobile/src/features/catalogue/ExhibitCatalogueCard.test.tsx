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

it('keeps one action and fills the 4:3 list frame with the exhibit image', () => {
  const onSelect = jest.fn();
  render(<ExhibitCatalogueCard exhibit={exhibit} onSelect={onSelect} />);
  const button = screen.getByRole('button', { name: exhibit.name });
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(button.props.accessibilityHint).toBe('Xem chi tiết');
  const frame = screen.getByTestId('catalogue-image-frame', { includeHiddenElements: true });
  expect(StyleSheet.flatten(frame.props.style)).toMatchObject({ aspectRatio: 4 / 3 });
  const image = screen.getByTestId('catalogue-image', { includeHiddenElements: true });
  expect(image.props.contentFit).toBe('cover');
  expect(image.props.cachePolicy).toBe('disk');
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

const rich: PublicRoomExhibitPayload = {
  ...exhibit,
  model: { url: '/rooms/r/exhibits/item/model?version=1' } as never,
  audio: { vi: { audio: { url: 'https://example.test/a.mp3', mimeType: 'audio/mpeg' }, subtitle: null, transcript: null }, en: null },
  hotspots: [{ id: '00000000-0000-4000-8000-000000000001', label: 'L', body: 'B', positionX: 0, positionY: 0, positionZ: 0, displayOrder: 0 }],
};

it('lists capability badges over the image and announces them as the value', () => {
  render(<ExhibitCatalogueCard exhibit={rich} onSelect={jest.fn()} />);
  expect(screen.getByTestId('media-badge-3d', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByTestId('media-badge-audio', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByTestId('media-badge-hotspots', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByRole('button', { name: rich.name }).props.accessibilityValue).toEqual({
    text: '3D, Thuyết minh, Điểm khám phá',
  });
});

it.each([['grid', 1], ['carousel', 4 / 5]] as const)('uses the %s frame ratio', (variant, ratio) => {
  render(<ExhibitCatalogueCard exhibit={exhibit} onSelect={jest.fn()} variant={variant} />);
  const frame = screen.getByTestId('catalogue-image-frame', { includeHiddenElements: true });
  expect(StyleSheet.flatten(frame.props.style).aspectRatio).toBe(ratio);
  if (variant === 'grid') expect(screen.queryByText('Mô tả')).toBeNull();
});

it('toggles the saved heart as a separate 48dp button', () => {
  const toggle = jest.fn();
  const { rerender } = render(<ExhibitCatalogueCard exhibit={exhibit} onSelect={jest.fn()} onToggleSave={toggle} />);
  const save = screen.getByRole('button', { name: `Lưu ${exhibit.name}` });
  expect(StyleSheet.flatten(save.props.style)).toMatchObject({ width: 48, height: 48 });
  fireEvent.press(save);
  expect(toggle).toHaveBeenCalledTimes(1);
  rerender(<ExhibitCatalogueCard exhibit={exhibit} onSelect={jest.fn()} onToggleSave={toggle} saved />);
  expect(screen.getByRole('button', { name: `Bỏ lưu ${exhibit.name}` })).toBeSelected();
});
