import { render, screen } from '@testing-library/react-native';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { ExhibitStorySection } from './ExhibitStorySection';

const exhibit: PublicRoomExhibitPayload = {
  id: 'item', roomId: 'room', name: 'Hiện vật', description: 'Dòng thứ nhất.\nDòng thứ hai.',
  transcript: 'Bản thuyết minh gốc.', displayOrder: 0, placeholderShape: 'box', placeholderColor: '#fff',
  image: { id: 'i', url: 'https://example.test/photo.png', mimeType: 'image/png', rights: { author: 'Tác giả ảnh', source: ' ' } },
};

it('renders the untruncated story and transcript, and credits only published fields', () => {
  render(<ExhibitStorySection exhibit={exhibit} />);
  expect(screen.getByRole('header', { name: 'Câu chuyện hiện vật' })).toBeOnTheScreen();
  expect(screen.getByText(exhibit.description, { normalizer: (value) => value }).props.numberOfLines).toBeUndefined();
  expect(screen.getByText('Bản thuyết minh gốc.').props.accessibilityLanguage).toBe('vi-VN');
  expect(screen.getByText('Tác giả: Tác giả ảnh')).toBeOnTheScreen();
  expect(screen.queryByText(/^Nguồn:/)).toBeNull();
});

it('omits empty sections when the legacy DTO only has the exhibit title', () => {
  render(<ExhibitStorySection exhibit={{ ...exhibit, image: null, description: ' ', transcript: null }} />);
  expect(screen.queryByRole('header')).toBeNull();
});
