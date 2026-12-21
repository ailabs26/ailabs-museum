import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Trợ lý AI hỏi đáp: nhà cung cấp LLM (khóa mã hóa), cài đặt một dòng, chỉ mục đoạn nội dung đã embed
 * (`real[]`, so cosine trong RAM — không cần extension pgvector) và nhật ký câu hỏi cho thống kê.
 * Trợ lý mặc định TẮT: quản trị viên thêm nhà cung cấp, lập chỉ mục rồi mới bật.
 */
export class CreateAiAssistant1794800000000 implements MigrationInterface {
    name = 'CreateAiAssistant1794800000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "ai_content_chunks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "source_type" character varying(16) NOT NULL, "source_id" uuid NOT NULL, "chunk_index" smallint NOT NULL, "title" character varying(300) NOT NULL, "url" character varying(300) NOT NULL, "content" text NOT NULL, "embedding" real array NOT NULL, "content_hash" character(64) NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_ai_content_chunks_source_type" CHECK ("source_type" IN ('exhibit', 'post')), CONSTRAINT "PK_279d229c12cbef11c39dfe09c88" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_ai_content_chunks_source" ON "ai_content_chunks" ("source_type", "source_id", "chunk_index") `);
        await queryRunner.query(`CREATE TABLE "ai_providers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(80) NOT NULL, "kind" character varying(16) NOT NULL, "base_url" character varying(300) NOT NULL, "model" character varying(120) NOT NULL, "api_key_sealed" text, "api_key_last4" character varying(4), "temperature" real NOT NULL DEFAULT '0.3', "max_tokens" integer NOT NULL DEFAULT '800', "is_active" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_ai_providers_max_tokens" CHECK ("max_tokens" BETWEEN 64 AND 8192), CONSTRAINT "CHK_ai_providers_temperature" CHECK ("temperature" >= 0 AND "temperature" <= 2), CONSTRAINT "CHK_ai_providers_kind" CHECK ("kind" IN ('google', 'openrouter', 'openai', 'groq', 'deepseek', 'ollama', 'custom')), CONSTRAINT "PK_de28ebefc0fb425c37b27a4c0a7" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_ai_providers_active" ON "ai_providers" ("is_active") WHERE "is_active" = true`);
        await queryRunner.query(`CREATE TABLE "ai_questions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "question" text NOT NULL, "answer" text, "sources" jsonb NOT NULL DEFAULT '[]', "status" character varying(12) NOT NULL, "provider_name" character varying(80), "model" character varying(120), "prompt_tokens" integer NOT NULL DEFAULT '0', "completion_tokens" integer NOT NULL DEFAULT '0', "latency_ms" integer NOT NULL DEFAULT '0', "top_score" real, "locale" character varying(5) NOT NULL, "scope_type" character varying(16), "scope_id" character varying(140), "error" character varying(300), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_ai_questions_status" CHECK ("status" IN ('answered', 'no_context', 'error', 'limited', 'disabled')), CONSTRAINT "PK_c22310c5c08bfb931313c81b104" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_ai_questions_created" ON "ai_questions" ("created_at") `);
        await queryRunner.query(`CREATE TABLE "ai_settings" ("id" smallint NOT NULL DEFAULT '1', "enabled" boolean NOT NULL DEFAULT false, "daily_limit" integer NOT NULL DEFAULT '500', "top_k" smallint NOT NULL DEFAULT '5', "min_score" real NOT NULL DEFAULT '0.55', "extra_instructions" text, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_ai_settings_min_score" CHECK ("min_score" >= 0 AND "min_score" <= 1), CONSTRAINT "CHK_ai_settings_top_k" CHECK ("top_k" BETWEEN 1 AND 12), CONSTRAINT "CHK_ai_settings_daily_limit" CHECK ("daily_limit" BETWEEN 0 AND 100000), CONSTRAINT "CHK_ai_settings_singleton" CHECK ("id" = 1), CONSTRAINT "PK_b6c95e8fdde441f7e72e1d4f10c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`INSERT INTO "ai_settings" ("id") VALUES (1)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "ai_settings"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ai_questions_created"`);
        await queryRunner.query(`DROP TABLE "ai_questions"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_ai_providers_active"`);
        await queryRunner.query(`DROP TABLE "ai_providers"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_ai_content_chunks_source"`);
        await queryRunner.query(`DROP TABLE "ai_content_chunks"`);
    }
}
