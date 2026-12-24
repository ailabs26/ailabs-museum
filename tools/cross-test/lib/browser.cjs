// Điều khiển trình duyệt thật (Edge/Chromium) qua Playwright.
const L = require('./core.cjs');
const pw = L.feRequire('@playwright/test');
const shots = L.path.join(L.DATA, 'shots');
L.fs.mkdirSync(shots, { recursive: true });
/** QA_CHANNEL=chrome để dùng Chrome; QA_XEM=1 để nhìn trình duyệt chạy. */
const CHANNEL = process.env.QA_CHANNEL || 'msedge';
const WEBGL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
async function launch(opts = {}) {
  return pw.chromium.launch({ channel: CHANNEL, headless: !process.env.QA_XEM, args: opts.args ?? WEBGL, ...opts });
}
/** Ngữ cảnh mới = một profile trình duyệt riêng. Ghi lại lỗi 5xx và lỗi JS. */
async function profile(browser, opts = {}) {
  const ctx = await browser.newContext({
    baseURL: L.WEB,
    viewport: { width: 1366, height: 820 },
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    acceptDownloads: true,
    ...opts,
  });
  ctx.setDefaultTimeout(12000);
  ctx.log = { http5xx: [], pageErrors: [], status: [] };
  ctx.on('response', (r) => {
    if (r.url().includes('/api/')) ctx.log.status.push([r.status(), r.request().method(), r.url().split('/api')[1]]);
    if (r.status() >= 500) ctx.log.http5xx.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
  ctx.on('page', (p) => p.on('pageerror', (e) => ctx.log.pageErrors.push(e.message.slice(0, 200))));
  return ctx;
}
async function signIn(page, user) {
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(user.email);
  await page.locator('input[type="password"]').first().fill(user.password);
  await page.keyboard.press('Enter');
}
async function signedIn(ctx, role) {
  const page = await ctx.newPage();
  await signIn(page, L.state.users[role]);
  await page.waitForURL((u) => u.pathname.startsWith('/admin') && !u.pathname.endsWith('/login'));
  return page;
}
const shot = (page, name) => page.screenshot({ path: L.path.join(shots, `${name}.png`) }).catch(() => {});
const text = (page) => page.locator('body').innerText();
/** Chạy một ca; lỗi script không làm dừng các ca sau nhưng ca đó tính là không đạt. */
async function step(id, name, fn) {
  try {
    await fn();
  } catch (e) {
    console.log(`ERR  ${id} ${name} :: ${e.message.split('\n').slice(0, 6).join(' | ').slice(0, 600)}`);
    L.check(id, `script chạy trọn ca "${name}"`, false, e.message);
    L.fs.appendFileSync(L.path.join(L.DATA, 'errors.log'), `${id} ${name}\n${e.stack}\n\n`);
  }
}
/** Như step, nhưng bỏ qua khi người chạy chỉ định ca khác: node cases/x.cjs QU-12. */
const only = process.argv.slice(2);
const run = async (id, name, fn) => {
  if (!only.length || only.includes(id)) await step(id, name, fn);
};
module.exports = { ...L, CHANNEL, run, launch, profile, signIn, signedIn, shot, text, step, pw };
