#!/usr/bin/env node
/**
 * Kiểm danh sách CSS Mantine tách theo nơi dùng (src/app/mantine-styles-public.ts / -admin.ts).
 *
 * Build một bản có manifest vào thư mục tạm, lấy các class `m_xxxxxxxx` mà từng chunk JS tham chiếu, rồi đối chiếu:
 *  - chunk tải được mà không đi qua trang admin (entry + import động công khai) → CSS phải nằm trong file public;
 *  - mọi chunk khác → CSS phải nằm trong public hoặc admin;
 *  - file thuộc phần nền của Mantine (trước component đầu tiên theo thứ tự chữ cái) → luôn ở public để giữ thứ tự.
 * Chạy: `npm run check:mantine-css` (thoát mã 1 nếu thiếu).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const root = join(dirname(new URL(import.meta.url).pathname), '..');
const coreDir = dirname(createRequire(join(root, 'package.json')).resolve('@mantine/core/styles.css'));
const BASE_FILES = new Set(['baseline.css', 'default-css-variables.css', 'global.css']);
const ADMIN_MODULE = /src\/pages\/admin\/|src\/layouts\/AdminLayout/;
const classes = (text) => new Set(text.match(/m_[0-9a-f]{8}/g) ?? []);

const outDir = mkdtempSync(join(tmpdir(), 'mantine-css-'));
try {
  execFileSync('npx', ['vite', 'build', '--outDir', outDir, '--manifest', '--logLevel', 'error'], { cwd: root, stdio: 'inherit' });
  const manifest = JSON.parse(readFileSync(join(outDir, '.vite/manifest.json'), 'utf8'));
  // Hai entry HTML dùng chung main.tsx nên Vite gom thành chunk `_main-*.js` thay vì đánh dấu isEntry.
  const entries = Object.keys(manifest).filter((key) => manifest[key].isEntry || /^_main-.*\.js$/.test(key));

  const reach = (allowAdmin) => {
    const seen = new Set();
    const stack = [...entries];
    while (stack.length) {
      const key = stack.pop();
      if (seen.has(key)) continue;
      seen.add(key);
      stack.push(...(manifest[key].imports ?? []));
      stack.push(...(manifest[key].dynamicImports ?? []).filter((dep) => allowAdmin || !ADMIN_MODULE.test(dep)));
    }
    return seen;
  };
  const usedClasses = (keys) => {
    const used = new Set();
    for (const key of keys) {
      if (!manifest[key].file.endsWith('.js')) continue;
      for (const name of classes(readFileSync(join(outDir, manifest[key].file), 'utf8'))) used.add(name);
    }
    return used;
  };
  const publicUsed = usedClasses(reach(false));
  const allUsed = usedClasses(reach(true));

  const order = readFileSync(join(coreDir, 'styles.css'), 'utf8');
  const cssFiles = readdirSync(join(coreDir, 'styles')).filter((f) => f.endsWith('.css') && !f.includes('.layer.'));
  const cssText = new Map(cssFiles.map((f) => [f, readFileSync(join(coreDir, 'styles', f), 'utf8')]));
  const fileClasses = new Map(cssFiles.map((f) => [f, classes(cssText.get(f))]));
  // Vị trí của file trong styles.css = vị trí selector đầu tiên (class đầu tiên có thể chỉ là tên @keyframes).
  // File không có selector nào coi như nằm cuối.
  const position = (f) => {
    const selector = cssText.get(f).match(/\.m_[0-9a-f]{8}/)?.[0];
    return selector ? order.indexOf(selector) : Number.POSITIVE_INFINITY;
  };
  const firstComponent = position('Accordion.css');

  const imported = (file) => new Set(
    [...readFileSync(join(root, 'src/app', file), 'utf8').matchAll(/@mantine\/core\/styles\/([\w-]+)\.layer\.css/g)]
      .map((match) => `${match[1]}.css`),
  );
  const publicList = imported('mantine-styles-public.ts');
  const adminList = imported('mantine-styles-admin.ts');

  const problems = [];
  for (const [file, own] of fileClasses) {
    if (BASE_FILES.has(file)) {
      if (!publicList.has(file)) problems.push(`${file}: thiếu trong mantine-styles-public.ts (CSS nền)`);
      continue;
    }
    const usedPublic = [...own].some((name) => publicUsed.has(name));
    const usedAnywhere = [...own].some((name) => allUsed.has(name));
    const isBase = position(file) < firstComponent;
    if ((usedPublic || (usedAnywhere && isBase)) && !publicList.has(file)) {
      problems.push(`${file}: trang khách cần nhưng thiếu trong mantine-styles-public.ts`);
    } else if (usedAnywhere && !publicList.has(file) && !adminList.has(file)) {
      problems.push(`${file}: admin cần nhưng thiếu trong mantine-styles-admin.ts`);
    }
  }

  if (problems.length) {
    console.error(`Danh sách CSS Mantine chưa khớp:\n  ${problems.join('\n  ')}`);
    process.exitCode = 1;
  } else {
    console.log(`CSS Mantine khớp: ${publicList.size} file công khai, ${adminList.size} file admin.`);
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
