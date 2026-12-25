import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';

/** Cửa sổ đếm của các giới hạn ghi công khai dùng `ThrottlerGuard` (báo cáo, tim, lượt đọc, bình luận). */
export const PUBLIC_WRITE_TTL_MS = 60_000;

/** Thay câu mặc định `ThrottlerException: Too Many Requests`: web và mobile hiện thẳng câu này cho khách (issue #386). */
export const PUBLIC_WRITE_THROTTLED_MESSAGE = 'Bạn gửi quá nhanh, vui lòng đợi một phút rồi thử lại';

/**
 * Giới hạn mặc định của `ThrottlerGuard` là giới hạn báo cáo vi phạm (`reports.publicRateLimit`, mặc định
 * 5 lượt/phút/IP). Route nào cần ngưỡng khác phải tự đặt `@Throttle`.
 */
export function publicThrottleOptions(config: ConfigService) {
  return {
    throttlers: [{ ttl: PUBLIC_WRITE_TTL_MS, limit: config.getOrThrow<number>('reports.publicRateLimit') }],
    errorMessage: PUBLIC_WRITE_THROTTLED_MESSAGE,
  };
}

/**
 * `ThrottlerModule` là module global: đăng ký lần thứ hai sẽ đè cấu hình của lần đầu (issue #377).
 * Chỉ import một lần, ở `AppModule`.
 */
export const PublicThrottlerModule = ThrottlerModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: publicThrottleOptions,
});
