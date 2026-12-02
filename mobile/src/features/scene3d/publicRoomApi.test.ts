import { publicRoomApi } from './publicRoomApi';

describe('publicRoomApi', () => {
  const id = '10000000-0000-4000-8000-000000000001';

  afterEach(() => jest.restoreAllMocks());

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
});
