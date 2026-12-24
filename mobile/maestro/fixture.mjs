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

const routes = new Map([
  ['/api/public/translations', {}],
  ['/api/rooms', [room]],
  ['/api/public/posts', []],
  ['/api/public/ai/status', { enabled: false }],
  [`/api/rooms/${room.slug}`, { ...room, exhibits: [exhibit] }],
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
