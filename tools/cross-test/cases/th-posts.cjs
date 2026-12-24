// TH-13, 15, 16: bài viết, tim và bình luận, bản tin (qua hộp thư giả).
const T = require('../lib/cms.cjs');
const { state, check, run, shot, settle, clean, alerts, create, submit, publish, fullBody, api, tokenOf, fs, path } = T;
const stamp = Date.now() % 100000;
const saved = (p) =>
  p
    .getByText(/Đã lưu lúc/)
    .first()
    .waitFor({ timeout: 15000 });
const mails = () => fs.readdirSync(path.join(T.DATA, 'mails')).map((f) => fs.readFileSync(path.join(T.DATA, 'mails', f), 'utf8'));
/** Chữ của thư. Header (có link hủy đăng ký) để nguyên vì chỉ phần thân mới mã hóa quoted-printable. */
const plain = (m) => {
  const cut = m.indexOf('\r\n\r\n');
  const bytes = m
    .slice(cut)
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  let s = m.slice(0, cut) + bytes;
  for (const x of m.matchAll(/base64\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)/g)) s += Buffer.from(x[1], 'base64').toString('utf8');
  return s;
};
(async () => {
  const b = await T.launch({ args: ['--ignore-gpu-blocklist'] });

  await run('TH-13', 'vòng đời bài viết', async () => {
    const E = await T.profile(b),
      M = await T.profile(b),
      G = await T.profile(b);
    const e = await T.signedIn(E, 'editor'),
      m = await T.signedIn(M, 'mod'),
      g = await G.newPage();
    const title = `QA-TH-Bai ${stamp}`;
    await e.goto('/admin/posts/new');
    await settle(e);
    await e.getByLabel('Tiêu đề', { exact: true }).fill(title);
    const ed = e.locator('[contenteditable=true]').first();
    await ed.click();
    console.log(
      '   thanh công cụ:',
      (await e.locator('button[aria-label]').evaluateAll((x) => x.map((i) => i.getAttribute('aria-label'))))
        .join(' / ')
        .slice(0, 500),
    );
    await e.keyboard.type('## Tiêu đề phụ QA');
    await e.keyboard.press('Enter');
    await e.keyboard.type('Đoạn một của bài viết thử.');
    await e.keyboard.press('Enter');
    await e.keyboard.type('- mục một');
    await e.keyboard.press('Enter');
    await e.keyboard.type('mục hai');
    await e.keyboard.press('Enter');
    await e.keyboard.press('Enter');
    await e.keyboard.type('Đoạn hai có đường dẫn ');
    await e.keyboard.type('https://example.com ');
    const fi = e.locator('input[type=file]');
    const k = await fi.count();
    console.log('   ô chọn file:', k);
    const f = path.join(T.FILES, 'that.jpg');
    if (k) {
      await fi.last().setInputFiles(f);
      await e.waitForTimeout(2500);
      if (k > 1) {
        await fi.first().setInputFiles(f);
        await e.waitForTimeout(2500);
      }
    }
    await saved(e);
    await e.waitForTimeout(2500);
    await shot(e, 'th13-soan');
    const url = e.url();
    const html0 = await ed.innerHTML();
    await e.reload();
    await settle(e);
    await e.waitForTimeout(1200);
    const html = await e.locator('[contenteditable=true]').first().innerHTML();
    const has = {
      tiêu_đề: (await e.getByLabel('Tiêu đề', { exact: true }).inputValue()) === title,
      tiêu_đề_phụ: /<h[23]/.test(html),
      danh_sách: /<li/.test(html),
      link: /<a /.test(html),
      ảnh: /<img/.test(html),
      bìa:
        (await e.getByRole('button', { name: 'Đổi ảnh' }).count()) > 0 ||
        (await e.getByRole('button', { name: 'Bỏ ảnh' }).count()) > 0,
    };
    check(
      'TH-13',
      'tải lại không mất nội dung (tiêu đề phụ, danh sách, link, ảnh, ảnh bìa)',
      Object.values(has).every(Boolean),
      has,
    );
    const pubBtn = await e.getByRole('button', { name: /^Xuất bản$/ }).count();
    check('TH-13', 'Editor không có nút Xuất bản', pubBtn === 0);
    const id = url.split('/').pop();
    const send = async () => {
      const w = e.waitForResponse((r) => /\/submit$/.test(r.url()), { timeout: 9000 });
      await e
        .getByRole('button', { name: /Gửi duyệt|Gửi lại/ })
        .first()
        .click();
      await e.waitForTimeout(400);
      const c = e.getByRole('dialog').getByRole('button', { name: /Gửi/ });
      if (await c.count()) await c.last().click();
      return (await w).status();
    };
    const see = async (t) => {
      await g.goto('/posts');
      await settle(g);
      await g.waitForTimeout(700);
      return (await T.text(g)).includes(t);
    };
    const s1 = await send();
    const g1 = await see(title);
    await m.goto(`/admin/posts/${id}`);
    await settle(m);
    await m
      .getByRole('button', { name: /Trả về/ })
      .first()
      .click();
    await m.getByLabel('Góp ý cần sửa').fill('Sửa đoạn 2');
    await m.getByRole('dialog').getByRole('button').last().click();
    await m.waitForTimeout(1500);
    await e.goto(`/admin/posts/${id}`);
    await settle(e);
    await e.waitForTimeout(900);
    const note = (await T.text(e)).includes('Sửa đoạn 2');
    await e.locator('[contenteditable=true]').first().click();
    await e.keyboard.press('Control+End');
    await e.keyboard.type(' Đoạn đã sửa theo góp ý.');
    await e.waitForTimeout(500);
    await saved(e);
    await e.waitForTimeout(2500);
    const s2 = await send();
    check('TH-13', 'khách chưa thấy bài khi chờ duyệt; Editor thấy góp ý và gửi lại được', s1 < 300 && !g1 && note && s2 < 300, {
      s1,
      g1,
      note,
      s2,
    });
    const pub = async (n) => {
      await m.goto(`/admin/posts/${id}`);
      await settle(m);
      await m.waitForTimeout(700);
      const w = m.waitForResponse((r) => /\/publish$/.test(r.url()), { timeout: 9000 });
      await m.getByRole('button', { name: n }).first().click();
      await m.waitForTimeout(400);
      const c = m.getByRole('dialog').getByRole('button', { name: n });
      if (await c.count()) await c.last().click();
      return (await w).status();
    };
    const p1 = await pub(/^Xuất bản$/);
    const g2 = await see(title);
    const post = (await api('GET', `/posts/${id}`, { token: await tokenOf('admin') })).data;
    await g.goto(`/posts/${post.slug}`);
    await settle(g);
    await g.waitForTimeout(700);
    const body = await T.text(g);
    await shot(g, 'th13-khach');
    check(
      'TH-13',
      'xuất bản xong khách thấy bài đúng nội dung',
      p1 < 300 && g2 && body.includes('Đoạn đã sửa theo góp ý.') && body.includes('Tiêu đề phụ QA'),
      { p1, g2 },
    );
    const t2 = `${title} (mới)`;
    await e.goto(`/admin/posts/${id}`);
    await settle(e);
    await e.waitForTimeout(700);
    await e.getByLabel('Tiêu đề', { exact: true }).fill(t2);
    await e.waitForTimeout(4000);
    const g3 = await see(t2),
      g3b = await see(title);
    check('TH-13', 'bước 5: khách vẫn thấy tiêu đề cũ', !g3 && g3b, { g3, g3b });
    const s3 = await send();
    const p2 = await pub(/Cập nhật bản đăng|^Xuất bản$/);
    const g4 = await see(t2);
    check('TH-13', 'duyệt bản mới: khách thấy tiêu đề mới', s3 < 300 && p2 < 300 && g4, { s3, p2, g4 });
    state.post = { id, slug: post.slug, title: t2 };
    T.save();
    const langs = {};
    for (const l of ['en', 'ja']) {
      await g.goto(`/posts/${post.slug}`);
      await settle(g);
      const sel = g.locator('header select').first();
      if (await sel.count()) await sel.selectOption(l).catch(() => {});
      await g.waitForTimeout(1200);
      const t = await T.text(g);
      langs[l] = [/Bình luận|Tim bài này|Chia sẻ|Gửi bình luận|phút đọc/].map((r) => t.match(r)?.[0]).filter(Boolean);
      await shot(g, `qu15-bai-${l}`);
    }
    check(
      'QU-15',
      'trang bài viết không còn chữ giao diện tiếng Việt ở English và 日本語',
      Object.values(langs).every((x) => !x.length),
      langs,
    );
    for (const c of [E, M, G]) {
      if (c.log.http5xx.length || c.log.pageErrors.length)
        check('TH-13', 'không có 5xx hay lỗi JS', false, [c.log.http5xx, c.log.pageErrors]);
      await c.close();
    }
  });

  await run('TH-15', 'tương tác và bình luận', async () => {
    const G = await T.profile(b),
      H = await T.profile(b),
      M = await T.profile(b);
    const g = await G.newPage(),
      h = await H.newPage(),
      m = await T.signedIn(M, 'mod');
    let dlg = 0;
    for (const p of [g, h, m])
      p.on('dialog', (d) => {
        dlg++;
        d.dismiss();
      });
    const u = `/posts/${state.post.slug}`;
    await g.goto(u);
    await settle(g);
    const like = g.locator('button[aria-pressed]').filter({ hasText: /\d/ }).first();
    const st = async () => {
      await g.waitForTimeout(1200);
      return { t: clean(await like.innerText()), on: await like.getAttribute('aria-pressed') };
    };
    const cnt = async () => (await api('GET', `/posts/${state.post.id}`, { token: await tokenOf('admin') })).data.likeCount;
    const a0 = await st();
    await like.click();
    const a1 = await st();
    const c1 = await cnt();
    await g.reload();
    await settle(g);
    const a2 = await st();
    await like.click();
    const a3 = await st();
    const c3 = await cnt();
    await shot(g, 'th15-tim');
    check(
      'TH-15',
      'tim hiện đúng số, giữ nguyên sau tải lại, bỏ tim về như cũ',
      a1.on === 'true' && /1/.test(a1.t) && a2.on === 'true' && /1/.test(a2.t) && a3.on === 'false' && c1 === 1 && c3 === 0,
      { a0, a1, a2, a3, db: [c1, c3] },
    );
    const msg = `<script>alert(1)</script> <b>đậm</b> ${stamp}`;
    const sec = g.locator('#comments');
    await sec.locator('input').first().fill('Minh');
    await sec.locator('textarea').fill(msg);
    const w = g.waitForResponse((r) => /\/comments$/.test(r.url()) && r.request().method() === 'POST');
    await sec.locator('button[type=submit]').click();
    const s1 = (await w).status();
    await g.waitForTimeout(800);
    const sees = async () => {
      await h.goto(u);
      await settle(h);
      await h.waitForTimeout(900);
      return h.locator('#comments').innerText();
    };
    const v0 = (await sees()).includes(`${stamp}`);
    const act = async (n) => {
      await m.goto('/admin/post-comments');
      await settle(m);
      await m.waitForTimeout(700);
      let row = m.locator('main').getByText(`${stamp}`).first();
      if (!(await row.count())) {
        for (const tab of ['Đã hiển thị', 'Đã ẩn']) {
          const x = m.locator('label').filter({ hasText: tab }).first();
          if (await x.count()) {
            await x.click();
            await m.waitForTimeout(1000);
            if (await row.count()) break;
          }
        }
      }
      const box = row.locator('xpath=ancestor::*[.//button][1]');
      const r = m.waitForResponse((y) => /post-comments\//.test(y.url()), { timeout: 8000 });
      r.catch(() => {});
      await box.getByRole('button', { name: n }).first().click();
      await m.waitForTimeout(400);
      const c = m.getByRole('dialog').getByRole('button', { name: /^Xóa$/ });
      if (await c.count()) await c.click();
      const s = (await r).status();
      await m.waitForTimeout(500);
      return s;
    };
    const k1 = await act(/Duyệt/);
    const t1 = await sees();
    await shot(h, 'th15-bl');
    check(
      'TH-15',
      'bình luận chỉ hiện sau khi duyệt, HTML thành chữ, không có hộp alert',
      s1 < 300 && !v0 && k1 < 300 && t1.includes(msg) && dlg === 0 && !(await h.locator('#comments b:text-is("đậm")').count()),
      { s1, v0, k1, dlg },
    );
    const k2 = await act(/Ẩn/);
    const v2 = (await sees()).includes(`${stamp}`);
    const k3 = await act(/Xóa/);
    const v3 = (await sees()).includes(`${stamp}`);
    check('TH-15', 'ẩn rồi xóa: không còn hiện', k2 < 300 && !v2 && k3 < 300 && !v3, { k2, v2, k3, v3 });
    await g.reload();
    await settle(g);
    const i = sec.locator('input').first(),
      ta = sec.locator('textarea'),
      sb = sec.locator('button[type=submit]');
    await ta.fill('nội dung');
    const off = await sb.isDisabled();
    await i.fill('a'.repeat(81));
    const l1 = (await i.inputValue()).length;
    await i.fill('');
    await i.pressSequentially('b'.repeat(81), { delay: 0 });
    const l1b = (await i.inputValue()).length;
    await ta.fill('');
    await ta.focus();
    await g.evaluate(() => document.execCommand('insertText', false, 'a'.repeat(2001)));
    const l2 = (await ta.inputValue()).length;
    const big = [
      await api('POST', `/public/posts/${state.post.slug}/comments`, {
        body: { visitorId: 'qa-visitor-000000000001', authorName: 'a'.repeat(81), body: 'x', website: '' },
      }),
      await api('POST', `/public/posts/${state.post.slug}/comments`, {
        body: { visitorId: 'qa-visitor-000000000001', authorName: 'a', body: 'a'.repeat(2001), website: '' },
      }),
    ];
    check(
      'TH-15',
      'tên trống, tên 81 ký tự, nội dung 2.001 ký tự bị chặn, không 5xx',
      off && l1b === 80 && l2 <= 2000 && big.every((x) => x.status === 400 || x.status === 429),
      { off, l1, l1b, l2, api: big.map((x) => x.status) },
    );
    for (const c of [G, H, M]) {
      if (c.log.http5xx.length) check('TH-15', 'không có 5xx', false, c.log.http5xx);
      await c.close();
    }
  });

  await run('TH-16', 'bản tin (hộp thư giả)', async () => {
    const G = await T.profile(b);
    const g = await G.newPage();
    await g.goto('/');
    await settle(g);
    const em = `qa.bantin.${stamp}@example.com`,
      em2 = `qa.chuaxn.${stamp}@example.com`;
    const box = g.getByLabel('Email của bạn'),
      btn = g.getByRole('button', { name: 'Đăng ký' }),
      ag = g.getByRole('checkbox').last();
    const sub = () => G.log.status.filter((x) => x[2].startsWith('/public/newsletter/subscribe')).length;
    const say = async () =>
      (await alerts(g)).join() ||
      (await box.evaluate((e) => e.validationMessage)) ||
      (await ag.evaluate((e) => e.validationMessage)) ||
      clean(await g.getByRole('region', { name: /Nhận tin/ }).innerText());
    await box.scrollIntoViewIfNeeded();
    await box.fill('abc');
    await btn.click({ force: true });
    await g.waitForTimeout(400);
    const v1 = await say();
    const n1 = sub();
    await box.fill(em);
    const dis = await btn.isDisabled();
    if (!dis) await btn.click();
    await g.waitForTimeout(400);
    const v2 = await say();
    const n2 = sub();
    check('TH-16', 'email sai và chưa đồng ý: bị chặn đúng lý do', n1 === 0 && n2 === 0 && !!v1 && (dis || !!v2), {
      v1: v1.slice(0, 120),
      v2: v2.slice(0, 200),
      nút_khóa: dis,
    });
    await ag.check();
    const w = g.waitForResponse((r) => /subscribe$/.test(r.url()));
    await btn.click();
    const s = (await w).status();
    await T.sleep(1500);
    const mine = (to, re) =>
      mails()
        .filter((x) => x.includes(to))
        .map(plain)
        .filter((x) => re.test(x));
    const m1 = mine(em, /confirm|xac-nhan|token/i);
    const lk = m1[0]?.match(/https?:\/\/[^\s"'<>]+(confirm|xac-nhan)[^\s"'<>]*/i)?.[0]?.replace(/&amp;/g, '&');
    console.log('   thư xác nhận:', m1.length, lk?.replace(/token=.*/, 'token=…'));
    const visit = async (u) => {
      await g.goto(u.replace(/^https?:\/\/[^/]+/, T.WEB));
      await settle(g);
      await g.waitForTimeout(1200);
      const bt = g.locator('main').getByRole('button', { name: /Xác nhận|Hủy đăng ký/ });
      if (await bt.count()) {
        await bt.first().click();
        await g.waitForTimeout(1200);
      }
      return clean(await g.locator('main').innerText());
    };
    const c1 = await visit(lk);
    const c2 = await visit(lk);
    check(
      'TH-16',
      'xác nhận được; dùng lại link báo không còn hiệu lực',
      s < 300 && !/không còn hiệu lực|hết hạn/i.test(c1) && /hiệu lực|hết hạn|đã được dùng/i.test(c2),
      { c1: c1.slice(0, 160), c2: c2.slice(0, 160) },
    );
    await api('POST', '/public/newsletter/subscribe', { body: { email: em2, consent: true, locale: 'vi' } }).then(
      async (r) => r.status === 400 && console.log('   đăng ký thứ hai:', r.text.slice(0, 200)),
    );
    const room = await T.tempRoom('bản tin');
    const mk = async (slot, n) => {
      const e = await create(fullBody(room, slot, n, 'Digest'));
      await submit(e.id);
      const r = await publish(e.id);
      if (r.status >= 300) throw new Error('xuất bản: ' + r.text.slice(0, 200));
      return e;
    };
    const x1 = await mk(0, `QA-TH-Bản tin ${stamp}`);
    const A = await T.profile(b);
    const a = await T.signedIn(A, 'admin');
    await settle(a);
    const send = async () => {
      await a.goto('/admin');
      await settle(a);
      await a.waitForTimeout(800);
      const bt = a.getByRole('button', { name: /Gửi bản tin|Gửi/ }).last();
      if (await bt.isDisabled()) return 'nút khóa: ' + clean(await bt.locator('xpath=ancestor::*[3]').innerText());
      const r = a.waitForResponse((y) => /digest\/send/.test(y.url()), { timeout: 9000 });
      await bt.click();
      await a.waitForTimeout(500);
      const c = a.getByRole('dialog').getByRole('button', { name: /Gửi/ });
      if (await c.count()) await c.last().click();
      const j = await (await r).json();
      await a.waitForTimeout(900);
      return (await alerts(a)).join(' | ') + ' ' + JSON.stringify(j.data);
    };
    const n0 = mails().length;
    const d1 = await send();
    await T.sleep(1500);
    const d = mine(em, new RegExp(x1.id));
    check('TH-16', 'chỉ email đã xác nhận nhận bản tin', d.length === 1 && !mine(em2, new RegExp(x1.id)).length, {
      d1,
      thư_mới: mails().length - n0,
    });
    const d2 = await send();
    check('TH-16', 'gửi lần hai: báo không có hiện vật mới', /(không có|chưa có|\b0) hiện vật mới/i.test(d2), d2);
    const el = d[0].match(new RegExp(`https?://[^\\s"'<>]+${x1.id}[^\\s"'<>]*`))[0];
    await g.goto(el.replace(/^https?:\/\/[^/]+/, T.WEB));
    await settle(g);
    await g.waitForTimeout(1200);
    check('TH-16', 'link trong email mở đúng hiện vật', (await T.text(g)).includes(`QA-TH-Bản tin ${stamp}`), el);
    const un = d[0].match(/https?:\/\/[^\s"'<>]+(unsubscribe|huy)[^\s"'<>]*/i)[0].replace(/&amp;/g, '&');
    const u1 = await visit(un);
    const x2 = await mk(1, `QA-TH-Bản tin 2 ${stamp}`);
    const d3 = await send();
    await T.sleep(1500);
    check('TH-16', 'hủy rồi thì không nhận nữa', /đã hủy|hủy đăng ký/i.test(u1) && !mine(em, new RegExp(x2.id)).length, {
      u1: u1.slice(0, 160),
      d3,
    });
    await G.close();
    await A.close();
  });
  await b.close();
  T.done();
  process.exit(0);
})();
