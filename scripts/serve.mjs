import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve('dist');
// Mirror the production security headers so local runs exercise the same policy.
const vercel = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
const securityHeaders = (pathname) => {
  const headers = {};
  for (const rule of vercel.headers || []) {
    const pattern = new RegExp('^' + rule.source.replace(/\(\.\*\)/g, '.*') + '$');
    if (!pattern.test(pathname)) continue;
    for (const { key, value } of rule.headers)
      if (key.toLowerCase() !== 'strict-transport-security') headers[key] = value;
  }
  // A local Worker (wrangler dev) is served over plain http/ws on loopback.
  const csp = headers['Content-Security-Policy'];
  if (csp)
    headers['Content-Security-Policy'] = csp.replace(
      'connect-src ',
      'connect-src http://127.0.0.1:* ws://127.0.0.1:* http://localhost:* ws://localhost:* ',
    );
  return headers;
};
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/config') {
      res.writeHead(200, {
        ...securityHeaders(url.pathname),
        'content-type': 'application/json',
        'cache-control': 'no-store',
      });
      res.end(JSON.stringify({ roomApiUrl: process.env.ROOM_API_URL || '' }));
      return;
    }
    const path = resolve(
      root,
      '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname),
    );
    if (!path.startsWith(root + sep)) {
      res.writeHead(403, securityHeaders(url.pathname));
      res.end();
      return;
    }
    const content = await readFile(path);
    res.writeHead(200, {
      ...securityHeaders(url.pathname),
      'content-type': types[extname(path)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(Number(process.env.PORT || 4173), '127.0.0.1', () =>
  console.log('SimpleShare preview: http://127.0.0.1:' + (process.env.PORT || 4173)),
);
