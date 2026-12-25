// Tiện ích chung: gọi API thật, ghi kết quả từng điểm kiểm, tạo file mẫu.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const REPO = path.resolve(__dirname, '..', '..', '..');
const beRequire = createRequire(path.join(REPO, 'back-end', 'package.json'));
const feRequire = createRequire(path.join(REPO, 'front-end', 'package.json'));
const DATA = path.join(__dirname, '..', '.data');
const FILES = path.join(DATA, 'files');
// Chỉ stack.cjs ghi file này, nên script luôn chạy trên môi trường riêng, không bao giờ trên DB dùng chung.
const { API, WEB, CONTROL, admin } = JSON.parse(fs.readFileSync(path.join(DATA, 'stack.json'), 'utf8'));
const STATE = path.join(DATA, 'state.json');
const RESULTS = path.join(DATA, 'results.jsonl');
const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
const save = () => fs.writeFileSync(STATE, JSON.stringify(state, null, 1));

async function api(method, url, { token, body, form, headers = {}, cookie } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const r = await fetch(API + url, { method, headers: h, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  const text = await r.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    /* không phải JSON */
  }
  return { status: r.status, text, json, data: json?.data, msg: json?.message, errors: json?.errors, headers: r.headers };
}
async function login(email, password) {
  const r = await api('POST', '/auth/login', { body: { email, password } });
  r.token = r.data?.accessToken ?? r.data?.tokens?.accessToken;
  r.cookie = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  return r;
}
const tokenCache = {};
async function tokenOf(role) {
  const c = tokenCache[role];
  if (c && Date.now() - c.at < 10 * 60e3) return c.token;
  const u = state.users[role];
  const r = await login(u.email, u.password);
  if (!r.token) throw new Error(`login ${role}: ${r.status} ${r.text.slice(0, 200)}`);
  tokenCache[role] = { token: r.token, at: Date.now() };
  return r.token;
}
let bad = 0;
function check(id, name, ok, detail = '') {
  if (!ok) bad++;
  const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
  fs.appendFileSync(
    RESULTS,
    JSON.stringify({ id, name, ok: !!ok, detail: d.slice(0, 400), at: new Date().toISOString() }) + '\n',
  );
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${id} ${name}${!ok || process.env.V ? ' :: ' + d.slice(0, 400) : ''}`);
}
const done = () => console.log(bad ? `--- ${bad} điểm không khớp` : '--- tất cả khớp');

// ---- File mẫu ----
/** Khối hộp nhỏ dạng GLB; `padding` thêm byte vào phần dữ liệu để có file nặng mà vẫn hợp lệ. */
function glb(padding = 0) {
  const p = [],
    idx = [];
  const f = [
    [0, 0, 1],
    [0, 0, -1],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
  ];
  const n = [];
  f.forEach((d) => {
    const u = d[1] ? [1, 0, 0] : [0, 1, 0];
    const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const b = p.length / 3;
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].forEach(([s, t]) => {
      for (let i = 0; i < 3; i++) p.push((d[i] + s * u[i] + t * v[i]) * 0.4 + (i === 1 ? 0.4 : 0));
      n.push(...d);
    });
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  });
  const pos = Buffer.from(new Float32Array(p).buffer),
    nor = Buffer.from(new Float32Array(n).buffer),
    ind = Buffer.from(new Uint16Array(idx).buffer);
  const bin = Buffer.concat([pos, nor, ind, Buffer.alloc(padding)]);
  const json = {
    asset: { version: '2.0', generator: 'qa' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'QA' }],
    materials: [
      {
        pbrMetallicRoughness: { baseColorFactor: [0.6, 0.4, 0.15, 1], metallicFactor: 0.2, roughnessFactor: 0.6 },
        doubleSided: true,
      },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-0.4, 0, -0.4], max: [0.4, 0.8, 0.4] },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: idx.length, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: pos.length, target: 34962 },
      { buffer: 0, byteOffset: pos.length, byteLength: nor.length, target: 34962 },
      { buffer: 0, byteOffset: pos.length + nor.length, byteLength: ind.length, target: 34963 },
    ],
    buffers: [{ byteLength: bin.length }],
  };
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const b = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const head = Buffer.alloc(12);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  const c = (len, type) => {
    const x = Buffer.alloc(8);
    x.writeUInt32LE(len, 0);
    x.writeUInt32LE(type, 4);
    return x;
  };
  return Buffer.concat([head, c(j.length, 0x4e4f534a), j, c(b.length, 0x004e4942), b]);
}
/** MP3 im lặng 128 kbps, 44,1 kHz: khoảng 38 khung mỗi giây. */
function mp3(seconds) {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0x00]);
  return Buffer.concat(Array(Math.round(seconds * 38.28)).fill(frame));
}
async function samples() {
  const dir = FILES;
  fs.mkdirSync(dir, { recursive: true });
  const w = (n, b) => {
    if (!fs.existsSync(path.join(dir, n))) fs.writeFileSync(path.join(dir, n), b);
  };
  const sharp = beRequire('sharp');
  w(
    'that.jpg',
    await sharp({ create: { width: 900, height: 700, channels: 3, background: '#8a5a2b' } })
      .jpeg()
      .toBuffer(),
  );
  w('that.glb', glb());
  w('that-4mb.glb', glb(4194304));
  w('that.mp3', mp3(40));
  w('that-en.mp3', mp3(30));
  w('phu-de.vtt', 'WEBVTT\n\n00:00.000 --> 00:03.000\nXin chào\n\n00:03.000 --> 00:20.000\nCâu thứ hai\n');
  w('phu-de-en.vtt', 'WEBVTT\n\n00:00.000 --> 00:03.000\nHello\n');
  w('phu-de-hong.vtt', 'day khong phai phu de\n');
  w('anh-qua-nang.jpg', Buffer.concat([fs.readFileSync(path.join(dir, 'that.jpg')), Buffer.alloc(3000000)]));
  w('model-qua-nang.glb', Buffer.concat([glb(), Buffer.alloc(11000000)]));
  w('model-hong.glb', glb().subarray(0, 900));
  w('html-gia-anh.png', '<html><script>alert(1)</script></html>');
  w('rong.jpg', Buffer.alloc(0));
  return dir;
}
const MIME = { jpg: 'image/jpeg', png: 'image/png', glb: 'model/gltf-binary', mp3: 'audio/mpeg', vtt: 'text/vtt' };
async function upload(file, token, rights) {
  const full = path.join(FILES, file);
  const form = new FormData();
  form.append('file', new Blob([fs.readFileSync(full)], { type: MIME[file.split('.').pop()] }), file);
  const r = await api('POST', '/admin/media/upload', { token, form });
  if (rights && r.data?.id)
    r.rights = await api('PATCH', `/admin/media/${r.data.id}`, { token, body: { source: 'QA', author: 'QA', license: 'CC0' } });
  return r;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = {
  fs,
  path,
  DATA,
  FILES,
  API,
  WEB,
  CONTROL,
  admin,
  state,
  save,
  api,
  login,
  tokenOf,
  tokenCache,
  check,
  done,
  samples,
  upload,
  sleep,
  beRequire,
  feRequire,
};
