import { json, type NextFunction, type Request, type RequestHandler, type Response } from 'express';

/**
 * Parser JSON riêng cho một nhánh đường dẫn (vd giới hạn lớn hơn cho /api/posts), gắn trước `app.listen()`.
 *
 * Phải bọc trong một hàm tên khác: lúc khởi động, Nest chỉ tự gắn parser JSON toàn cục nếu chưa thấy middleware
 * nào tên `jsonParser` (tên hàm của `express.json()`). Gắn thẳng `json()` cho một đường dẫn thì Nest bỏ qua parser
 * toàn cục và mọi API khác (kể cả đăng nhập) nhận body rỗng.
 */
export function scopedJsonParser(options: Parameters<typeof json>[0]): RequestHandler {
  const parse = json(options);
  return function scopedJsonParser(req: Request, res: Response, next: NextFunction) {
    parse(req, res, next);
  };
}
