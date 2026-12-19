import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { ExhibitDetailMedia } from './ExhibitDetailMedia';

jest.mock('expo-image', () => ({ Image: jest.requireActual('react-native').View }));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
const exhibit: PublicRoomExhibitPayload = {
  id: 'item', revisionId: 'rev-1', roomId: 'room', name: 'Bình gốm', description: '', displayOrder: 0,
  placeholderShape: 'box', placeholderColor: '#fff',
  image: { id: 'image', url: 'https://example.test/item.jpg', mimeType: 'image/jpeg' },
};

it('keeps a 4:3 frame for blank, failed, and replaced images and retries on request', () => {
  const { rerender } = render(<ExhibitDetailMedia exhibit={{ ...exhibit, image: { ...exhibit.image!, url: ' ' } }} />);
  expect(screen.queryByRole('imagebutton')).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('exhibit-media-frame').props.style).aspectRatio).toBe(4 / 3);
  rerender(<ExhibitDetailMedia exhibit={exhibit} />);
  const image = screen.getByTestId('exhibit-media-image');
  // Hero dùng `cover`; chỉ trình xem toàn màn hình mới `contain`.
  expect(image.props.contentFit).toBe('cover');
  expect(screen.getByText('Phóng to ảnh')).toBeOnTheScreen();
  fireEvent(image, 'error');
  expect(screen.getByText('Chưa có ảnh hiện vật')).toBeOnTheScreen();
  expect(screen.queryByRole('imagebutton')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  expect(screen.getByRole('imagebutton', { name: 'Bình gốm' })).toBeOnTheScreen();
  fireEvent(screen.getByTestId('exhibit-media-image'), 'error');
  rerender(<ExhibitDetailMedia exhibit={{ ...exhibit, name: 'Vase' }} />);
  expect(screen.queryByTestId('exhibit-media-image')).toBeNull();
  rerender(<ExhibitDetailMedia exhibit={{ ...exhibit, revisionId: 'rev-2' }} />);
  expect(screen.getByTestId('exhibit-media-image')).toBeOnTheScreen();
});

it('mounts the viewer only for the active image and does not reopen it after blur', () => {
  const { rerender } = render(<ExhibitDetailMedia exhibit={exhibit} />);
  expect(screen.queryByTestId('image-viewer')).toBeNull();
  fireEvent.press(screen.getByRole('imagebutton'));
  expect(screen.getByTestId('image-viewer')).toBeOnTheScreen();
  rerender(<ExhibitDetailMedia exhibit={exhibit} active={false} />);
  expect(screen.queryByTestId('image-viewer')).toBeNull();
  rerender(<ExhibitDetailMedia exhibit={exhibit} />);
  expect(screen.queryByTestId('image-viewer')).toBeNull();
});

it('floats actions over the hero outside the image press target, even without an image', () => {
  const { rerender } = render(<ExhibitDetailMedia exhibit={exhibit} actions={<Text>Chia sẻ</Text>} />);
  fireEvent.press(screen.getByText('Chia sẻ'));
  expect(screen.queryByTestId('image-viewer')).toBeNull();
  expect(screen.getByRole('imagebutton', { name: 'Bình gốm' })).toBeOnTheScreen();
  rerender(<ExhibitDetailMedia exhibit={{ ...exhibit, image: null }} actions={<Text>Chia sẻ</Text>} />);
  expect(screen.getByText('Chia sẻ')).toBeOnTheScreen();
  expect(screen.getByText('Chưa có ảnh hiện vật')).toBeOnTheScreen();
});
