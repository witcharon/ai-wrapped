#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  ValidationError, validateSubmit, validateDelete, validateEmail, validateEmailDelete, validateStats,
} from './validate.mjs';

const MAX_BODY = 4096;
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4',
};
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Max-Age': '86400',
};

const { values: args } = parseArgs({
  options: {
    port: { type: 'string', default: '8787' },
    host: { type: 'string', default: '127.0.0.1' },
    db: { type: 'string', default: 'leaderboard.db' },
    static: { type: 'string' },
    'min-n': { type: 'string', default: '30' },
    'trust-proxy': { type: 'boolean', default: false },
  },
});
const minN = Number(args['min-n']);

let openStore;
try {
  ({ openStore } = await import('./store.mjs'));
} catch (err) {
  if (err.code !== 'ERR_UNKNOWN_BUILTIN_MODULE') throw err;
  console.error(`node:sqlite is unavailable in Node ${process.versions.node}. Use Node >= 22.13 (or 22.5+ with --experimental-sqlite).`);
  process.exit(1);
}
const store = openStore(args.db);
const staticRoot = args.static ? await fs.realpath(args.static) : null;

class HttpError extends Error {
  constructor(status, code, headers = {}) { super(code); this.status = status; this.headers = headers; }
}

const hits = new Map();
setInterval(() => hits.clear(), RATE_WINDOW_MS).unref();

function clientKey(req) {
  const forwarded = args['trust-proxy'] && req.headers['x-forwarded-for'];
  return forwarded ? forwarded.split(',')[0].trim() : req.socket.remoteAddress;
}

function rateLimit(req) {
  const key = clientKey(req);
  const n = (hits.get(key) ?? 0) + 1;
  hits.set(key, n);
  if (n > RATE_LIMIT) throw new HttpError(429, 'rate_limited', { 'Retry-After': '60' });
}

async function readJson(req) {
  if (!/^application\/json(\s*;|$)/i.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'json_only');
  if (Number(req.headers['content-length']) > MAX_BODY) throw new HttpError(413, 'too_large', { Connection: 'close' });
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'too_large', { Connection: 'close' });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'bad_json');
  }
}

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

const OK = { ok: true };
const ROUTES = {
  '/api/submit': ['POST', async (req) => {
    const { n, rank } = store.submit(validateSubmit(await readJson(req)), minN);
    return { ok: true, n, minN, rank };
  }],
  '/api/delete': ['POST', async (req) => { store.deleteSubmission(validateDelete(await readJson(req)).id); return OK; }],
  '/api/email': ['POST', async (req) => { store.addEmail(validateEmail(await readJson(req))); return OK; }],
  '/api/email/delete': ['POST', async (req) => { store.deleteEmail(validateEmailDelete(await readJson(req)).email); return OK; }],
  '/api/stats': ['GET', async (req, url) => {
    const { year, country } = validateStats(url.searchParams);
    return { n: store.countOf(year, country), minN };
  }],
};

async function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') return res.writeHead(204, CORS).end();
  const route = ROUTES[url.pathname];
  if (!route) throw new HttpError(404, 'not_found');
  const [method, handler] = route;
  if (req.method !== method) throw new HttpError(405, 'method_not_allowed', { Allow: `${method}, OPTIONS` });
  if (method === 'POST') rateLimit(req);
  sendJson(res, 200, await handler(req, url));
}

async function resolveStatic(pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return null; }
  if (rel.includes('\0')) return null;
  let file = path.join(staticRoot, path.normalize(rel));
  try {
    file = await fs.realpath(file);
    if ((await fs.stat(file)).isDirectory()) file = await fs.realpath(path.join(file, 'index.html'));
  } catch { return null; }
  return file.startsWith(staticRoot + path.sep) ? file : null;
}

async function handleStatic(req, res, url) {
  if (!staticRoot) throw new HttpError(404, 'not_found');
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method_not_allowed', { Allow: 'GET, HEAD' });
  const file = await resolveStatic(url.pathname);
  if (!file) throw new HttpError(404, 'not_found');
  const body = await fs.readFile(file);
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': body.length,
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

const server = http.createServer(async (req, res) => {
  res.on('finish', () => console.log(`${req.method} ${req.url.split('?')[0]} ${res.statusCode}`));
  try {
    if (!req.url.startsWith('/')) throw new HttpError(400, 'bad_request');
    const url = new URL(`http://localhost${req.url}`);
    await (url.pathname.startsWith('/api/') ? handleApi(req, res, url) : handleStatic(req, res, url));
  } catch (err) {
    if (err instanceof ValidationError) return sendJson(res, 400, { ok: false, error: 'invalid', field: err.message });
    if (err instanceof HttpError) return sendJson(res, err.status, { ok: false, error: err.message }, err.headers);
    console.error(`internal error: ${err?.name ?? 'unknown'}`);
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'internal' });
    else res.destroy();
  }
});

server.listen(Number(args.port), args.host, () => {
  console.log(`listening on http://${args.host}:${server.address().port}`);
});

function shutdown() {
  server.close();
  server.closeAllConnections();
  store.close();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
