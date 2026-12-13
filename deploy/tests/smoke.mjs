import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:' + Number(process.env.WEB_PORT);
const state = process.argv[2];
async function request(path, options, expected = 200) {
  const res = await fetch(base + path, { ...options, signal: AbortSignal.timeout(15000) });
  assert.equal(res.status, expected, new URL(path, base).pathname);
  return res;
}

const slug = 'phong-lich-su-quan-su-viet-nam';
if (process.argv[3] === 'verify') {
  const room = await request('/api/rooms/' + slug);
  assert.equal((await room.json()).data.exhibits.length, 5);
  assert.match(room.headers.get('cache-control'), /no-cache/);
  for (const { path, size } of JSON.parse(await readFile(state))) {
    assert.equal((await (await request(path)).arrayBuffer()).byteLength, size);
  }
  console.log('Signed media survived recreation');
  process.exit(0);
}

await request('/api/docs', {}, 404);
await request('/api/admin/media', {}, 401);
const login = await request('/api/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json', origin: base },
  body: JSON.stringify({ email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD }),
}, 200);
for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax']) assert.ok(login.headers.get('set-cookie')?.includes(flag));
const headers = { authorization: 'Bearer ' + (await login.json()).data.accessToken };
await request('/api/admin/media', { headers });
await request('/api/admin/rooms', {
  method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
  body: JSON.stringify({ slug, name: 'Aura smoke' }),
}, 201);
const glb = Buffer.alloc(9_900_000, 32);
glb.write('glTF');
glb.writeUInt32LE(2, 4);
glb.writeUInt32LE(glb.length, 8);
glb.writeUInt32LE(glb.length - 20, 12);
glb.write('JSON{"asset":{"version":"2.0"}}', 16);
const frame = Buffer.alloc(417);
frame.set([0xff, 0xfb, 0x90, 0]);
const files = [
  ['sample.glb', 'model/gltf-binary', glb],
  ['sample.mp3', 'audio/mpeg', Buffer.concat(Array(8).fill(frame))],
  ['sample.vtt', 'text/vtt', Buffer.from('WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nAura\n')],
  ['sample.png', 'image/png', await readFile('front-end/public/textures/gallery/contact-shadow.png')],
];
const uploaded = [];
for (const [name, type, bytes] of files) {
  const body = new FormData();
  body.append('file', new Blob([bytes], { type }), name);
  const start = performance.now();
  const res = await request('/api/admin/media/upload', { method: 'POST', headers, body }, 201);
  const url = new URL((await res.json()).data.url);
  assert.equal(url.origin, base);
  const path = url.pathname + url.search;
  await request(url.pathname, {}, 404);
  const partial = await request(path, { headers: { range: 'bytes=0-15' } }, 206);
  assert.equal(partial.headers.get('content-range'), 'bytes 0-15/' + bytes.length);
  assert.ok(partial.headers.get('content-type').startsWith(type));
  assert.match(partial.headers.get('cache-control'), /no-store/);
  assert.ok(bytes.subarray(0, 16).equals(Buffer.from(await partial.arrayBuffer())));
  assert.ok(bytes.equals(Buffer.from(await (await request(path)).arrayBuffer())));
  console.log(name, bytes.length, 'bytes, upload + checks', Math.round(performance.now() - start), 'ms');
  uploaded.push({ path, size: bytes.length });
}
await writeFile(state, JSON.stringify(uploaded), { mode: 0o600 });
