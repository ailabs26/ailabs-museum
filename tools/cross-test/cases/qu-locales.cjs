// QU-15: đi 7 màn với 6 ngôn ngữ; liệt kê chữ tiếng Việt còn sót ngoài nội dung hiện vật, chữ tràn nút, và việc giữ ngôn ngữ.
const U = require('../lib/browser.cjs');
const { state, check, step, shot } = U;
const E = state.exhibits,
  R = state.rooms;
const NAMES = { vi: 'vi', en: 'en', fr: 'fr', zh: 'zh', ko: 'ko', ja: 'ja' };
const settle = (p) => p.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
// Nội dung do CMS nhập (tên phòng, hiện vật, bài viết) được phép là tiếng Việt.
const CONTENT =
  /QA|Trống đồng|Thạp|Rìu|Bình gốm|Đèn gốm|Phòng thử|Mô tả|Lời thuyết|Nguồn thử|Tiếng Việt|Đông Sơn|Bát Tràng|Đào Thịnh|Ngọc Lũ|Ảnh |Điểm|Nội dung điểm|^Di sản$/;
// Bỏ â, ê, ô vì tiếng Pháp cũng dùng.
const VI = /[ăđơưĂĐƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/;
(async () => {
  const b = await U.launch();
  const jobs = Object.keys(NAMES);
  const report = {};
  const visit = async (loc) => {
    const ctx = await U.profile(b);
    const p = await ctx.newPage();
    const left = {},
      over = {};
    report[loc] = { left, over };
    await p.goto('/');
    await settle(p);
    await p.getByRole('combobox').first().selectOption(loc);
    await p.waitForTimeout(1200);
    await p.reload();
    await settle(p);
    const kept = await p.getByRole('combobox').first().inputValue();
    const lang = await p.evaluate(() => document.documentElement.lang);
    check('QU-15', `${loc}: tải lại vẫn giữ ngôn ngữ`, kept === loc && lang.startsWith(loc), { kept, lang });
    const scan = async (name) => {
      const r = await p.evaluate(() => {
        const T = [];
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (w.nextNode()) {
          const e = w.currentNode.parentElement;
          if (!e || /SCRIPT|STYLE|OPTION/.test(e.tagName) || !e.getClientRects().length) continue;
          const t = w.currentNode.textContent.trim();
          if (t) T.push(t);
        }
        for (const e of document.querySelectorAll('[aria-label],[placeholder],[title]'))
          for (const a of ['aria-label', 'placeholder', 'title']) {
            const v = e.getAttribute(a);
            if (v) T.push(`[${a}] ${v}`);
          }
        const O = [...document.querySelectorAll('button,a[class*=utton]')]
          .filter(
            (e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'visible',
          )
          .map((e) => e.innerText.trim().slice(0, 60));
        return { T, O, key: T.filter((t) => /^ui\.[a-z]/.test(t)), sw: document.documentElement.scrollWidth - innerWidth };
      });
      if (loc !== 'vi') {
        const l = [...new Set(r.T.filter((t) => VI.test(t) && !CONTENT.test(t)))];
        if (l.length) left[name] = l.slice(0, 12);
      }
      if (r.key.length) left[`${name} (khóa thô)`] = r.key;
      if (r.O.filter(Boolean).length || r.sw > 0) over[name] = [...r.O, r.sw > 0 ? `trang tràn ${r.sw}px` : ''].filter(Boolean);
    };
    await scan('trang chủ + chân trang');
    await p.goto('/collection');
    await settle(p);
    await scan('bộ sưu tập');
    await p.goto(`/collection/${R.a.slug}/exhibits/${E.trong.id}`);
    await settle(p);
    await p.waitForTimeout(500);
    await scan('chi tiết');
    if (loc === 'fr') await shot(p, 'qu15-fr-chi-tiet');
    await p
      .locator('button[aria-haspopup=dialog], main button')
      .last()
      .scrollIntoViewIfNeeded()
      .catch(() => {});
    const rep = p
      .locator('main button')
      .filter({ hasText: /Báo nội dung|Report|Signaler|举报|舉報|신고|報告|通報|報|报/i })
      .last();
    if (await rep.count()) {
      await rep.click();
      await p
        .getByRole('dialog')
        .waitFor()
        .catch(() => {});
      await scan('form báo cáo');
      await p.keyboard.press('Escape');
    } else left['form báo cáo'] = ['script không tìm thấy nút'];
    await p.goto('/posts');
    await settle(p);
    await scan('bài viết');
    await p.goto('/tour');
    await settle(p);
    await scan('tour');
    check('QU-15', `${loc}: nút và menu đúng ngôn ngữ`, !Object.keys(left).length, left);
    check('QU-15', `${loc}: chữ không tràn nút`, !Object.keys(over).length, over);
    await ctx.close();
  };
  for (let i = 0; i < jobs.length; i += 2) await Promise.all(jobs.slice(i, i + 2).map((l) => step('QU-15', l, () => visit(l))));
  await b.close();
  process.exit(0);
})();
