// QU-04: để form thật hơn 15 phút (không giả lập giờ), rồi lưu; sau đó tải lại 3 tab cùng lúc.
const U = require('../lib/browser.cjs');
const { check, step, shot, api, tokenOf, state } = U;
const WAIT = Number(process.env.WAIT_MS || 15.7 * 60_000);
(async () => {
  const b = await U.launch();
  const ctx = await U.profile(b);
  const p = await U.signedIn(ctx, 'editor');
  await step('QU-04', 'hết hạn token', async () => {
    const name = `QA-QU-Hết hạn ${Date.now() % 100000}`;
    await p.goto('/admin/exhibits');
    await p.getByRole('button', { name: 'Thêm hiện vật' }).click();
    const d = p.getByRole('dialog');
    await d.getByRole('textbox', { name: 'Phòng trưng bày' }).click();
    await p.getByRole('option').filter({ hasText: 'QA Phòng Đông Sơn' }).first().click();
    await d.getByRole('textbox', { name: 'Tên hiện vật (Tiếng Việt)' }).fill(name);
    await d.getByRole('textbox', { name: 'Mô tả hiện vật (Tiếng Việt)' }).fill('Phần nhập trước khi hết hạn.');
    console.log('bắt đầu chờ', new Date().toLocaleTimeString());
    ctx.log.status.length = 0;
    await p.waitForTimeout(WAIT);
    console.log('hết chờ', new Date().toLocaleTimeString(), 'gọi API trong lúc chờ:', ctx.log.status.length);
    // Token có thể được gia hạn ngay trong lúc chờ (chuông thông báo gọi API) hoặc lúc lưu: tính cả hai.
    const waited = ctx.log.status.map((x) => x.join(' '));
    const kept = await d.getByRole('textbox', { name: 'Tên hiện vật (Tiếng Việt)' }).inputValue();
    check('QU-04', 'dữ liệu đang nhập còn nguyên sau hơn 15 phút', kept === name, kept);
    await d.getByRole('textbox', { name: 'Tên hiện vật (Tiếng Anh)' }).fill('Typed after expiry');
    ctx.log.status.length = 0;
    await d.getByRole('button', { name: 'Tạo bản nháp' }).click();
    await p.waitForTimeout(4000);
    await shot(p, 'qu04-luu');
    const calls = [...waited, ...ctx.log.status.map((x) => x.join(' '))];
    check(
      'QU-04',
      'token đã hết hạn thật (có 401) rồi tự gia hạn và lưu được',
      calls.some((c) => c.startsWith('401 ')) &&
        calls.some((c) => /^20\d POST \/auth\/refresh/.test(c)) &&
        calls.some((c) => /^201 POST \/admin\/exhibits/.test(c)),
      calls,
    );
    const l = (await api('GET', `/admin/exhibits?pageSize=100`, { token: await tokenOf('editor') })).data;
    const it = (l.items ?? l).find((x) => JSON.stringify(x).includes(name));
    check(
      'QU-04',
      'bản nháp lưu đủ phần nhập trước và sau',
      !!it && JSON.stringify(it).includes('Typed after expiry'),
      it ? 'có' : 'không thấy',
    );
  });
  await step('QU-04', '3 tab', async () => {
    const tabs = [p, await ctx.newPage(), await ctx.newPage()];
    for (const t of tabs) {
      await t.goto('/admin/exhibits');
      await t.waitForTimeout(1200);
    }
    for (let k = 1; k <= 3; k++) {
      ctx.log.status.length = 0;
      await Promise.all(tabs.map((t) => t.reload()));
      await p.waitForTimeout(3500);
      const urls = tabs.map((t) => new URL(t.url()).pathname);
      check(
        'QU-04',
        `tải lại 3 tab cùng lúc, lần ${k}: không tab nào bị văng`,
        urls.every((u) => u === '/admin/exhibits'),
        { urls, refresh: ctx.log.status.filter((x) => x[2].includes('refresh')).map((x) => x[0]) },
      );
    }
  });
  await b.close();
  U.done();
})();
