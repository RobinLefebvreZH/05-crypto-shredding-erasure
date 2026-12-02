// Local web interface. Listens on 127.0.0.1 only.
//
// Protection against other websites open in the same browser:
// - the Host header must be this server (blocks DNS rebinding);
// - every API call must carry a random session token, which only this server's page can read;
// - no CORS headers are sent, so cross-origin scripts cannot read responses;
// - a strict Content-Security-Policy allows only this server's own script and stylesheet.

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), 'public');
const STATIC = {
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};
const MAX_BODY = 16 * 1024;

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw Object.assign(new Error('Request too large'), { status: 413 });
    chunks.push(c);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}

export function createApp({ service, network = 'sepolia', explorer = 'https://sepolia.etherscan.io', token = randomBytes(32).toString('hex') }) {
  const html = readFileSync(join(PUBLIC, 'index.html'), 'utf8').replace('__TOKEN__', token);
  const tokenBuf = Buffer.from(token);
  let allowedHosts = [];

  const server = createServer(async (req, res) => {
    try {
      if (!allowedHosts.includes(req.headers.host)) return send(res, 421, { error: 'Unexpected host' });
      const url = new URL(req.url, 'http://localhost');

      if (req.method === 'GET' && url.pathname === '/') return send(res, 200, html, 'text/html; charset=utf-8');
      if (req.method === 'GET' && STATIC[url.pathname]) {
        const [file, type] = STATIC[url.pathname];
        return send(res, 200, readFileSync(join(PUBLIC, file), 'utf8'), type);
      }
      if (!url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Not found' });

      const given = Buffer.from(String(req.headers['x-session-token'] ?? ''));
      if (given.length !== tokenBuf.length || !timingSafeEqual(given, tokenBuf)) return send(res, 403, { error: 'Invalid session' });

      const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
      if (req.method === 'GET' && parts[1] === 'config') return send(res, 200, { network, explorer });
      if (req.method === 'GET' && parts[1] === 'records' && parts.length === 2) return send(res, 200, service.list());
      if (req.method === 'GET' && parts[1] === 'receipts') return send(res, 200, service.receipts());
      if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });

      const body = await readJson(req);
      if (parts[1] === 'onboard' && parts.length === 2) return send(res, 200, await service.onboard(body));
      if (parts[1] === 'records' && parts.length === 4) {
        const [, , ref, action] = parts;
        if (action === 'view') return send(res, 200, await service.view(ref));
        if (action === 'check') return send(res, 200, await service.check(ref));
        if (action === 'write') return send(res, 200, await service.writeOnChain(ref));
        if (action === 'erase') return send(res, 200, await service.erase(ref));
      }
      return send(res, 404, { error: 'Not found' });
    } catch (err) {
      return send(res, err.status ?? 400, { error: err.message });
    }
  });

  return {
    token,
    listen(port = 8787) {
      return new Promise((resolve) => {
        server.listen(port, '127.0.0.1', () => {
          const p = server.address().port;
          allowedHosts = [`127.0.0.1:${p}`, `localhost:${p}`];
          resolve(p);
        });
      });
    },
    close() {
      return new Promise((resolve) => server.close(resolve));
    },
  };
}
