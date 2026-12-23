import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';

/**
 * `COUNT(*)` của một query đã lọc (bỏ sắp xếp và phân trang).
 *
 * `getCount()` / `getManyAndCount()` của TypeORM luôn sinh `COUNT(DISTINCT pk)`, buộc Postgres sort toàn bộ id
 * khớp điều kiện (chậm và có thể tràn ra đĩa khi bảng lớn). Chỉ dùng khi mọi join là nhiều-một — join
 * không nhân dòng nên `COUNT(*)` cho cùng kết quả.
 */
export async function countRows<T extends ObjectLiteral>(query: SelectQueryBuilder<T>): Promise<number> {
  const row = await query
    .clone()
    .select('COUNT(*)', 'count')
    .orderBy()
    .offset(undefined)
    .limit(undefined)
    .getRawOne<{ count: string }>();
  return Number(row?.count ?? 0);
}
