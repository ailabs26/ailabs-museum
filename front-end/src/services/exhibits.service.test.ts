import { afterEach, describe, expect, it } from 'vitest';
import { exhibitsService } from './exhibits.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

let stub: ReturnType<typeof stubHttp> | undefined;

describe('exhibitsService', () => {
  afterEach(() => stub?.restore());

  it('nhập thật gửi dryRun=false kèm đúng nội dung file và nới timeout', async () => {
    stub = stubHttp(() => ({ body: envelope({ dryRun: false, created: 1 }) }));
    await exhibitsService.importFile(new File(['ten\nTrống'], 'hien-vat.csv'), false);
    const [request] = stub.seen;
    const file = (request.body as FormData).get('file') as File;
    expect(request.params).toEqual({ dryRun: false });
    expect([file.name, await file.text()]).toEqual(['hien-vat.csv', 'ten\nTrống']);
    expect(request.config.timeout).toBe(120_000);
  });

  it('xuất file gửi bộ lọc đang xem dạng blob; lỗi trong Blob vẫn ra thông điệp tiếng Việt', async () => {
    const body = new Blob([JSON.stringify({ success: false, data: null, message: 'Có quá nhiều hiện vật' })], { type: 'application/json' });
    stub = stubHttp(() => ({ status: 400, body }));
    await expect(exhibitsService.exportFile({ format: 'csv', roomId: 'r1', status: 'draft' }))
      .rejects.toMatchObject({ status: 400, message: 'Có quá nhiều hiện vật' });
    expect(stub.seen[0]).toMatchObject({ params: { format: 'csv', roomId: 'r1', status: 'draft' }, config: { responseType: 'blob' } });
  });

  it('lưu đè bản mới hơn → 409 tới được giao diện, version client gửi kèm', async () => {
    stub = stubHttp(() => failure(409, 'Hiện vật đã được người khác cập nhật'));
    await expect(exhibitsService.update('e1', { expectedVersion: 3, imageId: null })).rejects.toMatchObject({ status: 409 });
    expect(stub.seen[0].body).toEqual({ expectedVersion: 3, imageId: null });
  });

  it('xóa nhiều bị chặn → lỗi không bị nuốt, giữ lý do từng ID', async () => {
    const reason = { code: 'published', message: 'Hiện vật đã xuất bản' };
    stub = stubHttp(() => failure(409, 'Không xóa được', [reason]));
    await expect(exhibitsService.removeMany(['e1', 'e2'])).rejects.toMatchObject({ status: 409, errors: [reason], detailMessage: 'Hiện vật đã xuất bản' });
  });
});
