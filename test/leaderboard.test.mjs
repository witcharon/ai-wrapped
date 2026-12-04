import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';

const SERVER = path.join(import.meta.dirname, '..', 'leaderboard', 'server.mjs');
const MIN_N = 30;
const SECRET = 'outside-the-site-root';

let tmp, dbFile, proc, base, port;
let log = '';
let ipCounter = 0;
const freshIp = () => { ipCounter++; return `10.${ipCounter >> 16 & 255}.${ipCounter >> 8 & 255}.${ipCounter & 255}`; };

before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'leaderboard-test-'));
  dbFile = path.join(tmp, 'lb.db');
  const site = path.join(tmp, 'site');
  fs.mkdirSync(path.join(site, 'sub'), { recursive: true });
  fs.writeFileSync(path.join(site, 'index.html'), '<!doctype html><title>home</title>');
  fs.writeFileSync(path.join(site, 'app.css'), 'body{color:red}');
  fs.writeFileSync(path.join(site, 'sub', 'index.html'), '<!doctype html><title>sub</title>');
  fs.writeFileSync(path.join(tmp, 'secret.txt'), SECRET);
  fs.symlinkSync(path.join(tmp, 'secret.txt'), path.join(site, 'link.txt'));

  proc = spawn(process.execPath, [SERVER, '--port', '0', '--db', dbFile, '--static', site, '--min-n', String(MIN_N), '--trust-proxy']);
  proc.stderr.on('data', (d) => { log += d; });
  await new Promise((resolve, reject) => {
    proc.on('exit', (code) => reject(new Error(`server exited early (${code}): ${log}`)));
    proc.stdout.on('data', (d) => {
      log += d;
      const m = /listening on (http:\/\/[\d.]+:(\d+))/.exec(log);
      if (m) { base = m[1]; port = Number(m[2]); resolve(); }
    });
  });
});

after(() => {
  if (proc.exitCode === null) proc.kill('SIGKILL');
  fs.rmSync(tmp, { recursive: true, force: true });
});

async function post(p, body, { ip = freshIp(), headers = {} } = {}) {
  const res = await fetch(base + p, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, json: text ? JSON.parse(text) : null };
}

function rawGet(p) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: p }, (res) => {
      let body = '';
      res.on('data', (d) => { body += d; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject);
  });
}

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fakeSubmission(rand, overrides = {}) {
  const activeDays = 1 + Math.floor(rand() * 366);
  return {
    v: 1, id: randomUUID(), country: 'TR', year: 2026, lang: rand() < 0.7 ? 'tr' : 'en',
    metrics: {
      activeHours: Math.round(rand() * Math.min(2000, activeDays * 24) * 10) / 10,
      agentHours: rand() * 3000,
      prompts: Math.floor(rand() * 20000),
      activeDays,
      longestStreak: 1 + Math.floor(rand() * activeDays),
      tokens: Math.floor(rand() * 5e9),
      usd: rand() * 4000,
    },
    sources: ['claude-code'], topModel: 'Opus 5.5', persona: 'delegator',
    ...overrides,
  };
}

const topPct = (values, mine) => Math.max(1, Math.ceil((100 * values.filter((v) => v >= mine).length) / values.length));
const db = () => new DatabaseSync(dbFile, { readOnly: true });
const statsN = async (year = 2026) => (await (await fetch(`${base}/api/stats?year=${year}&country=TR`)).json()).n;

const known = fakeSubmission(() => 0.5, {
  metrics: { activeHours: 500.4, agentHours: 900, prompts: 4000, activeDays: 200, longestStreak: 30, tokens: 1e8, usd: 120.6 },
});
const rows = [];

test('ranks are null below minN, then match a hand-computed percentile over 200 fake submissions', async () => {
  const rand = mulberry32(42);
  for (let i = 0; i < 200; i++) {
    const s = fakeSubmission(rand);
    if (i === 7) s.metrics.activeHours = 500;
    rows.push(s);
    const { status, json } = await post('/api/submit', s, { ip: `10.200.${i >> 3}.1` });
    assert.equal(status, 200);
    assert.equal(json.n, i + 1);
    assert.equal(json.minN, MIN_N);
    for (const k of ['activeHours', 'prompts', 'longestStreak']) {
      if (json.n < MIN_N) assert.equal(json.rank[k], null);
      else assert.ok(json.rank[k].topPct >= 1 && json.rank[k].topPct <= 100);
    }
  }
  rows.push(known);
  const { json } = await post('/api/submit', known);
  const all = (k) => rows.map((r) => Math.round(r.metrics[k]));
  assert.equal(json.n, 201);
  assert.deepEqual(json.rank, {
    activeHours: { topPct: topPct(all('activeHours'), 500) },
    prompts: { topPct: topPct(all('prompts'), 4000) },
    longestStreak: { topPct: topPct(all('longestStreak'), 30) },
  });
  const above = all('activeHours').filter((v) => v >= 500).length;
  assert.equal(json.rank.activeHours.topPct, Math.ceil((above / 201) * 100));
});

test('the top value gets 1%, never 0', async () => {
  const top = fakeSubmission(Math.random, {
    year: 2027, metrics: { activeHours: 8784, agentHours: 0, prompts: 5e6, activeDays: 366, longestStreak: 366, tokens: 0, usd: 0 },
  });
  const rand = mulberry32(7);
  for (let i = 0; i < 120; i++) await post('/api/submit', fakeSubmission(rand, { year: 2027 }), { ip: `10.201.${i >> 3}.1` });
  const { json } = await post('/api/submit', top);
  assert.deepEqual(json.rank.activeHours, { topPct: 1 });
});

test('numbers are stored rounded to integers', () => {
  const row = db().prepare('SELECT active_hours, usd, updated_at FROM submissions WHERE id = ?').get(known.id);
  assert.equal(row.active_hours, 500);
  assert.equal(row.usd, 121);
  assert.match(row.updated_at, /^\d{4}-\d{2}-\d{2}$/);
});

test('years are counted separately', async () => {
  const { json } = await post('/api/submit', fakeSubmission(Math.random, { year: 2025 }));
  assert.equal(json.n, 1);
  assert.deepEqual(json.rank, { activeHours: null, prompts: null, longestStreak: null });
  assert.equal(await statsN(2026), 201);
});

test('same id upserts instead of adding a row', async () => {
  const updated = { ...known, metrics: { ...known.metrics, activeHours: 1500 } };
  const { json } = await post('/api/submit', updated);
  assert.equal(json.n, 201);
  rows[rows.length - 1] = updated;
  assert.equal(json.rank.activeHours.topPct, topPct(rows.map((r) => Math.round(r.metrics.activeHours)), 1500));
});

test('stats returns n and minN, rejects bad queries', async () => {
  const res = await fetch(`${base}/api/stats?year=2026&country=TR`);
  assert.deepEqual(await res.json(), { n: 201, minN: MIN_N });
  for (const q of ['year=2026&country=US', 'country=TR', 'year=abc&country=TR', 'year=2023&country=TR']) {
    assert.equal((await fetch(`${base}/api/stats?${q}`)).status, 400, q);
  }
});

test('delete removes the submission and answers ok for unknown ids', async () => {
  assert.deepEqual((await post('/api/delete', { id: known.id })).json, { ok: true });
  assert.equal(await statsN(), 200);
  assert.deepEqual((await post('/api/delete', { id: known.id })).json, { ok: true });
  assert.deepEqual((await post('/api/delete', { id: randomUUID() })).json, { ok: true });
  assert.equal((await post('/api/delete', { id: 'not-a-uuid' })).status, 400);
});

test('email requires consent, is stored lowercased and day-precise, and deletes without leaking existence', async () => {
  const body = { email: 'Test.Person+wrap@Example.COM', consent: true, consentVersion: '2026-12-04', lang: 'tr' };
  for (const bad of [{ consent: false }, { consent: 'true' }, { consent: undefined }, { email: 'no-at-sign' },
    { email: `${'a'.repeat(250)}@x.co` }, { email: 'a@b' }, { lang: 'de' }, { consentVersion: '' }, { extra: 1 }]) {
    const res = await post('/api/email', { ...body, ...bad });
    assert.equal(res.status, 400, JSON.stringify(bad));
  }
  assert.deepEqual((await post('/api/email', body)).json, { ok: true });
  assert.deepEqual((await post('/api/email', body)).json, { ok: true });
  const stored = db().prepare('SELECT * FROM emails').all();
  assert.equal(stored.length, 1);
  assert.equal(stored[0].email, 'test.person+wrap@example.com');
  assert.match(stored[0].created_at, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual((await post('/api/email/delete', { email: 'nobody@example.com' })).json, { ok: true });
  assert.deepEqual((await post('/api/email/delete', { email: 'TEST.person+wrap@example.com' })).json, { ok: true });
  assert.equal(db().prepare('SELECT COUNT(*) AS n FROM emails').get().n, 0);
});

test('schema: emails cannot be joined to submissions and nothing identifies the client', () => {
  const d = db();
  const cols = (t) => d.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
  const tables = d.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name).sort();
  assert.deepEqual(tables, ['emails', 'submissions']);
  const emailCols = cols('emails');
  const subCols = cols('submissions');
  assert.deepEqual(emailCols, ['email', 'consent_version', 'lang', 'created_at']);
  assert.deepEqual(subCols.filter((c) => emailCols.includes(c)), ['lang']);
  assert.ok(!subCols.includes('email'));
  for (const c of [...emailCols, ...subCols]) assert.doesNotMatch(c, /(^|_)ip|addr|user_?agent|^ua$|origin|referer|host/i);
  for (const t of tables) assert.match(d.prepare(`SELECT sql FROM sqlite_master WHERE name = ?`).get(t).sql, /WITHOUT ROWID/);
});

test('IP, User-Agent, Origin and query strings never reach the database or the log', async () => {
  const ip = '203.0.113.77';
  const headers = { 'user-agent': 'SecretAgent/9.9', origin: 'null', referer: 'file:///Users/someone/wrapped.html' };
  await post('/api/submit', fakeSubmission(Math.random), { ip, headers });
  await post('/api/email', { email: 'privacy@example.com', consent: true, consentVersion: 'v1', lang: 'en' }, { ip, headers });
  await fetch(`${base}/api/stats?year=2026&country=TR&probe=query-secret`, { headers });
  const d = db();
  const dump = JSON.stringify([d.prepare('SELECT * FROM submissions').all(), d.prepare('SELECT * FROM emails').all()]);
  const logLines = log.split('\n').filter((l) => l && !l.startsWith('listening on'));
  for (const needle of [ip, 'SecretAgent', 'someone', 'query-secret', '127.0.0.1', '::1']) {
    assert.ok(!dump.includes(needle), `db contains ${needle}`);
    assert.ok(!logLines.join('\n').includes(needle), `log contains ${needle}`);
  }
  for (const l of logLines) assert.match(l, /^(GET|POST|OPTIONS|HEAD|PUT) \S+ \d{3}$/);
  assert.ok(!log.includes('privacy@example.com'));
});

test('validation rejects malformed submissions without leaking internals', async () => {
  const ok = fakeSubmission(mulberry32(1));
  const m = (patch) => ({ ...ok, metrics: { ...ok.metrics, ...patch } });
  const cases = {
    unknownField: { ...ok, name: 'Someone' },
    unknownMetric: m({ projects: 3 }),
    missingMetric: { ...ok, metrics: { ...ok.metrics, usd: undefined } },
    missingId: { ...ok, id: undefined },
    badId: { ...ok, id: 'abc' },
    country: { ...ok, country: 'US' },
    lang: { ...ok, lang: 'de' },
    version: { ...ok, v: 2 },
    yearLow: { ...ok, year: 2023 },
    yearHigh: { ...ok, year: 2101 },
    hoursHigh: m({ activeHours: 8785, activeDays: 366 }),
    negative: m({ prompts: -1 }),
    promptsHigh: m({ prompts: 5e6 + 1 }),
    tokensHigh: m({ tokens: 1e13 + 1 }),
    usdHigh: m({ usd: 1e7 + 1 }),
    agentHigh: m({ agentHours: 1e6 + 1 }),
    stringNumber: m({ prompts: '12' }),
    nan: m({ prompts: null }),
    streakOverDays: m({ activeDays: 10, longestStreak: 11 }),
    hoursOverDays: m({ activeDays: 1, activeHours: 25 }),
    source: { ...ok, sources: ['chatgpt'] },
    dupSource: { ...ok, sources: ['codex', 'codex'] },
    sourcesNotArray: { ...ok, sources: 'codex' },
    modelLong: { ...ok, topModel: 'x'.repeat(41) },
    modelChars: { ...ok, topModel: 'Opus<script>' },
    persona: { ...ok, persona: 'wizard' },
    array: [ok],
  };
  for (const [name, body] of Object.entries(cases)) {
    const res = await post('/api/submit', body);
    assert.equal(res.status, 400, name);
    assert.equal(res.json.ok, false, name);
    assert.doesNotMatch(res.text, /\.mjs|\n\s+at /, name);
  }
  const optional = await post('/api/submit', { ...ok, topModel: undefined, persona: undefined, sources: [] });
  assert.equal(optional.status, 200);
});

test('protocol errors: bad JSON 400, wrong content type 415, big body 413, unknown path 404, wrong method 405', async () => {
  const bad = await post('/api/submit', '{"v":1,');
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.json, { ok: false, error: 'bad_json' });
  assert.equal((await post('/api/submit', '{}', { headers: { 'content-type': 'text/plain' } })).status, 415);
  const big = await post('/api/submit', JSON.stringify({ pad: 'x'.repeat(5000) }));
  assert.equal(big.status, 413);
  assert.equal((await post('/api/nope', {})).status, 404);
  assert.equal((await fetch(`${base}/api/nope`)).status, 404);
  const wrong = await fetch(`${base}/api/submit`);
  assert.equal(wrong.status, 405);
  assert.equal(wrong.headers.get('allow'), 'POST, OPTIONS');
  assert.equal((await post('/api/stats', {})).status, 405);
});

test('CORS preflight from a file:// page (Origin: null)', async () => {
  const pre = await fetch(`${base}/api/submit`, {
    method: 'OPTIONS',
    headers: { origin: 'null', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
  });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), '*');
  assert.match(pre.headers.get('access-control-allow-methods'), /POST/);
  assert.equal(pre.headers.get('access-control-allow-headers'), 'content-type');
  assert.equal(pre.headers.get('access-control-allow-credentials'), null);
  const res = await post('/api/delete', { id: randomUUID() }, { headers: { origin: 'null' } });
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  const err = await post('/api/delete', { id: 'x' }, { headers: { origin: 'null' } });
  assert.equal(err.headers.get('access-control-allow-origin'), '*');
});

test('rate limit: 10 writes per minute per client, in memory only', async () => {
  const ip = '198.51.100.9';
  for (let i = 0; i < 10; i++) assert.equal((await post('/api/delete', { id: randomUUID() }, { ip })).status, 200);
  const limited = await post('/api/delete', { id: randomUUID() }, { ip });
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '60');
  assert.equal((await post('/api/delete', { id: randomUUID() })).status, 200);
  assert.equal((await fetch(`${base}/api/stats?year=2026&country=TR`)).status, 200);
});

test('static site: index resolution, content types, no escape from the root', async () => {
  const home = await rawGet('/');
  assert.equal(home.status, 200);
  assert.equal(home.headers['content-type'], 'text/html; charset=utf-8');
  assert.match(home.body, /home/);
  assert.match((await rawGet('/sub/')).body, /sub/);
  assert.match((await rawGet('/sub')).body, /sub/);
  const css = await rawGet('/app.css?v=1');
  assert.equal(css.headers['content-type'], 'text/css; charset=utf-8');
  assert.equal((await rawGet('/missing.html')).status, 404);
  for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/%2e%2e%2fsecret.txt',
    '/sub/../../secret.txt', '/..%5csecret.txt', '/link.txt', '/%00', '/%E0%A4%A']) {
    const res = await rawGet(p);
    assert.ok([400, 404].includes(res.status), `${p} -> ${res.status}`);
    assert.ok(!res.body.includes(SECRET), p);
  }
  assert.equal((await fetch(`${base}/`, { method: 'POST' })).status, 405);
});

test('SIGTERM shuts down cleanly', async () => {
  proc.kill('SIGTERM');
  const [code] = await once(proc, 'exit');
  assert.equal(code, 0);
});
