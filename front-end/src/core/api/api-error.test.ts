import { describe, expect, it } from 'vitest';
import { ApiException } from './api-error';

describe('ApiException.detailMessage (issue #385)', () => {
  it('lỗi ValidationPipe: lấy câu cụ thể trong errors[] thay cho câu chung', () => {
    const error = new ApiException('Dữ liệu không hợp lệ', 400, [{ code: 'validation', message: 'Mật khẩu quá phổ biến, dễ bị đoán' }]);
    expect(error.detailMessage).toBe('Mật khẩu quá phổ biến, dễ bị đoán');
  });

  it('lỗi đã gắn với ô (field) hiện ở ô đó, nên giữ message chung', () => {
    const error = new ApiException('Email đã được sử dụng', 409, [{ code: 'conflict', field: 'email', message: 'Email đã được sử dụng' }]);
    expect(error.detailMessage).toBe('Email đã được sử dụng');
    expect(new ApiException('Không lưu được', 500).detailMessage).toBe('Không lưu được');
  });
});
