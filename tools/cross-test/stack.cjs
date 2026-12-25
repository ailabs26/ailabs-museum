// Dựng một bản riêng của web để test: PostgreSQL trong Docker, back-end, front-end, hộp thư giả, kho mô hình giả.
// Mọi thứ nằm trong .data/ và chỉ nghe ở máy này. KHÔNG đọc back-end/.env nên không thể chạm vào DB dùng chung.
//   node tools/cross-test/stack.cjs        dựng và giữ chạy (Ctrl+C để tắt)
//   node tools/cross-test/stack.cjs down   tắt từ cửa sổ khác, hoặc dọn khi lần trước bị tắt ngang
const { spawn, spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const REPO = path.resolve(__dirname, '..', '..');
const BE = path.join(REPO, 'back-end');
const FE = path.join(REPO, 'front-end');
const DATA = path.join(__dirname, '.data');
const RUN = path.join(DATA, 'back-end');
const WEB_DIST = path.join(DATA, 'web');
const CONTAINER = 'aura-cross-test';
const PORT = { db: 55433, api: 3101, web: 5273, smtp: 2525, storage: 55440, control: 3199 };
const API = `http://localhost:${PORT.api}/api`;
const WEB = `http://localhost:${PORT.web}`;
const CONTROL = `http://127.0.0.1:${PORT.control}`;
const secret = () => crypto.randomBytes(24).toString('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Chạy một lệnh tới khi xong; lỗi thì dừng hẳn vì các bước sau đều cần bước trước. */
function must(label, cmd, args, opts = {}) {
  console.log(`• ${label}`);
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1e8, ...opts });
  if (r.status !== 0) throw new Error(`${label} lỗi:\n${(r.error?.message ?? '') + r.stdout + r.stderr}`.slice(-3000));
}
const removeContainer = () => spawnSync('docker', ['rm', '-f', CONTAINER], { stdio: 'ignore' });

async function waitFor(label, test, seconds) {
  for (let i = 0; i < seconds * 2; i++) {
    if (await test()) return;
    await sleep(500);
  }
  throw new Error(`${label}: chờ ${seconds} giây vẫn chưa sẵn sàng`);
}
const responds = (url) =>
  fetch(url).then(
    (r) => r.ok,
    () => false,
  );

async function up() {
  if (await responds(`${API}/health`)) throw new Error(`Cổng ${PORT.api} đang có chương trình khác. Tắt nó trước.`);
  fs.rmSync(DATA, { recursive: true, force: true });
  fs.mkdirSync(RUN, { recursive: true });

  const dbPassword = secret();
  const admin = { email: 'qa.admin@example.com', password: `Sonmai-${secret().slice(0, 10)}-83` };
  // Không kế thừa biến của máy (trừ biến hệ thống) để khóa thật của người chạy không lọt vào.
  const system = Object.fromEntries(
    Object.entries(process.env).filter(([k]) =>
      /^(path|pathext|systemroot|windir|temp|tmp|home|userprofile|appdata|localappdata|comspec)$/i.test(k),
    ),
  );
  const beEnv = {
    ...system,
    NODE_PATH: path.join(BE, 'node_modules'),
    NODE_ENV: 'development',
    PORT: String(PORT.api),
    FRONTEND_ORIGIN: WEB,
    DATABASE_URL: `postgresql://postgres:${dbPassword}@127.0.0.1:${PORT.db}/aura_qa`,
    DATABASE_SSL: 'false',
    JWT_ACCESS_SECRET: secret(),
    TOTP_ENCRYPTION_KEY: secret(),
    MEDIA_URL_SIGNING_SECRET: secret(),
    MEDIA_PUBLIC_BASE_URL: `http://localhost:${PORT.api}`,
    MEDIA_STORAGE_DRIVER: 'local',
    MEDIA_ORPHAN_CLEANUP: 'off',
    SUPABASE_URL: `http://127.0.0.1:${PORT.storage}`,
    SUPABASE_SECRET_KEY: secret(),
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(PORT.smtp),
    MAIL_FROM: 'Aura QA <no-reply@example.com>',
    SEED_ADMIN_EMAIL: admin.email,
    SEED_ADMIN_PASSWORD: admin.password,
  };
  const feEnv = {
    ...system,
    VITE_API_BASE_URL: API,
    VITE_MEDIA_BASE_URL: `http://localhost:${PORT.api}/media`,
    VITE_PUBLIC_SITE_URL: WEB,
  };
  const inRun = { cwd: RUN, env: beEnv };
  const vite = path.join(FE, 'node_modules', 'vite', 'bin', 'vite.js');

  removeContainer();
  must('PostgreSQL', 'docker', [
    'run',
    '-d',
    '--rm',
    '--name',
    CONTAINER,
    '-p',
    `127.0.0.1:${PORT.db}:5432`,
    '-e',
    `POSTGRES_PASSWORD=${dbPassword}`,
    '-e',
    'POSTGRES_DB=aura_qa',
    'postgres:16-alpine',
  ]);
  // -h 127.0.0.1: máy chủ tạm lúc khởi tạo chỉ nghe socket, nên không bị nhầm là đã sẵn sàng.
  await waitFor('PostgreSQL', () => spawnSync('docker', ['exec', CONTAINER, 'pg_isready', '-h', '127.0.0.1']).status === 0, 60);

  must('Build back-end', process.execPath, [
    path.join(BE, 'node_modules', 'typescript', 'bin', 'tsc'),
    '-p',
    BE,
    '--outDir',
    path.join(RUN, 'dist'),
  ]);
  must(
    'Migration',
    process.execPath,
    [
      path.join(BE, 'node_modules', 'typeorm', 'cli.js'),
      'migration:run',
      '-d',
      path.join(RUN, 'dist', 'config', 'data-source.js'),
    ],
    inRun,
  );
  must('Seed', process.execPath, [path.join('dist', 'database', 'seeds', 'seed.js')], inRun);
  must('Build front-end', process.execPath, [vite, 'build', '--outDir', WEB_DIST, '--emptyOutDir'], { cwd: FE, env: feEnv });

  require('./fakes/smtp.cjs').listen(PORT.smtp, path.join(DATA, 'mails'));
  require('./fakes/storage.cjs').listen(PORT.storage, path.join(RUN, 'public', 'media'));

  const log = fs.openSync(path.join(DATA, 'back-end.log'), 'a');
  let api;
  const startApi = () => {
    api = spawn(process.execPath, [path.join('dist', 'main.js')], { ...inRun, stdio: ['ignore', log, log] });
  };
  startApi();
  const web = spawn(
    process.execPath,
    [vite, 'preview', '--outDir', WEB_DIST, '--host', 'localhost', '--port', String(PORT.web), '--strictPort'],
    {
      cwd: FE,
      env: feEnv,
      stdio: ['ignore', log, log],
    },
  );
  const stop = () => {
    api.kill();
    web.kill();
    removeContainer();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  // QU-17 cần tắt hẳn rồi bật lại API trong lúc trình duyệt đang mở.
  http
    .createServer((req, res) => {
      if (req.method !== 'POST') return res.writeHead(405).end();
      res.end('ok');
      if (req.url === '/api/stop') api.kill();
      if (req.url === '/api/start') startApi();
      if (req.url === '/shutdown') stop();
    })
    .listen(PORT.control, '127.0.0.1');

  await waitFor('Back-end', () => responds(`${API}/health`), 60);
  await waitFor('Front-end', () => responds(WEB), 30);
  // Các script test chỉ đọc địa chỉ từ file này, nên không thể trỏ nhầm sang web khác.
  fs.writeFileSync(path.join(DATA, 'stack.json'), JSON.stringify({ API, WEB, CONTROL, admin }, null, 1));
  console.log(`\nSẵn sàng: ${WEB}. Mở cửa sổ khác và chạy: node tools/cross-test/run.cjs`);
}

if (process.argv[2] === 'down') {
  fetch(`${CONTROL}/shutdown`, { method: 'POST' })
    .catch(() => {})
    .then(() => {
      removeContainer();
      console.log('Đã tắt.');
    });
} else {
  up().catch((e) => {
    console.error(e.message);
    removeContainer();
    process.exit(1);
  });
}
