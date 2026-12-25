// Tạo tài khoản, phòng, media và hiện vật mẫu cho các ca. Chỉ chạy một lần trên database mới.
const L = require('./lib/core.cjs');
const { api, state, save, tokenOf, samples, upload } = L;
const crypto = require('node:crypto');
const must = (r, what) => {
  if (r.status >= 300) throw new Error(`${what}: ${r.status} ${r.text.slice(0, 500)}`);
  return r.data;
};
const SLOT = [
  [0, -2],
  [-4.3, -4.2],
  [4.3, -4.2],
  [-4.3, 2.1],
  [4.3, 2.1],
];
(async () => {
  await samples();
  state.users = { admin: L.admin };
  const admin = await tokenOf('admin');
  const roles = must(await api('GET', '/roles', { token: admin }), 'roles');
  const list = roles.items ?? roles;
  state.roles = Object.fromEntries(list.map((r) => [r.code, r.id]));
  for (const [key, email, name, role] of [
    ['editor', 'qa.editor@example.com', 'Biên tập thử', 'editor'],
    ['mod', 'qa.mod@example.com', 'Kiểm duyệt thử', 'moderator'],
    ['khoa', 'qa.khoa@example.com', 'Người bị khóa', 'editor'],
    ['editor2', 'qa.editor2@example.com', 'Phiên thử', 'editor'],
    ['mod2', 'qa.mod2@example.com', 'Hai lớp thử', 'moderator'],
  ]) {
    const password = `Sonmai-${crypto.randomBytes(5).toString('hex')}-83`;
    const u = must(
      await api('POST', '/users', { token: admin, body: { email, password, displayName: name, roleIds: [state.roles[role]] } }),
      email,
    );
    state.users[key] = { id: u.id, email, password };
  }
  state.rooms = {};
  for (const [key, slug, name, nameEn] of [
    ['a', 'qa-phong-dong-son', 'QA Phòng Đông Sơn', 'QA Dong Son Room'],
    ['b', 'qa-phong-gom', 'QA Phòng Gốm', 'QA Ceramics Room'],
  ]) {
    const r = must(
      await api('POST', '/admin/rooms', {
        token: admin,
        body: { slug, name, description: 'Phòng thử', translations: { name: { en: nameEn }, description: { en: 'Test room' } } },
      }),
      slug,
    );
    state.rooms[key] = { id: r.id, slug, name };
  }
  const ed = await tokenOf('editor'),
    mod = await tokenOf('mod');
  const m = {};
  for (const [k, f] of [
    ['jpg', 'that.jpg'],
    ['glb', 'that.glb'],
    ['mp3', 'that.mp3'],
    ['mp3en', 'that-en.mp3'],
    ['vtt', 'phu-de.vtt'],
    ['vtten', 'phu-de-en.vtt'],
  ]) {
    const r = await upload(f, ed, true);
    must(r, f);
    must(r.rights, 'rights ' + f);
    m[k] = r.data.id;
  }
  state.media = m;
  state.exhibits = {};
  const make = async (key, room, slot, vi, en, full) => {
    const [x, z] = SLOT[slot];
    const body = {
      roomId: state.rooms[room].id,
      name: { vi, en },
      description: { vi: `Mô tả ${vi}`, en: `About ${en}` },
      displayOrder: slot,
      position: { x, y: 0, z },
      imageId: m.jpg,
      altText: { vi: `Ảnh ${vi}`, en: `Photo of ${en}` },
      modelId: m.glb,
    };
    if (full)
      Object.assign(body, {
        audioViId: m.mp3,
        subtitleViId: m.vtt,
        audioEnId: m.mp3en,
        subtitleEnId: m.vtten,
        transcript: { vi: 'Lời thuyết minh thử.', en: 'Test narration.' },
        hotspots: [1, 2].map((i) => ({
          label: { vi: `Điểm ${i}`, en: `Point ${i}` },
          body: { vi: `Nội dung điểm ${i}`, en: `Body ${i}` },
          positionX: i === 1 ? -0.3 : 0.3,
          positionY: 0.6,
          positionZ: 0.4,
          displayOrder: i - 1,
        })),
      });
    const e = must(await api('POST', '/admin/exhibits', { token: ed, body }), 'create ' + vi);
    must(await api('POST', `/admin/exhibits/${e.id}/submit-review`, { token: ed }), 'submit ' + vi);
    await publish(e.id, mod);
    state.exhibits[key] = { id: e.id, vi, en, room };
  };
  async function publish(id, token) {
    const q = must(await api('GET', '/moderation/queue?pageSize=100', { token }), 'queue');
    const item = (q.items ?? q).find((i) => i.exhibitId === id || i.exhibit?.id === id);
    if (!item) throw new Error('không thấy trong hàng đợi: ' + JSON.stringify((q.items ?? q)[0]).slice(0, 600));
    const revId = item.revisionId ?? item.id;
    const version = item.version ?? item.exhibitVersion ?? item.exhibit?.version;
    must(await api('POST', `/revisions/${revId}/publish`, { token, body: { version } }), 'publish');
  }
  await make('trong', 'a', 0, 'Trống đồng Ngọc Lũ', 'Ngoc Lu bronze drum', true);
  await make('thap', 'a', 1, 'Thạp đồng Đào Thịnh', 'Dao Thinh bronze jar', true);
  await make('riu', 'a', 2, 'Rìu lưỡi xéo', 'Oblique-blade axe', false);
  await make('binh', 'b', 0, 'Bình gốm hoa nâu', 'Brown-pattern vase', true);
  await make('den', 'b', 1, 'Đèn gốm Bát Tràng', 'Bat Trang lamp', false);
  save();
  const pub = await api('GET', '/rooms/qa-phong-dong-son');
  console.log('setup xong; phòng A công khai có', pub.data?.exhibits?.length, 'hiện vật');
})().catch((e) => {
  console.error('SETUP LỖI', e.message);
  process.exit(1);
});
