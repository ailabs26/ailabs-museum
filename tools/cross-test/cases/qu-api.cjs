// QU-08, 09, 10, 11: phân quyền và quy tắc tài khoản, kiểm thẳng ở API.
const L = require('../lib/core.cjs');
const { api, login, state, check, tokenOf } = L;
(async () => {
  const Z = '00000000-0000-4000-8000-000000000000';
  const calls = [
    ['GET', '/users', 'S'],
    ['GET', '/roles', 'S'],
    ['GET', '/partner-api-keys', 'S'],
    ['GET', '/ai/providers', 'S'],
    ['GET', '/audit', 'M'],
    ['GET', '/reports', 'M'],
    ['GET', '/moderation/queue', 'M'],
    ['GET', '/admin/media', 'E'],
    ['POST', '/admin/exhibits', 'e'],
    ['POST', '/posts', 'e'],
    ['POST', `/revisions/${Z}/publish`, 'm'],
    ['POST', `/revisions/${Z}/reject`, 'm'],
    ['POST', `/exhibits/${Z}/hide`, 'm'],
    ['POST', `/posts/${Z}/publish`, 'm'],
  ];
  const want = (k, role) =>
    ({
      S: () => 403,
      M: () => (role === 'mod' ? 200 : 403),
      E: () => (role === 'editor' ? 200 : 403),
      e: () => (role === 'editor' ? '!403' : 403),
      m: () => (role === 'mod' ? '!403' : 403),
    })[k]();
  for (const role of ['editor', 'mod']) {
    const token = await tokenOf(role);
    const bad = [];
    for (const [m, u, k] of calls) {
      const r = await api(m, u, { token, body: m === 'POST' ? {} : undefined });
      const w = want(k, role);
      if (w === '!403' ? r.status === 403 || r.status >= 500 || r.status < 300 : r.status !== w)
        bad.push(`${m} ${u} → ${r.status}, cần ${w}`);
    }
    check('QU-08', `${role}: 14 lệnh đúng bảng`, !bad.length, bad);
  }
  const bad401 = [];
  for (const [m, u] of calls) {
    const r = await api(m, u, { body: m === 'POST' ? {} : undefined });
    if (r.status !== 401) bad401.push(`${u} ${r.status}`);
  }
  check('QU-08', 'không token: tất cả 401', !bad401.length, bad401);

  const admin = await tokenOf('admin');
  // QU-10
  const me = (await api('GET', '/auth/me', { token: admin })).data;
  const id = me.id ?? me.user?.id;
  const r1 = await api('PATCH', `/users/${id}`, { token: admin, body: { status: 'disabled' } });
  const r2 = await api('DELETE', `/users/${id}`, { token: admin });
  const r3 = await api('PUT', `/users/${id}/roles`, { token: admin, body: { roleIds: [] } });
  check(
    'QU-10',
    'admin cuối cùng: khóa, xóa, bỏ vai trò đều bị chặn',
    [r1, r2, r3].every((r) => r.status >= 400 && r.status < 500),
    [r1, r2, r3].map((r) => `${r.status} ${r.msg}`),
  );
  const k = state.users.khoa;
  await api('PATCH', `/users/${k.id}`, { token: admin, body: { status: 'active' } });
  const del = await api('DELETE', `/users/${k.id}`, { token: admin });
  const l1 = await login(k.email, k.password);
  check('QU-10', 'tài khoản đã xóa không đăng nhập được', del.status < 300 && l1.status === 401, `${del.status} ${l1.status}`);
  const dup = await api('POST', '/users', {
    token: admin,
    body: { email: k.email, password: 'Trongdong-Moi-4721', displayName: 'Trùng' },
  });
  check(
    'QU-10',
    'tạo lại cùng email báo đã được sử dụng',
    dup.status === 409 && /đã được sử dụng|đã tồn tại/.test(dup.text),
    dup.text.slice(0, 200),
  );
  const rs = await api('POST', '/users/bulk-restore', { token: admin, body: { ids: [k.id] } });
  const l2 = await login(k.email, k.password);
  check('QU-10', 'khôi phục xong đăng nhập lại được', rs.status < 300 && !!l2.token, `${rs.status} ${l2.status}`);
  const rr = await api('DELETE', `/roles/${state.roles.editor}`, { token: admin });
  const nr = await api('POST', '/roles', { token: admin, body: { code: 'qa_vai_tro', name: 'QA vai trò' } });
  await api('POST', `/users/${k.id}/roles`, { token: admin, body: { roleId: nr.data.id, roleIds: [nr.data.id] } });
  const u2 = await api('PUT', `/users/${k.id}/roles`, { token: admin, body: { roleIds: [state.roles.editor, nr.data.id] } });
  const dr = await api('DELETE', `/roles/${nr.data.id}`, { token: admin });
  check(
    'QU-10',
    'vai trò đang gán không xóa được',
    u2.status < 300 && dr.status >= 400 && dr.status < 500 && rr.status >= 400,
    `${rr.status} ${rr.msg} | ${u2.status} | ${dr.status} ${dr.msg}`,
  );
  await api('PUT', `/users/${k.id}/roles`, { token: admin, body: { roleIds: [state.roles.editor] } });

  // QU-11
  for (const u of ['/users', '/auth/me', '/partner-api-keys', '/ai/providers']) {
    const r = await api('GET', u, { token: admin });
    const keys = [
      ...r.text.matchAll(/"([A-Za-z0-9_]*(?:hash|password|secret|token|apikey)[A-Za-z0-9_]*)":("[^"]*"|[^,}]*)/gi),
    ].map((m) => `${m[1]}=${m[2].slice(0, 12)}`);
    check('QU-11', `${u} không lộ dữ liệu nhạy cảm`, r.status === 200 && !keys.length && !/\$2[aby]\$/.test(r.text), [
      ...new Set(keys),
    ]);
  }

  // QU-09 phần API: đổi quyền khi đang đăng nhập
  const md = await tokenOf('mod');
  const cur = (await api('GET', `/roles/${state.roles.moderator}/permissions`, { token: admin })).data;
  const list = (cur.permissions ?? cur).map((x) => x.code ?? x);
  const put = await api('PUT', `/roles/${state.roles.moderator}/permissions`, {
    token: admin,
    body: { permissions: list.filter((x) => x !== 'report:read') },
  });
  const now = await api('GET', '/reports', { token: md });
  const fresh = await login(state.users.mod.email, state.users.mod.password);
  const after = await api('GET', '/reports', { token: fresh.token });
  check(
    'QU-09',
    'token mới sau khi bỏ quyền bị 403',
    put.status < 300 && after.status === 403,
    `đổi ${put.status}; token cũ ${now.status}; token mới ${after.status}`,
  );
  console.log('     token cũ ngay sau khi đổi quyền:', now.status);
  const back = await api('PUT', `/roles/${state.roles.moderator}/permissions`, { token: admin, body: { permissions: list } });
  const adm = await api('PUT', `/roles/${state.roles.admin}/permissions`, { token: admin, body: { permissions: ['room:read'] } });
  check(
    'QU-09',
    'không sửa được quyền vai trò Admin',
    back.status < 300 && adm.status >= 400 && adm.status < 500,
    `${adm.status} ${adm.msg}`,
  );
  L.done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
