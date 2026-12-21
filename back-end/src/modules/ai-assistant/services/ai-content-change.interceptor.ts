import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AiReindexScheduler } from './ai-reindex.scheduler';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Route (sau tiền tố API) làm đổi nội dung trợ lý đọc: hiện vật, phòng (ẩn/xóa phòng gỡ hiện vật),
 * bài viết (tạo/sửa/đăng/gỡ/xóa), duyệt bản sửa đổi, ẩn/hiện hiện vật, bản dịch (tên phòng tiếng Anh).
 * Không gồm bình luận (`post-comments`) hay media.
 */
const CONTENT_ROUTE = /^\/(admin\/(exhibits|rooms)|exhibits\/[^/]+\/(hide|unhide)|posts|revisions\/[^/]+\/publish|translations)(\/|$)/;

/** Đường dẫn có thuộc nhóm làm đổi nội dung trợ lý không (bỏ tiền tố API và query). */
export function isContentChange(method: string, url: string, apiPrefix: string): boolean {
  if (!WRITE_METHODS.has(method.toUpperCase())) return false;
  const path = url.split('?')[0];
  const prefix = `/${apiPrefix.replace(/^\/+|\/+$/g, '')}`;
  if (prefix !== '/' && !path.startsWith(`${prefix}/`)) return false;
  return CONTENT_ROUTE.test(prefix === '/' ? path : path.slice(prefix.length));
}

/**
 * Sau mỗi thao tác ghi thành công vào nội dung, hẹn lập chỉ mục lại (gộp trong 60 giây).
 * Đặt ở module AI để module hiện vật/bài viết không phải biết tới trợ lý.
 */
@Injectable()
export class AiContentChangeInterceptor implements NestInterceptor {
  private readonly apiPrefix: string;

  constructor(
    private readonly scheduler: AiReindexScheduler,
    config: ConfigService,
  ) {
    this.apiPrefix = config.get<string>('app.apiPrefix') ?? 'api';
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<Request>();
    if (!isContentChange(request.method, request.originalUrl ?? request.url, this.apiPrefix)) return next.handle();
    // tap chỉ chạy khi handler thành công; lỗi (400/403/404...) không hẹn lập chỉ mục.
    return next.handle().pipe(tap(() => this.scheduler.schedule()));
  }
}
