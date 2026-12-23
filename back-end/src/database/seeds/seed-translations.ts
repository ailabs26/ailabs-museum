import 'reflect-metadata';
import { In, Repository } from 'typeorm';
import { dataSource } from '../../config/data-source';
import { Translation } from '../../modules/translations/entities/translation.entity';
import { PUBLIC_UI_STRINGS, PublicUiString } from './public-ui-strings';

/** Bản Admin đã nhập được giữ; chỉ điền ngôn ngữ còn thiếu hoặc còn trống. */
export function mergeMissingLocales(seed: PublicUiString['values'], existing: Record<string, string>): Record<string, string> {
  const kept = Object.fromEntries(Object.entries(existing).filter(([, text]) => text.trim()));
  return { ...seed, ...kept };
}

/**
 * Thêm chuỗi còn thiếu và điền ngôn ngữ còn thiếu, không ghi đè bản Admin đã sửa (chạy lại an toàn).
 * `dryRun`: chỉ đếm, không ghi — dùng để kiểm tra DB có thiếu chuỗi so với seed không.
 */
export async function seedPublicUiStrings(
  repo: Pick<Repository<Translation>, 'find' | 'save' | 'create'>,
  strings: readonly PublicUiString[] = PUBLIC_UI_STRINGS,
  { dryRun = false }: { dryRun?: boolean } = {},
): Promise<{ created: number; updated: number }> {
  const existing = await repo.find({ where: { namespace: In(strings.map((item) => item.namespace)) } });
  const byNamespace = new Map(existing.map((entry) => [entry.namespace, entry]));
  const changed: Translation[] = [];
  let created = 0;
  for (const { namespace, context, values } of strings) {
    const entry = byNamespace.get(namespace);
    if (!entry) {
      changed.push(repo.create({ namespace, context, category: 'ui', values }));
      created++;
      continue;
    }
    const merged = mergeMissingLocales(values, entry.values);
    if (Object.keys(merged).some((locale) => merged[locale] !== entry.values[locale])) {
      entry.values = merged;
      changed.push(entry);
    }
  }
  if (changed.length && !dryRun) await repo.save(changed);
  return { created, updated: changed.length - created };
}

/**
 * Chỉ đụng bảng `translations`: chạy trên DB dùng chung mà không chạy cả seed.
 * `--check`: không ghi; thoát mã 1 nếu DB thiếu chuỗi/ngôn ngữ so với seed (khách sẽ thấy tiếng Việt).
 */
async function run(check: boolean): Promise<void> {
  await dataSource.initialize();
  try {
    const { created, updated } = await seedPublicUiStrings(dataSource.getRepository(Translation), PUBLIC_UI_STRINGS, {
      dryRun: check,
    });
    if (!check) {
      console.log(`Chuỗi giao diện: thêm ${created}, bổ sung ngôn ngữ cho ${updated}.`);
    } else if (created + updated > 0) {
      console.error(
        `DB thiếu chuỗi giao diện: ${created} key chưa có, ${updated} key thiếu ngôn ngữ. Chạy \`npm run seed:translations\`.`,
      );
      process.exitCode = 1;
    } else {
      console.log(`Chuỗi giao diện đủ (${PUBLIC_UI_STRINGS.length} key).`);
    }
  } finally {
    await dataSource.destroy();
  }
}

if (require.main === module) {
  run(process.argv.includes('--check')).catch((error) => { console.error(error); process.exit(1); });
}
