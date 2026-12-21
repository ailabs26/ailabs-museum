import { Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Audit } from '../../audit/decorators/audit.decorator';
import { AiQuestionsQueryDto, AiStatsQueryDto, CreateAiProviderDto, UpdateAiProviderDto, UpdateAiSettingsDto } from '../dto/ai.dto';
import { AiAdminService } from '../services/ai-admin.service';

function stamp(): string {
  return new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
}

function csvFile(csv: string, name: string): StreamableFile {
  return new StreamableFile(Buffer.from(csv, 'utf8'), {
    type: 'text/csv; charset=utf-8',
    disposition: `attachment; filename="${name}-${stamp()}.csv"`,
  });
}

/**
 * Quản trị trợ lý AI. Dùng lại quyền tích hợp/khóa API (`apikey:read` xem, `apikey:manage` sửa):
 * nhà cung cấp LLM cũng là một tích hợp có khóa bí mật, và không cần chạy lại seed RBAC.
 */
@ApiTags('Admin · AI Assistant')
@ApiBearerAuth()
@Controller('ai')
export class AiAdminController {
  constructor(private readonly admin: AiAdminService) {}

  @Get('providers')
  @Permissions(PERMISSIONS.APIKEY_READ)
  @ApiOperation({ summary: 'Danh sách nhà cung cấp LLM (không kèm khóa)' })
  listProviders() {
    return this.admin.listProviders();
  }

  @Post('providers')
  @Permissions(PERMISSIONS.APIKEY_MANAGE)
  @Audit('ai_provider.create', 'ai_provider')
  @ApiOperation({ summary: 'Thêm nhà cung cấp LLM (khóa được mã hóa khi lưu)' })
  createProvider(@Body() dto: CreateAiProviderDto) {
    return this.admin.createProvider(dto);
  }

  @Patch('providers/:id')
  @Permissions(PERMISSIONS.APIKEY_MANAGE)
  @Audit('ai_provider.update', 'ai_provider')
  @ApiOperation({ summary: 'Sửa nhà cung cấp; bỏ trống apiKey để giữ khóa cũ' })
  updateProvider(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAiProviderDto) {
    return this.admin.updateProvider(id, dto);
  }

  @Delete('providers/:id')
  @Permissions(PERMISSIONS.APIKEY_MANAGE)
  @Audit('ai_provider.delete', 'ai_provider')
  @ApiOperation({ summary: 'Xóa nhà cung cấp' })
  deleteProvider(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.deleteProvider(id);
  }

  @Post('providers/:id/activate')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.APIKEY_MANAGE)
  @Audit('ai_provider.activate', 'ai_provider')
  @ApiOperation({ summary: 'Dùng nhà cung cấp này để trả lời (tắt nhà cung cấp khác)' })
  activateProvider(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.activateProvider(id);
  }

  @Post('providers/:id/test')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.APIKEY_MANAGE)
  @ApiOperation({ summary: 'Gửi câu hỏi thử để kiểm tra base URL, khóa và model' })
  testProvider(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.testProvider(id);
  }

  @Get('settings')
  @Permissions(PERMISSIONS.APIKEY_READ)
  @ApiOperation({ summary: 'Cài đặt trợ lý AI' })
  getSettings() {
    return this.admin.getSettings();
  }

  @Patch('settings')
  @Permissions(PERMISSIONS.APIKEY_MANAGE)
  @Audit('ai_settings.update', 'ai_settings')
  @ApiOperation({ summary: 'Bật/tắt trợ lý, trần câu hỏi/ngày, số đoạn ngữ cảnh, ngưỡng liên quan, lời dặn thêm' })
  updateSettings(@Body() dto: UpdateAiSettingsDto) {
    return this.admin.updateSettings(dto);
  }

  @Get('index')
  @Permissions(PERMISSIONS.APIKEY_READ)
  @ApiOperation({ summary: 'Tình trạng chỉ mục nội dung (số nguồn, số đoạn, lần lập gần nhất)' })
  indexStatus() {
    return this.admin.indexStatus();
  }

  @Post('index/rebuild')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.APIKEY_MANAGE)
  @ApiOperation({ summary: 'Lập lại chỉ mục ngay (chỉ embed đoạn thay đổi)' })
  rebuildIndex() {
    return this.admin.rebuildIndex();
  }

  @Get('stats')
  @Permissions(PERMISSIONS.APIKEY_READ)
  @ApiOperation({ summary: 'Thống kê lưu lượng: tổng, theo ngày, theo model, theo ngôn ngữ, nguồn được hỏi nhiều' })
  stats(@Query() query: AiStatsQueryDto) {
    return this.admin.stats(query.days ?? 30);
  }

  @Get('stats/export')
  @Permissions(PERMISSIONS.APIKEY_READ)
  @Header('Cache-Control', 'no-store')
  @ApiProduces('text/csv')
  @ApiOperation({ summary: 'Xuất thống kê theo ngày ra CSV' })
  async exportStats(@Query() query: AiStatsQueryDto): Promise<StreamableFile> {
    return csvFile(await this.admin.exportStatsCsv(query.days ?? 30), 'ai-stats');
  }

  @Get('report')
  @Permissions(PERMISSIONS.APIKEY_READ)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Báo cáo đầy đủ (JSON): cài đặt, nhà cung cấp, chỉ mục, thống kê — không kèm khóa' })
  report(@Query() query: AiStatsQueryDto) {
    return this.admin.exportReport(query.days ?? 30);
  }

  @Get('questions')
  @Permissions(PERMISSIONS.APIKEY_READ)
  @ApiOperation({ summary: 'Lịch sử câu hỏi (mới nhất trước), lọc theo trạng thái/ngày/từ khóa' })
  listQuestions(@Query() query: AiQuestionsQueryDto) {
    return this.admin.listQuestions(query);
  }

  @Get('questions/export')
  @Permissions(PERMISSIONS.APIKEY_READ)
  @Header('Cache-Control', 'no-store')
  @ApiProduces('text/csv')
  @ApiOperation({ summary: 'Xuất lịch sử câu hỏi ra CSV (cùng bộ lọc), tối đa 50.000 dòng' })
  async exportQuestions(@Query() query: AiQuestionsQueryDto): Promise<StreamableFile> {
    return csvFile(await this.admin.exportQuestionsCsv(query), 'ai-questions');
  }
}
