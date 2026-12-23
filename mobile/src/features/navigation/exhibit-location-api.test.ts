import { ApiException } from '@/core/api/api-error';
import { http } from '@/core/api/http-client';
import { fetchExhibitLocation } from './exhibit-location-api';

jest.mock('@/core/api/http-client', () => ({ http: { get: jest.fn() } }));

const id = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const get = jest.mocked(http.get);
beforeEach(() => get.mockReset());

it('normalizes the ID and returns only the validated exhibit location', async () => {
  get.mockResolvedValue({ exhibitId: id.toUpperCase(), roomSlug: 'ceramics-2', model: {} });
  const { signal } = new AbortController();
  await expect(fetchExhibitLocation(id.toUpperCase(), signal)).resolves.toEqual({ exhibitId: id, roomSlug: 'ceramics-2' });
  expect(get).toHaveBeenCalledWith(`/public/exhibits/${id}/location`, { signal });
});

it.each([
  { exhibitId: '11111111-2222-4333-8444-555555555555', roomSlug: 'ceramics' },
  { exhibitId: id, roomSlug: 'search' },
  { exhibitId: id, roomSlug: ' ceramics ' },
  { exhibitId: id, roomSlug: ['ceramics'] },
  null,
])('rejects a mismatched or malformed location (%j)', async (response) => {
  get.mockResolvedValue(response);
  await expect(fetchExhibitLocation(id)).rejects.toMatchObject({ status: 502 });
});

it('rejects an invalid input before the network and keeps the original 404', async () => {
  await expect(fetchExhibitLocation('invalid')).rejects.toMatchObject({ status: 400 });
  expect(get).not.toHaveBeenCalled();
  const missing = new ApiException('Missing', 404);
  get.mockRejectedValue(missing);
  await expect(fetchExhibitLocation(id)).rejects.toBe(missing);
});
