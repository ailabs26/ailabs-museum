import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateIf } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Tạo bài viết (luôn bắt đầu ở bản nháp). Nội dung là JSON của trình soạn thảo, được làm sạch ở service. */
export class CreatePostDto {
  @ApiProperty({ example: 'Trống đồng Đông Sơn qua lăng kính số' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề không được để trống' })
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ description: 'Đường dẫn; bỏ trống = tạo từ tiêu đề', example: 'trong-dong-dong-son' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'Đường dẫn chỉ gồm chữ thường không dấu, số và dấu gạch nối' })
  slug?: string;

  @ApiPropertyOptional({ nullable: true, description: 'Đoạn trích; null = tự sinh từ nội dung' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Transform(trim)
  @IsString()
  @MaxLength(400)
  excerpt?: string | null;

  @ApiPropertyOptional({ description: 'Tài liệu JSON của trình soạn thảo ({ type: "doc", content: [...] })' })
  @IsOptional()
  @IsObject()
  content?: Record<string, unknown>;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  coverMediaId?: string | null;
}

export class UpdatePostDto extends PartialType(CreatePostDto) {}

export class RejectPostDto {
  @ApiProperty({ example: 'Cần bổ sung nguồn cho số liệu niên đại.' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Cần ghi lý do từ chối' })
  @MaxLength(1000)
  note!: string;
}
