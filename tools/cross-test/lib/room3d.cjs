// Mở phòng 3D bằng GPU thật và đọc tọa độ camera thật từ bộ vẽ Three.js.
const T = require('./cms.cjs');
const GPU = ['--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
async function room(browser, opts = {}) {
  const ctx = await T.profile(browser, opts.ctx ?? {});
  await ctx.addInitScript(() => {
    window.qa = { cam: null, frames: 0, path: [], rec: false, media: new Set(), maxPlaying: 0 };
    const dev = new EventTarget();
    Reflect.set(window, '__THREE_DEVTOOLS__', dev);
    dev.addEventListener('observe', (e) => {
      const r = e.detail;
      if (!r.isWebGLRenderer) return;
      const render = r.render;
      r.render = function (s, c) {
        render.call(this, s, c);
        if (c.isPerspectiveCamera && !this.getRenderTarget()) {
          qa.cam = c;
          qa.scene = s;
          qa.frames++;
          if (qa.rec) qa.path.push([performance.now(), c.position.x, c.position.y, c.position.z]);
        }
      };
    });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      qa.media.add(this);
      return play.call(this);
    };
    setInterval(() => {
      qa.maxPlaying = Math.max(qa.maxPlaying, [...qa.media].filter((m) => !m.paused && !m.ended).length);
    }, 50);
  });
  const p = await ctx.newPage();
  if (opts.before) await opts.before(ctx, p);
  await p.goto(`/tour?room=${opts.slug ?? T.state.rooms.a.slug}`);
  await p.getByRole('button', { name: 'Mở phòng 3D' }).click();
  if (opts.wait !== false) {
    await p.locator('[data-immersive-tour] canvas').first().waitFor({ timeout: 20000 });
    await p.waitForFunction(() => window.qa.cam, null, { timeout: 20000 });
    await p.waitForTimeout(opts.settle ?? 5000);
  }
  const v = p.viewportSize();
  const X = { ctx, p, log: ctx.log };
  X.pos = () =>
    p.evaluate(() => {
      const c = qa.cam;
      const e = c.rotation.clone().reorder('YXZ');
      return { x: c.position.x, y: c.position.y, z: c.position.z, yaw: e.y, pitch: e.x, roll: e.z };
    });
  X.focus = () => p.evaluate(() => document.querySelector('[data-immersive-tour] canvas').focus());
  X.key = async (k, n = 1) => {
    for (let i = 0; i < n; i++) await p.keyboard.press(k);
    await p.waitForTimeout(120);
  };
  X.home = async () => {
    await X.focus();
    await X.key('Home');
    await p.waitForTimeout(250);
    return X.pos();
  };
  X.rec = async (fn) => {
    await p.evaluate(() => {
      qa.path = [];
      qa.rec = true;
    });
    await fn();
    return p.evaluate(() => {
      qa.rec = false;
      return qa.path;
    });
  };
  X.hold = async (keys, ms) => {
    for (const k of keys) await p.keyboard.down(k);
    await p.waitForTimeout(ms);
    for (const k of keys) await p.keyboard.up(k);
  };
  /** Vị trí hiện vật (mét), suy từ sơ đồ phòng đang hiển thị. */
  X.items = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('[data-immersive-tour] svg g[role=button]')].map((g) => {
        const c = g.querySelector('circle');
        return {
          name: g.querySelector('title').textContent,
          x: ((c.cx.baseVal.value - 6) / 88) * 35 - 17.5,
          z: ((c.cy.baseVal.value - 6) / (Math.round((36 / 35) * 100) - 12)) * 36 - 18,
        };
      }),
    );
  X.screen = (it, y = 1.6) =>
    p.evaluate(
      ([x, y, z]) => {
        const c = qa.cam;
        const n = c.position.clone().set(x, y, z).project(c);
        const r = document.querySelector('[data-immersive-tour] canvas').getBoundingClientRect();
        return { x: r.x + ((n.x + 1) / 2) * r.width, y: r.y + ((1 - n.y) / 2) * r.height, front: n.z < 1 };
      },
      [it.x, y, it.z],
    );
  X.panel = async () => {
    const h = p.locator('[data-exhibit-detail-title]');
    return (await h.count()) ? T.clean(await h.first().innerText()) : null;
  };
  X.status = async () => T.clean((await p.getByRole('status').allInnerTexts()).join(' | '));
  X.v = v;
  return X;
}
module.exports = { ...T, GPU, room };
