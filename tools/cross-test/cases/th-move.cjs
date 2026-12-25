// TH-01, 02, 03: đi lại, nhìn quanh, độ cao trong phòng 3D (đọc tọa độ camera thật).
const R = require('../lib/room3d.cjs');
const { check, run, shot } = R;
const r2 = (n) => Math.round(n * 1000) / 1000;
const flips = (a) => {
  let n = 0,
    last = 0;
  for (let i = 1; i < a.length; i++) {
    const d = a[i] - a[i - 1];
    if (Math.abs(d) < 0.004) continue;
    const s = Math.sign(d);
    if (last && s !== last) n++;
    last = s;
  }
  return n;
};
const speed = (P) => {
  const a = P[Math.floor(P.length * 0.3)],
    b = P.at(-1);
  return Math.hypot(b[1] - a[1], b[3] - a[3]) / ((b[0] - a[0]) / 1000);
};
(async () => {
  const b = await R.launch({ args: R.GPU });
  await run('TH-01', 'di chuyển và va chạm', async () => {
    const X = await R.room(b);
    const { p } = X;
    const h = await X.home();
    const items = await X.items();
    console.log('   góc đầu', h, 'hiện vật', items);
    await shot(p, 'th01');
    await X.key('ArrowRight', 20);
    let P = await X.rec(async () => {
      await X.hold(['KeyW'], 5000);
    });
    const e = P.at(-1);
    check(
      'TH-01',
      'giữ W 5 giây vào tường: dừng ở tường, không xuyên',
      P.every((q) => Math.abs(q[1]) <= 17.5 && Math.abs(q[3]) <= 18) && Math.abs(e[3]) > 17,
      { cuối: e.slice(1).map(r2) },
    );
    P = await X.rec(async () => {
      await p.keyboard.down('KeyW');
      await X.hold(['KeyA'], 900);
      await X.hold(['KeyD'], 1500);
      await p.keyboard.up('KeyW');
    });
    const xs = P.map((q) => q[1]);
    check(
      'TH-01',
      'trượt dọc tường bằng A rồi D, không rung',
      Math.max(...xs) - Math.min(...xs) > 2 &&
        P.every((q) => Math.abs(q[3]) <= 17.4) &&
        flips(P.map((q) => q[3])) <= 1 &&
        flips(xs) <= 2,
      { biên_x: r2(Math.max(...xs) - Math.min(...xs)), đổi_chiều: [flips(xs), flips(P.map((q) => q[3]))] },
    );
    const near = (P2) => Math.min(...P2.flatMap((q) => items.map((i) => Math.max(Math.abs(q[1] - i.x), Math.abs(q[3] - i.z)))));
    await X.home();
    const hero = items.filter((i) => Math.abs(i.x) < 1).sort((a, c) => c.z - a.z)[0];
    P = await X.rec(async () => {
      await X.hold(['KeyW'], 4500);
    });
    const d1 = near(P);
    const e1 = P.at(-1);
    await X.home();
    await X.hold(['KeyD'], 330);
    const off = (await X.pos()).x;
    const P2 = await X.rec(async () => {
      await X.hold(['KeyW', 'KeyA'], 3500);
    });
    const d2 = near(P2);
    await shot(p, 'th01-goc');
    const tail = P2.slice(-60);
    check(
      'TH-01',
      'đi thẳng và đi chéo vào bục: không xuyên, không rung ở góc',
      d1 > 0.9 && d2 > 0.9 && flips(P2.map((q) => q[1])) <= 2 && flips(P2.map((q) => q[3])) <= 2,
      {
        bục: hero,
        gần_nhất: [r2(d1), r2(d2)],
        dừng: e1.slice(1).map(r2),
        lệch: r2(off),
        đổi_chiều: [flips(P2.map((q) => q[1])), flips(P2.map((q) => q[3]))],
        cuối: tail.at(-1)?.slice(1).map(r2),
      },
    );
    await X.home();
    const S1 = await X.rec(() => X.hold(['KeyS'], 10));
    await X.home();
    const w = await X.rec(() => X.hold(['KeyW'], 1100));
    await X.home();
    const sh = await X.rec(() => X.hold(['ShiftLeft', 'KeyW'], 1100));
    check('TH-01', 'Shift đi nhanh hơn', speed(sh) > speed(w) * 1.3, { thường: r2(speed(w)), shift: r2(speed(sh)) });
    await X.home();
    await p.keyboard.down('KeyW');
    await p.waitForTimeout(500);
    await p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      window.dispatchEvent(new Event('blur'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await p.waitForTimeout(300);
    const a1 = await X.pos();
    await p.waitForTimeout(1200);
    await p.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
    });
    await p.waitForTimeout(1200);
    const a2 = await X.pos();
    await p.keyboard.up('KeyW');
    check(
      'TH-01',
      'chuyển tab khi giữ W: camera đứng yên (giả lập sự kiện chuyển tab)',
      Math.hypot(a1.x - a2.x, a1.z - a2.z) < 0.02,
      { a1, a2 },
    );
    check('TH-01', 'không 5xx, không lỗi JS', !X.log.http5xx.length && !X.log.pageErrors.length, X.log);
    await X.ctx.close();
  });
  await run('TH-02', 'nhìn và zoom', async () => {
    const X = await R.room(b);
    const { p } = X;
    const h = await X.home();
    let total = 0,
      prev = h.yaw,
      bad = 0;
    const drag = async (dx, dy, n = 24) => {
      const cx = 683 - dx / 2,
        cy = 380 - dy / 2;
      await p.mouse.move(cx, cy);
      await p.mouse.down();
      for (let i = 1; i <= n; i++) {
        await p.mouse.move(cx + (dx * i) / n, cy + (dy * i) / n);
        if (i % 4 === 0) {
          await p.waitForTimeout(30);
          const q = await X.pos();
          let d = q.yaw - prev;
          if (d > Math.PI) d -= 2 * Math.PI;
          if (d < -Math.PI) d += 2 * Math.PI;
          total += d;
          prev = q.yaw;
          if (Math.abs(q.roll) > 0.001 || Math.abs(q.pitch) > Math.PI / 2) bad++;
        }
      }
      await p.mouse.up();
      await p.waitForTimeout(250);
      const q = await X.pos();
      let d = q.yaw - prev;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      total += d;
      prev = q.yaw;
      return q;
    };
    for (let i = 0; i < 5; i++) await drag(400, 0);
    check('TH-02', 'kéo ngang đủ một vòng, không nghiêng', Math.abs(total) > 2 * Math.PI && !bad, { góc_quay: r2(total), bad });
    if (await X.panel()) await p.keyboard.press('Escape');
    await X.home();
    prev = (await X.pos()).yaw;
    const up = [];
    for (let i = 0; i < 3; i++) up.push((await drag(0, -400)).pitch);
    const dn = [];
    for (let i = 0; i < 5; i++) dn.push((await drag(0, 400)).pitch);
    check(
      'TH-02',
      'nhìn lên/xuống hết cỡ không lật ngược',
      !bad &&
        Math.max(...up, ...dn) <= Math.PI / 2 &&
        Math.min(...up, ...dn) >= -Math.PI / 2 &&
        Math.max(...up, ...dn) - Math.min(...up, ...dn) > 3,
      { up: up.map(r2), dn: dn.map(r2), bad },
    );
    const k = await X.home();
    const y = {};
    for (const [key, f] of [
      ['ArrowLeft', (q) => q.yaw - k.yaw],
      ['ArrowRight', (q) => k.yaw - q.yaw],
      ['ArrowUp', (q) => q.pitch - k.pitch],
      ['ArrowDown', (q) => k.pitch - q.pitch],
    ]) {
      await X.home();
      await X.key(key);
      y[key] = r2(f(await X.pos()));
    }
    check(
      'TH-02',
      'bốn phím mũi tên xoay đúng hướng',
      Object.values(y).every((v) => v > 0.05),
      y,
    );
    await X.home();
    await X.key('Equal');
    const i1 = await X.pos();
    await X.key('Minus', 2);
    const i2 = await X.pos();
    await X.home();
    await X.key('Equal', 45);
    const i3 = await X.pos();
    const it = await X.items();
    const dd = Math.min(...it.map((i) => Math.max(Math.abs(i3.x - i.x), Math.abs(i3.z - i.z))));
    check('TH-02', '"+" tiến, "-" lùi, bấm 45 lần không xuyên vật', i1.z < k.z && i2.z > i1.z && dd > 0.9, {
      z: [k.z, i1.z, i2.z, i3.z].map(r2),
      cách_bục: r2(dd),
    });
    const back = await X.home();
    check(
      'TH-02',
      'Home về góc ban đầu',
      ['x', 'y', 'z', 'yaw', 'pitch'].every((q) => Math.abs(back[q] - h[q]) < 0.001),
      { h, back },
    );
    const P = await X.rec(async () => {
      await p.keyboard.down('KeyW');
      await p.waitForTimeout(400);
      await p.mouse.move(600, 350);
      await p.mouse.down();
      for (let i = 1; i <= 20; i++) {
        await p.mouse.move(600 + i * 3, 350);
        await p.waitForTimeout(40);
      }
      await p.mouse.up();
      await p.waitForTimeout(400);
      await p.keyboard.up('KeyW');
    });
    const seg = P.slice(12);
    let stall = 0;
    for (let i = 10; i < seg.length - 12; i += 10)
      if (Math.hypot(seg[i][1] - seg[i - 10][1], seg[i][3] - seg[i - 10][3]) / ((seg[i][0] - seg[i - 10][0]) / 1000) < 2.5)
        stall++;
    check('TH-02', 'vừa giữ W vừa kéo chuột: bước đi không ngắt', stall === 0 && seg.length > 40, {
      đoạn_khựng: stall,
      khung: seg.length,
    });
    check('TH-02', 'không lỗi JS', !X.log.pageErrors.length, X.log.pageErrors);
    await X.ctx.close();
  });
  await run('TH-03', 'độ cao', async () => {
    const X = await R.room(b);
    const { p } = X;
    const h = await X.home();
    const ys = [h.y];
    for (const k of ['PageUp', 'PageUp', 'PageUp', 'PageDown', 'PageDown', 'PageDown']) {
      await X.key(k);
      ys.push((await X.pos()).y);
    }
    const d = ys.slice(1).map((y, i) => r2(y - ys[i]));
    check(
      'TH-03',
      'mỗi lần bấm một nấc đều nhau',
      d.slice(0, 3).every((v) => Math.abs(v - d[0]) < 0.002 && v > 0) && d.slice(3).every((v) => Math.abs(v + d[0]) < 0.002),
      { d },
    );
    await X.key('PageUp', 30);
    const top = (await X.pos()).y;
    await X.key('PageDown', 30);
    const bot = (await X.pos()).y;
    await X.home();
    await p.keyboard.down('KeyE');
    await p.waitForTimeout(3500);
    await p.keyboard.up('KeyE');
    const e = (await X.pos()).y;
    await p.keyboard.down('KeyQ');
    await p.waitForTimeout(1200);
    await p.keyboard.up('KeyQ');
    const q1 = (await X.pos()).y;
    await p.keyboard.down('Space');
    await p.waitForTimeout(700);
    await p.keyboard.up('Space');
    const s = (await X.pos()).y;
    await p.keyboard.down('KeyQ');
    await p.waitForTimeout(4000);
    await p.keyboard.up('KeyQ');
    const q2 = (await X.pos()).y;
    check(
      'TH-03',
      'không xuyên trần hay sàn; E, Space lên, Q xuống',
      top < 12 && bot > 0 && e > h.y && e < 12 && q1 < e && s > q1 && q2 > 0 && q2 < s,
      { top, bot, e, q1, s, q2 },
    );
    await X.key('PageUp', 12);
    const hi = (await X.pos()).y;
    await p.locator('summary[aria-label="Thêm điều khiển"]').click();
    await p.getByRole('button', { name: 'Về tầm mắt' }).click();
    await p.waitForTimeout(500);
    const eye = (await X.pos()).y;
    check('TH-03', '"Về tầm mắt" đưa về độ cao lúc mới vào', hi > 4 && Math.abs(eye - h.y) < 0.01, { hi, eye, đầu: h.y });
    await X.ctx.close();
  });
  await b.close();
  R.done();
  process.exit(0);
})();
