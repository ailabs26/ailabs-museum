import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiError, ApiResponse } from '../dto/api-response';

/** Thông báo cho lỗi 4xx do Express/body-parser ném ra (không phải HttpException); không lộ câu tiếng Anh của thư viện. */
const CLIENT_ERROR_MESSAGES: Record<number, string> = {
  413: 'Nội dung gửi lên quá lớn',
  415: 'Kiểu nội dung không được hỗ trợ',
};

/**
 * Lỗi theo chuẩn http-errors (body-parser dùng): có `status` 4xx và `expose === true`, vd body vượt giới hạn → 413.
 * Chỉ tin lỗi tự đánh dấu `expose` để một Error bất kỳ có thuộc tính `status` không đổi được mã trả về.
 */
function clientErrorStatus(exception: unknown): number | null {
  if (!exception || typeof exception !== 'object') return null;
  const { status, expose } = exception as { status?: unknown; expose?: unknown };
  return expose === true && typeof status === 'number' && status >= 400 && status < 500 ? status : null;
}

/**
 * Bắt MỌI exception -> chuẩn hóa thành ApiResponse lỗi với HTTP status đúng.
 * (Tương ứng ExceptionHandlingMiddleware bên .NET tham khảo.)
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Lỗi hệ thống không mong muốn';
    let errors: ApiError[] | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (res && typeof res === 'object') {
        const body = res as Record<string, unknown>;
        message = this.pickMessage(body) ?? exception.message;
        errors = this.toErrors(body);
      }
    } else {
      const clientStatus = clientErrorStatus(exception);
      if (clientStatus) {
        status = clientStatus;
        message = CLIENT_ERROR_MESSAGES[clientStatus] ?? 'Yêu cầu không hợp lệ';
      }
    }

    if (status >= 500) {
      this.logger.error(JSON.stringify({ event: 'http_error', method: request.method, status }));
      if (status === 500 || process.env.NODE_ENV === 'production') {
        message = 'Lỗi hệ thống không mong muốn';
        errors = undefined;
      }
    }

    const payload: ApiResponse<null> = {
      success: false,
      data: null,
      message,
      ...(errors && errors.length ? { errors } : {}),
    };
    response.status(status).json(payload);
  }

  private pickMessage(body: Record<string, unknown>): string | null {
    const raw = body.message;
    if (typeof raw === 'string') return raw;
    if (Array.isArray(raw) && raw.length) return 'Dữ liệu không hợp lệ';
    return (body.error as string) ?? null;
  }

  /** Chuyển message[] của ValidationPipe thành danh sách ApiError. */
  private toErrors(body: Record<string, unknown>): ApiError[] | undefined {
    const raw = body.message;
    if (Array.isArray(raw)) {
      return raw.map((item) => ({ code: 'validation', message: String(item) }));
    }
    if (Array.isArray(body.errors)) {
      return body.errors as ApiError[];
    }
    return undefined;
  }
}
