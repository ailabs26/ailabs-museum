import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Media } from '../media/entities/media.entity';
import { MediaModule } from '../media/media.module';
import { PostCommentsController } from './controllers/post-comments.controller';
import { PostsController } from './controllers/posts.controller';
import { PublicPostsController } from './controllers/public-posts.controller';
import { PostComment } from './entities/post-comment.entity';
import { PostLike } from './entities/post-like.entity';
import { PostMedia } from './entities/post-media.entity';
import { Post } from './entities/post.entity';
import { PostCommentsRepository } from './repositories/post-comments.repository';
import { PostsRepository } from './repositories/posts.repository';
import { PostCommentsService } from './services/post-comments.service';
import { PostMediaUrlsService } from './services/post-media-urls.service';
import { PostsService } from './services/posts.service';
import { PublicPostsService } from './services/public-posts.service';

/** Thả tim / đếm lượt đọc / gửi bình luận: tối đa ngần này yêu cầu mỗi phút mỗi IP. */
export const PUBLIC_POST_WRITE_LIMIT = 30;

/** Bài viết (blog): soạn & duyệt ở CMS, khách đọc, thả tim, bình luận (chờ duyệt). */
@Module({
  imports: [
    MediaModule,
    TypeOrmModule.forFeature([Post, PostLike, PostComment, PostMedia, Media]),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: PUBLIC_POST_WRITE_LIMIT }]),
  ],
  controllers: [PostsController, PostCommentsController, PublicPostsController],
  providers: [PostsRepository, PostCommentsRepository, PostMediaUrlsService, PostsService, PublicPostsService, PostCommentsService],
})
export class PostsModule {}
