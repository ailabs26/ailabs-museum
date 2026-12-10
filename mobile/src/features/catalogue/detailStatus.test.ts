import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { getDetailStatus, readDetailParam } from './detailStatus';

const exhibit: PublicRoomExhibitPayload = {
  id: 'item', roomId: 'room-id', name: 'Name', description: '', displayOrder: 0,
  placeholderShape: 'box', placeholderColor: '#fff',
};
const data = { id: 'room-id', slug: 'gom' };
const base = { slug: 'gom', exhibitId: 'item', isRestoring: false };

it('does not expose array or blank route parameters', () => {
  expect(readDetailParam(['a', 'b'])).toBeUndefined();
  expect(readDetailParam('  ')).toBeUndefined();
  expect(readDetailParam('gom')).toBe('gom');
  expect(getDetailStatus({ ...base, slug: undefined, query: { fetchStatus: 'idle', isPending: true } })).toBe('not-found');
});

it('separates restoration, paused fetch, and a failed lookup', () => {
  expect(getDetailStatus({ ...base, isRestoring: true, query: { fetchStatus: 'idle', isPending: true } })).toBe('loading');
  expect(getDetailStatus({ ...base, isRestoring: true, query: { fetchStatus: 'paused', isPending: true } })).toBe('offline');
  expect(getDetailStatus({ ...base, query: { fetchStatus: 'idle', isPending: false } })).toBe('error');
});

it('uses matching cached data even after a refresh error and rejects another room identity', () => {
  const query = { data, fetchStatus: 'idle', isPending: false } as const;
  expect(getDetailStatus({ ...base, query, exhibit })).toBe('ready');
  expect(getDetailStatus({ ...base, query, exhibit: undefined })).toBe('not-found');
  expect(getDetailStatus({ ...base, query, exhibit: { ...exhibit, roomId: 'other-id' } })).toBe('not-found');
  expect(getDetailStatus({ ...base, query: { ...query, data: { ...data, slug: 'other' } }, exhibit })).toBe('error');
});
