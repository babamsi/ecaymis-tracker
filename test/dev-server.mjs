// Local server: static files from docs/ plus the Worker on /api, over a SQLite file. For testing only.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import worker from '../worker/worker.js';
import { makeD1 } from './d1shim.mjs';

const PORT = Number(process.env.PORT || 8787);
const env = { DB: makeD1(process.env.DB_FILE || ':memory:'), ADMIN_KEY: process.env.ADMIN_KEY || 'local-admin-key-0123456789abcdef', ADMIN_NAME: 'Suheyb Abdulwahid' };
const ROOT = new URL('../docs/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith('/api')) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const r = await worker.fetch(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  if (url.pathname === '/config.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(`window.TRACKER_CONFIG = { api: '', lang: '${process.env.LANG_UI || 'so'}' };`);
    return;
  }
  let p = normalize(decodeURIComponent(url.pathname)).replace(/^\/+/, '') || 'index.html';
  if (p.endsWith('/')) p += 'index.html';
  try {
    const data = await readFile(join(ROOT, p));
    res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
}).listen(PORT, () => console.log('dev server on http://localhost:' + PORT));
