// TH-09, 12 (phần ảnh): mất mạng khi tải mô hình, mất WebGL, chụp ảnh. Phần VR phải thử bằng kính thật.
const R = require('../lib/room3d.cjs');
const { check, run, shot, clean } = R;
(async () => {
  let b = await R.launch({ args: R.GPU });
  await run('TH-09', 'offline khi đang tải mô hình', async () => {
    let off = true;
    const reqs = [];
    const X = await R.room(b, {
      settle: 2500,
      before: async (ctx) => {
        await ctx.route(
          (u) => /\/api\/.*\/model$/.test(u.pathname),
          async (r) => {
            reqs.push(off ? 'mất mạng' : 'có mạng');
            await R.sleep(800);
            if (off) await r.abort('internetdisconnected');
            else await r.continue();
          },
        );
      },
    });
    const { p, ctx } = X;
    const retry = p.getByRole('button', { name: /^Thử lại/ });
    await retry
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    const n = await retry.count();
    const s1 = await X.status();
    await shot(p, 'th09-offline');
    const txt = clean(await p.locator('[data-immersive-tour]').innerText());
    check('TH-09', 'mất mạng khi tải mô hình: báo lỗi kèm nút Thử lại', n > 0 && /Không tải được mô hình/.test(txt), {
      n,
      s1,
      đoạn: txt.match(/Không tải được mô hình.{0,120}/)?.[0],
    });
    off = false;
    if (n) await retry.first().click();
    await p
      .waitForFunction(() => /Đã tải (\d+)\/\1 mô hình/.test(document.querySelector('[data-immersive-tour]').textContent), null, {
        timeout: 15000,
      })
      .catch(() => {});
    await p.waitForTimeout(500);
    await shot(p, 'th09-thu-lai');
    check('TH-09', 'có mạng lại, bấm Thử lại: tải được', n > 0 && (await retry.count()) === 0 && reqs.includes('có mạng'), {
      reqs,
      sau: await X.status(),
    });
    await ctx.close();
  });
  await run('TH-09', 'mất WebGL giữa chừng', async () => {
    const X = await R.room(b);
    const { p } = X;
    await p.evaluate(() => {
      const c = document.querySelector('[data-immersive-tour] canvas');
      (c.getContext('webgl2') ?? c.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext();
    });
    const seen = [];
    for (let i = 0; i < 24; i++) {
      await p.waitForTimeout(500);
      const s = clean(await p.locator('body').innerText());
      const m = s.match(/Đang khôi phục không gian 3D[^.]*\.|Không thể mở không gian 3D|Thử lại 3D|Mở lại 3D/)?.[0];
      if (m && seen.at(-1) !== m) seen.push(m);
      if (i === 1) await shot(p, 'th09-mat-webgl');
    }
    await shot(p, 'th09-mat-webgl-sau');
    const body = clean(await p.locator('body').innerText());
    const alive = await p.evaluate(() => {
      const c = document.querySelector('[data-immersive-tour] canvas');
      return c ? !(c.getContext('webgl2') ?? c.getContext('webgl')).isContextLost() : null;
    });
    check(
      'TH-09',
      'mất ngữ cảnh WebGL: báo khôi phục hoặc cho thử lại, không trắng trang',
      seen.length > 0 && body.length > 200,
      {
        seen,
        canvas_sống: alive,
        nút: (await p.getByRole('button').allInnerTexts()).map(clean).filter((s) => /thử lại|mở/i.test(s)),
      },
    );
    await X.ctx.close();
  });
  await run('TH-12', 'chụp ảnh', async () => {
    const X = await R.room(b, { ctx: { acceptDownloads: true } });
    const { p } = X;
    await X.home();
    await X.key('ArrowRight', 3);
    await p.waitForTimeout(500);
    await shot(p, 'th12-man-hinh');
    const btn = p.getByRole('button', { name: 'Chụp ảnh' }).first();
    if (!(await btn.isVisible())) await p.locator('summary[aria-label="Thêm điều khiển"]').click();
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), btn.click()]);
    const f = R.path.join(R.DATA, 'shots', 'th12-anh-tai-ve.png');
    await d.saveAs(f);
    const buf = R.fs.readFileSync(f);
    const px = await p.evaluate(async (b64) => {
      const i = new Image();
      i.src = 'data:image/png;base64,' + b64;
      await i.decode();
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 36;
      const g = c.getContext('2d');
      g.drawImage(i, 0, 0, 64, 36);
      const a = g.getImageData(0, 0, 64, 36).data;
      let s = 0,
        m = 0,
        lo = 255;
      for (let k = 0; k < a.length; k += 4) {
        const v = (a[k] + a[k + 1] + a[k + 2]) / 3;
        s += v;
        m = Math.max(m, v);
        lo = Math.min(lo, v);
      }
      return { w: i.width, h: i.height, sáng_tb: Math.round(s / (a.length / 4)), max: m | 0, min: lo | 0 };
    }, buf.toString('base64'));
    check('TH-12', 'ảnh tải về không đen', px.sáng_tb > 15 && px.max - px.min > 60, {
      tên: d.suggestedFilename(),
      byte: buf.length,
      ...px,
    });
    check('TH-12', 'không lỗi JS', !X.log.pageErrors.length, X.log.pageErrors);
    await X.ctx.close();
  });
  await b.close();
  await run('TH-09', 'trình duyệt không có WebGL', async () => {
    b = await R.launch({ args: ['--disable-3d-apis'] });
    const ctx = await R.profile(b);
    const p = await ctx.newPage();
    await p.goto(`/tour?room=${R.state.rooms.a.slug}`);
    await R.settle(p);
    const btn = p.getByRole('button', { name: 'Mở phòng 3D' });
    const had = await btn.count();
    if (had && (await btn.first().isEnabled())) await btn.first().click();
    await p.waitForTimeout(3500);
    await shot(p, 'th09-khong-webgl');
    const s = clean(await p.locator('body').innerText());
    const link = p.getByRole('link', { name: /chi tiết|2D/i });
    check(
      'TH-09',
      'không có WebGL: báo "Không thể mở không gian 3D", vẫn đọc được 2D',
      /Không thể mở không gian 3D/.test(s) && /Trống đồng Ngọc Lũ/.test(s),
      {
        nút_mở: had,
        đoạn: s.match(/.{0,20}Không thể mở không gian 3D.{0,160}/)?.[0] ?? s.slice(0, 300),
        link: await link.count(),
      },
    );
    await p
      .getByRole('button', { name: /Trống đồng Ngọc Lũ/ })
      .first()
      .click({ timeout: 5000 })
      .catch((e) => console.log('   không bấm được thẻ:', e.message.split('\n')[0]));
    await p.waitForTimeout(1200);
    await shot(p, 'th09-khong-webgl-2d');
    const s2 = clean(await p.locator('body').innerText());
    check('TH-09', 'không có WebGL: mở được nội dung hiện vật', /Mô tả/.test(s2) && !ctx.log.pageErrors.length, {
      lỗi: ctx.log.pageErrors,
      dài: s2.length,
    });
    await b.close();
  });
  R.done();
  process.exit(0);
})();
