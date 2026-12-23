import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import type { Repository } from 'typeorm';
import type { Translation } from '../../modules/translations/entities/translation.entity';
import { SUPPORTED_LOCALES } from '../../modules/translations/constants/locales';
import { PUBLIC_UI_STRINGS } from './public-ui-strings';
import { mergeMissingLocales, seedPublicUiStrings } from './seed-translations';
import { dictionaryJson, FRONT_END_DICTIONARY_DIR, publicUiDictionaries } from './export-public-ui-strings';

const FRONT_END_SRC = join(__dirname, '../../../../front-end/src');
const MOBILE_ROOT = join(__dirname, '../../../../mobile');
const MOBILE_VISITOR_FILES = [
  'app/room/[slug].tsx',
  'app/+not-found.tsx',
  'src/features/navigation/LinkFeedback.tsx',
  'app/(tabs)/_layout.tsx',
  'src/features/home/HomeHero.tsx',
  'src/features/home/HomeFeedback.tsx',
  'src/features/home/HomeRoomsSection.tsx',
  'src/features/home/HomeFeaturedSection.tsx',
  'src/features/home/HomeExperienceSection.tsx',
  'src/features/home/HomeTopBar.tsx',
  'src/features/home/HomeContinueSection.tsx',
  'app/_layout.tsx',
  'app/(tabs)/rooms.tsx',
  'app/(tabs)/settings.tsx',
  'src/features/search/SearchScreen.tsx',
  'src/features/search/SearchRoomFilter.tsx',
  'src/features/search/SearchResultCard.tsx',
  'src/features/settings/StorageSettings.tsx',
  'src/features/settings/AppearanceSettings.tsx',
  'src/features/settings/AboutSettings.tsx',
  'app/catalogue/[slug].tsx',
  'src/features/catalogue/CatalogueFeedback.tsx',
  'src/features/catalogue/ExhibitCatalogueCard.tsx',
  'src/features/catalogue/RoomCard.tsx',
  'src/features/catalogue/CatalogueFilterBar.tsx',
  'app/report/[exhibitId].tsx',
  'src/features/catalogue/ExhibitDetailView.tsx',
  'src/features/catalogue/ExhibitDetailMedia.tsx',
  'src/features/catalogue/ExhibitStorySection.tsx',
  'src/features/catalogue/AudioGuidePlayer.tsx',
  'src/features/catalogue/ExhibitHeroActions.tsx',
  'src/features/catalogue/ExhibitHotspotHighlights.tsx',
  'src/features/catalogue/RelatedExhibits.tsx',
  'src/features/audio/MiniAudioBar.tsx',
  'src/features/qr/QrScannerScreen.tsx',
  'src/features/saved/SavedScreen.tsx',
  'src/features/settings/PreferencesSettings.tsx',
  'src/features/settings/SavedShortcut.tsx',
  'src/features/catalogue/ImageViewerModal.tsx',
  'src/features/catalogue/ContentReportForm.tsx',
  'src/features/tour/GuidedTourBar.tsx',
  'src/features/scene3d/GalleryRoomView.tsx',
  'src/features/offline/OfflineRoomButton.tsx',
  'src/components/feedback/OfflineBanner.tsx',
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Mọi lời gọi `t('ui.x', 'chữ')` và mục `{ key: 'ui.x', label: 'chữ' }` trong front-end. */
function usedStrings(): Map<string, string> {
  const used = new Map<string, string>();
  const patterns = [
    /\bt\(\s*'(ui\.[\w.-]+)',\s*(?:'([^']*)'|`([^`]*)`)/g,
    /key: '(ui\.[\w.-]+)',\s*label: '([^']*)'/g,
  ];
  for (const file of sourceFiles(FRONT_END_SRC)) {
    const code = readFileSync(file, 'utf8');
    for (const pattern of patterns) {
      // Chuỗi trong code viết `\\n` cho xuống dòng; seed lưu ký tự xuống dòng thật.
      for (const match of code.matchAll(pattern)) used.set(match[1], (match[2] ?? match[3]).replace(/\\n/g, '\n'));
    }
  }
  return used;
}

const parameters = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe('PUBLIC_UI_STRINGS', () => {
  const byKey = new Map(PUBLIC_UI_STRINGS.map((item) => [item.namespace, item]));

  it('seed chứa các khóa UI với bản VI hoặc tham số khớp câu dự phòng', () => {
    const used = usedStrings();
    assert.ok(used.size > 0, 'phải quét được chuỗi trong front-end');
    for (const [key, fallback] of used) {
      const seeded = byKey.get(key);
      assert.ok(seeded, `thiếu trong seed: ${key}`);
      const interpolations = /\$\{[^}]+\}/g;
      if (fallback.match(interpolations)) {
        // Phần được nội suy từ locale không phải chữ VI cố định trong mã nguồn.
        assert.deepEqual(parameters(seeded.values.vi), parameters(fallback.replace(interpolations, '')), `lệch tham số: ${key}`);
      } else {
        assert.equal(seeded.values.vi, fallback, `lệch tiếng Việt: ${key}`);
      }
    }
  });

  it('từ điển dựng sẵn của web khớp seed (sửa seed thì chạy `npm run i18n:export`)', () => {
    for (const [locale, dictionary] of Object.entries(publicUiDictionaries())) {
      const file = join(FRONT_END_DICTIONARY_DIR, `${locale}.json`);
      assert.equal(readFileSync(file, 'utf8'), dictionaryJson(dictionary), `front-end/src/core/i18n/ui-strings/${locale}.json lệch seed`);
    }
  });

  it('front-end không ghép key động cho t() (key động lọt khỏi kiểm tra seed)', () => {
    const dynamic = sourceFiles(FRONT_END_SRC).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/\bt\(\s*`ui\.[^`]*\$\{/g)].map(() => file.slice(FRONT_END_SRC.length + 1)));
    assert.deepEqual(dynamic, []);
  });

  it('không trùng key; đủ 6 ngôn ngữ; tham số giống nhau ở mọi ngôn ngữ', () => {
    assert.equal(byKey.size, PUBLIC_UI_STRINGS.length);
    for (const { namespace, values } of PUBLIC_UI_STRINGS) {
      for (const locale of SUPPORTED_LOCALES) {
        assert.ok(values[locale]?.trim(), `${namespace} thiếu ${locale}`);
        assert.deepEqual(parameters(values[locale]), parameters(values.vi), `${namespace} lệch tham số ở ${locale}`);
      }
    }
  });
});

describe('Mobile visitor UI seed coverage', () => {
  it('seeds literal visitor labels in all six locales with matching fallbacks', () => {
    const seeded = new Map(PUBLIC_UI_STRINGS.map((entry) => [entry.namespace, entry.values]));
    assert.equal(seeded.size, PUBLIC_UI_STRINGS.length, 'duplicate seed key');
    const fallbacks = usedStrings();
    for (const file of MOBILE_VISITOR_FILES) {
      const source = readFileSync(join(MOBILE_ROOT, file), 'utf8');
      const strings = [...source.matchAll(/\b(?:t|latestT\.current)\(\s*'(ui\.[\w.-]+)'\s*,\s*'([^']*)'/g)];
      assert.ok(strings.length > 0, `no literal UI labels found in ${file}`);
      for (const [, key, value] of strings) {
        const fallback = value.replace(/\\n/g, '\n');
        if (fallbacks.has(key)) assert.equal(fallback, fallbacks.get(key), `${file}: conflicting fallback for ${key}`);
        fallbacks.set(key, fallback);
        const values = seeded.get(key);
        assert.ok(values, `${file}: missing seed for ${key}`);
        assert.equal(values.vi, fallback, `${file}: mismatched Vietnamese fallback for ${key}`);
        for (const locale of SUPPORTED_LOCALES) {
          assert.ok(values[locale]?.trim(), `${key}: missing ${locale}`);
          assert.deepEqual(parameters(values[locale]), parameters(fallback), `${key}: mismatched parameters in ${locale}`);
        }
      }
    }
  });
});

describe('seedPublicUiStrings', () => {
  const values = { vi: 'Xin chào', en: 'Hello', fr: 'Bonjour', zh: '你好', ko: '안녕하세요', ja: 'こんにちは' };
  const strings = [{ namespace: 'ui.a', context: 'c', values }, { namespace: 'ui.b', context: 'c', values }];

  function repoWith(entries: Partial<Translation>[]) {
    const saved: Partial<Translation>[] = [];
    const repo = {
      find: async () => entries,
      create: (entry: Partial<Translation>) => entry,
      save: async (items: Partial<Translation>[]) => { saved.push(...items); return items; },
    } as unknown as Pick<Repository<Translation>, 'find' | 'save' | 'create'>;
    return { repo, saved };
  }

  it('giữ bản Admin đã sửa, chỉ điền ngôn ngữ thiếu hoặc trống', () => {
    assert.deepEqual(mergeMissingLocales(values, { vi: 'Admin sửa', ko: '  ' }), { ...values, vi: 'Admin sửa' });
  });

  it('tạo key thiếu, bổ sung ngôn ngữ cho key cũ', async () => {
    const { repo, saved } = repoWith([{ namespace: 'ui.a', values: { vi: 'Admin sửa', en: 'Hello' } }]);
    assert.deepEqual(await seedPublicUiStrings(repo, strings), { created: 1, updated: 1 });
    assert.equal(saved.find((item) => item.namespace === 'ui.a')?.values?.vi, 'Admin sửa');
    assert.equal(saved.find((item) => item.namespace === 'ui.a')?.values?.ko, '안녕하세요');
    assert.equal(saved.find((item) => item.namespace === 'ui.b')?.category, 'ui');
  });

  it('dryRun đếm chuỗi thiếu nhưng không ghi', async () => {
    const { repo, saved } = repoWith([{ namespace: 'ui.a', values: { vi: 'Xin chào' } }]);
    assert.deepEqual(await seedPublicUiStrings(repo, strings, { dryRun: true }), { created: 1, updated: 1 });
    assert.equal(saved.length, 0);
  });

  it('chạy lại khi đã đủ thì không ghi gì', async () => {
    const { repo, saved } = repoWith(strings.map(({ namespace }) => ({ namespace, values })));
    assert.deepEqual(await seedPublicUiStrings(repo, strings), { created: 0, updated: 0 });
    assert.equal(saved.length, 0);
  });
});
