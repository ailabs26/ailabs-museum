import { afterEach, describe, expect, it } from 'vitest';
import { mediaService } from './media.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

let stub: ReturnType<typeof stubHttp> | undefined;

describe('mediaService', () => {
  afterEach(() => stub?.restore());

  it('content tải dạng blob và truyền signal để hủy được khi đóng khung xem', async () => {
    const blob = new Blob(['glb']);
    stub = stubHttp(() => ({ body: blob }));
    const { signal } = new AbortController();
    expect(await mediaService.content('m1', signal)).toBe(blob);
    expect(stub.seen[0]).toMatchObject({ url: '/admin/media/m1/content', config: { responseType: 'blob' } });
    expect(stub.seen[0].config.signal).toBe(signal);
  });

  it('content lỗi: thông điệp JSON nằm trong Blob được đọc lại', async () => {
    const body = new Blob([JSON.stringify({ success: false, data: null, message: 'Media đang bị cách ly' })], { type: 'application/json' });
    stub = stubHttp(() => ({ status: 403, body }));
    await expect(mediaService.content('m1')).rejects.toMatchObject({ status: 403, message: 'Media đang bị cách ly' });
  });

  it('upload không chọn loại → không gửi trường kind để back-end tự nhận dạng', async () => {
    stub = stubHttp(() => ({ body: envelope({ id: 'm1' }) }));
    await mediaService.upload(new File(['x'], 'a.glb'));
    expect([...(stub.seen[0].body as FormData).keys()]).toEqual(['file']);
  });

  it('upload quá dung lượng → giữ mã 413 và thông điệp của back-end', async () => {
    stub = stubHttp(() => failure(413, 'Tệp vượt quá 10 MB'));
    await expect(mediaService.upload(new File(['x'], 'a.glb'), { kind: 'model' })).rejects.toMatchObject({ status: 413, message: 'Tệp vượt quá 10 MB' });
  });
});
