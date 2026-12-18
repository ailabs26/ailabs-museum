import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { AuthUser } from '../../../common/types/auth-user.type';
import { Audit } from '../../audit/decorators/audit.decorator';
import { ListPostsQueryDto } from '../dto/list-posts-query.dto';
import { CreatePostDto, RejectPostDto, UpdatePostDto } from '../dto/post-input.dto';
import { PostsService } from '../services/posts.service';

@ApiTags('Admin · Posts')
@ApiBearerAuth()
@Controller('posts')
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get()
  @Permissions(PERMISSIONS.POST_READ)
  @ApiOperation({ summary: 'Danh sách bài viết (lọc trạng thái, đang hiển thị, tìm theo tiêu đề/đường dẫn)' })
  list(@Query() query: ListPostsQueryDto) {
    return this.posts.list(query);
  }

  // Đặt trước ':id' để "counts" không bị hiểu là id.
  @Get('counts')
  @Permissions(PERMISSIONS.POST_READ)
  @ApiOperation({ summary: 'Số bài theo trạng thái + số bình luận chờ duyệt (cho tab/huy hiệu)' })
  counts() {
    return this.posts.counts();
  }

  @Get(':id')
  @Permissions(PERMISSIONS.POST_READ)
  @ApiOperation({ summary: 'Chi tiết bản đang soạn (ảnh dùng URL ký để xem được cả ảnh của bản nháp)' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.posts.get(id);
  }

  @Post()
  @Permissions(PERMISSIONS.POST_CREATE)
  @Audit('post.create', 'post')
  @ApiOperation({ summary: 'Tạo bài viết nháp' })
  create(@Body() dto: CreatePostDto, @CurrentUser() user: AuthUser) {
    return this.posts.create(dto, user);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.POST_UPDATE)
  @Audit('post.update', 'post')
  @ApiOperation({ summary: 'Lưu bản đang soạn (bài đã đăng vẫn hiện bản cũ cho tới khi bản mới được duyệt)' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePostDto) {
    return this.posts.update(id, dto);
  }

  @Post(':id/submit')
  @Permissions(PERMISSIONS.POST_SUBMIT)
  @Audit('post.submit', 'post')
  @ApiOperation({ summary: 'Gửi duyệt (nháp/bị từ chối → chờ duyệt)' })
  submit(@Param('id', ParseUUIDPipe) id: string) {
    return this.posts.submit(id);
  }

  @Post(':id/publish')
  @Permissions(PERMISSIONS.POST_PUBLISH)
  @Audit('post.publish', 'post')
  @ApiOperation({ summary: 'Duyệt & xuất bản bản đang soạn' })
  publish(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.posts.publish(id, user);
  }

  @Post(':id/reject')
  @Permissions(PERMISSIONS.POST_REJECT)
  @Audit('post.reject', 'post')
  @ApiOperation({ summary: 'Từ chối bài đang chờ duyệt, kèm lý do' })
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectPostDto, @CurrentUser() user: AuthUser) {
    return this.posts.reject(id, dto.note, user);
  }

  @Post(':id/unpublish')
  @Permissions(PERMISSIONS.POST_PUBLISH)
  @Audit('post.unpublish', 'post')
  @ApiOperation({ summary: 'Gỡ bài khỏi trang khách (bản đang soạn giữ lại)' })
  unpublish(@Param('id', ParseUUIDPipe) id: string) {
    return this.posts.unpublish(id);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.POST_DELETE)
  @Audit('post.delete', 'post')
  @ApiOperation({ summary: 'Xóa mềm bài viết' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.posts.remove(id);
  }
}
