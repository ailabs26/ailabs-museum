import { createServer } from 'node:http';

const room = {
  id: '9f3d797b-e616-4648-b8fb-bd11f1314e43',
  slug: 'smoke-gallery',
  name: 'Smoke Gallery',
  description: null,
};
const exhibit = {
  id: '71fa8b1e-c99c-40d7-a9c7-cec547e33555',
  roomId: room.id,
  displayOrder: 0,
  name: 'Ceramic Bowl',
  description: 'A catalogue exhibit for the visitor smoke flow.',
  placeholderShape: 'sphere',
  placeholderColor: '#785644',
};
const vase = {
  ...exhibit,
  id: 'e24a7a40-169e-44fc-97f5-5f9501baa122',
  displayOrder: 1,
  name: 'Blue Vase',
  description: 'Two details of a glazed vase.',
  placeholderShape: 'cylinder',
  placeholderColor: '#345890',
  hotspots: [
    {
      id: '8b90400c-4a57-4882-a87c-a083876f1911',
      label: 'Rim', body: 'A rounded rim.',
      positionX: 0, positionY: 0.4, positionZ: 0.3, displayOrder: 0,
    },
    {
      id: '1d9e0ae4-22ad-4544-9a12-a78997eae222',
      label: 'Glaze', body: 'A blue glaze.',
      positionX: 0, positionY: 0, positionZ: 0.3, displayOrder: 1,
    },
  ],
};
const missingRoom = {
  ...room,
  id: 'a4973afe-e39a-4f7a-979f-d9c237f45330',
  slug: 'missing-model',
  name: 'Missing Model',
};
const missingId = '6dc3cc93-9899-4bc5-880f-a95eadd55100';
const checksum = 'a'.repeat(64);
// Valid public metadata, but the binary route deliberately returns HTTP 404.
const missingExhibit = {
  ...exhibit,
  roomId: missingRoom.id,
  id: missingId,
  name: 'Missing Bowl',
  model: {
    id: '16124836-48a7-4317-9642-ab25b7310044',
    storageKey: 'fixtures/missing.glb',
    sizeBytes: 128,
    checksumSha256: checksum,
    url: `/rooms/${missingRoom.slug}/exhibits/${missingId}/model?version=${checksum}`,
  },
};

const routes = new Map([
  ['/api/public/translations', {}],
  ['/api/rooms', [room, missingRoom]],
  ['/api/public/posts', []],
  ['/api/public/ai/status', { enabled: false }],
  [`/api/rooms/${room.slug}`, { ...room, exhibits: [exhibit, vase] }],
  [`/api/rooms/${missingRoom.slug}`, { ...missingRoom, exhibits: [missingExhibit] }],
]);

const server = createServer((request, response) => {
  const pathname = request.url.split('?')[0];
  const data = request.method === 'GET' ? routes.get(pathname) : undefined;
  const status = data === undefined ? 404 : 200;
  console.info(`${request.method} ${pathname} ${status}`);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(JSON.stringify(data === undefined
    ? { success: false, message: 'Fixture route not found' }
    : { success: true, data, meta: { page: 1, pageSize: 12, total: Array.isArray(data) ? data.length : 1, totalPages: 1 } }));
});

server.listen(8765, '127.0.0.1', () => console.info('Maestro fixture listening on http://127.0.0.1:8765/api'));
