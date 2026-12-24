import { Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { auditClientInfo } from '../../audit/audit-request.util';
import { AuditService } from '../../audit/services/audit.service';
import type { DigestResult } from '../dto/newsletter.dto';
import { NewsletterService } from '../services/newsletter.service';

/** Bản tin trong CMS: người có quyền xuất bản nội dung xem số liệu và gửi bản tin ngay. */
@ApiTags('Admin · Newsletter')
@ApiBearerAuth()
@Controller('newsletter')
export class NewsletterController {
  constructor(
    private readonly newsletter: NewsletterService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions(PERMISSIONS.REVISION_PUBLISH)
  @ApiOperation({ summary: 'Số người đăng ký và số hiện vật chờ vào bản tin' })
  stats() {
    return this.newsletter.stats();
  }

  /**
   * Ghi vết trực tiếp thay vì `@Audit`: bản tin không gắn một bản ghi nào nên interceptor (cần id) sẽ bỏ qua,
   * và nhật ký cần cả số hiện vật / người nhận.
   */
  @Post('digest/send')
  @HttpCode(200)
  @Permissions(PERMISSIONS.REVISION_PUBLISH)
  @ApiOperation({ summary: 'Gửi ngay bản tin hiện vật mới (không chờ lịch 8:00 hằng ngày)' })
  async sendDigest(@CurrentUser() user: AuthUser, @Req() req: Request): Promise<DigestResult> {
    const result = await this.newsletter.sendDigest();
    await this.audit.recordSafely({
      actorId: user.id,
      action: 'newsletter.digest_send',
      resourceType: 'newsletter',
      resourceId: null,
      reason: JSON.stringify(result),
      ...auditClientInfo(req),
    });
    return result;
  }
}
