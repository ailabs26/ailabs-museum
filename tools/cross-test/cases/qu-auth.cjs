// QU-01, 03, 05, 07: đăng nhập, phiên, xác thực 2 lớp, menu theo quyền.
const U = require('../lib/browser.cjs');
const { login, state, save, check, run, shot, sleep } = U;
const { authenticator } = U.beRequire('otplib');
const onLogin = (p) =>
  p.waitForURL('**/admin/login*', { timeout: 9000 }).then(
    () => true,
    () => false,
  );
const row = (p, name) => p.getByRole('row').filter({ hasText: name });

(async () => {
  const b = await U.launch();
  const X = state.users;

  await run('QU-01', 'Đăng nhập sai', async () => {
    const ctx = await U.profile(b);
    const p = await ctx.newPage();
    const msg = async (email, password) => {
      await U.signIn(p, { email, password });
      const a = p.getByRole('alert').first();
      await a.waitFor();
      return (await a.innerText()).replace(/\s+/g, ' ').trim();
    };
    const m1 = await msg(X.khoa.email, 'Sai-mat-khau-111');
    const m2 = await msg('khong-ton-tai@example.com', 'Sai-mat-khau-111');
    check('QU-01', 'sai mật khẩu và email lạ ra cùng một câu', m1 === m2 && /Email hoặc mật khẩu không đúng/.test(m1), {
      m1,
      m2,
    });
    const ac = await U.profile(b);
    const ap = await U.signedIn(ac, 'admin');
    await ap.goto('/admin/users');
    await row(ap, X.khoa.email).getByRole('button', { name: 'Sửa' }).click();
    const d = ap.getByRole('dialog');
    await d.getByLabel('Trạng thái').first().click();
    await ap.getByRole('option', { name: 'Đã khóa' }).click();
    await d.getByRole('button', { name: 'Lưu' }).click();
    await d.waitFor({ state: 'hidden' });
    const m3 = await msg(X.khoa.email, X.khoa.password);
    await shot(p, 'qu01-khoa');
    check('QU-01', 'tài khoản khóa báo đã khóa, không vào được', /khóa|vô hiệu/i.test(m3) && p.url().includes('/login'), m3);
    await ac.close();
    await ctx.close();
  });

  await run('QU-03', 'Đổi mật khẩu và thu hồi phiên', async () => {
    const A = await U.profile(b),
      B = await U.profile(b, { userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0' });
    const a = await U.signedIn(A, 'editor2'),
      bb = await U.signedIn(B, 'editor2');
    const old = X.editor2.password,
      next = `Hoasen-${Date.now()}-29`;
    await a.goto('/admin/settings/password');
    await a.locator('input[type=password]').nth(2).waitFor();
    await a.locator('input[type=password]').nth(0).fill(old);
    await a.locator('input[type=password]').nth(1).fill(next);
    await a.locator('input[type=password]').nth(2).fill(next);
    const [ch] = await Promise.all([
      a.waitForResponse((r) => r.url().includes('/auth/change-password')),
      a.getByRole('button', { name: 'Đổi mật khẩu' }).click(),
    ]);
    if (ch.ok()) {
      X.editor2.password = next;
      save();
    }
    check('QU-03', 'đổi mật khẩu ở A thành công', ch.ok(), String(ch.status()));
    await bb.getByRole('link', { name: 'Media' }).first().click();
    check('QU-03', 'B bị đưa về đăng nhập ngay ở thao tác kế tiếp', await onLogin(bb), bb.url());
    await a.goto('/admin/exhibits');
    check(
      'QU-03',
      'A vẫn dùng được',
      (await a
        .getByRole('heading', { name: 'Hiện vật' })
        .first()
        .isVisible()
        .catch(() => false)) || (await a.waitForTimeout(1500), !a.url().includes('login')),
      a.url(),
    );
    const oldTry = await login(X.editor2.email, old);
    check('QU-03', 'mật khẩu cũ không dùng được', oldTry.status === 401, String(oldTry.status));
    await U.signIn(bb, X.editor2);
    await bb.waitForURL((u) => !u.pathname.endsWith('/login'));
    await a.goto('/admin/settings/sessions');
    await a
      .getByRole('button', { name: /^Đăng xuất Firefox/ })
      .first()
      .click();
    const dlg = a.getByRole('dialog');
    await dlg.waitFor();
    const gone = a
      .waitForResponse((r) => /\/auth\/sessions\//.test(r.url()) && r.request().method() === 'DELETE', { timeout: 5000 })
      .catch(() => null);
    await dlg.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
    const del = (await gone)?.status();
    // Đăng nhập lại đưa B về trang Media đang xem dở, nên phải bấm mục khác thì mới có thao tác thật.
    await bb.getByRole('link', { name: 'Hiện vật' }).first().click();
    check('QU-03', 'đăng xuất thiết bị B từ A có hiệu lực ngay', (await onLogin(bb)) && del === 200, { url: bb.url(), del });
    await a.reload();
    await a.waitForTimeout(1500);
    check('QU-03', 'A vẫn dùng được sau khi đăng xuất B', !a.url().includes('login'), a.url());
    await U.signIn(bb, X.editor2);
    await bb.waitForURL((u) => !u.pathname.endsWith('/login'));
    await a.goto('/admin/settings/sessions');
    await a.getByRole('button', { name: 'Đăng xuất tất cả' }).click();
    await a.getByRole('dialog').getByRole('button', { name: 'Đăng xuất tất cả' }).click();
    const ra = await onLogin(a);
    await bb.getByRole('link', { name: 'Media' }).first().click();
    const rb = await onLogin(bb);
    check('QU-03', 'Đăng xuất tất cả: cả A và B phải đăng nhập lại', ra && rb, { ra, rb });
    await A.close();
    await B.close();
  });

  await run('QU-05', 'Xác thực 2 lớp', async () => {
    const ctx = await U.profile(b);
    const p = await U.signedIn(ctx, 'mod2');
    await p.goto('/admin/settings/two-factor');
    await p.getByRole('tab', { name: 'Xác thực 2 lớp' }).waitFor();
    const [st] = await Promise.all([
      p.waitForResponse((r) => r.url().includes('/auth/2fa/setup')),
      p.getByRole('tabpanel').getByRole('button').first().click(),
    ]);
    const secret = (await st.json()).data.secret;
    const typeCode = async (label, code) => {
      await p
        .getByLabel(new RegExp(`${label}.*chữ số 1$|Chữ số 1 của`))
        .first()
        .click();
      await p.keyboard.type(code, { delay: 30 });
    };
    const wrong = (c) => (c === '000000' ? '111111' : '000000');
    await typeCode('Mã xác thực', wrong(authenticator.generate(secret)));
    await p
      .getByRole('tabpanel')
      .getByRole('button', { name: /Bật|Xác nhận/ })
      .first()
      .click()
      .catch(() => {});
    await p.waitForTimeout(900);
    const t1 = await p.locator('main').innerText();
    check(
      'QU-05',
      'thiết lập: mã sai bị từ chối',
      /không đúng|không hợp lệ|sai/i.test(t1),
      t1.replace(/\s+/g, ' ').slice(0, 300),
    );
    for (let i = 0; i < 6; i++) await p.keyboard.press('Backspace');
    await p
      .getByLabel(/chữ số 1$/)
      .first()
      .click();
    await p.keyboard.type(authenticator.generate(secret), { delay: 30 });
    const en = p.waitForResponse((r) => r.url().includes('/auth/2fa/enable') && r.ok(), { timeout: 8000 });
    await p
      .getByRole('tabpanel')
      .getByRole('button', { name: /Bật|Xác nhận/ })
      .first()
      .click({ timeout: 2500 })
      .catch(() => {});
    const body = await (await en).json();
    const codes = body.data.recoveryCodes ?? body.data;
    check('QU-05', 'mã đúng thì bật và nhận 10 mã khôi phục', codes.length === 10, String(codes.length));
    state.users.mod2.secret = secret;
    save();
    const fresh = async () => {
      const c = await U.profile(b);
      const q = await c.newPage();
      await U.signIn(q, X.mod2);
      await q.getByLabel(/Chữ số 1/).waitFor();
      return [c, q];
    };
    let [c, q] = await fresh();
    const enter = async (code) => {
      await q.getByLabel(/Chữ số 1 /).click();
      await q.keyboard.type(code, { delay: 30 });
      await q.waitForTimeout(1600);
    };
    await enter(wrong(authenticator.generate(secret)));
    check('QU-05', 'đăng nhập: mã sai không vào được', q.url().includes('/login'), q.url());
    // Chờ sang bước TOTP mới vì mã vừa dùng để bật có thể bị chặn dùng lại.
    await sleep((30 - (Math.floor(Date.now() / 1000) % 30)) * 1000 + 600);
    await enter(authenticator.generate(secret));
    check('QU-05', 'đăng nhập: mã đúng vào được', !q.url().includes('/login'), q.url());
    await c.close();
    const rec = async (code) => {
      [c, q] = await fresh();
      await q.getByRole('button', { name: /khôi phục/i }).click();
      await q.getByLabel('Mã khôi phục').fill(code);
      await q.keyboard.press('Enter');
      await q.waitForTimeout(1800);
      const ok = !q.url().includes('/login');
      return ok;
    };
    check('QU-05', 'mã khôi phục số 1 dùng được', await rec(codes[0]));
    // Phiên này tạo bộ mã mới.
    await q.goto('/admin/settings/profile');
    await q.getByRole('tab', { name: 'Xác thực 2 lớp' }).click();
    await q.getByRole('button', { name: 'Tạo mã khôi phục mới' }).click();
    const c1 = c;
    check('QU-05', 'dùng lại mã số 1 bị từ chối', !(await rec(codes[0])));
    await c.close();
    const q1 = c1.pages()[0];
    await sleep((30 - (Math.floor(Date.now() / 1000) % 30)) * 1000 + 600);
    await q1
      .getByRole('dialog')
      .getByLabel(/chữ số 1$/)
      .click();
    await q1.keyboard.type(authenticator.generate(secret), { delay: 30 });
    const rg = q1.waitForResponse((r) => r.url().includes('/2fa/recovery-codes'));
    await q1.getByRole('dialog').getByRole('button', { name: /Tạo/ }).last().click();
    const rr = await rg;
    check('QU-05', 'tạo bộ mã mới thành công', rr.ok(), String(rr.status()));
    check('QU-05', 'mã số 2 của bộ cũ vô hiệu', !(await rec(codes[1])));
    await c.close();
    const ac = await U.profile(b);
    const ap = await U.signedIn(ac, 'admin');
    await ap.goto('/admin/users');
    await ap.getByRole('button', { name: 'Tắt xác thực 2 lớp của Hai lớp thử' }).click();
    await ap.getByRole('dialog').getByRole('button', { name: 'Tắt 2FA' }).click();
    await ap.waitForTimeout(1200);
    await q1.keyboard.press('Escape');
    await q1.goto('/admin/reports');
    check('QU-05', 'admin tắt 2FA: thiết bị của người đó bị đăng xuất', await onLogin(q1), q1.url());
    const cc = await U.profile(b);
    const pp = await cc.newPage();
    await U.signIn(pp, X.mod2);
    await pp.waitForTimeout(2500);
    check('QU-05', 'lần sau chỉ cần mật khẩu', !pp.url().includes('/login'), pp.url());
    for (const z of [cc, ac, c1, ctx]) await z.close();
  });

  await run('QU-07', 'Menu và gõ thẳng đường dẫn', async () => {
    const T = { admin: [1, 1, 1, 1, 1, 1], mod: [1, 0, 1, 1, 0, 0], editor: [1, 1, 0, 0, 0, 0] };
    const G = [
      ['rooms', 'exhibits', 'posts'],
      ['media'],
      ['moderation', 'post-comments'],
      ['reports', 'audit', 'permissions'],
      ['users', 'roles', 'permission-matrix'],
      ['translations', 'api-keys', 'ai-assistant'],
    ];
    for (const role of ['admin', 'mod', 'editor']) {
      const ctx = await U.profile(b);
      const p = await U.signedIn(ctx, role);
      await p.waitForTimeout(800);
      const hrefs = await p
        .locator('nav a[href^="/admin"], aside a[href^="/admin"]')
        .evaluateAll((els) => els.map((e) => e.getAttribute('href')));
      const wrongPages = [],
        wrongMenu = [];
      for (let g = 0; g < G.length; g++)
        for (const path of G[g]) {
          await p.goto(`/admin/${path}`);
          await p
            .waitForFunction(
              () => /Không đủ quyền/.test(document.body.innerText) || document.querySelector('main h1, main h2'),
              null,
              { timeout: 9000 },
            )
            .catch(() => {});
          const denied = /Không đủ quyền/.test(await U.text(p));
          if (denied === !!T[role][g]) wrongPages.push(path);
          if (!T[role][g] && hrefs.includes(`/admin/${path}`)) wrongMenu.push(path);
        }
      check('QU-07', `${role}: 15 đường dẫn đúng bảng quyền`, !wrongPages.length, wrongPages);
      check('QU-07', `${role}: menu không có mục bị chặn (${hrefs.length} mục)`, hrefs.length > 3 && !wrongMenu.length, {
        wrongMenu,
        hrefs,
      });
      await ctx.close();
    }
  });
  await b.close();
  U.done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
