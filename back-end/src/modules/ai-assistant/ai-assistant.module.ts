import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExhibitsModule } from '../exhibits/exhibits.module';
import { Post } from '../posts/entities/post.entity';
import { AiAdminController } from './controllers/ai-admin.controller';
import { PublicAiController } from './controllers/public-ai.controller';
import { AiContentChunk } from './entities/ai-content-chunk.entity';
import { AiProvider } from './entities/ai-provider.entity';
import { AiQuestion } from './entities/ai-question.entity';
import { AiSettings } from './entities/ai-settings.entity';
import { AiRepository } from './repositories/ai.repository';
import { AiAdminService } from './services/ai-admin.service';
import { AiAssistantService } from './services/ai-assistant.service';
import { AiContentChangeInterceptor } from './services/ai-content-change.interceptor';
import { AiIndexService } from './services/ai-index.service';
import { AiQuestionCleanupService } from './services/ai-question-cleanup.service';
import { AiReindexScheduler } from './services/ai-reindex.scheduler';
import { AiSecretService } from './services/ai-secret.service';
import { EmbeddingClient } from './services/embedding.client';
import { LlmClient } from './services/llm.client';

/** Trợ lý AI hỏi đáp (RAG) về hiện vật và bài viết, đa nhà cung cấp LLM, có thống kê và xuất CSV. */
@Module({
  imports: [TypeOrmModule.forFeature([AiProvider, AiSettings, AiContentChunk, AiQuestion, Post]), ExhibitsModule],
  controllers: [PublicAiController, AiAdminController],
  providers: [
    AiRepository, AiIndexService, AiAssistantService, AiAdminService, AiSecretService, EmbeddingClient, LlmClient, AiReindexScheduler,
    AiQuestionCleanupService,
    // Lưu hiện vật/bài viết/phòng → tự hẹn lập chỉ mục lại.
    { provide: APP_INTERCEPTOR, useClass: AiContentChangeInterceptor },
  ],
})
export class AiAssistantModule {}
