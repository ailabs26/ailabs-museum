// TH-06, 07: mở hiện vật, hotspot, tìm trong phòng 3D.
const R = require('../lib/room3d.cjs');
const { check, run, shot, clean } = R;
const r2 = (n) => Math.round(n * 100) / 100;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Góc lệch (độ) giữa hướng nhìn và hiện vật. */
const off = (c, i) => {
  const d = dist(c, i);
  const k = (-Math.sin(c.yaw) * (i.x - c.x) - Math.cos(c.yaw) * (i.z - c.z)) / d;
  return Math.round(Math.acos(Math.min(1, k)) * 57.3);
};
(async () => {
  const b = await R.launch({ args: R.GPU });
  await run('TH-06', 'mở hiện vật và hotspot', async () => {
    const X = await R.room(b);
    const { p } = X;
    await X.home();
    const items = await X.items();
    const esc = async () => {
      await p.keyboard.press('Escape');
      await p.waitForTimeout(500);
    };
    const res = { phòng: {}, dải_ảnh: {}, sơ_đồ: {} };
    for (const it of items) {
      await X.home();
      let ok = null;
      for (const y of [1.7, 1.4, 2.0, 1.1]) {
        const s = await X.screen(it, y);
        const free = await p.evaluate(([x, yy]) => document.elementFromPoint(x, yy)?.tagName, [s.x, s.y]);
        if (free !== 'CANVAS') {
          ok = ok ?? `bị ${free} che`;
          continue;
        }
        await p.mouse.click(s.x, s.y);
        await p.waitForTimeout(700);
        ok = await X.panel();
        if (ok) break;
      }
      res.phòng[it.name] = ok;
      if (await X.panel()) await esc();
    }
    for (const it of items) {
      await p
        .getByRole('button', { name: `Lia camera tới ${it.name}`, exact: true })
        .first()
        .click();
      await p.waitForTimeout(600);
      res.dải_ảnh[it.name] = await X.panel();
      await esc();
    }
    for (const it of items) {
      await p
        .getByRole('button', { name: `Đi tới ${it.name}`, exact: true })
        .first()
        .click();
      await p.waitForTimeout(600);
      res.sơ_đồ[it.name] = await X.panel();
      await esc();
    }
    for (const [k, v] of Object.entries(res))
      check(
        'TH-06',
        `bấm từ ${k.replace('_', ' ')}: khung đúng hiện vật`,
        items.every((i) => v[i.name] === i.name),
        v,
      );
    const it = items.find((i) => i.name.includes('Trống'));
    const go = (n) => p.getByRole('button', { name: `Lia camera tới ${n}`, exact: true }).first();
    await go(it.name).click();
    await p.waitForTimeout(1500);
    await X.home();
    const f0 = await X.pos();
    await X.focus();
    await X.key('KeyF');
    await p.waitForTimeout(3000);
    const f1 = await X.pos();
    check('TH-06', 'phím F đưa camera lại gần hiện vật', dist(f1, it) < dist(f0, it) - 3 && off(f1, it) < 5, {
      lệch_độ: off(f1, it),
      trước: r2(dist(f0, it)),
      sau: r2(dist(f1, it)),
    });
    const still = async () => {
      let q = await X.pos();
      for (let i = 0, calm = 0; i < 80 && calm < 4; i++) {
        await p.waitForTimeout(250);
        const c = await X.pos();
        calm = Math.hypot(c.x - q.x, c.z - q.z, c.yaw - q.yaw) < 1e-4 ? calm + 1 : 0;
        q = c;
      }
      return q;
    };
    const seen = [];
    for (const n of [1, 2, 1]) {
      const h = p.getByRole('button', { name: `Điểm tương tác ${it.name}: Điểm ${n}` });
      if (!(await h.isVisible())) await p.locator('details[data-hotspots] summary').click();
      await h.click();
      const cam = await still();
      const story = p.getByRole('region', { name: 'Khám phá chi tiết hiện vật' });
      seen.push({ điểm: n, chữ: (await story.count()) ? clean(await story.innerText()) : '', lệch_độ: off(cam, it) });
      await shot(p, `th06-hotspot-${seen.length}`);
    }
    check(
      'TH-06',
      'mở từng hotspot: đúng nội dung, camera nhìn vào hiện vật',
      seen.every((x) => x.chữ.includes(`Nội dung điểm ${x.điểm}`) && x.lệch_độ < 30),
      seen,
    );
    let esc1 = 0;
    while ((await X.panel()) && esc1 < 4) {
      await esc();
      esc1++;
    }
    check(
      'TH-06',
      'Esc đóng khung, vẫn ở trong phòng',
      !(await X.panel()) && (await p.locator('[data-immersive-tour]').count()) === 1,
      { số_lần_Esc: esc1 },
    );
    await X.home();
    const three = items.slice(0, 3);
    for (const t of three) {
      await go(t.name).click({ timeout: 5000 });
      await p.waitForTimeout(120);
    }
    await p.waitForTimeout(6000);
    const last = three[2];
    const e = await X.pos();
    const near = [...items].sort((a, c) => off(e, a) - off(e, c))[0];
    check(
      'TH-06',
      'bấm nhanh 3 hiện vật: khung và camera theo cái cuối',
      (await X.panel()) === last.name && near.name === last.name,
      { khung: await X.panel(), nhìn_vào: near.name, lệch_độ: off(e, last), cuối: last.name },
    );
    await esc();
    // Bấm S khi đang bay, đúng như người dùng: bấm hiện vật trong phòng rồi bấm S, không đụng gì thêm.
    const fly = async (refocus) => {
      await X.home();
      let hit = false;
      const target = items.find((i) => i.name.includes('Rìu')) ?? items[2];
      for (const y of [1.7, 1.4, 2.0]) {
        const s = await X.screen(target, y);
        await p.mouse.click(s.x, s.y);
        await p.waitForTimeout(150);
        if (await X.panel()) {
          hit = true;
          break;
        }
      }
      const at = await p.evaluate(() => {
        const a = document.activeElement;
        return a.tagName + ' ' + (a.textContent ?? '').slice(0, 30);
      });
      if (refocus) await X.focus();
      const m0 = await X.pos();
      await p.keyboard.down('KeyS');
      await p.waitForTimeout(180);
      await p.keyboard.up('KeyS');
      await p.waitForTimeout(250);
      const m1 = await X.pos();
      await p.waitForTimeout(1500);
      const m2 = await X.pos();
      const out = {
        trúng: hit,
        tiêu_điểm: at,
        lúc_bấm: r2(dist(m0, target)),
        sau_S: r2(dist(m1, target)),
        chờ_thêm: r2(dist(m2, target)),
        dừng: Math.hypot(m1.x - m2.x, m1.z - m2.z) < 0.05 && dist(m2, target) > 10,
      };
      await p.keyboard.down('KeyS');
      await p.waitForTimeout(700);
      await p.keyboard.up('KeyS');
      await p.waitForTimeout(200);
      out.giữ_S_sau_đó_đi_được = r2(Math.hypot((await X.pos()).x - m2.x, (await X.pos()).z - m2.z));
      if (await X.panel()) await esc();
      return out;
    };
    const s1 = await fly(false),
      s2 = await fly(true);
    check('TH-06', 'đang bay bấm S: dừng ngay (không bấm lại vào phòng)', s1.trúng && s1.dừng, s1);
    check('TH-06', 'đang bay bấm S khi tiêu điểm ở khung 3D: dừng ngay', s2.trúng && s2.dừng, s2);
    check('TH-06', 'không 5xx, không lỗi JS', !X.log.http5xx.length && !X.log.pageErrors.length, X.log);
    await X.ctx.close();
  });
  await run('TH-07', 'tìm trong phòng', async () => {
    const X = await R.room(b);
    const { p } = X;
    const items = await X.items();
    const sec = p.locator('[data-exhibit-search]');
    const open = async () => {
      if ((await sec.getAttribute('data-search-open')) !== 'true')
        await sec.getByRole('button', { name: 'Tìm trong phòng' }).click();
    };
    const q = async (s) => {
      await open();
      await sec.getByRole('textbox').fill(s);
      await p.waitForTimeout(350);
      return (await sec.locator('ul h3').allInnerTexts()).map(clean);
    };
    const a = await q('Trống đồng'),
      c = await q('trong dong'),
      d = await q('Ngọc'),
      z = await q('zzzz');
    const zt = clean(await sec.innerText());
    check(
      'TH-07',
      'có dấu và không dấu cùng kết quả; một phần tên ra đúng',
      a.length > 0 && JSON.stringify(a) === JSON.stringify(c) && d.some((n) => n.includes('Ngọc Lũ')),
      { a, c, d },
    );
    check('TH-07', '"zzzz" báo không tìm thấy', !z.length && /Không tìm thấy/.test(zt), zt);
    const it = items.find((i) => i.name.includes('Thạp'));
    const phase = () => sec.getAttribute('data-search-phase');
    const goto = async () => {
      await q('thap dong');
      await sec.getByRole('button', { name: 'Đi tới hiện vật' }).first().click();
    };
    await X.home();
    await goto();
    await p.waitForTimeout(700);
    const st = await phase();
    await sec.getByRole('button', { name: 'Dừng điều hướng' }).click();
    await p.waitForTimeout(200);
    const p1 = await X.pos();
    await p.waitForTimeout(1200);
    const p2 = await X.pos();
    check(
      'TH-07',
      'Dừng điều hướng: camera dừng giữa chừng',
      st === 'moving' && (await phase()) === 'cancelled' && dist(p1, p2) < 0.02 && dist(p2, it) > 4,
      { st, pha: await phase(), còn_cách: r2(dist(p2, it)) },
    );
    const arrive = async () => {
      for (let i = 0; i < 100; i++) {
        const s = await phase();
        if (s === 'arrived' || s === 'blocked') return s;
        await p.waitForTimeout(250);
      }
      return phase();
    };
    const t0 = Date.now();
    await goto();
    const e1 = await arrive();
    const g1 = await X.pos();
    check('TH-07', 'đi tới đúng nơi', e1 === 'arrived' && dist(g1, it) < 7 && (await X.panel()) === it.name, {
      e1,
      cách: r2(dist(g1, it)),
      khung: await X.panel(),
    });
    await shot(p, 'th07-den');
    if (await X.panel()) {
      await p.keyboard.press('Escape');
      await p.waitForTimeout(400);
    }
    await X.home();
    await p.keyboard.down('KeyE');
    await p.waitForTimeout(2500);
    await p.keyboard.up('KeyE');
    const hi = await X.pos();
    await goto();
    await p.waitForTimeout(700);
    const s3 = await phase();
    if (s3 === 'moving') await sec.getByRole('button', { name: 'Dừng điều hướng' }).click();
    await p.waitForTimeout(300);
    await goto();
    const P = await X.rec(async () => {
      await arrive();
    });
    const e2 = await phase();
    const g2 = await X.pos();
    check(
      'TH-07',
      'từ trên cao: tới đúng nơi hoặc báo không có đường an toàn',
      hi.y > 5 && (e2 === 'blocked' || (e2 === 'arrived' && dist(g2, it) < 7)) && P.every((v) => v[2] > 0.3 && v[2] < 12),
      {
        vết: P.filter((_, i) => i % Math.max(1, Math.floor(P.length / 12)) === 0).map((v) => v.slice(1).map(r2)),
        khung_hình: P.length,
        giây: P.length ? r2((P.at(-1)[0] - P[0][0]) / 1000) : 0,
        cao: r2(hi.y),
        s3,
        e2,
        cách: r2(dist(g2, it)),
        y_cuối: r2(g2.y),
      },
    );
    check('TH-07', 'không lỗi JS', !X.log.pageErrors.length, X.log.pageErrors);
    await X.ctx.close();
  });
  await b.close();
  R.done();
  process.exit(0);
})();
