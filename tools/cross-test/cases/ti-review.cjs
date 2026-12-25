// TI-08, 09, 10: gửi duyệt, duyệt, từ chối, duyệt trùng.
const T = require('../lib/cms.cjs');
const {
  state,
  check,
  run,
  shot,
  settle,
  clean,
  openEdit,
  alerts,
  get,
  create,
  patch,
  submit,
  publish,
  queued,
  fullBody,
  api,
  tokenOf,
} = T;
const stamp = Date.now() % 10000;
const revState = async (id) => {
  const g = await get(id);
  return g.revisionState ?? g.revision?.state;
};
const sendUi = async (p, name) => {
  await p.goto('/admin/exhibits');
  await settle(p);
  await p.getByPlaceholder(/Tìm kiếm hiện vật theo tên/).fill(name);
  await p.waitForTimeout(900);
  await settle(p);
  await p
    .getByRole('button', { name: `Gửi kiểm duyệt hiện vật ${name}` })
    .first()
    .click();
  const r = p.waitForResponse((x) => x.url().includes('/submit-review'), { timeout: 8000 });
  await p.getByRole('dialog').getByRole('button', { name: 'Gửi kiểm duyệt' }).click();
  const res = await r;
  await p.waitForTimeout(1800);
  return res.status();
};
const openRev = async (p, name) => {
  await p.goto('/admin/moderation');
  await settle(p);
  await p
    .getByRole('button', { name: new RegExp(`Xem chi tiết ${name}`) })
    .first()
    .click();
  const d = p.getByRole('dialog');
  await d.waitFor();
  await p.waitForTimeout(1200);
  return d;
};
(async () => {
  const b = await T.launch();

  await run('TI-08', 'cổng kiểm tra trước khi gửi duyệt', async () => {
    const name = `QA-TI-Cổng ${stamp}`;
    const base = fullBody('b', 3, name, 'Gate');
    const e = await create(base);
    const ed = await tokenOf('editor');
    const noRights = (await T.upload('that.jpg', ed, false)).data.id;
    await api('PATCH', `/admin/media/${noRights}`, { token: ed, body: { source: 'QA', author: 'QA' } });
    const cases = [
      ['Tên tiếng Anh', { name: { vi: name } }, /tên tiếng Anh/i],
      ['Mô tả tiếng Anh', { description: { vi: 'x' } }, /mô tả tiếng Anh/i],
      ['Alt text vi', { altText: { en: 'x' } }, /alt text/i],
      ['Alt text en', { altText: { vi: 'x' } }, /alt text/i],
      ['Giấy phép của ảnh', { imageId: noRights }, /quyền sử dụng.*license|license/i],
      ['Transcript tiếng Việt', { transcript: {} }, /transcript/i],
      ['Phụ đề tiếng Việt', { subtitleViId: null }, /phụ đề WebVTT/i],
      ['Gỡ audio giữ phụ đề', { audioViId: null, transcript: {} }, /phụ đề.*chỉ dùng (được )?khi có audio/i],
    ];
    for (const [n, ch, re] of cases) {
      const pr = await patch(e.id, { ...base, ...ch });
      const r = pr.status < 300 ? await submit(e.id) : pr;
      const st = await revState(e.id);
      check('TI-08', `bỏ "${n}": bị chặn, đúng lý do, vẫn là Bản nháp`, r.status === 422 && re.test(r.text) && st === 'draft', {
        patch: pr.status,
        submit: r.status,
        st,
        errors: (r.errors ?? []).map((x) => x.message),
      });
      if (r.status < 300) break;
    }
    await patch(e.id, { ...base, name: { vi: name }, description: { vi: 'x' }, transcript: {} });
    const r3 = await submit(e.id);
    const j = r3.text;
    check(
      'TI-08',
      'bỏ cùng lúc 3 mục: liệt kê đủ 3 lỗi',
      r3.status === 422 && /tên tiếng Anh/i.test(j) && /mô tả tiếng Anh/i.test(j) && /transcript/i.test(j),
      (r3.errors ?? []).map((x) => x.message),
    );
    const ctx = await T.profile(b);
    const p = await T.signedIn(ctx, 'editor');
    const s = await sendUi(p, name);
    const m = await alerts(p);
    await shot(p, 'ti08-ui');
    const d = p.getByRole('dialog');
    const all = clean(await d.innerText());
    await d.getByRole('tab', { name: 'Media' }).click();
    await p.waitForTimeout(400);
    const m2 = await alerts(p);
    check(
      'TI-08',
      'giao diện mở form và đánh dấu các ô cần sửa',
      s === 422 && /tiếng Anh/.test(m.join() + all) && [...m, ...m2].some((x) => /transcript/i.test(x)),
      { m, m2 },
    );
    await patch(e.id, base).catch(() => {});
    await api('DELETE', `/admin/exhibits/${e.id}`, { token: ed });
    await ctx.close();
  });

  await run('TI-09', 'duyệt, từ chối, sửa bản đã xuất bản', async () => {
    const name = `QA-TI-Duyệt ${stamp}`;
    const own = await T.tempRoom('duyệt');
    const base = fullBody(own, 0, name, 'Review');
    const e = await create(base);
    const E = await T.profile(b),
      M = await T.profile(b),
      G = await T.profile(b);
    const pe = await T.signedIn(E, 'editor'),
      pm = await T.signedIn(M, 'mod'),
      pg = await G.newPage();
    const s1 = await sendUi(pe, name);
    await pe.getByPlaceholder(/Tìm kiếm hiện vật theo tên/).fill(name);
    await pe.waitForTimeout(900);
    const dis = await pe.getByRole('row').filter({ hasText: name }).first().getByRole('button').nth(1).isDisabled();
    const pa = await patch(e.id, base);
    check(
      'TI-09',
      'đang chờ duyệt thì không sửa được (nút khóa, API từ chối)',
      s1 < 300 && dis && pa.status >= 400 && pa.status < 500,
      { s1, dis, api: `${pa.status} ${pa.msg}` },
    );
    let d = await openRev(pm, name);
    await d
      .getByRole('button', { name: /Từ chối/ })
      .first()
      .click();
    let q = pm.getByRole('dialog', { name: 'Từ chối phiên bản' });
    await q.waitFor();
    const rb = q.getByRole('button', { name: /Từ chối|Xác nhận/ }).last();
    const off = await rb.isDisabled();
    let sent = false;
    if (!off) {
      const w = pm.waitForResponse((r) => r.url().includes('/reject'), { timeout: 2000 }).catch(() => null);
      await rb.click();
      sent = !!(await w)?.ok();
    }
    await shot(pm, 'ti09-tu-choi');
    check('TI-09', 'từ chối phải có lý do', off || !sent, { nút_khóa: off });
    await q.getByLabel('Lý do từ chối').fill('Sửa lại mô tả giúp mình');
    await rb.click();
    await pm.waitForTimeout(1500);
    await pe.goto('/admin/exhibits');
    await settle(pe);
    await pe
      .getByRole('button', { name: /thông báo/i })
      .first()
      .click();
    await pe.waitForTimeout(1200);
    const nt = clean(await pe.locator('body').innerText());
    await shot(pe, 'ti09-chuong');
    check(
      'TI-09',
      'Editor nhận thông báo bị từ chối',
      nt.includes(name) && /từ chối/i.test(nt),
      nt.match(/.{0,80}từ chối.{0,160}/i)?.[0],
    );
    await pe.keyboard.press('Escape');
    let f = await openEdit(pe, name);
    await f.getByRole('textbox', { name: 'Mô tả hiện vật (Tiếng Việt)' }).fill('Mô tả đã sửa theo góp ý');
    await f.getByText(/Đã lưu nháp lúc/).waitFor({ timeout: 15000 });
    await pe.keyboard.press('Escape');
    await pe.waitForTimeout(500);
    const s2 = await sendUi(pe, name);
    d = await openRev(pm, name);
    check(
      'TI-09',
      'gửi lại được, moderator thấy So sánh cũ/mới',
      s2 < 300 && clean(await d.innerText()).includes('Mô tả đã sửa theo góp ý'),
      s2,
    );
    const w1 = pm.waitForResponse((r) => r.url().includes('/publish'));
    await d
      .getByRole('button', { name: /Xuất bản/ })
      .first()
      .click();
    const okb = pm
      .getByRole('dialog')
      .last()
      .getByRole('button', { name: /^Xuất bản|Xác nhận/ });
    if (await okb.count())
      await okb
        .last()
        .click({ timeout: 1500 })
        .catch(() => {});
    const pub1 = (await w1).status();
    const room = `/collection?room=${own.slug}`;
    await pg.goto(room);
    await settle(pg);
    await pg.waitForTimeout(600);
    check('TI-09', 'xuất bản xong khách thấy hiện vật', pub1 < 300 && (await T.text(pg)).includes(name), pub1);
    const newName = `${name} (mới)`;
    f = await openEdit(pe, name);
    await f.getByRole('textbox', { name: 'Tên hiện vật (Tiếng Việt)' }).fill(newName);
    await f.getByText(/Đã lưu nháp lúc/).waitFor({ timeout: 15000 });
    await pg.reload();
    await settle(pg);
    await pg.waitForTimeout(600);
    const t5 = await T.text(pg);
    check('TI-09', 'bước 5: khách vẫn thấy tên cũ', t5.includes(name) && !t5.includes(newName));
    await pe.keyboard.press('Escape');
    await pe.waitForTimeout(500);
    const s3 = await sendUi(pe, newName);
    await pm.goto('/admin/moderation');
    await settle(pm);
    await pm.getByRole('row').filter({ hasText: '(mới)' }).first().getByRole('button').first().click();
    d = pm.getByRole('dialog');
    await d.waitFor();
    await pm.waitForTimeout(1500);
    const rows = await d
      .locator('tbody tr')
      .evaluateAll((x) =>
        x.map((r) => ({ t: r.innerText.replace(/\s+/g, ' '), red: getComputedStyle(r.children[2]).fontWeight })),
      );
    await shot(pm, 'ti09-so-sanh');
    const changed = rows.filter((r) => Number(r.red) >= 600);
    check(
      'TI-09',
      'so sánh chỉ ra đúng trường đã đổi',
      changed.length === 1 && changed[0].t.includes('(mới)'),
      changed.map((x) => x.t.slice(0, 120)),
    );
    const w2 = pm.waitForResponse((r) => r.url().includes('/publish'));
    await d
      .getByRole('button', { name: /Xuất bản/ })
      .first()
      .click();
    const ok2 = pm
      .getByRole('dialog')
      .last()
      .getByRole('button', { name: /^Xuất bản|Xác nhận/ });
    if (await ok2.count())
      await ok2
        .last()
        .click({ timeout: 1500 })
        .catch(() => {});
    const p2 = (await w2).status();
    await pg.reload();
    await settle(pg);
    await pg.waitForTimeout(600);
    check('TI-09', 'bước 6: duyệt xong khách thấy tên mới', s3 < 300 && p2 < 300 && (await T.text(pg)).includes(newName), {
      s3,
      p2,
    });
    state.ti = { ...(state.ti ?? {}), duyet: { id: e.id, name: newName, slug: own.slug } };
    T.save();
    for (const c of [E, M, G]) {
      if (c.log.http5xx.length) check('TI-09', 'không có 5xx', false, c.log.http5xx);
      await c.close();
    }
  });

  await run('TI-10', 'duyệt trùng và trùng bục', async () => {
    const name = `QA-TI-Trùng ${stamp}`;
    const own = await T.tempRoom('trùng bục');
    const e = await create(fullBody(own, 0, name, 'Race'));
    await submit(e.id);
    const M = await T.profile(b),
      A = await T.profile(b);
    const pm = await T.signedIn(M, 'mod'),
      pa = await T.signedIn(A, 'admin');
    const dm = await openRev(pm, name),
      da = await openRev(pa, name);
    const go = async (p, d) => {
      const w = p.waitForResponse((r) => r.url().includes('/publish'), { timeout: 9000 }).catch(() => null);
      await d
        .getByRole('button', { name: /Xuất bản/ })
        .first()
        .click();
      const c = p
        .getByRole('dialog')
        .last()
        .getByRole('button', { name: /^Xuất bản|Xác nhận/ });
      if (await c.count())
        await c
          .last()
          .click({ timeout: 800 })
          .catch(() => {});
      const r = await w;
      await p.waitForTimeout(400);
      return { s: r?.status(), m: (await alerts(p)).join(' | ') };
    };
    const r = await Promise.all([go(pm, dm), go(pa, da)]);
    await shot(pa, 'ti10-admin');
    await shot(pm, 'ti10-mod');
    const st = r.map((x) => x.s).sort();
    const lose = r.find((x) => x.s === 409);
    check(
      'TI-10',
      'hai người cùng xuất bản: một thành công, một 409 và có thông báo',
      st[0] < 300 && st[1] === 409 && /xung đột|đã được|thay đổi|tải lại|phiên bản/i.test(lose.m),
      r,
    );
    const pubs = (await api('GET', `/rooms/${own.slug}`)).data.exhibits.filter((x) => JSON.stringify(x.name).includes(name));
    check('TI-10', 'không tạo bản trùng', pubs.length === 1, String(pubs.length));
    const n2 = `${name} B`;
    const c2 = await api('POST', '/admin/exhibits', {
      token: await tokenOf('editor'),
      body: fullBody(own, 0, n2, 'Same plinth'),
    });
    let where = 'tạo',
      last = c2;
    if (c2.status < 300) {
      last = await submit(c2.data.id);
      where = 'gửi duyệt';
      if (last.status < 300) {
        last = await publish(c2.data.id);
        where = 'xuất bản';
      }
    }
    check(
      'TI-10',
      `trùng bục: bị chặn ở bước ${where}`,
      last.status >= 400 && last.status < 500 && /bục|vị trí/i.test(last.text),
      `${last.status} ${last.text.slice(0, 260)}`,
    );
    await M.close();
    await A.close();
  });
  await b.close();
  T.done();
  process.exit(0);
})();
