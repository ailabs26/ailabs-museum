// TI-11, 12, 13: ẩn/hiện/xóa, nhập xuất, báo cáo nội dung.
const T = require('../lib/cms.cjs');
const { state, check, run, shot, settle, clean, alerts, get, create, submit, publish, fullBody, api, tokenOf, fs, path } = T;
(async () => {
  const b = await T.launch();
  const stamp = Date.now() % 10000;

  await run('TI-11', 'ẩn, hiện, xóa', async () => {
    const x = state.ti.duyet;
    const slug = x.slug;
    const G = await T.profile(b);
    const g = await G.newPage();
    const M = await T.profile(b);
    const m = await T.signedIn(M, 'mod');
    const look = async () => {
      const r = {};
      await g.goto(`/collection/${slug}/exhibits/${x.id}`);
      await settle(g);
      await g.waitForTimeout(500);
      r.link_cũ = (await T.text(g)).includes(x.name);
      await g.goto(`/collection?room=${slug}`);
      await settle(g);
      await g.getByLabel('Tìm kiếm hiện vật').fill(x.name.slice(0, 14));
      await g.waitForTimeout(1300);
      r.tìm_kiếm = (await g.locator('main h3').allInnerTexts()).some((h) => h.includes(x.name));
      await g.goto(`/tour?room=${slug}`);
      await settle(g);
      await g.waitForTimeout(2500);
      r.phòng_3D = (await g.content()).includes(x.name);
      await g.goto(`/e/${x.id}`);
      await settle(g);
      await g.waitForTimeout(900);
      r.link_ngắn = (await T.text(g)).includes(x.name);
      return r;
    };
    const r0 = await look();
    await m.goto('/admin/exhibits');
    await settle(m);
    await m.getByPlaceholder(/Tìm kiếm hiện vật theo tên/).fill(x.name);
    await m.waitForTimeout(1200);
    await m.getByRole('button', { name: `Ẩn hiện vật ${x.name}` }).click();
    await m.getByRole('dialog').getByRole('button', { name: 'Ẩn khỏi bảo tàng' }).click();
    await m.waitForTimeout(1500);
    const r1 = await look();
    await shot(g, 'ti11-an');
    check('TI-11', 'khi ẩn: cả 4 nơi đều không còn', Object.values(r0).every(Boolean) && !Object.values(r1).some(Boolean), {
      trước: r0,
      sau: r1,
    });
    await m.getByRole('button', { name: `Bỏ ẩn hiện vật ${x.name}` }).click();
    await m.getByRole('dialog').getByRole('button', { name: /Bỏ ẩn/ }).click();
    await m.waitForTimeout(1500);
    const r2 = await look();
    check('TI-11', 'bỏ ẩn: hiện lại đúng bản cũ ở cả 4 nơi', Object.values(r2).every(Boolean), r2);
    const ed = await tokenOf('editor');
    const d1 = await api('DELETE', `/admin/exhibits/${x.id}`, { token: ed });
    const w = await create(fullBody('b', 4, `QA-TI-Chờ ${stamp}`, 'Waiting'));
    await submit(w.id);
    const d2 = await api('DELETE', `/admin/exhibits/${w.id}`, { token: ed });
    check(
      'TI-11',
      'không xóa được bản đã xuất bản và bản chờ duyệt, có lý do',
      [d1, d2].every((r) => r.status >= 400 && r.status < 500 && r.msg?.length > 10),
      [d1, d2].map((r) => `${r.status} ${r.msg}`),
    );
    const n = `QA-TI-Nháp ${stamp}`;
    const dr = await create(fullBody('b', 4, n, 'Draft'));
    const E = await T.profile(b);
    const p = await T.signedIn(E, 'editor');
    await p.goto('/admin/exhibits');
    await settle(p);
    await p.getByPlaceholder(/Tìm kiếm hiện vật theo tên/).fill(n);
    await p.waitForTimeout(1200);
    await p.getByRole('button', { name: `Xóa hiện vật ${n}` }).click();
    await p.getByRole('dialog').getByRole('button', { name: 'Xóa bản nháp' }).click();
    await p.waitForTimeout(1300);
    const gone = (await api('GET', `/admin/exhibits/${dr.id}`, { token: ed })).status;
    await p.getByText('Đã xóa', { exact: true }).first().click();
    await p.waitForTimeout(1200);
    await p.getByRole('button', { name: new RegExp(`Khôi phục.*${n}`) }).click();
    await p
      .getByRole('dialog')
      .getByRole('button', { name: /Khôi phục/ })
      .click();
    await p.waitForTimeout(1300);
    const back = await api('GET', `/admin/exhibits/${dr.id}`, { token: ed });
    check(
      'TI-11',
      'bản nháp xóa và khôi phục được',
      gone === 404 && back.status === 200 && JSON.stringify(back.data).includes(n),
      { gone, back: back.status },
    );
    for (const c of [G, M, E]) await c.close();
  });

  await run('TI-12', 'nhập và xuất', async () => {
    const C = await T.profile(b);
    const p = await T.signedIn(C, 'editor');
    await p.goto('/admin/exhibits');
    await settle(p);
    await p.getByRole('button', { name: 'Xuất' }).click();
    const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('menuitem', { name: /CSV/ }).click()]);
    const f = path.join(T.FILES, 'xuat.csv');
    await dl.saveAs(f);
    const raw = fs.readFileSync(f);
    const txt = raw.toString('utf8');
    const bom = raw[0] === 0xef && raw[1] === 0xbb;
    const head = txt.replace(/^\uFEFF/, '').split(/\r?\n/)[0];
    console.log('   cột:', head.slice(0, 400));
    check(
      'TI-12',
      'CSV có BOM UTF-8 nên Excel đọc đúng tiếng Việt (chưa mở bằng Excel)',
      bom && txt.includes('Trống đồng Ngọc Lũ'),
      { bom },
    );
    const parse = (s) => {
      const R = [];
      let r = [''],
        q = false;
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (q) {
          if (c === '"') {
            if (s[i + 1] === '"') {
              r[r.length - 1] += '"';
              i++;
            } else q = false;
          } else r[r.length - 1] += c;
        } else if (c === '"') q = true;
        else if (c === ',') r.push('');
        else if (c === '\n') {
          R.push(r);
          r = [''];
        } else if (c !== '\r') r[r.length - 1] += c;
      }
      if (r.length > 1) R.push(r);
      return R;
    };
    const ser = (R) =>
      '\uFEFF' + R.map((r) => r.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\r\n');
    const R = parse(txt.replace(/^\uFEFF/, ''));
    const H = R[0];
    const col = (n) => H.findIndex((h) => n.test(h));
    const nv = col(/^name.?vi$/i),
      rs = col(/roomSlug/i);
    const rows = R.slice(1, 4).map((r) => [...r]);
    const nameNew = `QA-TI-Nhập ${stamp}`;
    rows[0][nv] = nameNew;
    rows[1][nv] = '';
    rows[2][rs] = 'khong-co';
    const total = async () =>
      (await api('GET', '/admin/exhibits?pageSize=1', { token: await tokenOf('editor') })).json.meta?.total ??
      (await api('GET', '/admin/exhibits?pageSize=100', { token: await tokenOf('editor') })).data.length;
    const w = (n, s) => {
      const q = path.join(T.FILES, n);
      fs.writeFileSync(q, s);
      return q;
    };
    const src = { ...(await get(state.exhibits.trong.id)) };
    const t0 = await total();
    const imp = async (file) => {
      await p.goto('/admin/exhibits');
      await settle(p);
      await p.getByRole('button', { name: 'Nhập', exact: true }).click();
      const d = p.getByRole('dialog');
      await d.waitFor();
      await d.locator('input[type=file]').or(p.locator('input[type=file]')).first().setInputFiles(file);
      await p.waitForTimeout(500);
      return d;
    };
    let d = await imp(w('ba-dong.csv', ser([H, ...rows])));
    await d.getByRole('button', { name: 'Kiểm tra' }).click();
    await p.waitForTimeout(2000);
    const t = clean(await d.innerText());
    await shot(p, 'ti12-kiem-tra');
    const t1 = await total();
    const bad = await d.locator('tbody tr').allInnerTexts();
    check(
      'TI-12',
      'Kiểm tra chỉ rõ dòng 2 và 3 lỗi',
      bad.some((q) => /^2\b/.test(q.trim())) && bad.some((q) => /^3\b/.test(q.trim())),
      bad,
    );
    check('TI-12', 'Kiểm tra chưa tạo gì', t1 === t0, { t: t.slice(0, 500), t0, t1 });
    const ib = d.getByRole('button', { name: /^Nhập/ }).last();
    const en = await ib.isEnabled();
    if (en) {
      await ib.click();
      await p.waitForTimeout(2500);
    }
    const t2 = await total();
    await shot(p, 'ti12-nhap');
    const all = (await api('GET', '/admin/exhibits?pageSize=100', { token: await tokenOf('editor') })).data;
    const made = (all.items ?? all).filter((x) => JSON.stringify(x.content?.name ?? x).includes(nameNew));
    const src2 = await get(state.exhibits.trong.id);
    const last = (all.items ?? all).filter(
      (x) => !JSON.stringify(x.content?.name ?? {}).includes('"vi":"') || !x.content.name.vi,
    );
    console.log(
      '   hiện vật không có tên tiếng Việt:',
      last.map((x) => [x.status, x.content.name]),
    );
    check(
      'TI-12',
      'Nhập chỉ tạo dòng 1 ở dạng bản nháp mới, không đè hiện vật cũ',
      en && made.length === 1 && made[0].status === 'draft' && t2 === t0 + 1 && src2.version === src.version,
      { en, made: made.map((x) => x.status), t0, t2 },
    );
    d = await imp(
      w(
        '501-dong.csv',
        ser([
          H,
          ...Array.from({ length: 501 }, (_, i) => {
            const r = [...rows[0]];
            r[nv] = `Dòng ${i}`;
            return r;
          }),
        ]),
      ),
    );
    await d
      .getByRole('button', { name: 'Kiểm tra' })
      .click()
      .catch(() => {});
    await p.waitForTimeout(2500);
    const a5 = (await alerts(p)).join(' | ');
    check(
      'TI-12',
      '501 dòng bị từ chối, báo giới hạn 500',
      /500/.test(a5) && (await total()) === t2 && /quá|tối đa|vượt/i.test(a5),
      a5.slice(0, 300),
    );
    d = await imp(w('van-ban.csv', 'Đây chỉ là một file văn bản bình thường.\nKhông có cột nào cả.'));
    const kb = d.getByRole('button', { name: 'Kiểm tra' });
    if (await kb.isEnabled()) await kb.click();
    await p.waitForTimeout(2000);
    const a6 = (await alerts(p)).join(' | ');
    await shot(p, 'ti12-txt');
    check(
      'TI-12',
      'file .txt đổi đuôi .csv bị từ chối, không 5xx',
      (await total()) === t2 && a6.length > 0 && !C.log.http5xx.length,
      { a6: a6.slice(0, 300), e: C.log.http5xx },
    );
    await C.close();
  });

  await run('TI-13', 'gửi và xử lý báo cáo', async () => {
    const G = await T.profile(b);
    const g = await G.newPage();
    const ex = state.exhibits.thap;
    await g.goto(`/collection/${state.rooms.a.slug}/exhibits/${ex.id}`);
    await settle(g);
    const open = async () => {
      await g.getByRole('button', { name: 'Báo nội dung' }).click();
      const d = g.getByRole('dialog');
      await d.waitFor();
      return d;
    };
    let d = await open();
    G.log.status.length = 0;
    const box = d.getByLabel('Nội dung bổ sung'),
      cat = d.getByLabel('Danh mục'),
      send = d.getByRole('button', { name: 'Gửi báo cáo' });
    const native = async (l) => l.evaluate((e) => e.validationMessage);
    await box.fill('có chữ');
    await send.click();
    await g.waitForTimeout(400);
    const v1 = (await alerts(g)).join() || (await native(cat));
    await cat.selectOption({ index: 1 });
    await box.fill('     ');
    await send.click();
    await g.waitForTimeout(400);
    const v2 = (await alerts(g)).join() || (await native(box));
    check(
      'TI-13',
      'không chọn danh mục, chỉ dấu cách: bị chặn',
      !!v1 && !!v2 && !G.log.status.some((x) => x[1] === 'POST' && x[2].startsWith('/public/reports')),
      { v1, v2 },
    );
    const msg = `QA-TI <b>thử</b> ${stamp}`;
    await box.fill(msg);
    const w = g.waitForResponse((r) => r.url().includes('/public/reports'));
    await send.click();
    const sr = (await w).status();
    await g.waitForTimeout(800);
    check('TI-13', 'bản hợp lệ gửi được', sr === 201 && !(await g.getByRole('dialog').isVisible()), String(sr));
    const M = await T.profile(b),
      A = await T.profile(b);
    const m = await T.signedIn(M, 'mod'),
      a = await T.signedIn(A, 'admin');
    const openRep = async (p, s) => {
      await p.goto('/admin/reports');
      await settle(p);
      const all = p.getByRole('row').filter({ hasText: s }).first();
      if (!(await all.count())) {
        await p.getByRole('textbox', { name: 'Trạng thái' }).click();
        await p.getByRole('option').first().click();
        await p.waitForTimeout(1200);
      }
      await p.getByRole('row').filter({ hasText: s }).first().click();
      const x = p.getByRole('dialog');
      await x.waitFor();
      await p.waitForTimeout(900);
      return x;
    };
    d = await openRep(m, `${stamp}`);
    const html = await d.locator('b:text-is("thử")').count();
    check('TI-13', 'HTML hiện thành chữ', html === 0 && (await d.innerText()).includes('<b>thử</b>'));
    const btns = await d.getByRole('button').allInnerTexts();
    console.log('   nút:', btns.filter(Boolean).join(' / '));
    await d.getByRole('button', { name: /Tiếp nhận/ }).click();
    await m.waitForTimeout(1200);
    await d.getByRole('textbox', { name: /Giao (cho người khác|lại cho)/ }).click();
    await m
      .getByRole('option', { name: /Administrator|admin/i })
      .first()
      .click();
    await d.getByRole('button', { name: /^Giao/ }).click();
    await m.waitForTimeout(1300);
    await a.goto('/admin/reports');
    await settle(a);
    await a
      .getByRole('button', { name: /thông báo/i })
      .first()
      .click();
    await a.waitForTimeout(1200);
    const nt = clean(await T.text(a));
    await shot(a, 'ti13-chuong');
    check(
      'TI-13',
      'người được giao nhận thông báo',
      /giao.{0,40}báo cáo|báo cáo.{0,60}giao/i.test(nt),
      nt.match(/.{0,60}giao.{0,80}/i)?.[0],
    );
    await a.keyboard.press('Escape');
    const close = async (p, s, btn, note) => {
      const x = await openRep(p, s);
      await x.getByRole('button', { name: btn }).click();
      const q = p.getByRole('dialog').last();
      await q.getByLabel('Kết luận xử lý').fill(note);
      const r = p.waitForResponse((y) => /\/(resolve|dismiss)$/.test(y.url()));
      await q
        .getByRole('button', { name: btn })
        .or(q.getByRole('button', { name: /Xác nhận|Xử lý|Đóng|Lưu/ }))
        .last()
        .click();
      return (await r).status();
    };
    const c1 = await close(a, `${stamp}`, /Xử lý xong|Đã xử lý/, 'Đã sửa nội dung');
    check('TI-13', 'Admin xử lý xong với kết luận', c1 < 300, String(c1));
    const s2 = await api('POST', '/public/reports', {
      body: { exhibitId: ex.id, category: 'typo', message: `QA-TI lần hai R${stamp}` },
    });
    const c2 = await close(m, `R${stamp}`, /Đóng|Bác/, 'Không có lỗi').catch(async (e) => {
      console.log('   bác bỏ:', e.message.slice(0, 200));
      await shot(m, 'ti13-bac');
      return 0;
    });
    check('TI-13', 'báo cáo thứ hai: bác bỏ được', s2.status === 201 && c2 < 300 && c2 > 0, { s2: s2.status, c2 });
    const lst = (await api('GET', '/reports?pageSize=50', { token: await tokenOf('mod') })).data;
    const cl = (lst.items ?? lst).find((x) => x.message?.includes(`<b>thử</b> ${stamp}`));
    const again = await api('PATCH', `/reports/${cl.id}/resolve`, {
      token: await tokenOf('mod'),
      body: { resolution: 'lần nữa' },
    });
    const again2 =
      again.status === 404
        ? await api('POST', `/reports/${cl.id}/resolve`, { token: await tokenOf('mod'), body: { resolution: 'lần nữa' } })
        : again;
    const x = await openRep(m, `<b>thử</b> ${stamp}`);
    const left = (await x.getByRole('button').allInnerTexts()).filter((t) => /Tiếp nhận|Xử lý|Giao|Đóng báo|Bác/.test(t));
    check('TI-13', 'báo cáo đã đóng không xử lý lại được', again2.status === 409 && !left.length, {
      api: `${again2.status} ${again2.msg}`,
      left,
    });
    check('TI-13', 'không có 5xx', ![G, M, A].some((c) => c.log.http5xx.length));
    for (const c of [G, M, A]) await c.close();
  });
  await b.close();
  T.done();
  process.exit(0);
})();
