// QU-09 (giao diện), 12, 13, 14, 16: trang khách, tìm kiếm, dữ liệu trên trình duyệt, bàn phím.
const U = require('../lib/browser.cjs');
const { api, state, check, run, tokenOf, shot, text } = U;
const E = state.exhibits,
  R = state.rooms;
const url = (k) => `/collection/${R[E[k].room].slug}/exhibits/${E[k].id}`;
const settle = (p) => p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});

(async () => {
  const b = await U.launch();

  await run('QU-09', 'giao diện khi mất quyền', async () => {
    const token = await tokenOf('admin');
    const ctx = await U.profile(b);
    const p = await U.signedIn(ctx, 'mod');
    await p.goto('/admin/reports');
    await settle(p);
    const cur = (await api('GET', `/roles/${state.roles.moderator}/permissions`, { token })).data;
    const list = (cur.permissions ?? cur).map((x) => x.code ?? x);
    try {
      await api('PUT', `/roles/${state.roles.moderator}/permissions`, {
        token,
        body: { permissions: list.filter((x) => x !== 'report:read') },
      });
      await p.reload();
      await settle(p);
      await p.waitForTimeout(800);
      check('QU-09', 'mod tải lại trang thì mất quyền vào Báo cáo ngay', /Không đủ quyền/.test(await text(p)), p.url());
    } finally {
      const r = await api('PUT', `/roles/${state.roles.moderator}/permissions`, { token, body: { permissions: list } });
      check('QU-09', 'khôi phục quyền', r.status < 300, String(r.status));
    }
    await p.reload();
    await settle(p);
    check('QU-09', 'có lại quyền sau khi khôi phục', !/Không đủ quyền/.test(await text(p)));
    await ctx.close();
  });

  await run('QU-12', 'tìm kiếm', async () => {
    const ctx = await U.profile(b);
    const p = await ctx.newPage();
    await p.goto('/collection');
    await settle(p);
    const box = p.getByLabel('Tìm kiếm hiện vật');
    const out = {};
    for (const q of ['Thạp đồng', 'thap dong', 'THẠP ĐỒNG', '  Thạp   đồng  ', '%', "'", 'zzzz']) {
      await box.fill(q);
      await p.waitForTimeout(1300);
      await settle(p);
      out[q] = {
        h3: await p.locator('main h3').allInnerTexts(),
        empty: /Không tìm thấy|Không có hiện vật|chưa có/i.test(await p.locator('main').innerText()),
      };
    }
    if (process.env.V) console.log(JSON.stringify(out, null, 1));
    const has = (q) => out[q].h3.some((x) => /Thạp đồng/.test(x)) && !out[q].h3.some((x) => /Rìu/.test(x));
    check('QU-12', 'có dấu', has('Thạp đồng'), out['Thạp đồng']);
    check('QU-12', 'không dấu cho cùng kết quả', has('thap dong'), out['thap dong']);
    check('QU-12', 'chữ hoa cho cùng kết quả', has('THẠP ĐỒNG'), out['THẠP ĐỒNG']);
    check('QU-12', 'thừa khoảng trắng cho cùng kết quả', has('  Thạp   đồng  '), out['  Thạp   đồng  ']);
    check('QU-12', '% không trả về toàn bộ', out['%'].h3.length < 3, out['%']);
    check('QU-12', 'zzzz báo không có', out.zzzz.empty && !out.zzzz.h3.length, out.zzzz);
    await box.fill('Bình gốm');
    await p.waitForTimeout(1500);
    await settle(p);
    const t = await p.locator('main').innerText();
    await shot(p, 'qu12-phong-khac');
    check(
      'QU-12',
      'tìm hiện vật phòng khác có mục riêng',
      /Bình gốm hoa nâu/.test(t) && /phòng khác/i.test(t),
      t.replace(/\s+/g, ' ').slice(0, 400),
    );
    await box.fill('');
    await p.waitForTimeout(900);
    let want;
    for (let i = 0; i < 5; i++) {
      want = i % 2 ? R.a.name : R.b.name;
      await p.getByRole('button', { name: /Chọn phòng trưng bày/ }).click();
      await p.getByRole('group', { name: 'Chọn phòng trưng bày' }).getByRole('button', { name: want }).click();
    }
    await settle(p);
    await p.waitForTimeout(1000);
    const h = await p.locator('main h2').first().innerText();
    const l = await p.locator('main h3').allInnerTexts();
    check(
      'QU-12',
      'đổi phòng nhanh 5 lần: danh sách đúng phòng cuối',
      h.includes(want) && l.includes('Bình gốm hoa nâu') && !l.includes('Trống đồng Ngọc Lũ'),
      { want, h, l },
    );
    check('QU-12', 'không có 5xx', !ctx.log.http5xx.length, ctx.log.http5xx);
    await ctx.close();
  });

  await run('QU-13', 'chi tiết và đường dẫn', async () => {
    const ctx = await U.profile(b);
    const p = await ctx.newPage();
    await p.goto(url('trong'));
    await settle(p);
    check('QU-13', 'mở link ở trình duyệt khác', (await p.locator('h1').innerText()) === E.trong.vi);
    await p.goto(`/e/${E.trong.id}`);
    await p.waitForURL('**/exhibits/**').catch(() => {});
    await p
      .getByRole('heading', { level: 1, name: E.trong.vi })
      .waitFor()
      .catch(() => {});
    check(
      'QU-13',
      'link ngắn /e/ chuyển đúng trang',
      p.url().endsWith(url('trong')) && (await p.locator('h1').innerText()) === E.trong.vi,
      p.url(),
    );
    for (const [n, u] of [
      ['ID sai', url('trong').slice(0, -4) + '0000'],
      ['ID hỏng', url('trong').slice(0, -4) + 'zz'],
      ['tên phòng sai', url('trong').replace(R.a.slug, 'phong-la')],
      ['/e/ sai', '/e/abc'],
      ['trang lạ', '/khong-co-trang-nay'],
    ]) {
      await p.goto(u);
      await settle(p);
      await p.waitForTimeout(700);
      const t = (await p.locator('main').count()) ? await p.locator('main').first().innerText() : await text(p);
      const links = await p.locator('main a, main button').count();
      const ok =
        /không tìm thấy|không tồn tại|không có|không hợp lệ|chưa/i.test(t) ||
        (n === 'tên phòng sai' && (await p.locator('h1').innerText()) === E.trong.vi);
      check('QU-13', `${n}: có thông báo rõ và lối về`, ok && links > 0, {
        t: t.replace(/\s+/g, ' ').slice(0, 220),
        links,
        at: new URL(p.url()).pathname,
      });
    }
    await p.goto(url('trong'));
    await settle(p);
    const au = () =>
      p.evaluate(() =>
        [...document.querySelectorAll('audio')].map((a) => ({
          paused: a.paused,
          t: a.currentTime,
          src: a.currentSrc.split('/').pop(),
          d: a.duration,
        })),
      );
    await p.getByRole('button', { name: 'Phát', exact: true }).click();
    await p
      .waitForFunction(() => [...document.querySelectorAll('audio')].some((a) => a.currentTime > 0.6), null, { timeout: 8000 })
      .catch(() => {});
    const a1 = await au();
    await p.getByRole('slider', { name: 'Tua âm thanh' }).focus();
    for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(400);
    const a2 = await au();
    await p.getByRole('button', { name: 'English', exact: true }).first().click();
    await p.waitForTimeout(1200);
    const a3 = await au();
    check(
      'QU-13',
      'audio phát, tua, đổi ngôn ngữ',
      a1.some((x) => !x.paused && x.t > 0.5) &&
        a2[0]?.t > a1[0]?.t + 1 &&
        a3[0]?.src !== a1[0]?.src &&
        a3.filter((x) => !x.paused).length <= 1,
      { a1, a2, a3 },
    );
    const src = p.getByRole('heading', { name: 'Nguồn & bản quyền' });
    await src.scrollIntoViewIfNeeded();
    const sec = await src.locator('xpath=..').innerText();
    check('QU-13', 'Nguồn & bản quyền có nội dung', sec.length > 30, sec.replace(/\s+/g, ' ').slice(0, 200));
    await p.goto('/collection');
    await settle(p);
    await p
      .getByRole('link', { name: `Xem chi tiết ${E.riu.vi}` })
      .first()
      .click();
    await p.waitForURL('**/exhibits/**');
    const y = p.url();
    await p.goBack();
    await p.waitForTimeout(900);
    const back = new URL(p.url()).pathname;
    await p.goForward();
    await p.waitForTimeout(900);
    check(
      'QU-13',
      'Back và Forward',
      back.startsWith('/collection') &&
        !back.includes('/exhibits/') &&
        p.url() === y &&
        (await p.locator('h1').innerText()) === E.riu.vi,
      { back, fwd: p.url() },
    );
    check('QU-13', 'không lỗi JS, không 5xx', !ctx.log.pageErrors.length && !ctx.log.http5xx.length, ctx.log.pageErrors);
    await ctx.close();
  });

  await run('QU-14', 'dữ liệu trên trình duyệt', async () => {
    const dir = U.path.join(U.DATA, `profile-${Date.now()}`);
    const opt = { channel: U.CHANNEL, headless: true, baseURL: U.WEB, locale: 'vi-VN', viewport: { width: 1366, height: 820 } };
    let c = await U.pw.chromium.launchPersistentContext(dir, opt);
    let p = await c.newPage();
    p.setDefaultTimeout(9000);
    for (const k of ['trong', 'binh', 'thap']) {
      await p.goto(url(k));
      await settle(p);
      if (k !== 'thap')
        await p
          .getByRole('button', { name: `Yêu thích ${E[k].vi}` })
          .first()
          .click();
      if (k === 'trong') await p.getByLabel('Ghi chú của bạn').fill('Ghi chú QA 123');
      await p.waitForTimeout(800);
    }
    for (const [room, k] of [
      [R.a, 'trong'],
      [R.b, 'binh'],
    ]) {
      await p.goto('/collection');
      await settle(p);
      if (room === R.b) {
        await p.getByRole('button', { name: /Chọn phòng trưng bày/ }).click();
        await p.getByRole('group', { name: 'Chọn phòng trưng bày' }).getByRole('button', { name: room.name }).click();
        await p.waitForTimeout(1200);
        await settle(p);
        await p.waitForTimeout(500);
      }
      await p.getByRole('button', { name: `So sánh ${E[k].vi}` }).click();
      await p.waitForTimeout(500);
    }
    const snap = () =>
      p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => !/mantine|locale|lang|i18n/i.test(k))));
    const s1 = await snap();
    console.log('   khóa lưu:', Object.keys(s1));
    await p.reload();
    await settle(p);
    await c.close();
    c = await U.pw.chromium.launchPersistentContext(dir, opt);
    p = await c.newPage();
    p.setDefaultTimeout(9000);
    await p.goto(url('trong'));
    await settle(p);
    const note = await p.getByLabel('Ghi chú của bạn').inputValue();
    const fav = await p
      .getByRole('button', { name: /Trống đồng Ngọc Lũ/ })
      .first()
      .getAttribute('aria-pressed');
    await p.goto('/collection');
    await settle(p);
    await p.waitForTimeout(800);
    const t2 = await text(p);
    await shot(p, 'qu14-truoc');
    check('QU-14', 'còn nguyên sau khi đóng hẳn trình duyệt', note === 'Ghi chú QA 123' && fav === 'true' && /So sánh/.test(t2), {
      note,
      fav,
      so_sanh: (t2.match(/.*So sánh.*/g) ?? []).slice(0, 6),
    });
    const mt = await tokenOf('mod');
    const cur = (await api('GET', `/admin/exhibits/${E.trong.id}`, { token: mt })).data;
    const h = await api('POST', `/exhibits/${E.trong.id}/hide`, {
      token: mt,
      body: { version: cur.version, reason: 'QA thử ẩn' },
    });
    try {
      const leaks = [];
      for (const u of ['/', '/collection', '/favorites', '/compare']) {
        await p.goto(u);
        await settle(p);
        await p.waitForTimeout(900);
        const t = await text(p);
        if (/Trống đồng Ngọc Lũ|Ngoc Lu/.test(t)) leaks.push(`${u}: ${t.match(/.*(Trống đồng Ngọc Lũ|Ngoc Lu).*/)[0]}`);
      }
      await shot(p, 'qu14-sau');
      check('QU-14', 'hiện vật bị ẩn không lộ ở yêu thích, đã xem, so sánh', h.status < 300 && !leaks.length, {
        ẩn: h.status,
        msg: h.msg,
        leaks,
      });
    } finally {
      const v = (await api('GET', `/admin/exhibits/${E.trong.id}`, { token: mt })).data.version;
      const r = await api('POST', `/exhibits/${E.trong.id}/unhide`, { token: mt, body: { version: v, reason: 'QA bỏ ẩn' } });
      console.log('   bỏ ẩn:', r.status);
    }
    await c.close();
  });

  await run('QU-16', 'màn hình và bàn phím', async () => {
    for (const [w, h, z] of [
      [360, 740, 1],
      [768, 1024, 1],
      [1440, 900, 1],
      [720, 450, 2],
    ]) {
      const ctx = await U.profile(b, { viewport: { width: w, height: h }, deviceScaleFactor: z });
      const p = await ctx.newPage();
      const bad = [];
      for (const u of ['/', '/collection', url('trong'), '/posts', '/tour']) {
        await p.goto(u);
        await settle(p);
        const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (o > 0) bad.push(`${u} tràn ${o}px`);
      }
      check('QU-16', z === 2 ? 'zoom 200% (1440 → 720 px CSS): không cuộn ngang' : `${w}px: không cuộn ngang`, !bad.length, bad);
      await ctx.close();
    }
    const ctx = await U.profile(b);
    const p = await ctx.newPage();
    await p.goto('/');
    await settle(p);
    const noRing = [];
    const foc = () =>
      p.evaluate(() => {
        const e = document.activeElement;
        if (!e || e === document.body) return null;
        // tabindex=-1: trang tự đưa tới (tiêu đề sau khi chuyển trang), không phải nút người dùng Tab tới.
        const byPage = e.getAttribute('tabindex') === '-1';
        // Viền có thể vẽ ở phần tử bao ngoài (thẻ hiện vật, ô nhập).
        const ring = [e, e.parentElement, e.parentElement?.parentElement].some((x) => {
          const s = x && getComputedStyle(x);
          return s && ((s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none');
        });
        const r = e.getBoundingClientRect();
        return {
          n: (e.getAttribute('aria-label') || e.innerText || e.id || e.tagName).trim().slice(0, 60),
          ring: ring || byPage,
          href: e.getAttribute('href'),
          dlg: !!e.closest('[role=dialog]'),
          seen: r.width > 0 && r.bottom > 0 && r.top < innerHeight,
        };
      });
    /** Ô nhập báo đang chọn bằng cách đổi màu viền thay vì vẽ vòng ngoài. */
    const borderShowsFocus = () =>
      p.evaluate(() => {
        const e = document.activeElement;
        // Kết thúc ngay hiệu ứng chuyển màu, nếu không sẽ đọc phải màu cũ.
        const border = () => {
          void getComputedStyle(e).borderColor;
          for (const a of e.getAnimations()) if (a instanceof CSSTransition) a.finish();
          return getComputedStyle(e).borderColor;
        };
        const on = border();
        e.blur();
        const off = border();
        e.focus();
        return on !== off;
      });
    const tabTo = async (re, max = 90) => {
      for (let i = 0; i < max; i++) {
        await p.keyboard.press('Tab');
        await p.waitForTimeout(25);
        const f = await foc();
        // Viền có thể hiện dần: chờ rồi đo lại trước khi kết luận là thiếu.
        if (f && !f.ring && (await p.waitForTimeout(350), !(await foc())?.ring) && !(await borderShowsFocus())) noRing.push(f.n);
        if (f && re.test(f.n)) return f;
      }
      return null;
    };
    const f1 = await tabTo(/^Xem chi tiết/);
    await p.keyboard.press('Enter');
    await p.waitForURL('**/exhibits/**', { timeout: 8000 }).catch(() => {});
    await settle(p);
    check('QU-16', 'bàn phím mở được một hiện vật', !!f1 && p.url().includes('/exhibits/'), { f1, u: p.url() });
    const f2 = await tabTo(/^Phát$/);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(1500);
    check(
      'QU-16',
      'bàn phím phát được audio',
      await p.evaluate(() => [...document.querySelectorAll('audio')].some((a) => !a.paused)),
      f2,
    );
    const f3 = await tabTo(/^Báo nội dung/);
    await p.keyboard.press('Enter');
    await p.getByRole('dialog').waitFor();
    let out = 0;
    for (let i = 0; i < 14; i++) {
      await p.keyboard.press(i < 9 ? 'Tab' : 'Shift+Tab');
      await p.waitForTimeout(40);
      if (!(await foc())?.dlg) out++;
    }
    check('QU-16', 'Tab không thoát khỏi hộp thoại', out === 0, `${out} lần ra ngoài`);
    await p.keyboard.press('Escape');
    await p.getByRole('dialog').waitFor({ state: 'hidden' });
    await p.waitForTimeout(500);
    const f4 = await foc();
    check('QU-16', 'đóng hộp thoại thì quay về đúng nút vừa bấm', !!f4 && f4.n === f3?.n, f4);
    check('QU-16', 'luôn thấy viền ở phần tử đang chọn', !noRing.length, [...new Set(noRing)]);
    await ctx.close();
  });
  await b.close();
  U.done();
  process.exit(0);
})();
