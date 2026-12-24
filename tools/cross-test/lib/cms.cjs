// Thao tác CMS dùng chung: tạo, sửa, gửi duyệt, xuất bản hiện vật.
const U = require('./browser.cjs');
const { api, state, tokenOf } = U;
const SLOT = [
  [0, -2],
  [-4.3, -4.2],
  [4.3, -4.2],
  [-4.3, 2.1],
  [4.3, 2.1],
];
const settle = (p) => p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
/** room: khóa phòng mẫu ('a', 'b') hoặc phòng do tempRoom tạo. */
const fullBody = (room, slot, vi, en, extra = {}) => {
  const m = state.media;
  return {
    roomId: (state.rooms[room] ?? room).id,
    name: { vi, en },
    description: { vi: `Mô tả ${vi}`, en: `About ${en}` },
    displayOrder: slot,
    position: { x: SLOT[slot][0], y: 0, z: SLOT[slot][1] },
    imageId: m.jpg,
    altText: { vi: `Ảnh ${vi}`, en: `Photo ${en}` },
    audioViId: m.mp3,
    subtitleViId: m.vtt,
    transcript: { vi: 'Lời thuyết minh.' },
    ...extra,
  };
};
const get = async (id, role = 'editor') => (await api('GET', `/admin/exhibits/${id}`, { token: await tokenOf(role) })).data;
const create = async (body, role = 'editor') => {
  const r = await api('POST', '/admin/exhibits', { token: await tokenOf(role), body });
  if (r.status >= 300) throw new Error('tạo hiện vật: ' + r.text.slice(0, 300));
  return r.data;
};
/** Phòng riêng cho ca có xuất bản: mỗi bục chỉ nhận một hiện vật, dùng phòng mẫu thì chỉ chạy được một lần. */
const tempRoom = async (label) => {
  const slug = `qa-tam-${Date.now().toString(36)}`;
  const name = `QA Phòng ${label} ${slug.slice(-4)}`;
  const r = await api('POST', '/admin/rooms', {
    token: await tokenOf('admin'),
    body: { slug, name, description: 'Phòng thử' },
  });
  if (r.status >= 300) throw new Error('tạo phòng: ' + r.text.slice(0, 200));
  return { id: r.data.id, slug, name };
};
const patch = async (id, body, role = 'editor') => {
  const v = (await get(id, role)).version;
  return api('PATCH', `/admin/exhibits/${id}`, { token: await tokenOf(role), body: { ...body, expectedVersion: v } });
};
const submit = async (id) => api('POST', `/admin/exhibits/${id}/submit-review`, { token: await tokenOf('editor') });
const queued = async (id) => {
  const q = (await api('GET', '/moderation/queue?pageSize=100', { token: await tokenOf('mod') })).data;
  return (q.items ?? q).find((i) => i.exhibitId === id || i.exhibit?.id === id);
};
const publish = async (id, role = 'mod') => {
  const i = await queued(id);
  return api('POST', `/revisions/${i.revisionId ?? i.id}/publish`, {
    token: await tokenOf(role),
    body: { version: i.version ?? i.exhibitVersion ?? i.exhibit?.version },
  });
};
/** Mở form sửa từ danh sách bằng nút bút chì (nút thứ hai trong dòng). */
const openEdit = async (p, name) => {
  await p.goto('/admin/exhibits');
  await settle(p);
  await p.getByPlaceholder(/Tìm kiếm hiện vật theo tên/).fill(name);
  await p.waitForTimeout(1000);
  await settle(p);
  await p.getByRole('row').filter({ hasText: name }).first().getByRole('button').nth(1).click();
  const d = p.getByRole('dialog');
  await d.getByRole('textbox', { name: 'Tên hiện vật (Tiếng Việt)' }).waitFor();
  return d;
};
const alerts = (p) =>
  p
    .locator('[role=alert], [class*="-error"]')
    .evaluateAll((els) =>
      [...new Set(els.filter((e) => e.getClientRects().length).map((e) => e.innerText.replace(/\s+/g, ' ').trim()))].filter(
        Boolean,
      ),
    );
module.exports = { ...U, SLOT, settle, clean, fullBody, tempRoom, get, create, patch, submit, queued, publish, openEdit, alerts };
