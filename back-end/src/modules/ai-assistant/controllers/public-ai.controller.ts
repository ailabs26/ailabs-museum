import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator';
import { PublicRateBucketOf, PublicRateLimitGuard } from '../../../common/rate-limit/public-rate-limit.guard';
import { AskAiDto } from '../dto/ai.dto';
import { AiAssistantService } from '../services/ai-assistant.service';

@ApiTags('Public · AI Assistant')
@Public()
@UseGuards(PublicRateLimitGuard)
@Controller('public/ai')
export class PublicAiController {
  constructor(private readonly assistant: AiAssistantService) {}

  @Get('status')
  @ApiOperation({ summary: 'Trợ lý AI có đang mở cho khách không' })
  status() {
    return this.assistant.publicStatus();
  }

  @Post('ask')
  @HttpCode(200)
  @PublicRateBucketOf('ai')
  @ApiOperation({ summary: 'Hỏi trợ lý AI về hiện vật/bài viết — trả lời dựa trên nội dung công khai, kèm nguồn' })
  ask(@Body() dto: AskAiDto) {
    return this.assistant.ask(dto);
  }
}
