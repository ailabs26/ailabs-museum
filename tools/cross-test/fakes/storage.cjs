// Kho mô hình 3D giả thay cho Supabase Storage: ký link rồi trả file GLB mà back-end test đã lưu trên đĩa.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PREFIX = '/storage/v1/object/sign/museum-assets/';

exports.listen = (port, mediaRoot) => {
  const root = path.resolve(mediaRoot);
  http
    .createServer((req, res) => {
      const url = new URL(req.url, `http://127.0.0.1:${port}`);
      const key = decodeURIComponent(url.pathname.slice(PREFIX.length));
      const file = url.pathname.startsWith(PREFIX)
        ? [path.resolve(root, 'uploads', key), path.resolve(root, key)].find(
            (f) => f.startsWith(root + path.sep) && fs.existsSync(f),
          )
        : undefined;
      if (!file) return res.writeHead(404).end();
      if (req.method === 'POST') {
        req.resume();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ signedURL: `/object/sign/museum-assets/${key}?token=qa` }));
      }
      res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Content-Length': fs.statSync(file).size });
      fs.createReadStream(file).pipe(res);
    })
    .listen(port, '127.0.0.1');
};
