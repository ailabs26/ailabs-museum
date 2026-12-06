import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseRepository } from '../../../common/repository/base.repository';
import { SUPPORTED_LOCALES } from '../constants/locales';
import { Translation, TranslationCategory } from '../entities/translation.entity';

/** Phải trùng biểu thức của index `IDX_translations_search_trgm` để Postgres dùng được index. */
const SEARCH_EXPRESSION = `(t.namespace || ' ' || t.context || ' ' || coalesce(t."values"->>'vi', ''))`;

/** Ngôn ngữ đích (bỏ nguồn `vi`). Hằng whitelist → an toàn khi ghép vào SQL thống kê. */
const TARGET_LOCALES = SUPPORTED_LOCALES.filter((locale) => locale !== 'vi');

export interface ListTranslationsPageOptions {
  limit: number;
  /** Namespace cuối của trang trước (keyset). */
  after?: string;
  category?: TranslationCategory;
  q?: string;
}

export interface TranslationStatsRow {
  total: number;
  translated: Record<string, number>;
}

@Injectable()
export class TranslationsRepository extends BaseRepository<Translation> {
  constructor(@InjectRepository(Translation) repo: Repository<Translation>) {
    super(repo);
  }

  listByCategory(category: TranslationCategory): Promise<Translation[]> {
    return this.repo.find({ where: { category } });
  }

  /**
   * Một trang keyset theo `namespace` (unique): `namespace > after ORDER BY namespace LIMIT n`.
   * Không OFFSET, không COUNT → chi phí không tăng theo độ sâu trang. Trả về tối đa `limit` bản ghi
   * (service lấy dư 1 để biết còn trang sau).
   */
  listPage(options: ListTranslationsPageOptions): Promise<Translation[]> {
    const qb = this.repo.createQueryBuilder('t');
    if (options.category) qb.andWhere('t.category = :category', { category: options.category });
    const keyword = options.q?.trim();
    if (keyword) {
      // Escape ký tự đại diện để tìm đúng chuỗi người dùng nhập.
      qb.andWhere(`${SEARCH_EXPRESSION} ILIKE :search`, {
        search: `%${keyword.replace(/[\\%_]/g, (char) => `\\${char}`)}%`,
      });
    }
    if (options.after !== undefined) qb.andWhere('t.namespace > :after', { after: options.after });
    return qb.orderBy('t.namespace', 'ASC').take(options.limit).getMany();
  }

  /** Tổng số chuỗi và số chuỗi đã dịch (khác rỗng) của từng ngôn ngữ đích, trong một lần quét. */
  async stats(): Promise<TranslationStatsRow> {
    const columns = TARGET_LOCALES
      .map((locale) => `count(*) FILTER (WHERE btrim(coalesce("values"->>'${locale}', '')) <> '') AS "${locale}"`)
      .join(', ');
    const [row]: Record<string, string>[] = await this.repo.query(
      `SELECT count(*) AS "total", ${columns} FROM translations`,
    );
    return {
      total: Number(row.total),
      translated: Object.fromEntries(TARGET_LOCALES.map((locale) => [locale, Number(row[locale])])),
    };
  }

  findByNamespace(namespace: string): Promise<Translation | null> {
    return this.repo.findOne({ where: { namespace } });
  }
}
