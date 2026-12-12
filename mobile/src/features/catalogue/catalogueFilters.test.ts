import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { filterCatalogue, matchesCatalogueFilter, normalizeSearchText } from './catalogueFilters';

const base: PublicRoomExhibitPayload = {
  id: 'a', roomId: 'r', displayOrder: 0, name: 'Bình gốm Đông Sơn', description: 'Men ngọc',
  placeholderShape: 'box', placeholderColor: '#ffffff',
};
const audio = { url: 'https://cdn.test/a.mp3', mimeType: 'audio/mpeg' };
const withAudio = { ...base, id: 'b', name: 'Trống đồng', audio: { vi: { audio, subtitle: null, transcript: null }, en: null } };
const withModel = {
  ...base, id: 'c', name: 'Tượng', description: 'Đá sa thạch',
  model: { url: '/rooms/r/exhibits/c/model?version=x' } as PublicRoomExhibitPayload['model'],
};
const withHotspots = {
  ...base, id: 'd', name: 'Tranh lụa', description: '',
  hotspots: [{ id: 'h', label: 'Chi tiết', body: '', positionX: 0, positionY: 0, positionZ: 0, displayOrder: 0 }],
};
const all = [base, withAudio, withModel, withHotspots];

it('normalizes Vietnamese diacritics and đ for search', () => {
  expect(normalizeSearchText('  Bình GỐM Đông Sơn ')).toBe('binh gom dong son');
});

it('filters by capability while keeping display order', () => {
  expect(filterCatalogue(all, 'all', '').map((item) => item.id)).toEqual(['a', 'b', 'c', 'd']);
  expect(filterCatalogue(all, 'audio', '').map((item) => item.id)).toEqual(['b']);
  expect(filterCatalogue(all, 'model', '').map((item) => item.id)).toEqual(['c']);
  expect(filterCatalogue(all, 'hotspots', '').map((item) => item.id)).toEqual(['d']);
  expect(matchesCatalogueFilter({ ...withAudio, audio: { vi: { ...withAudio.audio.vi, audio: { ...audio, url: ' ' } }, en: null } }, 'audio'))
    .toBe(false);
});

it('matches the query against name and description without accents, combined with the filter', () => {
  expect(filterCatalogue(all, 'all', 'dong son').map((item) => item.id)).toEqual(['a']);
  expect(filterCatalogue(all, 'all', 'SA THACH').map((item) => item.id)).toEqual(['c']);
  expect(filterCatalogue(all, 'audio', 'dong').map((item) => item.id)).toEqual(['b']);
  expect(filterCatalogue(all, 'model', 'trong')).toEqual([]);
  expect(filterCatalogue(all, 'all', '   ')).toHaveLength(4);
});
