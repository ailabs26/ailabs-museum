import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { NewsletterService } from '../services/newsletter.service';

/** Bản tin trong CMS: người có quyền xuất bản nội dung xem số liệu và gửi bản tin ngay. */
@ApiTags('Admin · Newsletter')
@ApiBearerAuth()
@Controller('newsletter')
export class NewsletterController {
  constructor(private readonly newsletter: NewsletterService) {}

  @Get('stats')
  @Permissions(PERMISSIONS.REVISION_PUBLISH)
  @ApiOperation({ summary: 'Số người đăng ký và số hiện vật chờ vào bản tin' })
  stats() {
    return this.newsletter.stats();
  }

  @Post('digest/send')
  @HttpCode(200)
  @Permissions(PERMISSIONS.REVISION_PUBLISH)
  @ApiOperation({ summary: 'Gửi ngay bản tin hiện vật mới (không chờ lịch 8:00 hằng ngày)' })
  sendDigest() {
    return this.newsletter.sendDigest();
  }
}
