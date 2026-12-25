import { afterEach, describe, expect, it } from 'vitest';
import { makeRoom, makeSummary, uuid } from '@/hooks/roomFixtures.testHelper';
import type { PublicModel, RoomDetail } from '@/validations/roomSchema';
import { museumService } from './museum.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

const CHECKSUM = 'c'.repeat(64);
const model = (roomSlug: string, exhibitId: string): PublicModel => ({
  id: uuid(900), storageKey: 'models/a.glb', sizeBytes: 8, checksumSha256: CHECKSUM,
  url: `/rooms/${roomSlug}/exhibits/${exhibitId}/model?version=${CHECKSUM}`,
});
const withExhibit = (change: Partial<RoomDetail['exhibits'][number]>) => {
  const room = makeRoom(1, 1);
  return { ...room, exhibits: [{ ...room.exhibits[0], ...change }] };
};
let stub: ReturnType<typeof stubHttp> | undefined;

describe('museumService', () => {
  afterEach(() => stub?.restore());

  it('getRoom mã hóa slug và truyền signal để hủy khi khách đổi phòng', async () => {
    const summary = makeSummary(1, { slug: 'phòng đồng/1' });
    stub = stubHttp(() => ({ body: envelope({ ...makeRoom(1, 0), slug: summary.slug }) }));
    const { signal } = new AbortController();
    await museumService.getRoom(summary, signal);
    expect(stub.seen[0].url).toBe(`/rooms/${encodeURIComponent('phòng đồng/1')}`);
    expect(stub.seen[0].config.signal).toBe(signal);
  });

  it('getRoom nhận hiện vật có model đúng phòng', async () => {
    const id = makeRoom(1, 1).exhibits[0].id;
    stub = stubHttp(() => ({ body: envelope(withExhibit({ model: model('phong-1', id) })) }));
    expect((await museumService.getRoom(makeSummary(1))).exhibits[0].model?.checksumSha256).toBe(CHECKSUM);
  });

  it.each([
    ['hiện vật thuộc phòng khác', withExhibit({ roomId: uuid(2) })],
    ['model trỏ sang phòng khác', withExhibit({ model: model('phong-2', makeRoom(1, 1).exhibits[0].id) })],
    ['ảnh có URL javascript:', withExhibit({ image: { ...makeRoom(1, 1).exhibits[0].image!, url: 'javascript:alert(1)' } })],
    ['tọa độ thiếu một trục', withExhibit({ positionX: 1, positionY: 1 })],
    ['hai hiện vật trùng id', { ...makeRoom(1, 1), exhibits: [...makeRoom(1, 1).exhibits, ...makeRoom(1, 1).exhibits] }],
  ])('getRoom từ chối %s', async (_name, data) => {
    stub = stubHttp(() => ({ body: envelope(data) }));
    await expect(museumService.getRoom(makeSummary(1))).rejects.toMatchObject({ status: 502 });
  });

  it('listRooms từ chối danh sách trùng slug (sẽ mở nhầm phòng)', async () => {
    stub = stubHttp(() => ({ body: envelope([makeSummary(1), makeSummary(2, { slug: 'phong-1' })]) }));
    await expect(museumService.listRooms()).rejects.toMatchObject({ status: 502 });
  });

  it('phòng vừa bị ẩn → giữ mã 404 để trang tải lại danh sách', async () => {
    stub = stubHttp(() => failure(404, 'Không tìm thấy phòng'));
    await expect(museumService.getRoom(makeSummary(1))).rejects.toMatchObject({ status: 404, message: 'Không tìm thấy phòng' });
  });

  it('tìm kiếm thiếu meta phân trang → 502', async () => {
    stub = stubHttp(() => ({ body: envelope([]) }));
    await expect(museumService.searchExhibits('trống', 1)).rejects.toMatchObject({ status: 502 });
  });

  it('tải model: phản hồi không phải nhị phân → 502 dù đủ độ dài', async () => {
    stub = stubHttp(() => ({ body: '12345678' }));
    await expect(museumService.getModelBinary(model('phong-1', uuid(101)), new AbortController().signal, () => undefined))
      .rejects.toMatchObject({ status: 502 });
  });
});
