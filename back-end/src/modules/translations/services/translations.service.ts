import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CursorPage } from '../../../common/types/cursor-page.type';
import { sanitizeValues, SupportedLocale } from '../constants/locales';
import { CreateTranslationDto } from '../dto/create-translation.dto';
import { ListTranslationsQueryDto } from '../dto/list-translations-query.dto';
import { UpdateTranslationValuesDto } from '../dto/update-translation-values.dto';
import { TranslationResponse, toTranslationResponse } from '../dto/translation-response.dto';
import { Translation } from '../entities/translation.entity';
import { TranslationsRepository, TranslationStatsRow } from '../repositories/translations.repository';

@Injectable()
export class TranslationsService {
  constructor(private readonly translations: TranslationsRepository) {}

  /** Một trang chuỗi dịch, sắp theo `namespace`; lấy dư 1 bản ghi để biết còn trang sau. */
  async list(query: ListTranslationsQueryDto): Promise<CursorPage<TranslationResponse>> {
    const rows = await this.translations.listPage({
      limit: query.limit + 1,
      after: query.cursor ? decodeCursor(query.cursor) : undefined,
      category: query.category,
      q: query.q,
      missing: query.missing,
    });
    const hasNext = rows.length > query.limit;
    const items = hasNext ? rows.slice(0, query.limit) : rows;
    return {
      items: items.map(toTranslationResponse),
      nextCursor: hasNext ? encodeCursor(items[items.length - 1].namespace) : null,
    };
  }

  /** Tiến độ dịch toàn bảng: tổng số chuỗi và số chuỗi đã dịch theo ngôn ngữ đích. */
  stats(): Promise<TranslationStatsRow> {
    return this.translations.stats();
  }

  /**
   * Chuỗi giao diện công khai của một ngôn ngữ: `{ namespace: text }`, bỏ chuỗi chưa dịch để FE dùng giá trị dự phòng.
   * CHỈ loại `ui`: chuỗi `exhibit`/`room` có thể thuộc nội dung chưa duyệt, không được lộ qua API công khai —
   * nội dung hiện vật đa ngôn ngữ đi theo revision đã xuất bản.
   */
  async publicUi(locale: SupportedLocale): Promise<Record<string, string>> {
    const entries = await this.translations.listByCategory('ui');
    return Object.fromEntries(entries.flatMap((entry) => {
      const text = entry.values[locale];
      return text ? [[entry.namespace, text]] : [];
    }));
  }

  async create(dto: CreateTranslationDto): Promise<TranslationResponse> {
    if (await this.translations.findByNamespace(dto.namespace)) {
      throw new ConflictException('Namespace đã tồn tại');
    }
    const entity = this.translations.create({
      namespace: dto.namespace,
      context: dto.context?.trim() ?? '',
      category: dto.category,
      values: sanitizeValues(dto.values),
    });
    const saved = (await this.translations.save(entity)) as Translation;
    return toTranslationResponse(saved);
  }

  async updateValues(id: string, dto: UpdateTranslationValuesDto): Promise<TranslationResponse> {
    const entity = await this.requireById(id);
    entity.values = { ...entity.values, ...sanitizeValues(dto.values) };
    const saved = (await this.translations.save(entity)) as Translation;
    return toTranslationResponse(saved);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.requireById(id);
    await this.translations.remove(entity);
  }

  private async requireById(id: string): Promise<Translation> {
    const entity = await this.translations.findById(id);
    if (!entity) throw new NotFoundException('Không tìm thấy mục bản dịch');
    return entity;
  }
}

/** Cursor mờ = base64url của namespace cuối trang: client không phụ thuộc vào khóa keyset bên trong. */
function encodeCursor(namespace: string): string {
  return Buffer.from(namespace, 'utf8').toString('base64url');
}

function decodeCursor(cursor: string): string {
  const namespace = Buffer.from(cursor, 'base64url').toString('utf8');
  // Mã hóa lại phải ra đúng cursor ban đầu, nếu không là cursor rác / bị sửa.
  if (!namespace || encodeCursor(namespace) !== cursor) throw new BadRequestException('Cursor không hợp lệ');
  return namespace;
}
