import { afterEach, describe, expect, it } from 'vitest';
import { PUBLIC_REPORT_CATEGORIES, reportCategoryLabel, reportsService } from './reports.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

let stub: ReturnType<typeof stubHttp> | undefined;

describe('reportsService', () => {
  afterEach(() => stub?.restore());

  it('khách gửi báo cáo kèm đúng revision đang xem; hiện vật đã đổi thì báo lỗi', async () => {
    const input = { exhibitId: 'e1', reportedRevisionId: 'r1', category: 'typo' as const, message: 'Sai chính tả' };
    stub = stubHttp(() => failure(404, 'Hiện vật không còn công khai'));
    await expect(reportsService.createPublic(input)).rejects.toMatchObject({ status: 404, message: 'Hiện vật không còn công khai' });
    expect(stub.seen[0]).toMatchObject({ method: 'POST', url: '/public/reports', body: input });
  });

  it('chọn người xử lý trống ("") là tự tiếp nhận, không gửi assigneeId rỗng', async () => {
    stub = stubHttp(() => ({ body: envelope({}) }));
    await reportsService.assign('r1', '');
    expect(stub.seen[0].body).toEqual({});
  });

  it('mọi loại báo cáo có nhãn và khóa dịch riêng', () => {
    expect(new Set(PUBLIC_REPORT_CATEGORIES.map((item) => item.key)).size).toBe(PUBLIC_REPORT_CATEGORIES.length);
    for (const { value } of PUBLIC_REPORT_CATEGORIES) expect(reportCategoryLabel(value)).not.toBe(value);
  });
});
