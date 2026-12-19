/**
 * Hàm thuần về ảnh thu nhỏ, không phụ thuộc `sharp` — dùng được ở mapper/DTO/phân phối mà không nạp thư viện xử lý ảnh.
 */

/**
 * Độ rộng ảnh thu nhỏ (px): thẻ nhỏ (320), lưới desktop (640), ảnh rộng cả màn điện thoại DPR 2–2.6 (~780–1000 px
 * thiết bị → 960) và khung chi tiết / DPR 3 (1280); lớn hơn thì dùng ảnh gốc.
 */
export const IMAGE_VARIANT_WIDTHS = [320, 640, 960, 1280] as const;

/**
 * Chọn ảnh thu nhỏ nhỏ nhất có độ rộng ≥ `requested`; `null` khi không có bản nào đủ lớn (dùng ảnh gốc).
 * `requested` không hợp lệ (không phải số nguyên dương ≤ 4 chữ số) → `null`.
 */
export function pickImageVariant(variants: Record<string, number> | null | undefined, requested: unknown): number | null {
  if (typeof requested !== 'string' || !/^[1-9][0-9]{0,3}$/.test(requested)) return null;
  const wanted = Number(requested);
  const widths = Object.keys(variants ?? {}).map(Number).filter((width) => width >= wanted).sort((a, b) => a - b);
  return widths[0] ?? null;
}

/** Độ rộng các ảnh thu nhỏ đã có, tăng dần — để client dựng `srcset` (`<url>?w=<độ rộng>`). */
export function variantWidths(variants: Record<string, number> | null | undefined): number[] {
  return Object.keys(variants ?? {}).map(Number).filter(Number.isInteger).sort((a, b) => a - b);
}
