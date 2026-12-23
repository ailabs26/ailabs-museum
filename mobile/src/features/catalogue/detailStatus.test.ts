import { ApiException } from '@/core/api/api-error';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { getDetailStatus } from './detailStatus';

const exhibit: PublicRoomExhibitPayload = {
  id: 'item', roomId: 'room-id', name: 'Name', description: '', displayOrder: 0,
  placeholderShape: 'box', placeholderColor: '#fff',
};
const data = { id: 'room-id', slug: 'gom' };
const base = { slug: 'gom', exhibitId: exhibit.id, isRestoring: false };
const cached = { data, fetchStatus: 'idle', isPending: false } as const;

it('separates missing intent, restore, offline, and room failures', () => {
  const idle = { fetchStatus: 'idle', isPending: true } as const;
  const paused = { fetchStatus: 'paused', isPending: true } as const;
  expect(getDetailStatus({ ...base, slug: undefined, query: idle })).toBe('not-found');
  expect(getDetailStatus({ ...base, isRestoring: true, query: idle })).toBe('loading');
  expect(getDetailStatus({ ...base, isRestoring: true, query: paused })).toBe('loading');
  expect(getDetailStatus({ ...base, query: paused })).toBe('offline');
  expect(getDetailStatus({ ...base, query: { ...idle, isPending: false } })).toBe('error');
});

it('preserves matching cache on a transient refresh failure but hides it on a confirmed 404', () => {
  expect(getDetailStatus({ ...base, query: { ...cached, error: new Error('fetch error') }, exhibit })).toBe('ready');
  expect(getDetailStatus({
    ...base, query: { ...cached, error: new ApiException('private response', 404) }, exhibit,
  })).toBe('not-found');
});

it('waits for fresh membership and rejects another room identity', () => {
  const fetching = { ...cached, fetchStatus: 'fetching' as const };
  expect(getDetailStatus({ ...base, query: fetching })).toBe('loading');
  expect(getDetailStatus({ ...base, query: cached, exhibit: { ...exhibit, roomId: 'other' } })).toBe('not-found');
  expect(getDetailStatus({ ...base, query: { ...cached, data: { ...data, slug: 'other' } }, exhibit })).toBe('error');
  expect(getDetailStatus({ ...base, query: fetching, exhibit, awaitingFreshData: true })).toBe('loading');
  expect(getDetailStatus({
    ...base, query: { ...cached, error: new Error('fetch error') }, exhibit, awaitingFreshData: true,
  })).toBe('error');
});
