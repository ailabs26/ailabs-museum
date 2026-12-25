import { getGalleryTheme } from './galleryTheme';
import { wallStories } from './galleryWallMedia';
import type { MuseumDisplay, PublicExhibitImage } from './museumTypes';

const api = 'http://127.0.0.1:3001/api';
const orbit = getGalleryTheme('phong-cong-nghe-tien-tien');
const image: PublicExhibitImage = {
  id: '8b442180-df29-4a59-b2ec-1b7da1ff3d04', mimeType: 'image/jpeg',
  url: 'http://localhost:3001/media/uploads/images/mars.jpg', variantWidths: [320, 640],
  rights: { author: 'NASA/JPL-Caltech', license: 'NASA Images and Media Usage Guidelines' },
};
const exhibit: MuseumDisplay = {
  id: 'rover', title: 'Mars', description: '', image, position: [0, 0, 0], shape: 'cube', color: '#fff',
};

it('keeps wall order, author credit and the device-specific thumbnail', () => {
  expect(wallStories(orbit, [exhibit], true, api)).toEqual([{
    id: 'wall-1', title: 'Mars', author: 'NASA/JPL-Caltech', url: 'http://127.0.0.1:3001/media/uploads/images/mars.jpg?w=320',
  }]);
  expect(wallStories(orbit, [exhibit], false, api)[0]?.url).toMatch(/w=640$/);
  expect(wallStories(getGalleryTheme('phong-nghe-thuat-viet-nam'), [exhibit], false, api)).toEqual([]);
});

it('leaves the original artwork for unreviewed, uncredited or untrusted media', () => {
  for (const patch of [{ id: 'other' }, { rights: null }, { rights: { author: 'ABC', license: 'CC BY' } },
    { variantWidths: [] }, { url: 'https://example.com/media/uploads/images/mars.jpg' },
    { url: 'http://localhost:3001/media/uploads/images/../other.jpg' }]) {
    expect(wallStories(orbit, [{ ...exhibit, image: { ...image, ...patch } }], false, api)).toEqual([]);
  }
});
