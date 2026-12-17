import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve(process.argv.includes('--dist') ? 'dist' : '.');
const port = Number(process.env.PORT || 5173);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json; charset=utf-8' };
createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    // Only serve public application files, never repository metadata, backups or source scripts.
    if (path !== '/' && !/^\/(?:index\.html|styles\.css|app\.js|assets\/[a-zA-Z0-9_.-]+|lib\/[a-zA-Z0-9_.-]+)$/.test(path)) {
      response.writeHead(404); response.end('No encontrado'); return;
    }
    const file = resolve(root, path === '/' ? 'index.html' : path.slice(1));
    if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) throw new Error('Not found');
    const body = await readFile(file);
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    response.end(body);
  } catch { response.writeHead(404); response.end('No encontrado'); }
}).listen(port, '127.0.0.1', () => console.log(`Amigo Invisible: http://localhost:${port}`));
