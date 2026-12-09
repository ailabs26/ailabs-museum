/**
 * Kết quả phân trang keyset (cursor): không có tổng số/trang, chỉ có cursor để lấy trang kế tiếp.
 * Khác shape `Paginated` nên `ResponseInterceptor` bọc như dữ liệu thường.
 */
export interface CursorPage<T> {
  items: T[];
  /** Cursor mờ (opaque) cho trang sau; `null` khi đã hết dữ liệu. */
  nextCursor: string | null;
}
