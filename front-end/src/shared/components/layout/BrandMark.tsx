/**
 * Biểu tượng Aura Museum: cổng vòm bảo tàng (cũng là chữ "A") dưới một vầng hào quang, viên ngọc ở đỉnh vòm là
 * hiện vật đang được chiếu sáng. Bản không nền, tô theo `currentColor` để đặt cạnh chữ ở đầu trang.
 */
export function BrandMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="8 6 48 50" fill="none" aria-hidden="true" focusable="false">
      <path d="M11.5 23a22.5 22.5 0 0 1 41 0" stroke="currentColor" strokeOpacity=".55" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M19.5 52V31.5a12.5 12.5 0 0 1 25 0V52" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M20 40.5h24" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="32" cy="29.5" r="3" fill="currentColor" />
    </svg>
  );
}
