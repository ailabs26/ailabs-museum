import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { SUPPORTED_LOCALES } from '../../translations/constants/locales';
import { AI_PROVIDER_KINDS, AiProviderKind } from '../entities/ai-provider.entity';
import { AI_QUESTION_STATUSES, AiQuestionStatus } from '../entities/ai-question.entity';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Gộp khoảng trắng để câu hỏi lặp chỉ khác dấu cách vẫn giống nhau trong thống kê. */
const squash = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value);
const HTTP_URL = /^https?:\/\/[^\s/$.?#][^\s]*$/i;

export class AskScopeDto {
  @ApiProperty({ enum: ['exhibit', 'post'] })
  @IsIn(['exhibit', 'post'])
  type!: 'exhibit' | 'post';

  @ApiProperty({ description: 'Id hiện vật (uuid) hoặc slug bài viết' })
  @IsString()
  @Length(1, 140)
  id!: string;
}

/** Câu hỏi của khách (public, rate-limit bucket `ai`). */
export class AskAiDto {
  @ApiProperty({ example: 'Trống đồng Ngọc Lũ có gì đặc biệt?', maxLength: 500 })
  @Transform(squash)
  @IsString()
  @Length(2, 500, { message: 'Câu hỏi dài từ 2 đến 500 ký tự' })
  question!: string;

  @ApiPropertyOptional({ enum: SUPPORTED_LOCALES, description: 'Ngôn ngữ trả lời; mặc định vi' })
  @IsOptional()
  @IsIn(SUPPORTED_LOCALES)
  locale?: (typeof SUPPORTED_LOCALES)[number];

  @ApiPropertyOptional({ type: AskScopeDto, description: 'Trang khách đang xem — ưu tiên nội dung của trang đó' })
  @IsOptional()
  @ValidateNested()
  @Type(() => AskScopeDto)
  scope?: AskScopeDto;
}

export class CreateAiProviderDto {
  @ApiProperty({ example: 'Google AI Studio' })
  @Transform(trim)
  @IsString()
  @Length(1, 80)
  name!: string;

  @ApiProperty({ enum: AI_PROVIDER_KINDS })
  @IsIn(AI_PROVIDER_KINDS)
  kind!: AiProviderKind;

  @ApiProperty({ example: 'https://generativelanguage.googleapis.com/v1beta/openai' })
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  @Matches(HTTP_URL, { message: 'Base URL phải bắt đầu bằng http:// hoặc https://' })
  baseUrl!: string;

  @ApiProperty({ example: 'gemini-flash-latest' })
  @Transform(trim)
  @IsString()
  @Length(1, 120)
  model!: string;

  @ApiPropertyOptional({ description: 'API key; bỏ trống với nhà cung cấp không cần khóa (Ollama)' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  apiKey?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 2, default: 0.3 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(2)
  temperature?: number;

  @ApiPropertyOptional({ minimum: 64, maximum: 8192, default: 800 })
  @IsOptional()
  @IsInt()
  @Min(64)
  @Max(8192)
  maxTokens?: number;
}

/** Sửa nhà cung cấp; `apiKey` vắng → giữ khóa cũ, chuỗi rỗng → xóa khóa. */
export class UpdateAiProviderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 80)
  name?: string;

  @ApiPropertyOptional({ enum: AI_PROVIDER_KINDS })
  @IsOptional()
  @IsIn(AI_PROVIDER_KINDS)
  kind?: AiProviderKind;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  @Matches(HTTP_URL, { message: 'Base URL phải bắt đầu bằng http:// hoặc https://' })
  baseUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 120)
  model?: string;

  @ApiPropertyOptional({ description: 'Khóa mới; chuỗi rỗng = xóa khóa' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  apiKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(2)
  temperature?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(64)
  @Max(8192)
  maxTokens?: number;
}

export class UpdateAiSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000, description: '0 = không giới hạn' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  dailyLimit?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 12 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  topK?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  minScore?: number;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(2000)
  extraInstructions?: string | null;
}

export class AiStatsQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 365, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;
}

export class AiQuestionsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;

  @ApiPropertyOptional({ enum: AI_QUESTION_STATUSES })
  @IsOptional()
  @IsIn(AI_QUESTION_STATUSES)
  status?: AiQuestionStatus;

  @ApiPropertyOptional({ description: 'Tìm trong nội dung câu hỏi' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @ApiPropertyOptional({ description: 'Từ ngày (YYYY-MM-DD, giờ Việt Nam)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ description: 'Đến hết ngày (YYYY-MM-DD, giờ Việt Nam)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;
}
