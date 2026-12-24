// QU-06: sai mật khẩu 5 lần thì khóa 15 phút. Mất khoảng 15 phút vì chờ thật.
const T = require('../lib/cms.cjs');
const { check, run, api, state, clean, alerts, shot } = T;
(async () => {
  const b = await T.launch({ args: [] });
  await run('QU-06', 'chặn dò mật khẩu', async () => {
    const C = await T.profile(b);
    const p = await C.newPage();
    const u = state.users.editor2;
    const got = [];
    p.on('response', (r) => {
      if (r.url().endsWith('/auth/login') && r.request().method() === 'POST')
        got.push([r.status(), r.headers()['retry-after'] ?? null]);
    });
    const tryLogin = async (pw) => {
      const n = got.length;
      await T.signIn(p, { email: u.email, password: pw });
      for (let i = 0; i < 40 && got.length === n; i++) await p.waitForTimeout(150);
      await p.waitForTimeout(500);
      return got.at(-1);
    };
    const first = await api('POST', '/auth/login', { body: { email: u.email, password: u.password } });
    console.log('   editor2 trước khi thử:', first.status, first.msg ?? '');
    for (let i = 0; i < 5; i++) await tryLogin(`Sai-mat-khau-${i}!`);
    const six = await tryLogin(u.password);
    const t0 = Date.now();
    const say = (await alerts(p)).join() || clean(await p.locator('form').innerText());
    await shot(p, 'qu06-chan');
    check(
      'QU-06',
      'lần 6 nhập đúng vẫn bị chặn 429 kèm Retry-After',
      first.status < 300 && six[0] === 429 && Number(six[1]) > 0,
      { trước: first.status, got, say },
    );
    const E = await T.profile(b);
    await T.signedIn(E, 'editor')
      .then(() => check('QU-06', 'tài khoản editor không bị ảnh hưởng', true, ''))
      .catch((e) => check('QU-06', 'tài khoản editor không bị ảnh hưởng', false, e.message.slice(0, 200)));
    await E.close();
    const wait = Math.max(Number(six[1]) || 900, 60) * 1000;
    console.log('   chờ', Math.round(wait / 1000), 'giây');
    await T.sleep(Math.max(0, wait - 60e3 - (Date.now() - t0)));
    const early = await api('POST', '/auth/login', { body: { email: u.email, password: u.password } });
    await T.sleep(Math.max(0, wait + 5e3 - (Date.now() - t0)));
    const late = await tryLogin(u.password);
    await p.waitForTimeout(1500);
    check('QU-06', 'hết hạn chặn: đăng nhập được', late[0] < 300, {
      sớm_1_phút: early.status,
      sau: late,
      phút: +((Date.now() - t0) / 60e3).toFixed(1),
      url: p.url(),
    });
    await C.close();
  });
  await b.close();
  T.done();
  process.exit(0);
})();
