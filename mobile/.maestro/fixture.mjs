import { createServer } from 'node:http';

const room = {
  id: '10000000-0000-4000-8000-000000000001',
  slug: 'smoke-gallery',
  name: 'Smoke Gallery',
  description: 'Maestro visitor fixture',
};
const exhibit = {
  id: '20000000-0000-4000-8000-000000000002',
  roomId: room.id,
  name: 'Smoke Exhibit',
  displayOrder: 0,
  description: 'Catalogue fixture',
  placeholderShape: 'box',
  placeholderColor: '#0F766E',
};
const routes = new Map([
  ['/api/rooms', [room]],
  [`/api/rooms/${room.slug}`, { ...room, exhibits: [exhibit] }],
  ['/api/public/translations', {}],
]);

createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  const found = request.method === 'GET' && routes.has(path);
  response.writeHead(found ? 200 : 404, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(found ? { success: true, data: routes.get(path) } : { success: false }));
}).listen(4319, '127.0.0.1', () => process.stdout.write('ready\n'));
