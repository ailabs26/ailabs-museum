// QU-17: mạng chậm, rồi back-end tắt hẳn và bật lại. Tắt/bật qua cổng điều khiển của stack.cjs.
const T = require('../lib/cms.cjs');
const { state, check, step, shot, clean } = T;
const control = (what) => fetch(`${T.CONTROL}/api/${what}`, { method: 'POST' });
const alive = () =>
  fetch(T.API + '/health').then(
    (r) => r.ok,
    () => false,
  );
const until = async (v, s) => {
  for (let i = 0; i < s * 2; i++) {
    if ((await alive()) === v) return true;
    await T.sleep(500);
  }
  return false;
};
(async () => {
  const b = await T.launch({ args: ['--ignore-gpu-blocklist'] });
  await step('QU-17', 'mạng chậm và API chết', async () => {
    const S = await T.profile(b);
    const s = await S.newPage();
    const cdp = await S.newCDPSession(s);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 563,
      downloadThroughput: 180000,
      uploadThroughput: 84000,
    });
    const slow = {};
    for (const u of ['/', '/collection']) {
      const seen = new Set();
      await s.goto(u, { waitUntil: 'commit', timeout: 60000 });
      const t = Date.now();
      while (Date.now() - t < 20000) {
        const x = await s
          .evaluate(() => ({
            busy: !!document.querySelector('[aria-busy=true],[class*="keleton"],[class*="Loader"],[role=progressbar]'),
            load: /Đang tải/.test(document.body?.innerText + document.body?.innerHTML),
            h: document.querySelectorAll('main h1, main h2, main h3').length,
          }))
          .catch(() => ({}));
        if (x.busy || x.load) seen.add('đang tải');
        if (x.h > 2 && !x.busy) {
          seen.add('có nội dung');
          break;
        }
        await s.waitForTimeout(120);
      }
      slow[u] = [...seen, `${Date.now() - t} ms`];
    }
    check(
      'QU-17',
      'Slow 4G: có trạng thái đang tải rồi hiện nội dung',
      Object.values(slow).every((x) => x.includes('đang tải') && x.includes('có nội dung')),
      slow,
    );
    await S.close();
    const G = await T.profile(b),
      A = await T.profile(b);
    const a = await T.signedIn(A, 'admin');
    const slug = state.rooms.a.slug;
    const urls = [
      '/',
      `/collection?room=${slug}`,
      `/collection/${slug}/exhibits/${state.exhibits.trong.id}`,
      '/tour',
      '/posts',
      `/posts/${state.post.slug}`,
    ];
    const pages = [];
    for (const u of urls) {
      const p = await G.newPage();
      await p.goto(u);
      pages.push([u, p]);
    }
    const ad = [];
    for (const u of ['/admin/exhibits', '/admin/rooms']) {
      const p = u === '/admin/exhibits' ? a : await A.newPage();
      await p.goto(u);
      ad.push([u, p]);
    }
    await T.sleep(1500);
    await control('stop');
    if (!(await until(false, 60))) throw new Error('back-end chưa tắt');
    const all = [...pages, ...ad];
    await Promise.all(all.map(([, p]) => p.reload().catch(() => {})));
    await T.sleep(12000);
    const down = {};
    let i = 0;
    for (const [u, p] of all) {
      const t = clean(await T.text(p));
      const rt = p.getByRole('button', { name: /Thử lại|Tải lại/ });
      down[u] = {
        lỗi: t.match(/[^.!]{0,60}(không (kết nối|tải|thể)|chưa (tải|khôi phục)|lỗi|gián đoạn)[^.!]{0,60}/i)?.[0]?.trim(),
        nút: await rt.count(),
        trắng: t.length < 40,
      };
      await shot(p, `qu17-tat-${i++}`);
    }
    console.log(down);
    check(
      'QU-17',
      'API tắt: mọi trang báo lỗi kèm nút thử lại, không trắng trang',
      Object.values(down).every((x) => x.lỗi && x.nút > 0 && !x.trắng),
      Object.entries(down).filter(([, x]) => !x.lỗi || !x.nút || x.trắng),
    );
    await control('start');
    if (!(await until(true, 90))) throw new Error('back-end chưa bật lại');
    await T.sleep(1500);
    const want = {
      '/': 'QA Phòng',
      [urls[1]]: 'Trống đồng',
      [urls[2]]: 'Trống đồng Ngọc Lũ',
      '/tour': 'QA Phòng Đông Sơn',
      '/posts': 'QA-TH-Bai',
      [urls[5]]: 'Tiêu đề phụ QA',
      '/admin/exhibits': 'Trống đồng',
      '/admin/rooms': 'qa-phong-gom',
    };
    const up = {};
    i = 0;
    for (const [u, p] of all) {
      const rt = p.getByRole('button', { name: /Thử lại|Tải lại/ });
      let n = 0;
      while ((await rt.count()) && n++ < 3) {
        await rt
          .first()
          .click()
          .catch(() => {});
        await p.waitForTimeout(1800);
      }
      up[u] = { bấm: n, có_nội_dung: (await T.text(p)).includes(want[u]) };
      await shot(p, `qu17-bat-${i++}`);
    }
    console.log(up);
    check(
      'QU-17',
      'bật lại, bấm Thử lại: dùng tiếp được',
      Object.values(up).every((x) => x.có_nội_dung),
      Object.entries(up).filter(([, x]) => !x.có_nội_dung),
    );
  });
  if (!(await alive())) await control('start'); // ca dừng giữa chừng thì vẫn trả lại API cho ca sau
  await until(true, 60);
  await b.close();
  T.done();
  process.exit(0);
})();
