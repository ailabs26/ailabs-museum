import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator';
import { PublicRateBucketOf, PublicRateLimitGuard } from '../../../common/rate-limit/public-rate-limit.guard';
import { NewsletterTokenDto, SubscribeNewsletterDto } from '../dto/newsletter.dto';
import { NewsletterService } from '../services/newsletter.service';

@ApiTags('Public · Newsletter')
@Public()
@UseGuards(PublicRateLimitGuard)
@Controller('public/newsletter')
export class PublicNewsletterController {
  constructor(private readonly newsletter: NewsletterService) {}

  @Post('subscribe')
  @HttpCode(202)
  @PublicRateBucketOf('newsletter')
  @ApiOperation({ summary: 'Đăng ký nhận bản tin hiện vật mới — gửi mail xác nhận (double opt-in)' })
  subscribe(@Body() dto: SubscribeNewsletterDto) {
    return this.newsletter.subscribe(dto);
  }

  @Post('confirm')
  @HttpCode(200)
  @ApiOperation({ summary: 'Xác nhận đăng ký bằng token trong email' })
  confirm(@Body() dto: NewsletterTokenDto) {
    return this.newsletter.confirm(dto.token);
  }

  @Post('unsubscribe')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hủy đăng ký (xóa email) bằng token trong email' })
  unsubscribe(@Body() dto: NewsletterTokenDto) {
    return this.newsletter.unsubscribe(dto.token);
  }
}
