import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { TARGET_LOCALES, type TargetLocale } from '../constants/locales';
import { TRANSLATION_CATEGORIES, type TranslationCategory } from '../entities/translation.entity';

/** Query danh sách chuỗi dịch, phân trang keyset theo `namespace`. */
export class ListTranslationsQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @ApiPropertyOptional({ description: 'Giá trị `nextCursor` của trang trước' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  cursor?: string;

  @ApiPropertyOptional({ enum: TRANSLATION_CATEGORIES })
  @IsOptional()
  @IsIn(TRANSLATION_CATEGORIES, { message: 'category không hợp lệ' })
  category?: TranslationCategory;

  @ApiPropertyOptional({ description: 'Tìm trong namespace, ngữ cảnh và nội dung nguồn tiếng Việt' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @ApiPropertyOptional({ enum: TARGET_LOCALES, description: 'Chỉ lấy chuỗi chưa có bản dịch (rỗng) cho ngôn ngữ đích này' })
  @IsOptional()
  @IsIn(TARGET_LOCALES, { message: 'missing phải là mã ngôn ngữ đích hợp lệ' })
  missing?: TargetLocale;
}
