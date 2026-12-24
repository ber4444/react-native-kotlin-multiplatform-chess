// Serves the exported web build over loopback HTTP, because fetch() can't load the 3D
// assets from file:// URLs.

const fs = require('fs');
const http = require('http');
const path = require('path');

const MIME_TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.map': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.wasm': 'application/wasm', '.glb': 'model/gltf-binary',
};

/** Maps a request URL to a file inside `root`, or null if it is malformed or escapes it. */
function resolveRequestPath(root, url) {
  let pathname;
  try {
    pathname = decodeURIComponent(url.split('?')[0]);
  } catch {
    return null;
  }
  if (pathname.includes('\0')) return null;
  const filePath = path.join(root, pathname === '/' ? 'index.html' : pathname);
  return filePath.startsWith(root + path.sep) ? filePath : null;
}

function createStaticServer(root) {
  return http.createServer((req, res) => {
    const filePath = resolveRequestPath(root, req.url);
    if (!filePath) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    fs.readFile(filePath, (error, data) => {
      if (error) {
        res.writeHead(404).end('Not found');
        return;
      }
      const type = MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type }).end(data);
    });
  });
}

/**
 * Listens on loopback only and resolves to the port in use. The preferred port keeps the
 * origin, and so localStorage, stable between launches; if it is taken, any free one will do.
 */
function listenOnLoopback(server, preferredPort) {
  return new Promise((resolve, reject) => {
    const onListening = () => resolve(server.address().port);
    server.once('listening', onListening);
    server.once('error', (error) => {
      if (error.code !== 'EADDRINUSE') {
        reject(error);
        return;
      }
      server.once('error', reject);
      server.listen(0, '127.0.0.1');
    });
    server.listen(preferredPort, '127.0.0.1');
  });
}

module.exports = { createStaticServer, listenOnLoopback, resolveRequestPath };
