import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseRepository } from '../../../common/repository/base.repository';
import { TARGET_LOCALES, type TargetLocale } from '../constants/locales';
import { Translation, TranslationCategory } from '../entities/translation.entity';

/** Phải trùng biểu thức của index `IDX_translations_search_trgm` để Postgres dùng được index. */
const SEARCH_EXPRESSION = `(t.namespace || ' ' || t.context || ' ' || coalesce(t."values"->>'vi', ''))`;

export interface ListTranslationsPageOptions {
  limit: number;
  /** Namespace cuối của trang trước (keyset). */
  after?: string;
  category?: TranslationCategory;
  q?: string;
  /** Chỉ chuỗi chưa dịch (rỗng / toàn khoảng trắng) ở ngôn ngữ đích này. */
  missing?: TargetLocale;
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
    if (options.missing) {
      // Cùng định nghĩa "đã dịch" với `stats()`: khác rỗng sau khi bỏ khoảng trắng.
      qb.andWhere(`btrim(coalesce(t."values"->>:missing, '')) = ''`, { missing: options.missing });
    }
    if (options.after !== undefined) qb.andWhere('t.namespace > :after', { after: options.after });
    return qb.orderBy('t.namespace', 'ASC').take(options.limit).getMany();
  }

  /** Tổng số chuỗi và số chuỗi đã dịch (khác rỗng) của từng ngôn ngữ đích, trong một lần quét.
   *  Mã ngôn ngữ ghép vào SQL lấy từ hằng whitelist `TARGET_LOCALES`, không từ input. */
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
