import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Mã thiết bị ngẫu nhiên do trình duyệt tự sinh (localStorage); server chỉ lưu bản băm. */
export const VISITOR_ID = /^[A-Za-z0-9-]{16,64}$/;

export class VisitorDto {
  @ApiProperty({ example: '7f3c1a2e-5b6d-4e8f-9a0b-1c2d3e4f5a6b' })
  @IsString()
  @Matches(VISITOR_ID, { message: 'Mã thiết bị không hợp lệ' })
  visitorId!: string;
}

export class CreateCommentDto extends VisitorDto {
  @ApiProperty({ example: 'Minh Anh' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Hãy nhập tên hiển thị' })
  @MaxLength(80)
  authorName!: string;

  @ApiProperty({ example: 'Bài viết rất hay, cảm ơn bảo tàng!' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Bình luận không được để trống' })
  @MaxLength(2000)
  body!: string;

  /** Bẫy bot: ô ẩn với người thật; có giá trị = bot → nhận 201 nhưng không lưu. */
  @ApiPropertyOptional({ description: 'Để trống' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}
