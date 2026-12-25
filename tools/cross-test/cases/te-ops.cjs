// TE-01, 02, 03, 04, 06, 08: dashboard, audit, phòng, khóa đối tác, bản dịch.
const T = require('../lib/cms.cjs');
const { state, check, run, shot, settle, clean, alerts, create, submit, publish, fullBody, api, tokenOf, fs, path } = T;
const stamp = Date.now() % 100000;
const total = async (url, role = 'admin') => {
  const r = await api('GET', url, { token: await tokenOf(role) });
  return r.json?.meta?.total ?? r.data?.total ?? r.data?.meta?.total ?? (r.data?.items ?? r.data)?.length;
};
(async () => {
  const b = await T.launch({ args: ['--ignore-gpu-blocklist'] });

  await run('TE-01', 'số liệu dashboard', async () => {
    const c = await T.profile(b);
    const p = await T.signedIn(c, 'admin');
    const read = async () => {
      await p.goto('/admin');
      await settle(p);
      await p.waitForTimeout(1200);
      const t = clean(await p.locator('main').innerText());
      const n = (l) => Number(t.match(new RegExp(`${l}\\s*(\\d+)`, 'i'))?.[1]);
      return {
        phòng: n('Phòng trưng bày'),
        hiện_vật: n('Hiện vật'),
        chờ_duyệt: n('Chờ duyệt'),
        báo_cáo_mở: n('Báo cáo mở'),
        nháp: Number(t.match(/(\d+) bản nháp đang/)?.[1]),
      };
    };
    const ov = async () => (await api('GET', '/admin/stats/overview', { token: await tokenOf('admin') })).data;
    const ch = async () => (await api('GET', '/admin/stats/charts', { token: await tokenOf('admin') })).data;
    const d0 = await read();
    await shot(p, 'te01');
    const cnt = {
      phòng: await total('/admin/rooms?pageSize=1'),
      hiện_vật: await total('/admin/exhibits?pageSize=1'),
      chờ_duyệt: await total('/moderation/queue?pageSize=1'),
      báo_cáo_mở: await total('/reports?pageSize=1&status=open'),
    };
    console.log('   danh sách:', cnt, 'dashboard:', d0);
    check(
      'TE-01',
      'số trên Dashboard khớp danh sách',
      ['phòng', 'hiện_vật', 'chờ_duyệt', 'báo_cáo_mở'].every((k) => d0[k] === cnt[k]),
      { d0, cnt },
    );
    const c0 = JSON.stringify(await ch());
    const r = await api('POST', '/public/reports', {
      body: { exhibitId: state.exhibits.thap.id, category: 'typo', message: `QA-TE báo cáo ${stamp}` },
    });
    await create(fullBody('b', 4, `QA-TE-Nháp ${stamp}`, 'Draft'));
    const d1 = await read();
    const c1 = JSON.stringify(await ch());
    check(
      'TE-01',
      'gửi 1 báo cáo và tạo 1 nháp: báo cáo mở +1, hiện vật +1, nháp +1',
      r.status === 201 && d1.báo_cáo_mở === d0.báo_cáo_mở + 1 && d1.hiện_vật === d0.hiện_vật + 1 && d1.nháp === d0.nháp + 1,
      { d0, d1 },
    );
    const last = (s) => {
      const x = JSON.parse(s);
      const k = Object.keys(x).find((y) => (Array.isArray(x[y]) && x[y][0]?.date) || /activity|daily/i.test(y));
      return k ? x[k].at(-1) : null;
    };
    const l0 = last(c0),
      l1 = last(c1);
    console.log('   biểu đồ hôm nay:', l0, l1);
    check(
      'TE-01',
      'biểu đồ hôm nay tăng tương ứng, đúng ngày Việt Nam',
      !!l1 &&
        JSON.stringify(l0) !== JSON.stringify(l1) &&
        JSON.stringify(l1).includes(new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })),
      { l0, l1 },
    );
    await c.close();
  });

  await run('TE-02', 'audit ghi đủ', async () => {
    const t0 = new Date(Date.now() - 2000);
    const ad = await tokenOf('admin');
    const bad = await api('POST', '/auth/login', { body: { email: state.users.mod2.email, password: 'Sai-mat-khau-QA-1' } });
    const rm = await api('POST', '/admin/rooms', {
      token: ad,
      body: { name: `QA-TE-Audit ${stamp}`, slug: `qa-te-audit-${stamp}`, description: 'x' },
    });
    const rid = rm.data.id;
    const up = await api('PATCH', `/admin/rooms/${rid}`, { token: ad, body: { description: 'đã sửa' } });
    const roles = (await api('GET', '/roles', { token: ad })).data;
    const list = roles.items ?? roles;
    const mr = list.find((x) => x.name === 'moderator' || x.code === 'moderator' || /mod/i.test(x.name));
    const det = (await api('GET', `/roles/${mr.id}`, { token: ad })).data ?? mr;
    const perms = (det.permissions ?? mr.permissions).map((x) => x.code ?? x.key ?? x.name ?? x);
    let rr = await api('PUT', `/roles/${mr.id}/permissions`, { token: ad, body: { permissions: perms.slice(0, -1) } });
    if (rr.status === 404) rr = await api('PATCH', `/roles/${mr.id}`, { token: ad, body: { permissions: perms.slice(0, -1) } });
    console.log('   đổi quyền:', rr.status, rr.msg);
    const back =
      rr.status < 300
        ? (await api('PUT', `/roles/${mr.id}/permissions`, { token: ad, body: { permissions: perms } })).status < 300 ||
          (await api('PATCH', `/roles/${mr.id}`, { token: ad, body: { permissions: perms } })).status < 300
        : null;
    const k = (
      await api('POST', '/partner-api-keys', {
        token: ad,
        body: {
          partnerName: `QA-TE ${stamp}`,
          label: 'audit',
          scopes: ['rooms:read'],
          expiresInDays: 1,
          rateLimitPerMinute: 5,
        },
      })
    ).data;
    const kid = k.id ?? k.apiKey?.id ?? k.record?.id;
    const secret = JSON.stringify(k)
      .match(/"([A-Za-z0-9_.-]{30,})"/g)
      ?.map((x) => x.slice(1, -1))
      .find((x) => !/^[0-9a-f-]{36}$/.test(x));
    await api('POST', `/partner-api-keys/${kid}/revoke`, { token: ad });
    const ex = await create(fullBody(await T.tempRoom('nhật ký'), 0, `QA-TE-Audit HV ${stamp}`, 'Audit'));
    await submit(ex.id);
    const pub = await publish(ex.id, 'admin');
    console.log('   xuất bản:', pub.status, pub.msg);
    await T.sleep(500);
    const a = (await api('GET', '/audit?pageSize=60', { token: ad })).data;
    const rows = (a.items ?? a).filter((x) => new Date(x.occurredAt) >= t0);
    const acts = rows.map((x) => [x.action, x.resourceType, x.actor?.email ?? x.actorEmail ?? x.actorId, x.resourceId]);
    console.log(acts.map((x) => '   ' + x.join(' | ')).join('\n'));
    const has = (re, id) => rows.some((x) => re.test(x.action) && (!id || x.resourceId === id));
    const need = {
      'đăng nhập sai': has(/login.*fail|fail.*login|access.*(denied|login)|login/i),
      'tạo phòng': has(/room\.create/, rid),
      'sửa phòng': has(/room\.update/, rid),
      'đổi quyền (2 lần)': rows.filter((x) => /role\./.test(x.action)).length >= 2,
      'tạo khóa': has(/key.*create/),
      'thu hồi khóa': has(/revoke/),
      'xuất bản': has(/publish/),
    };
    check(
      'TE-02',
      'mỗi việc có một dòng audit',
      bad.status === 401 && up.status < 300 && Object.values(need).every(Boolean),
      need,
    );
    let leak = [];
    for (const x of rows) {
      const s = JSON.stringify((await api('GET', `/audit/${x.id}`, { token: ad })).data);
      if (/Sai-mat-khau-QA-1|eyJ[A-Za-z0-9_-]{10,}|passwordHash|"password":"[^*\[]/.test(s) || (secret && s.includes(secret)))
        leak.push(x.action);
    }
    check('TE-02', 'chi tiết audit không có mật khẩu, token, khóa đầy đủ', !leak.length && !!secret, {
      leak,
      có_khóa_để_so: !!secret,
    });
    const c = await T.profile(b);
    const p = await T.signedIn(c, 'admin');
    await p.goto('/admin/audit');
    await settle(p);
    await p.waitForTimeout(800);
    const row = p
      .getByRole('row')
      .filter({ hasText: /room\.create|Tạo phòng/ })
      .first();
    const rt = clean(await row.innerText());
    await shot(p, 'te02');
    const it = rows.find((x) => /room\.create/.test(x.action));
    const vn = new Date(it.occurredAt).toLocaleTimeString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
    });
    const bt = (await p.locator('main').getByRole('button').allInnerTexts()).join(' ');
    check('TE-02', 'dòng audit đúng giờ Việt Nam, không có nút sửa/xóa', rt.includes(vn) && !/Sửa|Xóa/.test(bt), { rt, vn });
    await c.close();
    if (rr.status < 300 && !back) console.log('!!! chưa trả lại quyền moderator');
  });

  await run('TE-03', 'lọc và xuất audit', async () => {
    const ad = await tokenOf('admin');
    const me = (await api('GET', '/auth/me', { token: ad })).data;
    const uid = me.id ?? me.user?.id;
    const c = await T.profile(b);
    const p = await T.signedIn(c, 'admin');
    const urls = [];
    p.on('request', (r) => /\/audit(\?|\/export)/.test(r.url()) && urls.push(decodeURIComponent(r.url().split('/api')[1])));
    await p.goto('/admin/audit');
    await settle(p);
    await p.getByRole('textbox', { name: 'Đối tượng' }).click();
    await p.getByRole('option', { name: 'Phòng trưng bày' }).click();
    await p.getByRole('textbox', { name: 'Actor ID' }).fill(uid);
    await p.waitForTimeout(900);
    await p.getByLabel('Khoảng thời gian').first().click();
    await p.waitForTimeout(400);
    const day = p.locator('[data-today]').first();
    await day.click();
    await p.waitForTimeout(200);
    await day.click();
    await p.waitForTimeout(1800);
    await p.keyboard.press('Escape');
    await shot(p, 'te03');
    console.log('   yêu cầu cuối:', urls.at(-1));
    const rows = p.locator('main tbody tr');
    const n = await rows.count();
    const txt = (await rows.allInnerTexts()).map(clean);
    check(
      'TE-03',
      'lọc loại + người + hôm nay: việc vừa làm còn trong danh sách, chỉ có đối tượng phòng',
      n > 0 && /resourceType=room/.test(urls.at(-1)) && /from|to/i.test(urls.at(-1)) && txt.some((x) => /create|Tạo/i.test(x)),
      { n, u: urls.at(-1), mẫu: txt[0] },
    );
    const last = urls.at(-1);
    const api1 = await api('GET', last, { token: ad });
    const tot = api1.json.meta?.total ?? (api1.data.items ?? api1.data).length;
    const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Xuất CSV/ }).click()]);
    const f = path.join(T.FILES, 'audit.csv');
    await dl.saveAs(f);
    const raw = fs.readFileSync(f);
    const lines = raw
      .toString('utf8')
      .replace(/^\uFEFF/, '')
      .trim()
      .split(/\r?\n(?=")/);
    console.log('   CSV:', lines[0]?.slice(0, 200));
    check(
      'TE-03',
      'CSV chỉ chứa dữ liệu đã lọc, có BOM UTF-8 (chưa mở bằng Excel)',
      raw[0] === 0xef && lines.length - 1 === tot && lines.slice(1).every((x) => /"?room"?/.test(x)),
      { dòng: lines.length - 1, tổng: tot },
    );
    const ids = (api1.data.items ?? api1.data).length;
    await p.keyboard.press('Escape');
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.locator('label').filter({ hasText: 'Dòng thời gian' }).first().click({ force: true });
    await p.waitForTimeout(1200);
    await shot(p, 'te03-timeline');
    const tl = clean(await p.locator('main').innerText());
    const cnt = await p.locator('main [class*="Timeline-item"], main [class*="itemBody"]').count();
    check('TE-03', 'dòng thời gian cùng dữ liệu với bảng', cnt === n || (tl.match(/room\./g) ?? []).length >= n, {
      bảng: n,
      dòng_thời_gian: cnt,
      api: ids,
    });
    await c.close();
  });

  await run('TE-04', 'quản lý phòng', async () => {
    const c = await T.profile(b);
    const p = await T.signedIn(c, 'admin');
    const G = await T.profile(b);
    const g = await G.newPage();
    await p.goto('/admin/rooms');
    await settle(p);
    const name = `QA-TE-Phòng Đông Sơn ${stamp}`;
    const slug = `qa-te-phong-dong-son-${stamp}`;
    const open = async () => {
      await p
        .getByRole('button', { name: /Thêm phòng|Tạo phòng/ })
        .first()
        .click();
      const d = p.getByRole('dialog');
      await d.waitFor();
      return d;
    };
    const save = async (d) => {
      const w = p
        .waitForResponse((r) => /admin\/rooms/.test(r.url()) && r.request().method() !== 'GET', { timeout: 2500 })
        .catch(() => null);
      await d.locator('button[type=submit]').click();
      const r = await w;
      await p.waitForTimeout(700);
      return r?.status();
    };
    let d = await open();
    await d.getByLabel('Tên phòng').fill(name);
    await p.waitForTimeout(300);
    const auto = await d.getByLabel(/Slug/).inputValue();
    const s1 = await save(d);
    check('TE-04', 'slug tự tạo không dấu, tạo được phòng', auto === slug && s1 === 201, { auto, s1 });
    d = await open();
    await d.getByLabel('Tên phòng').fill('QA-TE-Trùng');
    await d.getByLabel(/Slug/).fill(slug);
    const s2 = await save(d);
    const a2 = (await alerts(p)).join(' | ');
    check('TE-04', 'trùng slug: báo đã được sử dụng', s2 === 409 && /đã được sử dụng|đã tồn tại|đã dùng/i.test(a2), { s2, a2 });
    await d.getByLabel(/Slug/).fill('Phòng 1!');
    const s3 = await save(d);
    const a3 = (await alerts(d)).join(' | ');
    check('TE-04', 'slug "Phòng 1!" bị chặn', !(s3 < 300) && a3.length > 0, { s3, a3 });
    await d.getByRole('button', { name: 'Hủy' }).click();
    await p.waitForTimeout(500);
    const row = () => p.getByRole('row').filter({ hasText: slug }).first();
    await p.getByPlaceholder(/Tìm theo tên phòng/).fill(slug);
    await p.waitForTimeout(1200);
    await row().getByRole('button', { name: 'Sửa' }).click();
    d = p.getByRole('dialog');
    await d.waitFor();
    const sf = d.getByLabel(/Slug/);
    const lock = (await sf.isDisabled()) || (await sf.getAttribute('readonly')) !== null;
    const rid = (await api('GET', `/admin/rooms?q=${slug}`, { token: await tokenOf('admin') })).data;
    const id = (rid.items ?? rid).find((x) => x.slug === slug).id;
    const ps = await api('PATCH', `/admin/rooms/${id}`, { token: await tokenOf('admin'), body: { slug: 'doi-slug-qa' } });
    const after = (await api('GET', `/admin/rooms/${id}`, { token: await tokenOf('admin') })).data.slug;
    check('TE-04', 'không sửa được slug sau khi tạo', lock && after === slug, { khóa_ô: lock, api: ps.status, after });
    const arch = async (label) => {
      await d.getByRole('textbox', { name: 'Trạng thái hoạt động' }).click();
      await p.getByRole('option', { name: label }).click();
      return save(d);
    };
    const s4 = await arch('Đã lưu trữ');
    await g.goto(`/collection?room=${slug}`);
    await settle(g);
    await g.waitForTimeout(700);
    const pubA = (await api('GET', '/rooms')).data.some((x) => x.slug === slug);
    const one = (await api('GET', `/rooms/${slug}`)).status;
    await shot(g, 'te04-luu-tru');
    await row().getByRole('button', { name: 'Sửa' }).click();
    d = p.getByRole('dialog');
    await d.waitFor();
    const s5 = await arch('Đang hoạt động');
    const pubB = (await api('GET', '/rooms')).data.some((x) => x.slug === slug);
    check(
      'TE-04',
      'lưu trữ: biến mất khỏi web khách; chuyển lại thì hiện',
      s4 < 300 && !pubA && one === 404 && s5 < 300 && pubB,
      { s4, pubA, one, s5, pubB },
    );
    await p.goto('/admin/rooms');
    await settle(p);
    const rx = p.getByRole('row').filter({ hasText: state.rooms.a.slug }).first();
    const del = rx.getByRole('button', { name: 'Xóa' });
    const off = await del.isDisabled();
    await (off ? del.locator('xpath=..') : del).hover({ force: true });
    await p.waitForTimeout(500);
    const tip = clean(
      await p
        .getByRole('tooltip')
        .allInnerTexts()
        .then((x) => x.join(' ')),
    );
    const da = await api('DELETE', `/admin/rooms/${state.rooms.a.id}`, { token: await tokenOf('admin') });
    await shot(p, 'te04-xoa');
    check(
      'TE-04',
      'phòng có hiện vật không xóa được, nói rõ lý do',
      da.status >= 400 && da.status < 500 && /hiện vật/i.test(da.msg) && (!off || tip.length > 5),
      { nút_khóa: off, tip, api: `${da.status} ${da.msg}` },
    );
    await p.getByPlaceholder(/Tìm theo tên phòng/).fill(slug);
    await p.waitForTimeout(1200);
    await row().getByRole('button', { name: 'Xóa' }).click();
    await p.waitForTimeout(700);
    await shot(p, 'te04-xoa-rong');
    await p.getByRole('dialog').getByRole('button').last().click();
    await p.waitForTimeout(1300);
    const gone = (await api('GET', `/admin/rooms/${id}`, { token: await tokenOf('admin') })).status;
    await p.getByText('Đã xóa', { exact: true }).first().click();
    await p.waitForTimeout(1200);
    await p.getByRole('button', { name: `Khôi phục phòng ${name}` }).click();
    const cf = p.getByRole('dialog').getByRole('button', { name: /Khôi phục/ });
    await p.waitForTimeout(500);
    if (await cf.count()) await cf.last().click();
    await p.waitForTimeout(1300);
    const back = (await api('GET', `/admin/rooms/${id}`, { token: await tokenOf('admin') })).status;
    check('TE-04', 'phòng rỗng xóa và khôi phục được', gone === 404 && back === 200, { gone, back });
    check('TE-04', 'không có 5xx', !c.log.http5xx.length && !G.log.http5xx.length, c.log.http5xx);
    await c.close();
    await G.close();
  });

  await run('TE-06', 'khóa đối tác', async () => {
    const c = await T.profile(b);
    const p = await T.signedIn(c, 'admin');
    await p.goto('/admin/api-keys');
    await settle(p);
    if (!(await p.getByRole('button', { name: 'Tạo API Key' }).count())) console.log('   url:', p.url());
    const mk = async (n, scope, limit) => {
      await p.getByRole('button', { name: 'Tạo API Key' }).click();
      const d = p.getByRole('dialog');
      await d.waitFor();
      await d.getByLabel('Tên đối tác').fill(n);
      if (scope !== 'public:read') {
        await d.getByRole('textbox', { name: /Phạm vi/ }).click();
        await p.getByRole('option').filter({ hasText: 'Đọc phòng trưng bày' }).click();
        await d.getByRole('textbox', { name: /Phạm vi/ }).press('Escape');
        const pill = d.locator('[class*="Pill-root"]').filter({ hasText: 'Đọc nội dung công khai' });
        if (await pill.count()) await pill.locator('button').click();
      }
      await d.getByLabel('Giới hạn request/phút').fill(String(limit));
      const w = p.waitForResponse((r) => r.url().endsWith('/partner-api-keys') && r.request().method() === 'POST');
      await d.locator('button[type=submit]').click();
      const j = (await (await w).json()).data;
      const m = p.getByRole('dialog', { name: 'API Key đã được tạo' });
      await m.waitFor();
      const shown = await m
        .innerText()
        .then(async (t) => t + ' ' + (await m.locator('input,textarea').evaluateAll((x) => x.map((i) => i.value).join(' '))));
      const key = shown.match(/[A-Za-z0-9_.-]{30,}/)[0];
      await m.getByRole('button', { name: 'Tôi đã lưu khóa' }).click();
      await p.waitForTimeout(500);
      return { key, id: j.id ?? j.apiKey?.id, scopes: j.scopes ?? j.apiKey?.scopes };
    };
    const K1 = await mk(`QA-TE-K1 ${stamp}`, 'rooms:read', 5),
      K2 = await mk(`QA-TE-K2 ${stamp}`, 'public:read', 60);
    state.te = { K1, K2, at: Date.now() };
    T.save();
    await p.reload();
    await settle(p);
    const page = await p.content();
    const lst = JSON.stringify((await api('GET', '/partner-api-keys', { token: await tokenOf('admin') })).json);
    check(
      'TE-06',
      'khóa đầy đủ chỉ xem được lúc tạo',
      !page.includes(K1.key) && !page.includes(K2.key) && !lst.includes(K1.key) && !lst.includes(K2.key),
    );
    const s = state.rooms.a.slug;
    const call = async (u, k) => api('GET', u, { headers: k ? { 'x-api-key': k } : {} });
    const r = [
      await call('/partner/v1/rooms'),
      await call('/partner/v1/rooms', 'sai-khoa'),
      await call('/partner/v1/rooms', K1.key),
      await call(`/partner/v1/rooms/${s}`, K1.key),
      await call(`/partner/v1/rooms/${s}`, K2.key),
      await call('/users', K2.key),
    ];
    check('TE-06', '401, 401, 200, 403, 200, 401', r.map((x) => x.status).join() === '401,401,200,403,200,401', {
      got: r.map((x) => x.status),
      quyền: [K1.scopes, K2.scopes],
    });
    const hid = await api('GET', '/admin/exhibits?pageSize=100', { token: await tokenOf('admin') });
    const bad = (hid.data.items ?? hid.data)
      .filter((x) => x.roomId === state.rooms.a.id && (x.status !== 'published' || x.visibility === 'hidden'))
      .map((x) => x.id);
    check(
      'TE-06',
      'dữ liệu trả về không có bản nháp hay hiện vật ẩn',
      bad.length > 0 && !bad.some((i) => r[4].text.includes(i)),
      { số_bản_nháp_và_ẩn: bad.length },
    );
    await c.close();
  });

  await run('TE-08', 'sửa chuỗi dịch', async () => {
    const c = await T.profile(b);
    const p = await T.signedIn(c, 'admin');
    const G = await T.profile(b);
    const g = await G.newPage();
    const see = async (lang) => {
      await g.goto('/');
      await settle(g);
      await g.evaluate((l) => {
        for (const k of Object.keys(localStorage)) if (/locale|lang/i.test(k)) localStorage.setItem(k, l);
      }, lang);
      const sel = g.locator('header select, header [aria-label*="gôn ngữ"], header [aria-label*="anguage"]').first();
      if (await sel.count()) await sel.selectOption(lang).catch(() => {});
      await g.reload();
      await settle(g);
      await g.waitForTimeout(900);
      return T.text(g);
    };
    const en = await see('en');
    const items = [];
    let cur = '';
    for (let i = 0; i < 20; i++) {
      const r = await api('GET', '/translations?limit=100' + cur, { token: await tokenOf('admin') });
      items.push(...r.data.items);
      const n = r.data.nextCursor ?? r.data.cursor;
      if (!n || !r.data.items.length) break;
      cur = '&cursor=' + encodeURIComponent(n);
    }
    console.log('   số chuỗi đọc được:', items.length);
    const hit = items.find((x) => {
      const v = x.values.en;
      return v && v.length > 12 && !v.includes('{') && /^ui\./.test(x.namespace) && en.includes(v) && en.split(v).length === 2;
    });
    if (!hit) throw new Error('không thấy chuỗi trang chủ; mẫu: ' + JSON.stringify(items?.[0]).slice(0, 300));
    const old = hit.values.en;
    console.log('   chuỗi:', hit.namespace, '=', old);
    await p.goto('/admin/translations');
    await settle(p);
    const lo = p.getByRole('textbox', { name: 'Ngôn ngữ đích' });
    if (!/English/.test(await lo.inputValue())) {
      await lo.click();
      await p.getByRole('option', { name: /English/ }).click();
    }
    await p.getByLabel('Tìm kiếm').last().fill(hit.namespace);
    await p.waitForTimeout(1300);
    const put = async (v) => {
      const box = p.getByRole('textbox', { name: /English/ }).last();
      await box.fill(v);
      const w = p.waitForResponse((r) => /\/translations\//.test(r.url()) && r.request().method() === 'PATCH', { timeout: 6000 });
      const sv = p.getByRole('button', { name: /^Lưu/ });
      if (await sv.count()) await sv.first().click();
      else await box.blur();
      const s = (await w).status();
      await p.waitForTimeout(600);
      return s;
    };
    const s1 = await put('QA-TE TEST');
    await shot(p, 'te08');
    const e1 = await see('en'),
      v1 = await see('vi');
    check('TE-08', 'chỉ tiếng Anh đổi', s1 < 300 && e1.includes('QA-TE TEST') && !v1.includes('QA-TE TEST'), {
      s1,
      en: e1.includes('QA-TE TEST'),
      vi: v1.includes('QA-TE TEST'),
    });
    const s2 = await put('');
    const e2 = await see('en');
    await shot(g, 'te08-trong');
    const keys = e2.match(/\bui\.[a-z0-9.-]+/g);
    const vi = hit.values.vi;
    check(
      'TE-08',
      'để trống: có chữ thay thế, không hiện khóa',
      s2 < 300 && !keys && !e2.includes('QA-TE TEST') && (e2.includes(old) || (vi && e2.includes(vi))),
      { s2, keys, hiện: e2.includes(old) ? 'chữ Anh mặc định' : vi && e2.includes(vi) ? 'chữ Việt' : 'không rõ' },
    );
    const s3 = await put(old);
    const e3 = await see('en');
    check('TE-08', 'trả lại giá trị cũ', s3 < 300 && e3.includes(old));
    console.log(
      '   thống kê:',
      JSON.stringify((await api('GET', '/translations/stats', { token: await tokenOf('admin') })).data).slice(0, 700),
    );
    await c.close();
    await G.close();
  });
  await b.close();
  T.done();
  process.exit(0);
})();
