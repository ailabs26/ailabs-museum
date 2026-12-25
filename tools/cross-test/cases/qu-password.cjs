// QU-02: chính sách mật khẩu khi tạo tài khoản và khi đổi mật khẩu.
const U = require('../lib/browser.cjs');
const { api, tokenOf, state, check, step, shot } = U;
(async () => {
  const b = await U.launch();
  const ctx = await U.profile(b);
  const p = await U.signedIn(ctx, 'admin');
  const errs = (root) =>
    root
      .locator('[class*="-error"], [role="alert"]')
      .evaluateAll((els) =>
        [...new Set(els.filter((e) => e.offsetParent).map((e) => e.innerText.replace(/\s+/g, ' ').trim()))].filter(Boolean),
      );
  const token = await tokenOf('admin');
  const rows = [
    ['Abc12345', /10 ký tự/],
    ['trongdongngoclu', /chữ và (chữ )?số|cả chữ/],
    ['Password2024!', /phổ biến/],
    ['lananh-47-xyz', /email|tên/i],
    ['a1'.repeat(36) + 'b', /dài|72/],
    ['Trongdong-Ngoclu-47', null],
  ];
  await step('QU-02', 'tạo tài khoản', async () => {
    const old = (await api('GET', '/users?pageSize=100', { token })).data.filter((u) => u.email.startsWith('lananh'));
    console.log(
      'lananh có sẵn:',
      old.map((u) => u.email),
    );
    for (const u of old) await api('DELETE', `/users/${u.id}`, { token });
    let n = 0;
    for (const [pw, want] of rows) {
      const email = 'lananh@example.com';
      const a = await api('POST', '/users', { token, body: want ? { email, displayName: 'Lan Anh', password: pw } : {} });
      if (want) console.log(`  API "${pw.slice(0, 16)}" → ${a.status} ${JSON.stringify(a.errors ?? a.msg).slice(0, 200)}`);
      await p.goto('/admin/users');
      await p.getByRole('button', { name: 'Tạo tài khoản' }).click();
      const d = p.getByRole('dialog');
      await d.getByLabel('Email').fill(old.length && !want ? `lananh${Date.now() % 1000}@example.com` : email);
      await d.getByLabel('Tên hiển thị').fill('Lan Anh');
      await d.locator('input[type=password]').fill(pw);
      const resp = p
        .waitForResponse((r) => r.url().endsWith('/users') && r.request().method() === 'POST', { timeout: 3500 })
        .catch(() => null);
      await d.getByRole('button', { name: 'Lưu' }).click();
      const r = await resp;
      await p.waitForTimeout(700);
      const e = await errs(d);
      await shot(p, `qu02-${++n}`);
      if (want)
        check(
          'QU-02',
          `giao diện từ chối "${pw.slice(0, 16)}" và nói rõ lý do`,
          e.some((x) => want.test(x)),
          { server: r?.status() ?? 'FE chặn', e },
        );
      else
        check('QU-02', 'chấp nhận mật khẩu mạnh', r?.status() === 201, {
          s: r?.status(),
          body: r && (await r.text()).slice(0, 300),
          e,
        });
    }
  });
  await step('QU-02', 'đổi mật khẩu', async () => {
    for (const [pw, want] of [
      ['Abc12345', /10 ký tự/],
      ['Password2024!', /phổ biến/],
    ]) {
      await p.goto('/admin/settings/password');
      await p.locator('input[type=password]').nth(2).waitFor();
      const f = p.locator('input[type=password]');
      await f.nth(0).fill(state.users.admin.password);
      await f.nth(1).fill(pw);
      await f.nth(2).fill(pw);
      const resp = p.waitForResponse((r) => r.url().includes('/change-password'), { timeout: 3500 }).catch(() => null);
      await p.getByRole('button', { name: 'Đổi mật khẩu' }).click();
      const r = await resp;
      await p.waitForTimeout(600);
      const e = await errs(p.locator('body'));
      check(
        'QU-02',
        `đổi mật khẩu từ chối "${pw}" và nói rõ lý do`,
        e.some((x) => want.test(x)),
        { server: r?.status() ?? 'FE chặn', e },
      );
    }
  });
  await b.close();
  U.done();
})();
