// TH-08: tour có hướng dẫn (chạy hết vòng, tạm dừng và 2D/3D, âm thanh và phụ đề).
const R = require('../lib/room3d.cjs');
const { check, step, shot, clean } = R;
/** Mỗi phần mở một phòng mới để không dính trạng thái của phần trước. */
const tour = async (b, part) => {
  const X = await R.room(b);
  const { p } = X;
  const slug = R.state.rooms.a.slug;
  const list = (
    await R.api('GET', `/admin/exhibits?roomId=${R.state.rooms.a.id}&pageSize=100`, { token: await R.tokenOf('editor') })
  ).data;
  const rows = (list.items ?? list).filter((r) => r.status === 'published' || r.publishedRevisionId || r.isPublished);
  const name = (r) => {
    const n = r.content?.name ?? r.name;
    try {
      return (typeof n === 'string' ? JSON.parse(n) : n).vi;
    } catch {
      return n;
    }
  };
  const nav = p.locator('section[aria-label="Tham quan có hướng dẫn"]');
  const st = async () => ({
    status: await nav.getAttribute('data-status'),
    phase: await nav.getAttribute('data-phase'),
    id: await nav.getAttribute('data-exhibit'),
  });
  const btn = (n) => nav.getByRole('button', { name: n, exact: true });
  const until = async (f, ms) => {
    const t = Date.now();
    while (Date.now() - t < ms) {
      const s = await st();
      if (f(s)) return s;
      await p.waitForTimeout(150);
    }
    return st();
  };
  const start = () => btn('Bắt đầu tham quan có hướng dẫn').click();
  if (part === 'vong')
    await step('TH-08', 'chạy hết một vòng', async () => {
      const order = [...rows].sort((a, c) => a.displayOrder - c.displayOrder || (a.id < c.id ? -1 : 1));
      await start();
      const seen = [];
      const t0 = Date.now();
      while (Date.now() - t0 < 170000) {
        const s = await st();
        if (s.id && seen.at(-1)?.id !== s.id && s.status !== 'completed')
          seen.push({ id: s.id, giây: Math.round((Date.now() - t0) / 1000) });
        if (s.phase === 'blocked') {
          seen.push({ chặn: s.id });
          break;
        }
        if (s.status === 'completed') break;
        await p.waitForTimeout(200);
      }
      const e = await st();
      await shot(p, 'th08-xong');
      check(
        'TH-08',
        'tự chạy hết một vòng, thứ tự khớp CMS',
        e.status === 'completed' && JSON.stringify(seen.map((s) => s.id)) === JSON.stringify(order.map((r) => r.id)),
        {
          kết: e.status,
          web: seen.map((s) => [name(rows.find((r) => r.id === s.id) ?? {}), s.giây]),
          cms: order.map((r) => [name(r), r.displayOrder]),
        },
      );
    });
  if (part === 'dung')
    await step('TH-08', 'tạm dừng, W, 2D', async () => {
      await start();
      await until((s) => s.phase === 'viewing', 20000);
      const a = await st();
      await btn('Tạm dừng').click();
      await p.waitForTimeout(30000);
      const c = await st();
      check('TH-08', 'tạm dừng 30 giây: không tự sang bước', c.status === 'paused' && c.id === a.id, { a, c });
      await btn('Tiếp tục').click();
      await until((s) => s.status === 'running', 3000);
      const r = await st();
      await btn('Hiện vật tiếp theo').click();
      const n = await until((s) => s.id !== a.id, 5000);
      await btn('Hiện vật trước').click();
      const q = await until((s) => s.id === a.id, 5000);
      check('TH-08', 'Tiếp tục, tiếp theo, trước chạy đúng', r.status === 'running' && n.id !== a.id && q.id === a.id, {
        r,
        n,
        q,
      });
      if ((await st()).status === 'paused') await btn('Tiếp tục').click();
      await btn('Hiện vật tiếp theo').click();
      await until((s) => s.phase === 'moving', 3000);
      await p.waitForTimeout(500);
      await X.focus();
      const m0 = await X.pos();
      await p.keyboard.down('KeyW');
      await p.waitForTimeout(400);
      await p.keyboard.up('KeyW');
      await p.waitForTimeout(400);
      const w = await st();
      const m1 = await X.pos();
      await p.waitForTimeout(1200);
      const m2 = await X.pos();
      check(
        'TH-08',
        'đang chạy bấm W: tạm dừng, trả quyền điều khiển',
        w.status === 'paused' && Math.hypot(m1.x - m2.x, m1.z - m2.z) < 0.03,
        { w, m0, m1, m2 },
      );
      await btn('Tiếp tục').click();
      const v = await until((s) => s.phase === 'viewing', 25000);
      await btn('Tiếp tục trong 2D').click();
      await p.waitForURL(/\/collection\//, { timeout: 8000 });
      await R.settle(p);
      const u2 = p.url();
      const h2 = clean(await p.getByRole('heading', { level: 1 }).first().innerText());
      await shot(p, 'th08-2d');
      await p
        .getByRole('button', { name: 'Tiếp tục trong 3D' })
        .or(p.getByRole('link', { name: 'Tiếp tục trong 3D' }))
        .first()
        .click();
      await p.waitForTimeout(3000);
      const open = p.getByRole('button', { name: 'Mở phòng 3D' });
      let extra = false;
      if (!(await p.locator('[data-immersive-tour]').count()) && (await open.count())) {
        extra = true;
        await open.click();
      }
      await p.locator('[data-immersive-tour] canvas').first().waitFor({ timeout: 15000 });
      await p.waitForTimeout(3500);
      const z = await st();
      await shot(p, 'th08-ve-3d');
      check('TH-08', 'sang 2D rồi về 3D vẫn đúng hiện vật', u2.includes(v.id) && z.id === v.id, {
        v,
        trang_2D: h2,
        z,
        phải_bấm_mở_phòng: extra,
      });
    });
  if (part === 'audio')
    await step('TH-08', 'audio', async () => {
      const A = () =>
        p.evaluate(() =>
          [...qa.media].map((m) => ({
            src: (m.currentSrc || m.src).split('/').slice(-2).join('/'),
            phát: !m.paused && !m.ended,
            t: +m.currentTime.toFixed(1),
            dài: m.duration,
            còn: m.isConnected,
            cue: [...(m.textTracks[0]?.activeCues ?? [])].map((c) => c.text).join('|'),
          })),
        );
      const pl = p.getByRole('region', { name: /Thuyết minh/ }).first();
      const go = (n) =>
        p
          .getByRole('button', { name: `Lia camera tới ${n}`, exact: true })
          .first()
          .click();
      await go('Trống đồng Ngọc Lũ');
      await p.waitForTimeout(1200);
      const play = pl.getByRole('button', { name: /^(Phát|Tiếp tục)$/ });
      await play.click();
      await p.waitForTimeout(1500);
      const a1 = await A();
      check('TH-08', 'phát audio trong phòng 3D', a1.length === 1 && a1[0].phát && a1[0].t > 0.3, a1);
      const seek = pl.getByRole('slider', { name: 'Tua âm thanh' });
      const captionAt = async (s) => {
        await seek.fill(String(s));
        await p.waitForTimeout(1500);
        return p.evaluate(
          () => document.querySelector('[aria-label="Phụ đề hiện tại"]')?.textContent.replace(/\n/g, ' + ') ?? '',
        );
      };
      // Phụ đề mẫu: 0–3 giây "Xin chào", 3–20 giây "Câu thứ hai".
      const mid = [await captionAt(5), await captionAt(1), await captionAt(10)];
      check('TH-08', 'tua vào giữa câu: phụ đề khớp tiếng', mid.join('|') === 'Câu thứ hai|Xin chào|Câu thứ hai', mid);
      const edge = await captionAt(3);
      check('TH-08', 'tua đúng mốc nối hai câu: chỉ hiện một câu', edge === 'Câu thứ hai', edge);
      await seek.fill('0');
      if (!(await A()).some((m) => m.phát)) await play.click();
      await p.waitForTimeout(500);
      await pl.getByRole('button', { name: 'English' }).click();
      await p.waitForTimeout(700);
      const a2 = await A();
      const pl2 = await play.count();
      if (pl2) await play.click();
      await p.waitForTimeout(1200);
      const a3 = await A();
      check(
        'TH-08',
        'đổi ngôn ngữ: bản cũ dừng, bản mới phát được',
        a2.filter((m) => m.phát).length <= 1 && a3.filter((m) => m.phát).length === 1 && new Set(a3.map((m) => m.src)).size > 1,
        { a2, a3 },
      );
      await go('Thạp đồng Đào Thịnh');
      await p.waitForTimeout(1200);
      const a4 = await A();
      if ((await play.count()) && (await play.isEnabled())) await play.click();
      await p.waitForTimeout(1200);
      const a5 = await A();
      const max = await p.evaluate(() => qa.maxPlaying);
      check(
        'TH-08',
        'chuyển hiện vật khi audio đang chạy: không bao giờ hai audio cùng phát',
        a4.filter((m) => m.phát).length <= 1 && a5.filter((m) => m.phát).length <= 1 && max === 1,
        { sau_chuyển: a4, phát_mới: a5, tối_đa_cùng_lúc: max },
      );
      await p.getByRole('button', { name: 'Thoát tham quan' }).click();
      await p.waitForTimeout(1200);
      check(
        'TH-08',
        'thoát phòng: không còn tiếng chạy ngầm',
        (await A()).filter((m) => m.phát && !m.còn).length === 0,
        await A(),
      );
    });
  check('TH-08', `không 5xx, không lỗi JS (${part})`, !X.log.http5xx.length && !X.log.pageErrors.length, X.log);
  await X.ctx.close();
};
(async () => {
  const b = await R.launch({ args: R.GPU });
  for (const part of ['vong', 'dung', 'audio']) await step('TH-08', part, () => tour(b, part));
  await b.close();
  R.done();
  process.exit(0);
})();
