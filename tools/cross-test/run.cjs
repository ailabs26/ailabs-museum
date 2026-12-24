// Chạy các ca cross-test trên môi trường do stack.cjs dựng.
//   node tools/cross-test/run.cjs                  chạy hết (khoảng 1 giờ)
//   node tools/cross-test/run.cjs --nhanh          bỏ hai ca phải chờ 15 phút (QU-04, QU-06)
//   node tools/cross-test/run.cjs TH-06 QU-12      chỉ các ca này
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

/** Thứ tự có ý nghĩa: ca sau dùng dữ liệu của ca trước; limits gỡ bài viết nên phải sau qu-outage. */
const SCRIPTS = [
  ['qu-api', ['QU-08', 'QU-09', 'QU-10', 'QU-11']],
  ['qu-auth', ['QU-01', 'QU-03', 'QU-05', 'QU-07']],
  ['qu-password', ['QU-02']],
  ['qu-web', ['QU-09', 'QU-12', 'QU-13', 'QU-14', 'QU-16']],
  ['qu-locales', ['QU-15']],
  ['ti-media', ['TI-01', 'TI-02', 'TI-03', 'TI-04']],
  ['ti-edit', ['TI-05', 'TI-06', 'TI-07']],
  ['ti-review', ['TI-08', 'TI-09', 'TI-10']],
  ['ti-lifecycle', ['TI-11', 'TI-12', 'TI-13']],
  ['th-move', ['TH-01', 'TH-02', 'TH-03']],
  ['th-select', ['TH-06', 'TH-07']],
  ['th-tour', ['TH-08']],
  ['th-render', ['TH-09', 'TH-12']],
  ['th-posts', ['TH-13', 'TH-15', 'TH-16']],
  ['te-ops', ['TE-01', 'TE-02', 'TE-03', 'TE-04', 'TE-06', 'TE-08']],
  ['qu-outage', ['QU-17']],
  ['limits', ['TE-07', 'TH-17', 'TI-13', 'TH-13']],
  ['qu-session', ['QU-04']],
  ['qu-lockout', ['QU-06']],
];
const SLOW = ['QU-04', 'QU-06'];
/** Ca cần dữ liệu do ca khác tạo ra. */
const NEEDS = { 'TI-04': 'TI-01', 'TI-11': 'TI-09', 'TH-15': 'TH-13', 'TE-07': 'TE-06', 'QU-17': 'TH-13' };

const DATA = path.join(__dirname, '.data');
const RESULTS = path.join(DATA, 'results.jsonl');
const known = new Set(SCRIPTS.flatMap(([, ids]) => ids));
const args = process.argv.slice(2);
const asked = args.filter((a) => !a.startsWith('--'));
const unknown = asked.filter((id) => !known.has(id));
if (unknown.length) {
  console.error(`Không có ca: ${unknown.join(', ')}. Các ca có: ${[...known].sort().join(' ')}`);
  process.exit(1);
}
if (!fs.existsSync(path.join(DATA, 'stack.json'))) {
  console.error('Chưa có môi trường test. Chạy trước ở cửa sổ khác: node tools/cross-test/stack.cjs');
  process.exit(1);
}
const wanted = new Set(asked.length ? asked : [...known].filter((id) => !args.includes('--nhanh') || !SLOW.includes(id)));
for (const id of wanted) if (NEEDS[id] && asked.length) wanted.add(NEEDS[id]);

const node = (file, ids = []) => spawnSync(process.execPath, [path.join(__dirname, file), ...ids], { stdio: 'inherit' }).status;
if (!fs.existsSync(path.join(DATA, 'state.json')) && node('setup.cjs') !== 0) process.exit(1);

const from = fs.existsSync(RESULTS) ? fs.readFileSync(RESULTS, 'utf8').length : 0;
const crashed = [];
for (const [name, ids] of SCRIPTS) {
  const mine = ids.filter((id) => wanted.has(id));
  if (!mine.length) continue;
  console.log(`\n=== ${name}: ${mine.join(' ')}`);
  if (node(`cases/${name}.cjs`, mine) !== 0) crashed.push(name);
}

const rows = (fs.existsSync(RESULTS) ? fs.readFileSync(RESULTS, 'utf8').slice(from) : '')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
console.log('\n=== Kết quả');
for (const id of [...wanted].sort()) {
  const mine = rows.filter((r) => r.id === id);
  const bad = mine.filter((r) => !r.ok);
  console.log(
    `${!mine.length ? 'CHƯA CHẠY' : bad.length ? 'FAIL' : 'PASS'}  ${id}  (${mine.length - bad.length}/${mine.length} điểm)`,
  );
  for (const r of bad) console.log(`        - ${r.name}`);
}
if (crashed.length) console.log(`Script dừng giữa chừng: ${crashed.join(', ')}`);
process.exit(crashed.length || rows.some((r) => !r.ok) ? 1 : 0);
