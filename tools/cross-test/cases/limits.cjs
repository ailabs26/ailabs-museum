// TE-07, TH-17, TI-13 bước 4, TH-13 bước 6: giới hạn 429 và gỡ bài. Chạy cuối vì gỡ bài viết và thu hồi khóa.
const T = require('../lib/cms.cjs');
const { check, run, api, state, settle, clean, alerts, shot } = T;
const secs = (h) => Number(h?.get ? h.get('retry-after') : h?.['retry-after']);
(async () => {
  const b = await T.launch({ args: [] });
  await run('TE-07', 'giới hạn khóa đối tác', async () => {
    const call = (k) => api('GET', '/partner/v1/rooms', { headers: { 'x-api-key': k } });
    const s = [];
    let last;
    for (let i = 0; i < 6; i++) {
      last = await call(state.te.K1.key);
      s.push(last.status);
    }
    const t0 = Date.now();
    const k2 = await call(state.te.K2.key);
    const ra = secs(last.headers);
    check(
      'TE-07',
      'năm lần 200 rồi 429 kèm Retry-After; K2 không ảnh hưởng',
      s.join() === '200,200,200,200,200,429' && ra > 0 && k2.status === 200,
      { s, ra, k2: k2.status },
    );
    state.wait = { t0, ra };
    const ad = await T.tokenOf('admin');
    const rv = await api('POST', `/partner-api-keys/${state.te.K2.id}/revoke`, { token: ad });
    const now = await call(state.te.K2.key);
    check('TE-07', 'thu hồi K2: 401 ngay', rv.status < 300 && now.status === 401, { rv: rv.status, now: now.status });
  });
  await run('TH-17', 'đăng ký dồn dập', async () => {
    const G = await T.profile(b);
    const g = await G.newPage();
    const st = Date.now() % 1e5;
    const got = [];
    g.on('response', (r) => {
      if (r.url().includes('/newsletter/subscribe') && r.request().method() === 'POST') got.push(r.status());
    });
    const box = g.getByLabel('Email của bạn');
    const send = async (i) => {
      await g.goto('/');
      await settle(g);
      await box.fill(`qa.don${i}.${st}@example.com`);
      await g.getByRole('checkbox').last().check();
      const n = got.length;
      await g.getByRole('button', { name: 'Đăng ký' }).click();
      for (let k = 0; k < 40 && got.length === n; k++) await g.waitForTimeout(100);
      await g.waitForTimeout(500);
    };
    const t0 = Date.now();
    for (let i = 1; i <= 6; i++) await send(i);
    const say = (await alerts(g)).join() || clean(await g.getByRole('region', { name: /Nhận tin/ }).innerText());
    const kept = await box.inputValue().catch(() => '');
    await shot(g, 'th17-429');
    check(
      'TH-17',
      'lần thứ 6 trong một phút: 429, báo thao tác hơi nhanh',
      got.slice(0, 5).every((x) => x < 300) && got[5] === 429 && /nhanh/i.test(say),
      { got, giây: (Date.now() - t0) / 1000, say, chữ_còn: kept },
    );
    await T.sleep(62e3);
    await send(7);
    check('TH-17', 'đợi 1 phút: đăng ký lại được', got[6] < 300, got);
    await G.close();
  });
  await run('TE-07', 'K1 dùng lại', async () => {
    await T.sleep(Math.max(0, state.wait.t0 + 62e3 - Date.now()));
    const r = await api('GET', '/partner/v1/rooms', { headers: { 'x-api-key': state.te.K1.key } });
    check('TE-07', 'đợi 1 phút: K1 dùng lại được', r.status === 200, r.status);
  });
  await run('TI-13', 'sáu báo cáo trong một phút', async () => {
    const G = await T.profile(b);
    const g = await G.newPage();
    const ex = state.exhibits.thap;
    await g.goto(`/collection/${state.rooms.a.slug}/exhibits/${ex.id}`);
    await settle(g);
    const got = [];
    let body;
    g.on('response', (r) => {
      if (r.url().includes('/public/reports')) {
        got.push(r.status());
        body = r.request().postDataJSON();
      }
    });
    const st = Date.now() % 1e5;
    const send = async (i) => {
      if (!(await g.getByRole('dialog').isVisible())) await g.getByRole('button', { name: 'Báo nội dung' }).click();
      const d = g.getByRole('dialog');
      await d.waitFor();
      await d.getByLabel('Danh mục').selectOption({ index: 1 });
      await d.getByLabel('Nội dung bổ sung').fill(`QA-TI-dồn dập ${i} ${st}`);
      const n = got.length;
      await d.getByRole('button', { name: 'Gửi báo cáo' }).click();
      for (let k = 0; k < 40 && got.length === n; k++) await g.waitForTimeout(100);
      await g.waitForTimeout(700);
    };
    const t0 = Date.now();
    for (let i = 1; i <= 6; i++) await send(i);
    check('TI-13', 'báo cáo thứ 6 trong một phút bị chặn 429', got[5] === 429, { got: [...got], giây: (Date.now() - t0) / 1000 });
    let more = 0,
      r;
    if (got.at(-1) !== 429) {
      do {
        r = await api('POST', '/public/reports', { body });
        more++;
      } while (r.status < 300 && more < 60);
      await send('cuối');
    }
    const d = g.getByRole('dialog');
    const open = await d.isVisible();
    const say = open ? clean(await d.innerText()) : (await alerts(g)).join();
    const kept = open ? await d.getByLabel('Nội dung bổ sung').inputValue() : null;
    await shot(g, 'ti13-429');
    check(
      'TI-13',
      'khi bị chặn: báo dễ hiểu, không mất chữ đã gõ',
      got.at(-1) === 429 && !!kept?.includes('dồn dập') && /nhanh|thử lại|chờ|nhiều/i.test(say),
      { chặn_ở_lần: 6 + more, got, say: say.slice(0, 400), kept },
    );
    await G.close();
  });
  await run('TH-13', 'gỡ bài', async () => {
    const M = await T.profile(b),
      G = await T.profile(b);
    const g = await G.newPage();
    await g.goto(`/posts/${state.post.slug}`);
    await settle(g);
    const before = clean(await g.locator('main').innerText());
    const m = await T.signedIn(M, 'mod');
    await m.goto(`/admin/posts/${state.post.id}`);
    await settle(m);
    await m.waitForTimeout(1500);
    let off = m.getByRole('button', { name: 'Gỡ khỏi trang khách' });
    if (!(await off.count())) {
      await m.goto('/admin/posts');
      await settle(m);
      await m.getByText(state.post.title).first().click();
      await m.waitForTimeout(2000);
    }
    if (!(await off.count()))
      console.log('   url', m.url(), 'nút:', (await m.getByRole('button').allInnerTexts()).filter(Boolean).join(' / '));
    await off.first().click();
    await m.waitForTimeout(700);
    const dlg = m.getByRole('dialog');
    if (await dlg.isVisible().catch(() => false)) {
      console.log('   hộp thoại:', clean(await dlg.innerText()));
      const note = dlg.getByRole('textbox');
      if (await note.count()) await note.first().fill('QA gỡ bài');
      await dlg.getByRole('button').last().click();
    }
    await m.waitForTimeout(1500);
    await shot(m, 'th13-go');
    await g.reload();
    await settle(g);
    await g.waitForTimeout(800);
    const after = clean(await g.locator('main').innerText());
    await g.goto('/posts');
    await settle(g);
    const listed = clean(await g.locator('main').innerText()).includes(state.post.title);
    check(
      'TH-13',
      'gỡ khỏi trang khách: link báo "Không tìm thấy bài viết", hết trong danh sách',
      before.includes(state.post.title) && /Không tìm thấy bài viết/.test(after) && !listed,
      { trước: before.slice(0, 80), sau: after.slice(0, 120), listed, lỗi: [...M.log.http5xx, ...G.log.http5xx] },
    );
    await M.close();
    await G.close();
  });
  await b.close();
  T.done();
  process.exit(0);
})();
