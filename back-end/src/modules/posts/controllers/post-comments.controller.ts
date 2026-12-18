import { Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { AuthUser } from '../../../common/types/auth-user.type';
import { Audit } from '../../audit/decorators/audit.decorator';
import { ListCommentsQueryDto } from '../dto/list-posts-query.dto';
import { PostCommentsService } from '../services/post-comments.service';

@ApiTags('Admin · Post comments')
@ApiBearerAuth()
@Controller('post-comments')
export class PostCommentsController {
  constructor(private readonly comments: PostCommentsService) {}

  @Get()
  @Permissions(PERMISSIONS.COMMENT_MODERATE)
  @ApiOperation({ summary: 'Bình luận của khách (lọc trạng thái/bài viết)' })
  list(@Query() query: ListCommentsQueryDto) {
    return this.comments.list(query);
  }

  @Post(':id/approve')
  @Permissions(PERMISSIONS.COMMENT_MODERATE)
  @Audit('comment.approve', 'post_comment')
  @ApiOperation({ summary: 'Duyệt bình luận (hiện trên trang khách)' })
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.comments.approve(id, user);
  }

  @Post(':id/reject')
  @Permissions(PERMISSIONS.COMMENT_MODERATE)
  @Audit('comment.reject', 'post_comment')
  @ApiOperation({ summary: 'Ẩn bình luận' })
  reject(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.comments.reject(id, user);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.COMMENT_MODERATE)
  @Audit('comment.delete', 'post_comment')
  @ApiOperation({ summary: 'Xóa hẳn bình luận (spam)' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.comments.remove(id);
  }
}
