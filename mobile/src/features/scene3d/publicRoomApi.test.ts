import { ApiException } from '@/core/api/api-error';
import { publicRoomApi } from './publicRoomApi';

describe('publicRoomApi', () => {
  const id = '10000000-0000-4000-8000-000000000001';

  afterEach(() => jest.restoreAllMocks());

  const summary = { id, slug: 'phong-chon', name: 'Phòng chọn', description: null };
  const exhibit = {
    id: '20000000-0000-4000-8000-000000000002', roomId: id,
    displayOrder: 0, name: 'Trống đồng', description: 'Mô tả',
    placeholderShape: 'box', placeholderColor: '#ffffff',
  };

  function serve(data: unknown) {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data }),
    } as Response);
  }

  it('preserves HTTP status and retry-after without changing the abort signal', async () => {
    const controller = new AbortController();
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false, status: 404, headers: { get: () => null },
    } as unknown as Response).mockResolvedValueOnce({
      ok: false, status: 429, headers: { get: () => '5' },
    } as unknown as Response);

    await expect(publicRoomApi.detail(summary.slug, controller.signal)).rejects.toBeInstanceOf(ApiException);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1, expect.stringContaining('/rooms/phong-chon'), expect.objectContaining({ signal: controller.signal }),
    );
    await expect(publicRoomApi.detail(summary.slug)).rejects.toMatchObject({ status: 429, retryAfterMs: 5000 });
  });

  it('preserves published room and exhibit copy in both public responses', async () => {
    const room = { ...summary, i18n: { fr: { name: 'Salle', description: null } } };
    serve([room, { ...summary, id: exhibit.id, slug: 'legacy' }]);
    await expect(publicRoomApi.list()).resolves.toEqual([room, { ...summary, id: exhibit.id, slug: 'legacy' }]);

    const localized = {
      ...exhibit,
      i18n: {
        en: { name: 'Drum', description: '', transcript: 'English transcript' },
        fr: { name: null, description: 'Description', transcript: null },
        vi: { name: 'Trống đồng', description: 'Mô tả' },
      },
    };
    const detail = { ...room, exhibits: [localized] };
    serve(detail);
    await expect(publicRoomApi.detail(summary.slug)).resolves.toEqual(detail);
  });

  it('reads the additive room card fields and ignores broken values without failing the list', async () => {
    const card = { ...summary, exhibitCount: 12, coverImageUrl: 'https://cdn.test/cover.webp' };
    const legacy = { ...summary, id: exhibit.id, slug: 'legacy' };
    const broken = { ...summary, id: '30000000-0000-4000-8000-000000000003', slug: 'broken', exhibitCount: -1, coverImageUrl: 7 };
    serve([card, legacy, broken]);
    const rooms = await publicRoomApi.list();
    expect(rooms[0]).toMatchObject({ exhibitCount: 12, coverImageUrl: 'https://cdn.test/cover.webp' });
    expect(rooms[1]?.exhibitCount).toBeUndefined();
    expect(rooms[1]?.coverImageUrl).toBeUndefined();
    expect(rooms[2]).toMatchObject({ slug: 'broken', exhibitCount: undefined, coverImageUrl: undefined });

    serve([{ ...summary, coverImageUrl: null, exhibitCount: 0 }]);
    await expect(publicRoomApi.list()).resolves.toEqual([{ ...summary, coverImageUrl: null, exhibitCount: 0 }]);
  });

  it('rejects invalid room copy and exhibit transcript types', async () => {
    serve([{ ...summary, i18n: { fr: { name: 42, description: null } } }]);
    await expect(publicRoomApi.list()).rejects.toThrow('không hợp lệ');

    serve({ ...summary, exhibits: [{ ...exhibit, i18n: {
      en: { name: null, description: null, transcript: 42 },
    } }] });
    await expect(publicRoomApi.detail(summary.slug)).rejects.toThrow('không hợp lệ');
  });

  it('preserves models bound to the published room and rejects a different room URL', async () => {
    const checksumSha256 = 'a'.repeat(64);
    const model = {
      id: '30000000-0000-4000-8000-000000000003',
      storageKey: 'models/drum.glb',
      sizeBytes: 100,
      checksumSha256,
      url: `/rooms/${summary.slug}/exhibits/${exhibit.id}/model?version=${checksumSha256}`,
    };
    const detail = { ...summary, exhibits: [{ ...exhibit, model }] };
    serve(detail);
    await expect(publicRoomApi.detail(summary.slug)).resolves.toEqual(detail);

    serve({ ...detail, exhibits: [{ ...exhibit, model: {
      ...model, url: model.url.replace(summary.slug, 'phong-khac'),
    } }] });
    await expect(publicRoomApi.detail(summary.slug)).rejects.toThrow('không hợp lệ');
  });

  it('đọc đúng phòng theo slug và từ chối phản hồi phòng khác', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => ({
      ok: true,
      json: async () => ({ success: true, data: {
        id, slug: 'phong-khac', name: 'Phòng khác', description: null, exhibits: [],
      } }),
    }) as Response);

    await expect(publicRoomApi.detail('phong-chon')).rejects.toThrow('sai phòng');
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/rooms/phong-chon'), expect.any(Object));
  });

  it('chặn hiện vật có roomId khác phòng đang mở', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => ({
      ok: true,
      json: async () => ({ success: true, data: {
        id, slug: 'phong-chon', name: 'Phòng chọn', description: null,
        exhibits: [{
          id: '20000000-0000-4000-8000-000000000002',
          roomId: '30000000-0000-4000-8000-000000000003',
          displayOrder: 0, name: 'Sai phòng', description: '',
          placeholderShape: 'box', placeholderColor: '#ffffff', model: null,
        }],
      } }),
    }) as Response);

    await expect(publicRoomApi.detail('phong-chon')).rejects.toThrow('không hợp lệ');
  });

  it('parse được ảnh, audio và transcript của hiện vật (MOB-E5-01/E5-02)', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => ({
      ok: true,
      json: async () => ({ success: true, data: {
        id, slug: 'phong-chon', name: 'Phòng chọn', description: null,
        exhibits: [{
          id: '20000000-0000-4000-8000-000000000002', roomId: id,
          displayOrder: 0, name: 'Trống đồng', description: 'Mô tả', model: null,
          placeholderShape: 'box', placeholderColor: '#ffffff',
          transcript: 'Thuyết minh',
          image: { id: 'img', url: 'https://cdn/x.jpg', mimeType: 'image/jpeg', altText: { vi: 'Alt', en: null } },
          audio: {
            vi: { audio: { url: 'https://cdn/a.mp3', mimeType: 'audio/mpeg' }, subtitle: null, transcript: 'T' },
            en: null,
          },
        }],
      } }),
    }) as Response);

    const room = await publicRoomApi.detail('phong-chon');
    const exhibit = room.exhibits[0]!;
    expect(exhibit.image?.url).toBe('https://cdn/x.jpg');
    expect(exhibit.image?.altText?.vi).toBe('Alt');
    expect(exhibit.audio?.vi?.audio.url).toBe('https://cdn/a.mp3');
    expect(exhibit.transcript).toBe('Thuyết minh');
  });

  it('bảo toàn nguyên vẹn displayOrder không tuần tự từ CMS trên payload phòng công khai (MOB-E8-02)', async () => {
    const secondExhibit = {
      ...exhibit,
      id: '20000000-0000-4000-8000-000000000099',
      displayOrder: 25,
      name: 'Bình gốm',
    };
    const firstExhibit = {
      ...exhibit,
      id: '20000000-0000-4000-8000-000000000010',
      displayOrder: 7,
      name: 'Trống đồng',
    };
    serve({ ...summary, exhibits: [secondExhibit, firstExhibit] });

    const room = await publicRoomApi.detail(summary.slug);
    expect(room.exhibits.map((item) => ({ id: item.id, displayOrder: item.displayOrder }))).toEqual([
      { id: secondExhibit.id, displayOrder: 25 },
      { id: firstExhibit.id, displayOrder: 7 },
    ]);
  });
});
