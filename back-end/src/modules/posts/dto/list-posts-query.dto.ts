import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { PostCommentStatus } from '../entities/post-comment.entity';
import { PostState } from '../entities/post.entity';

export class ListPostsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PostState })
  @IsOptional()
  @IsEnum(PostState)
  state?: PostState;

  @ApiPropertyOptional({ description: 'Chỉ bài đang hiển thị với khách' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  live?: boolean;
}

export class ListCommentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PostCommentStatus })
  @IsOptional()
  @IsEnum(PostCommentStatus)
  status?: PostCommentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  postId?: string;
}
