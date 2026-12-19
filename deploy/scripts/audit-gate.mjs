#!/usr/bin/env node
// Cổng npm audit của job security: chặn mọi advisory high/critical, trừ những advisory đã được chấp nhận
// trong deploy/security/npm-audit-allowlist.json (theo gói, kèm lý do). Quá hạn reviewBy thì cổng đỏ
// để buộc xem lại danh sách. Chạy từ bất kỳ đâu: node deploy/scripts/audit-gate.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const APPS = ['back-end', 'front-end', 'mobile'];
const BLOCKING = new Set(['high', 'critical']);
const allowlist = JSON.parse(readFileSync(new URL('../security/npm-audit-allowlist.json', import.meta.url), 'utf8'));

function audit(app) {
  // npm audit thoát mã 1 khi có lỗ hổng; báo cáo JSON vẫn nằm trong stdout.
  let output;
  try {
    output = execFileSync('npm', ['audit', '--json'], { cwd: join(ROOT, app), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch (error) {
    if (!error.stdout) throw error;
    output = error.stdout;
  }
  const report = JSON.parse(output);
  if (report.error) throw new Error(`${app}: npm audit failed: ${report.error.summary ?? JSON.stringify(report.error)}`);
  return report;
}

/** Advisory high/critical theo mã GHSA; gói phụ thuộc vào gói lỗi (via là chuỗi) không tính lần nữa. */
function blockingAdvisories(report) {
  const found = new Map();
  for (const vulnerability of Object.values(report.vulnerabilities ?? {})) {
    for (const via of vulnerability.via) {
      if (typeof via === 'string' || !BLOCKING.has(via.severity)) continue;
      const id = via.url?.split('/').pop() || String(via.source);
      found.set(id, { pkg: via.name, severity: via.severity, title: via.title, url: via.url });
    }
  }
  return found;
}

const today = new Date().toISOString().slice(0, 10);
let failed = false;
if (!/^\d{4}-\d{2}-\d{2}$/.test(allowlist.reviewBy ?? '')) {
  console.error('npm-audit-allowlist.json: reviewBy must be YYYY-MM-DD');
  process.exit(1);
}
if (today > allowlist.reviewBy) {
  console.error(`Accepted npm audit risks expired on ${allowlist.reviewBy}. Re-check each entry, upgrade or justify again, then move reviewBy.`);
  failed = true;
}

for (const app of APPS) {
  const accepted = allowlist[app] ?? [];
  const found = blockingAdvisories(audit(app));
  const rejected = [...found].filter(([id, { pkg }]) => !accepted.some((entry) => entry.package === pkg && entry.advisories.includes(id)));
  console.log(`${app}: ${found.size} high/critical advisories, ${found.size - rejected.length} accepted, ${rejected.length} blocking`);
  for (const [id, { pkg, severity, title, url }] of rejected) console.error(`  BLOCKING ${severity} ${pkg} ${id}: ${title} (${url})`);
  for (const entry of accepted) {
    const stale = entry.advisories.filter((id) => found.get(id)?.pkg !== entry.package);
    if (stale.length) console.warn(`  note: ${entry.package} no longer reports ${stale.join(', ')}; remove them from the allowlist`);
  }
  if (rejected.length) failed = true;
}
process.exit(failed ? 1 : 0);
