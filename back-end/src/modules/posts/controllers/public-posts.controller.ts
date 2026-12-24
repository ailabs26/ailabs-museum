import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { IsOptional, Matches } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { Public } from '../../../common/decorators/public.decorator';
import { PublicRateLimitGuard } from '../../../common/rate-limit/public-rate-limit.guard';
import { CreateCommentDto, VISITOR_ID, VisitorDto } from '../dto/public-post.dto';
import { PublicPostsService } from '../services/public-posts.service';

class PostSlugParam {
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'Đường dẫn không hợp lệ' })
  slug!: string;
}

class PublicPostQuery {
  @IsOptional()
  @Matches(VISITOR_ID, { message: 'Mã thiết bị không hợp lệ' })
  visitorId?: string;
}

/** Mọi route tính vào trần `api` theo IP; ghi (tim, lượt đọc, bình luận) còn có trần riêng thấp hơn của ThrottlerGuard. */
@ApiTags('Public · Posts')
@Public()
@UseGuards(PublicRateLimitGuard)
@Controller('public/posts')
export class PublicPostsController {
  constructor(private readonly posts: PublicPostsService) {}

  @Get()
  @ApiOperation({ summary: 'Bài viết đã xuất bản, mới nhất trước' })
  list(@Query() query: PaginationQueryDto) {
    return this.posts.list(query.page, query.pageSize);
  }

  @Get(':slug')
  @ApiQuery({ name: 'visitorId', required: false, description: 'Để biết thiết bị này đã thả tim chưa' })
  @ApiOperation({ summary: 'Đọc một bài đã xuất bản' })
  get(@Param() { slug }: PostSlugParam, @Query() query: PublicPostQuery) {
    return this.posts.get(slug, query.visitorId);
  }

  @Post(':slug/like')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @ApiOperation({ summary: 'Thả/bỏ tim (mỗi thiết bị một tim)' })
  like(@Param() { slug }: PostSlugParam, @Body() dto: VisitorDto) {
    return this.posts.toggleLike(slug, dto.visitorId);
  }

  @Post(':slug/view')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @ApiOperation({ summary: 'Đếm một lượt đọc' })
  view(@Param() { slug }: PostSlugParam) {
    return this.posts.view(slug);
  }

  @Get(':slug/comments')
  @ApiOperation({ summary: 'Bình luận đã duyệt, cũ trước mới sau' })
  comments(@Param() { slug }: PostSlugParam, @Query() query: PaginationQueryDto) {
    return this.posts.listComments(slug, query.page, query.pageSize);
  }

  @Post(':slug/comments')
  @UseGuards(ThrottlerGuard)
  @ApiOperation({ summary: 'Gửi bình luận (vào hàng chờ duyệt)' })
  comment(@Param() { slug }: PostSlugParam, @Body() dto: CreateCommentDto) {
    return this.posts.comment(slug, dto);
  }
}
