// TI-05, 06, 07: form hiện vật, tự lưu, hai người sửa cùng lúc, hotspot, thứ tự.
const T = require('../lib/cms.cjs');
const { state, check, run, shot, settle, clean, openEdit, alerts, get, create, fullBody, api, tokenOf } = T;
const vi = 'Mô tả hiện vật (Tiếng Việt)',
  TV = 'Tên hiện vật (Tiếng Việt)';
(async () => {
  const b = await T.launch();
  const N = 'QA-TI-Trống 1';
  for (const x of (await api('GET', '/admin/exhibits?pageSize=100', { token: await tokenOf('editor') })).data)
    if (JSON.stringify(x).includes(N)) await api('DELETE', `/admin/exhibits/${x.id}`, { token: await tokenOf('editor') });

  await run('TI-05', 'tạo và tự lưu', async () => {
    const ctx = await T.profile(b);
    const p = await T.signedIn(ctx, 'editor');
    await p.goto('/admin/exhibits');
    await settle(p);
    await p.getByRole('button', { name: 'Thêm hiện vật' }).click();
    const d = p.getByRole('dialog');
    await d.waitFor();
    await p.waitForTimeout(600);
    const save = () => d.getByRole('button', { name: 'Tạo bản nháp' }).click();
    const f = (l) => d.getByRole('textbox', { name: l });
    await save();
    await p.waitForTimeout(700);
    const e1 = await alerts(d);
    await shot(p, 'ti05-ten-trong');
    const native = await f(TV).evaluate((e) => ({ required: e.required, msg: e.validationMessage }));
    console.log('   kiểm tra của trình duyệt ở ô tên:', native);
    check(
      'TI-05',
      'để trống tên: báo lỗi ngay tại ô nhập',
      e1.some((x) => /Tên tiếng Việt không được để trống/.test(x)),
      { e1 },
    );
    await f('Phòng trưng bày').click();
    await p.getByRole('option').filter({ hasText: 'QA Phòng Đông Sơn' }).click();
    if (!(await f('Phòng trưng bày').inputValue())) {
      await f('Phòng trưng bày').click();
      await p.getByRole('option').filter({ hasText: 'QA Phòng Đông Sơn' }).click();
    }
    await f(TV).fill(N);
    await d.getByRole('tab', { name: 'Vị trí 3D' }).click();
    await d.getByRole('radio', { name: /Bục 04/ }).check({ force: true });
    await f('Scale X').fill('0');
    await p.keyboard.press('Tab');
    await p.waitForTimeout(300);
    const after = await f('Scale X').inputValue();
    const cr = p
      .waitForResponse((r) => r.url().endsWith('/admin/exhibits') && r.request().method() === 'POST', { timeout: 6000 })
      .catch(() => null);
    await save();
    const r = await cr;
    const e2 = (await d.isVisible()) ? await alerts(d) : [];
    await shot(p, 'ti05-scale-0');
    check('TI-05', 'Scale X = 0: báo lỗi ngay tại ô nhập', !r && e2.some((x) => /Scale X/.test(x)), {
      ô_tự_đổi_thành: after,
      đã_tạo_bản_nháp: r?.status(),
      scale_gửi_lên: r && r.request().postDataJSON().scale,
    });
    let id = r && (await r.json()).data.id;
    if (!id) {
      await f('Scale X').fill('1');
      const c2 = p.waitForResponse((x) => x.url().endsWith('/admin/exhibits') && x.request().method() === 'POST');
      await save();
      id = (await (await c2).json()).data.id;
    }
    state.ti = { ...(state.ti ?? {}), trong1: id };
    T.save();
    const d2 = await openEdit(p, N);
    await d2.getByRole('textbox', { name: vi }).fill('Mô tả tự lưu 111');
    const ok = await d2
      .getByText(/Đã lưu nháp lúc/)
      .waitFor({ timeout: 15000 })
      .then(
        () => true,
        () => false,
      );
    await p.reload();
    const d3 = await openEdit(p, N);
    const got = await d3.getByRole('textbox', { name: vi }).inputValue();
    check('TI-05', 'tự lưu: tải lại trang vẫn còn nội dung', ok && got === 'Mô tả tự lưu 111', { ok, got });
    await ctx.setOffline(true);
    await d3.getByRole('textbox', { name: vi }).fill('Mô tả khi mất mạng 222');
    await p.waitForTimeout(9000);
    const m = clean(await d3.innerText()).match(/[^.]*(thất bại|chưa lưu|mất kết nối|không kết nối|thử lại)[^.]*/i)?.[0];
    await shot(p, 'ti05-offline');
    await ctx.setOffline(false);
    let saved = false;
    for (let i = 0; i < 20 && !saved; i++) {
      await p.waitForTimeout(1500);
      saved =
        (await get(id)).revision?.content?.description?.vi === 'Mô tả khi mất mạng 222' ||
        JSON.stringify(await get(id)).includes('khi mất mạng 222');
    }
    check(
      'TI-05',
      'mất mạng: báo tự lưu thất bại, có mạng lại thì lưu tiếp, không mất chữ',
      !!m && saved && (await d3.getByRole('textbox', { name: vi }).inputValue()) === 'Mô tả khi mất mạng 222',
      { m, saved },
    );
    await ctx.close();
  });

  await run('TI-06', 'hai người sửa cùng lúc', async () => {
    const name = `QA-TI-Xung đột ${Date.now() % 10000}`;
    const e = await create({ ...fullBody('a', 4, name, 'Conflict'), audioViId: null, subtitleViId: null });
    const A = await T.profile(b),
      B = await T.profile(b);
    const pa = await T.signedIn(A, 'editor'),
      pb = await T.signedIn(B, 'admin');
    const da = await openEdit(pa, name),
      db = await openEdit(pb, name);
    await da.getByRole('textbox', { name: vi }).fill('AAA');
    await da.getByText(/Đã lưu nháp lúc/).waitFor({ timeout: 15000 });
    await db.getByRole('textbox', { name: vi }).fill('BBB');
    const warn = await db
      .getByText('Có bản mới hơn trên máy chủ')
      .waitFor({ timeout: 15000 })
      .then(
        () => true,
        () => false,
      );
    await shot(pb, 'ti06');
    const cur = JSON.stringify(await get(e.id));
    check(
      'TI-06',
      'Admin nhận báo "Có bản mới hơn trên máy chủ", AAA không bị ghi đè',
      warn && cur.includes('"AAA"') && !cur.includes('"BBB"'),
      { warn },
    );
    await db.getByRole('button', { name: 'Tải bản mới nhất' }).click();
    await pb.waitForTimeout(2500);
    check(
      'TI-06',
      'tải bản mới nhất thì thấy AAA',
      (await pb.getByRole('dialog').getByRole('textbox', { name: vi }).inputValue()) === 'AAA',
    );
    await api('DELETE', `/admin/exhibits/${e.id}`, { token: await tokenOf('editor') });
    await A.close();
    await B.close();
  });

  await run('TI-07', 'bục, hotspot, thứ tự', async () => {
    const name = `QA-TI-Hotspot ${Date.now() % 10000}`;
    const e = await create({
      ...fullBody('a', 4, name, 'Hotspots'),
      modelId: state.media.glb,
      audioViId: null,
      subtitleViId: null,
    });
    const ctx = await T.profile(b);
    const p = await T.signedIn(ctx, 'editor');
    const d = await openEdit(p, name);
    await d.getByRole('tab', { name: 'Vị trí 3D' }).click();
    const radios = await d
      .getByRole('radio', { name: /Bục/ })
      .evaluateAll((x) =>
        x.map((r) => r.getAttribute('aria-label') || r.closest('label')?.innerText || r.parentElement.innerText),
      );
    const names = radios.length ? radios : [];
    const snap = await d.ariaSnapshot();
    check(
      'TI-07',
      'lưới 5 bục: bục đã có hiện vật ghi rõ tên',
      (snap.match(/radio "Bục/g) ?? []).length === 5 && /Bục 01[^"]*đã có hiện vật: Trống đồng Ngọc Lũ/.test(snap),
      names.slice(0, 5),
    );
    await d.getByRole('tab', { name: 'Hotspots' }).click();
    const pos = async () => d.getByRole('textbox', { name: /^Vị trí [XYZ]/ }).evaluateAll((x) => x.map((i) => i.value));
    for (let i = 0; i < 3; i++) {
      await d.getByRole('button', { name: 'Thêm hotspot' }).click();
      await p.waitForTimeout(300);
      await d
        .getByRole('textbox', { name: 'Tiêu đề (Tiếng Việt)' })
        .nth(i)
        .fill(`H${i + 1}`);
      await d
        .getByRole('textbox', { name: 'Tiêu đề (Tiếng Anh)' })
        .nth(i)
        .fill(`E${i + 1}`);
      await d
        .getByRole('textbox', { name: 'Nội dung (Tiếng Việt)' })
        .nth(i)
        .fill(`Nội dung ${i + 1}`);
      await d
        .getByRole('textbox', { name: 'Nội dung (Tiếng Anh)' })
        .nth(i)
        .fill(`Body ${i + 1}`);
    }
    const p0 = await pos();
    const pick = d.getByRole('button', { name: /Chọn trên mô hình/ });
    console.log('   nút chọn trên mô hình:', await pick.count());
    for (let i = 0; i < 3; i++) {
      const own = (await pick.count()) >= 3;
      if (own) await pick.nth(i).click();
      else if (await pick.count()) await pick.first().click();
      await p.waitForTimeout(2500);
      const dlg = p.getByRole('dialog').last();
      const c = dlg.locator('canvas').last();
      const box = await c.boundingBox();
      await p.mouse.click(box.x + box.width * (0.44 + i * 0.05), box.y + box.height * (0.48 + i * 0.03));
      await p.waitForTimeout(700);
      await shot(p, `ti07-chon-${i}`);
      const done = dlg.getByRole('button', { name: /Dùng vị trí|Xong|Xác nhận|Lưu vị trí|Áp dụng/ });
      if (await done.count()) await done.first().click();
      else if ((await p.getByRole('dialog').count()) > 1) await p.keyboard.press('Escape');
      await p.waitForTimeout(600);
    }
    const p1 = await pos();
    check('TI-07', 'đặt vị trí bằng "Chọn trên mô hình" có tác dụng', JSON.stringify(p0) !== JSON.stringify(p1), { p0, p1 });
    await d.getByRole('button', { name: 'Đưa hotspot #3 lên trên' }).click();
    await p.waitForTimeout(300);
    await d.getByRole('button', { name: 'Xóa hotspot #2' }).click();
    await p.waitForTimeout(300);
    const want = {
      t: await d.getByRole('textbox', { name: 'Tiêu đề (Tiếng Việt)' }).evaluateAll((x) => x.map((i) => i.value)),
      c: await d.getByRole('textbox', { name: 'Nội dung (Tiếng Việt)' }).evaluateAll((x) => x.map((i) => i.value)),
      p: await pos(),
    };
    const up = p
      .waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes(e.id), { timeout: 9000 })
      .catch(() => null);
    await d.getByRole('button', { name: /^Lưu/ }).last().click();
    await up;
    await p.waitForTimeout(1500);
    const d2 = await openEdit(p, name);
    await d2.getByRole('tab', { name: 'Hotspots' }).click();
    await p.waitForTimeout(800);
    const got = {
      t: await d2.getByRole('textbox', { name: 'Tiêu đề (Tiếng Việt)' }).evaluateAll((x) => x.map((i) => i.value)),
      c: await d2.getByRole('textbox', { name: 'Nội dung (Tiếng Việt)' }).evaluateAll((x) => x.map((i) => i.value)),
      p: await d2.getByRole('textbox', { name: /^Vị trí [XYZ]/ }).evaluateAll((x) => x.map((i) => i.value)),
    };
    check(
      'TI-07',
      'mở lại: hotspot giữ đúng vị trí, nội dung, thứ tự',
      JSON.stringify(want) === JSON.stringify(got) && want.t.join() === 'H1,H2',
      { want, got },
    );
    const names2 = async () =>
      (await api('GET', `/rooms/${state.rooms.b.slug}`)).data.exhibits
        .sort((x, y) => x.displayOrder - y.displayOrder)
        .map((x) => x.name.vi ?? x.name);
    const o0 = await names2();
    await p.goto('/admin/exhibits');
    await settle(p);
    await p.getByRole('button', { name: 'Thứ tự tour' }).click();
    const m = p.getByRole('dialog');
    const rf = m.getByRole('textbox', { name: 'Phòng trưng bày' });
    if (!(await rf.inputValue()).includes('QA Phòng Gốm')) {
      await rf.click();
      await p.getByRole('option', { name: /QA Phòng Gốm/ }).click();
      await p.waitForTimeout(900);
    }
    await m.getByRole('button', { name: `Đưa "${o0[0]}" xuống dưới` }).click();
    await m.getByRole('button', { name: 'Lưu thứ tự' }).click();
    await p.waitForTimeout(2000);
    const o1 = await names2();
    const g = await T.profile(b);
    const gp = await g.newPage();
    await gp.goto(`/collection?room=${state.rooms.b.slug}`);
    await settle(gp);
    await gp.getByRole('button', { name: 'Bắt đầu tham quan 2D' }).click();
    await gp.waitForURL('**/exhibits/**');
    await gp.getByRole('heading', { level: 1 }).waitFor();
    await gp.waitForTimeout(900);
    const first = await gp.locator('h1').innerText();
    check('TI-07', 'đổi thứ tự: tour bên khách chạy theo thứ tự mới', o0[0] === o1[1] && o0[1] === o1[0] && first === o1[0], {
      trước: o0,
      sau: o1,
      bước_đầu_của_tour: first,
    });
    await g.close();
    await api('DELETE', `/admin/exhibits/${e.id}`, { token: await tokenOf('editor') });
    await ctx.close();
  });
  await b.close();
  T.done();
  process.exit(0);
})();
