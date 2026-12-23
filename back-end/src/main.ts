import 'reflect-metadata';
import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { TrustProxy } from './config/app.config';
import { PermissionDeniedFilter } from './modules/audit/filters/permission-denied.filter';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { scopedJsonParser } from './common/middleware/scoped-json-parser.middleware';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { SECURITY_HEADERS } from './common/security/security-headers';
import { MEDIA_DELIVERY_ROUTE } from './modules/media/controllers/media-delivery.controller';
import { OPENAPI_DOCS_PATH, buildOpenApiConfig } from './config/swagger.config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);

  // Sau reverse proxy: lấy IP client thật từ X-Forwarded-For cho rate limit, phiên, audit (TRUST_PROXY).
  app.set('trust proxy', config.getOrThrow<TrustProxy>('app.trustProxy'));

  // Header bảo mật cho mọi response, kể cả lỗi và Swagger; đăng ký trước mọi route.
  app.use(helmet(SECURITY_HEADERS));

  // Mọi API dưới /api (xem 06-api-contract.md). Riêng file media giữ URL /media/... (ngoài
  // prefix) — được phân phối có kiểm soát bởi MediaDeliveryController.
  app.setGlobalPrefix(config.getOrThrow<string>('app.apiPrefix'), {
    exclude: [{ path: MEDIA_DELIVERY_ROUTE, method: RequestMethod.GET }],
  });

  // Nội dung bài viết (JSON của trình soạn thảo) có thể vượt 100KB mặc định của Express. Chỉ nâng giới hạn cho
  // đường dẫn lưu bài; parser này chạy trước parser mặc định của Nest nên các API khác giữ nguyên 100KB.
  // Không gắn thẳng express.json() ở đây: Nest sẽ tưởng đã có parser toàn cục và các API khác nhận body rỗng.
  app.use(`/${config.getOrThrow<string>('app.apiPrefix').replace(/^\/+|\/+$/g, '')}/posts`, scopedJsonParser({ limit: '1mb' }));

  // Đọc refresh token từ httpOnly cookie (AuthController).
  app.use(cookieParser());

  const frontendOrigin = config.getOrThrow<string>('app.frontendOrigin');
  const mobileWebOrigin = config.get<string>('MOBILE_WEB_ORIGIN')?.trim();
  app.enableCors({
    origin: mobileWebOrigin ? [frontendOrigin, mobileWebOrigin] : frontendOrigin,
    credentials: true,
    // Không thuộc header CORS mặc định nên phải mở: Retry-After để FE báo đúng số giây chờ khi bị 429,
    // Content-Disposition để FE lấy tên file khi tải xuống (xuất CSV nhật ký).
    exposedHeaders: ['Retry-After', 'Content-Disposition'],
  });

  // Validation + chuẩn hóa response + chuẩn hóa lỗi (global)
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalInterceptors(new ResponseInterceptor());
  // Nest xét filter từ cuối: lỗi RBAC phải được audit trước filter lỗi tổng quát.
  app.useGlobalFilters(new AllExceptionsFilter(), app.get(PermissionDeniedFilter));

  // Swagger tại /api/docs, có ô nhập Bearer token. Cấu hình dùng chung với
  // script xuất spec tĩnh (xem src/config/swagger.config.ts).
  if (process.env.NODE_ENV !== 'production') {
    SwaggerModule.setup(OPENAPI_DOCS_PATH, app, SwaggerModule.createDocument(app, buildOpenApiConfig()));
  }

  // Nhận SIGTERM/SIGINT khi deploy hoặc restart: dừng cron, đóng kết nối DB rồi mới thoát.
  app.enableShutdownHooks();

  await app.listen(config.getOrThrow<number>('app.port'));
}

void bootstrap();
