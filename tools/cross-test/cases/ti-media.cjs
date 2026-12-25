// TI-01, 02, 03, 04: thư viện media.
const U = require('../lib/browser.cjs');
const { api, state, check, run, tokenOf, shot, path, fs } = U;
const F = (n) => path.join(U.FILES, n);
const settle = (p) => p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
const clean = (s) => s.replace(/\s+/g, ' ').trim();
(async () => {
  const b = await U.launch();
  const ctx = await U.profile(b);
  const p = await U.signedIn(ctx, 'editor');
  const token = await tokenOf('editor');
  const items = async () => {
    const d = (await api('GET', '/admin/media?pageSize=100', { token })).data;
    return d.items ?? d;
  };
  const pickKind = async (kind) => {
    await p.getByRole('textbox', { name: 'Loại media' }).click();
    await p.getByRole('option', { name: kind }).first().click();
  };
  const KIND = { jpg: /ảnh/i, png: /ảnh/i, glb: /3D|GLB|Mô hình/i, mp3: /audio|âm thanh/i, vtt: /phụ đề|VTT/i };
  const isUp = (r) => r.url().includes('/admin/media/upload') && r.request().method() === 'POST';
  /** Chọn file qua nút; trả trạng thái máy chủ (null = giao diện chặn) và mọi thông báo đang hiện. */
  const upload = async (name, how = 'chọn') => {
    await p.goto('/admin/media');
    await settle(p);
    await pickKind(KIND[name.split('.').pop()]);
    const resp = p.waitForResponse(isUp, { timeout: 7000 }).catch(() => null);
    let bar = false;
    // Thanh ở 0% có chiều rộng 0 nên chỉ xét có mặt trong trang, không xét nhìn thấy.
    const watch = p
      .getByLabel('Tiến độ tải lên')
      .waitFor({ state: 'attached', timeout: 4000 })
      .then(
        () => {
          bar = true;
        },
        () => {},
      );
    if (how === 'kéo thả') {
      const data = U.fs.readFileSync(F(name)).toString('base64');
      const dt = await p.evaluateHandle(
        ([d, n]) => {
          const t = new DataTransfer();
          t.items.add(new File([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], n, { type: 'image/jpeg' }));
          return t;
        },
        [data, name],
      );
      const z = p.getByText('Kéo & thả tệp vào đây').locator('xpath=..');
      for (const e of ['dragenter', 'dragover', 'drop']) await z.dispatchEvent(e, { dataTransfer: dt });
    } else {
      const [fc] = await Promise.all([
        p.waitForEvent('filechooser'),
        p.getByRole('button', { name: 'Chọn tệp & tải lên' }).click(),
      ]);
      await fc.setFiles(F(name));
    }
    const r = await resp;
    await p.waitForTimeout(900);
    await watch;
    const msgs = await p
      .locator('[role=alert], [class*="-error"]')
      .evaluateAll((els) =>
        [
          ...new Set(
            els.filter((e) => e.offsetParent || e.getClientRects().length).map((e) => e.innerText.replace(/\s+/g, ' ').trim()),
          ),
        ].filter(Boolean),
      );
    return { s: r?.status() ?? null, msgs, bar };
  };

  await run('TI-01', 'upload hợp lệ', async () => {
    // Máy nội bộ tải quá nhanh để thấy thanh tiến độ: giữ mỗi lượt gửi 0,8 giây.
    await p.route('**/admin/media/upload*', async (r) => {
      await new Promise((ok) => setTimeout(ok, 800));
      await r.continue();
    });
    const before = new Set((await items()).map((m) => m.id));
    let bars = 0;
    for (const [n, how] of [
      ['that.jpg', 'chọn'],
      ['that.jpg', 'kéo thả'],
      ['that.glb', 'chọn'],
      ['that.mp3', 'chọn'],
      ['phu-de.vtt', 'chọn'],
    ]) {
      const r = await upload(n, how);
      bars += r.bar;
      check('TI-01', `upload ${n} (${how})`, r.s === 201, r);
    }
    await p.unroute('**/admin/media/upload*');
    check('TI-01', 'có thanh tiến độ khi tải', bars > 0, `${bars}/5 lần nhìn thấy`);
    const added = (await items()).filter((m) => !before.has(m.id));
    state.ti = { ...(state.ti ?? {}), media: added.map((m) => m.id) };
    U.save();
    await p.goto('/admin/media');
    await settle(p);
    const seen = {};
    for (const n of ['that.jpg', 'that.glb', 'that.mp3', 'phu-de.vtt']) {
      await p.getByRole('row').filter({ hasText: n }).first().getByRole('button', { name: 'Xem trước' }).click();
      const d = p.getByRole('dialog');
      await d.waitFor();
      await p.waitForTimeout(2500);
      seen[n] = await d.evaluate(async (e) => {
        const i = e.querySelector('img'),
          a = e.querySelector('audio'),
          c = e.querySelector('canvas,model-viewer');
        if (a) {
          await a.play().catch(() => {});
          for (let k = 0; k < 40 && a.currentTime < 0.3; k++) await new Promise((r) => setTimeout(r, 200));
        }
        return {
          img: i ? i.naturalWidth : 0,
          audio: a ? a.currentTime : 0,
          model: !!c,
          txt: e.innerText.replace(/\s+/g, ' ').slice(0, 120),
        };
      });
      await shot(p, `ti01-${n}`);
      if (n === 'that.glb') {
        const box = await d
          .locator('canvas')
          .boundingBox()
          .catch(() => null);
        if (box) {
          const s1 = await d.locator('canvas').screenshot();
          await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await p.mouse.down();
          await p.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 10, { steps: 6 });
          await p.mouse.up();
          await p.waitForTimeout(700);
          seen.rotated = !s1.equals(await d.locator('canvas').screenshot());
        }
      }
      await p.keyboard.press('Escape');
      await d.waitFor({ state: 'hidden' });
    }
    check(
      'TI-01',
      'xem trước: ảnh hiện, model xoay được, audio phát được',
      seen['that.jpg'].img > 0 && seen['that.glb'].model && seen.rotated && seen['that.mp3'].audio > 0.2,
      seen,
    );
    const row = () => p.getByRole('row').filter({ hasText: 'that.jpg' }).first();
    const edit = async (v) => {
      await row().getByRole('button', { name: 'Sửa thông tin' }).click();
      const d = p.getByRole('dialog');
      await d.waitFor();
      for (const [l, x] of Object.entries(v)) await d.getByLabel(l).first().fill(x);
      await d.getByRole('button', { name: 'Lưu' }).click();
      await d.waitFor({ state: 'hidden' });
      await p.waitForTimeout(700);
      return clean(await row().innerText());
    };
    const r1 = await edit({ Nguồn: 'QA-TI nguồn' });
    const r2 = await edit({ 'Tác giả': 'QA', 'Giấy phép': 'CC BY 4.0' });
    check('TI-01', 'quyền sử dụng ghi Thiếu cho tới khi đủ 3 mục', /Thiếu/.test(r1) && !/Thiếu/.test(r2), { r1, r2 });
  });

  await run('TI-02', 'file xấu', async () => {
    const n0 = (await items()).length;
    const T = [
      ['anh-qua-nang.jpg', /2(\.0)?\s*MB/i],
      ['model-qua-nang.glb', /10(\.0)?\s*MB/i],
      ['html-gia-anh.png', /định dạng|nội dung|không phải|không hợp lệ|không khớp/i],
      ['model-hong.glb', /hỏng|không hợp lệ|GLB/i],
      ['phu-de-hong.vtt', /WebVTT|định dạng|không hợp lệ/i],
      ['rong.jpg', /rỗng|trống/i],
    ];
    for (const [n, re] of T) {
      const r = await upload(n);
      const a = await U.upload(n, token, false);
      check(
        'TI-02',
        `${n}: ${r.s ? `máy chủ ${r.s}` : 'FE chặn'}, API ${a.status}, nói rõ lý do`,
        r.msgs.some((m) => re.test(m)) && (r.s === null || (r.s >= 400 && r.s < 500)) && a.status >= 400 && a.status < 500,
        { ui: r.msgs, api: `${a.status} ${a.msg} ${JSON.stringify(a.errors ?? '').slice(0, 160)}` },
      );
    }
    const n1 = (await items()).length;
    check('TI-02', 'không file xấu nào nằm trong thư viện', n0 === n1, { n0, n1 });
  });

  await run('TI-03', 'mất mạng khi upload', async () => {
    await p.goto('/admin/media');
    await settle(p);
    await pickKind(KIND.glb);
    const choose = async (n) => {
      const [fc] = await Promise.all([
        p.waitForEvent('filechooser'),
        p.getByRole('button', { name: 'Chọn tệp & tải lên' }).click(),
      ]);
      await fc.setFiles(F(n));
    };
    // CDP không bóp được tốc độ gửi lên localhost: giữ request 2 giây rồi ngắt như rớt mạng.
    await p.route('**/admin/media/upload*', async (r) => {
      await new Promise((s) => setTimeout(s, 2000));
      await ctx.setOffline(true);
      await r.abort('internetdisconnected');
    });
    const bar = p
      .getByLabel('Tiến độ tải lên')
      .waitFor({ state: 'attached', timeout: 3000 })
      .then(
        () => true,
        () => false,
      );
    await choose('that-4mb.glb');
    const running = await bar;
    await p
      .getByRole('alert')
      .filter({ hasText: /kết nối/ })
      .first()
      .waitFor({ timeout: 6000 })
      .catch(() => {});
    const m = await p.locator('[role=alert]').allInnerTexts();
    await p.waitForTimeout(500);
    const stuck = (await p.getByLabel('Tiến độ tải lên').count()) > 0;
    await shot(p, 'ti03-mat-mang');
    check('TI-03', 'mất mạng: báo lỗi, không treo tiến độ', running && m.length > 0 && !stuck, {
      running,
      m: m.map(clean),
      stuck,
    });
    await p.unroute('**/admin/media/upload*');
    await ctx.setOffline(false);
    const ok = p.waitForResponse(isUp, { timeout: 15000 }).catch(() => null);
    await choose('that-4mb.glb');
    check('TI-03', 'có mạng lại thì upload lại được', (await ok)?.status() === 201);
    await p.goto('/admin/media');
    await settle(p);
    await pickKind(KIND.glb);
    const n1 = (await items()).length;
    ctx.log.status.length = 0;
    await p.route('**/admin/media/upload*', async (r) => {
      await new Promise((s) => setTimeout(s, 1200));
      await r.continue();
    });
    const btn = p.getByRole('button', { name: 'Chọn tệp & tải lên' });
    const box = await btn.boundingBox();
    await choose('that-4mb.glb');
    await p.waitForTimeout(80);
    const second = p.waitForEvent('filechooser', { timeout: 900 }).then(
      () => true,
      () => false,
    );
    await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const opened = await second;
    await p.waitForTimeout(3500);
    const list = await items();
    check('TI-03', 'bấm lần hai thật nhanh bị khóa, chỉ thêm một bản ghi', !opened && list.length === n1 + 1, {
      opened,
      them: list.length - n1,
    });
    // Máy chủ: ngắt socket khi mới gửi nửa file.
    const net = require('net');
    const buf = fs.readFileSync(F('that-4mb.glb'));
    await new Promise((done) => {
      const s = net.connect(Number(new URL(U.API).port), 'localhost', () => {
        const head =
          '--x\r\nContent-Disposition: form-data; name="file"; filename="do-dang.glb"\r\nContent-Type: model/gltf-binary\r\n\r\n';
        s.write(
          'POST /api/admin/media/upload HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer ' +
            token +
            '\r\nContent-Type: multipart/form-data; boundary=x\r\nContent-Length: ' +
            (buf.length + 400) +
            '\r\n\r\n' +
            head,
        );
        s.write(buf.subarray(0, buf.length / 2), () =>
          setTimeout(() => {
            s.destroy();
            done();
          }, 300),
        );
      });
      s.on('error', done);
    });
    await p.waitForTimeout(1500);
    const after = await items();
    const h = await api('GET', '/health');
    check(
      'TI-03',
      'ngắt giữa chừng không để lại bản ghi hỏng, máy chủ vẫn chạy',
      after.length === list.length && !after.some((x) => x.originalName === 'do-dang.glb') && h.status === 200,
      { truoc: list.length, sau: after.length, health: h.status },
    );
  });

  await run('TI-04', 'xóa media đang dùng', async () => {
    const at = await tokenOf('editor');
    const list = await items();
    const used = list.find((m) => m.id === state.media.jpg);
    await api('PATCH', `/admin/media/${used.id}`, { token: at, body: { altText: 'QA-ANH-DANG-DUNG' } });
    const free = list.find((m) => (state.ti?.media ?? []).includes(m.id) && m.originalName === 'that.mp3');
    const d1 = await api('DELETE', `/admin/media/${used.id}`, { token: at });
    console.log('   API xóa media đang dùng:', d1.status, d1.msg);
    await p.goto('/admin/media');
    await settle(p);
    await p.getByPlaceholder(/Tìm theo tên tệp/).fill('QA-ANH-DANG-DUNG');
    await p.waitForTimeout(1500);
    await p
      .getByRole('row')
      .filter({ has: p.getByRole('button', { name: 'Xóa' }) })
      .first()
      .getByRole('button', { name: 'Xóa' })
      .click();
    const q = p
      .waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/admin/media/'), { timeout: 6000 })
      .catch(() => null);
    await p.getByRole('dialog').getByRole('button', { name: 'Xóa media' }).click();
    const qr = await q;
    await p.waitForTimeout(700);
    const msg = (await p.locator('[role=alert]').allInnerTexts()).map(clean);
    await shot(p, 'ti04');
    check(
      'TI-04',
      'media đang dùng không xóa được và nói rõ lý do',
      d1.status >= 400 &&
        d1.status < 500 &&
        /đang .*(dùng|sử dụng|gắn)/i.test(d1.text) &&
        qr?.status() === d1.status &&
        msg.some((m) => /đang/.test(m)),
      { api: d1.text.slice(0, 250), ui: qr?.status(), msg },
    );
    const g = await U.profile(b);
    const gp = await g.newPage();
    await gp.goto(`/collection/${state.rooms.a.slug}/exhibits/${state.exhibits.trong.id}`);
    await settle(gp);
    check(
      'TI-04',
      'trang khách không mất ảnh',
      await gp
        .waitForFunction(() => [...document.querySelectorAll('main img')].some((i) => i.naturalWidth > 0), null, {
          timeout: 8000,
        })
        .then(
          () => true,
          () => false,
        ),
    );
    const d2 = await api('DELETE', `/admin/media/${free.id}`, { token: at });
    await p.goto('/admin/media');
    await settle(p);
    await p.getByText('Đã xóa', { exact: true }).first().click();
    await p.waitForTimeout(1200);
    await p
      .getByRole('button', { name: /Khôi phục media that\.mp3/ })
      .first()
      .click();
    await p
      .getByRole('dialog')
      .getByRole('button', { name: /Khôi phục/ })
      .click();
    await p.waitForTimeout(1200);
    const back = (await items()).find((m) => m.id === free.id);
    const u = back && (back.url?.startsWith('http') ? back.url : new URL(back.url, U.API).href);
    const f = u && (await fetch(u));
    check('TI-04', 'media không dùng: xóa được, khôi phục vẫn mở được', d2.status < 300 && !!back && f.ok, {
      del: d2.status,
      back: !!back,
      file: f?.status,
    });
    await g.close();
  });
  await b.close();
  U.done();
  process.exit(0);
})();
