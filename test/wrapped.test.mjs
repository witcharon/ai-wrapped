// End to end: wrapped.mjs over a made-up home (Claude Code transcript + history.jsonl + a Codex rollout).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRAND = JSON.parse(fs.readFileSync(path.join(ROOT, 'brand.json'), 'utf8'));
const CATS = ['build', 'bugs', 'automation', 'writing', 'data', 'research', 'design', 'devops', 'refactor', 'testing', 'other'];

const at = (h, m, day = 10) => new Date(2026, 2, day, h, m);
const write = (file, lines) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, lines.map(l => JSON.stringify(l)).join('\n') + '\n'); };
const every5 = (from, to) => { const out = []; for (let t = from.getTime(); t <= to.getTime(); t += 5 * 60000) out.push(new Date(t)); return out; };

function fakeHome() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-e2e-'));
  // Claude Code: one session 10:00-13:00, a turn every 5 minutes, one big priced usage (Opus 4.5: $5 in + $25 out).
  const cc = every5(at(10, 0), at(13, 0)).flatMap((t, i) => [
    { type: 'user', timestamp: t.toISOString(), cwd: '/work/lemonade-stand', uuid: `u${i}`, message: { role: 'user', content: i ? 'add the next section to the landing page' : 'build a landing page for a lemonade stand' } },
    { type: 'assistant', timestamp: new Date(t.getTime() + 60000).toISOString(), uuid: `a${i}`,
      message: { id: `m${i}`, model: 'claude-opus-4-5', usage: i ? { input_tokens: 0, output_tokens: 0 } : { input_tokens: 1e6, output_tokens: 1e6 },
        content: [{ type: 'text', text: 'Done.' }, { type: 'tool_use', name: 'Edit', input: { file_path: '/work/lemonade-stand/index.html', new_string: '<p>\n</p>' } }] } },
  ]);
  write(path.join(home, '.claude', 'projects', '-work-lemonade-stand', 'session-1.jsonl'), cc);
  // history.jsonl: a day without transcripts, a polite Turkish prompt, and a bare slash command.
  write(path.join(home, '.claude', 'history.jsonl'), [
    { display: 'lütfen menüdeki fiyatları güncelle', timestamp: at(9, 0, 12).getTime(), project: '/work/lemonade-stand' },
    { display: '/clear', timestamp: at(9, 5, 12).getTime(), project: '/work/lemonade-stand' },
    { display: 'add a footer', timestamp: at(10, 0).getTime(), project: '/work/lemonade-stand' }, // transcript day: skipped
  ]);
  // Codex: one session 12:00-14:00 on an unpriced model.
  const line = (t, type, payload) => ({ timestamp: t.toISOString(), type, payload });
  const codex = [
    line(at(12, 0), 'session_meta', { id: 'r1', cwd: '/work/garden-app', originator: 'codex_cli_rs', source: 'cli' }),
    line(at(12, 0), 'turn_context', { model: 'gpt-5.6-terra' }),
    ...every5(at(12, 0), at(14, 0)).flatMap(t => [
      line(t, 'response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'water the tomatoes in the garden app' }] }),
      line(new Date(t.getTime() + 60000), 'response_item', { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Watered.' }] }),
    ]),
    line(at(14, 1), 'event_msg', { type: 'token_count', info: { total_token_usage: { input_tokens: 5000, cached_input_tokens: 1000, output_tokens: 500, total_tokens: 5500 } } }),
  ];
  write(path.join(home, '.codex', 'sessions', '2026', '03', '10', 'rollout-2026-03-10T12-00-00-r1.jsonl'), codex);
  return home;
}

function run(home, ...args) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-out-'));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'wrapped.mjs'), '--year', '2026', '--name', 'Tester', '--no-open', '--out', out, ...args],
    { env: { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude'), LANG: 'en_US.UTF-8', LC_ALL: '' }, encoding: 'utf8' });
  const file = ext => path.join(out, `${BRAND.slug}-2026.${ext}`);
  return { ...r, out, json: () => JSON.parse(fs.readFileSync(file('json'), 'utf8')), html: () => fs.readFileSync(file('html'), 'utf8') };
}

test('builds a v2 story from Claude Code, history.jsonl and Codex', () => {
  const r = run(fakeHome(), '--rate', '100', '--currency', 'USD');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim().split('\n').at(-1), path.join(r.out, `${BRAND.slug}-2026.html`));
  const d = r.json();

  assert.equal(d.version, 2);
  for (const k of ['year', 'name', 'lang', 'generatedAt', 'coverage', 'sources', 'totals', 'chat', 'value', 'leverage', 'models', 'projects', 'skills', 'slash',
    'tools', 'mcp', 'agentTypes', 'langs', 'useCases', 'clock', 'weekdays', 'heat', 'biggestDay', 'longestSession', 'receipts', 'firstPrompt', 'entrypoints', 'personality'])
    assert.ok(k in d, k);
  assert.ok(['tr', 'en'].includes(d.lang));
  assert.ok('agentHours' in d.totals && 'aiWords' in d.totals && 'trShare' in d.totals && !('claudeHours' in d.totals));
  assert.ok('abi' in d.receipts && 'agentHours' in d.biggestDay);

  assert.deepEqual(d.sources.map(s => s.key), ['claude-code', 'codex']); // hours descending: 3h vs 2h
  const [cc, cx] = d.sources;
  assert.ok(Math.abs(cc.hours - 3) < 0.2 && Math.abs(cx.hours - 2) < 0.2, JSON.stringify(d.sources));
  assert.equal(cc.prompts, 37 + 2); // 37 transcript turns + 2 history.jsonl prompts on a day without transcripts
  assert.deepEqual(Object.keys(cc), ['key', 'hours', 'agentHours', 'sessions', 'prompts', 'tokens', 'firstDay', 'lastDay']);

  assert.equal(d.receipts.please, 1); // only the Turkish history.jsonl prompt is polite
  assert.equal(d.coverage.fromHistoryDays, 1);
  assert.ok(d.useCases.length && d.useCases.every(u => CATS.includes(u.key)));
  assert.ok(['owl', 'lark', 'morning', 'afternoon', 'evening'].includes(d.clock.key));
  assert.equal(typeof d.personality.key, 'string');
  assert.deepEqual(d.personality.traits.map(t => t.key), ['build', 'night', 'delegate', 'marathon']);
  assert.ok(!('name' in d.personality) && !('legend' in d.personality));

  // Only the Opus usage is priced; the Codex model is unknown, so it adds tokens but no dollars.
  assert.equal(d.value.usd, 30);
  assert.equal(d.value.unpricedTokens, 5500);
  assert.equal(d.models.find(m => m.name === 'GPT-5.6 Terra').usd, 0);

  const L = d.leverage;
  assert.equal(L.humanHours, d.totals.activeHours);
  assert.equal(L.agentHours, d.totals.agentHours);
  assert.ok(Math.abs(L.parallel - 5 / 4) < 0.11, `parallel ${L.parallel}`); // 3h + 2h of agents over a 4h window
  assert.equal(L.workdays, 1); // only the day with timestamps counts; the history-only day has no hours
  assert.ok(Math.abs(L.fte - 5 / 8) < 0.06, `fte ${L.fte}`);
  assert.ok(Math.abs(L.usdPerAgentHour - 30 / 5) < 0.2, `usdPerAgentHour ${L.usdPerAgentHour}`);
  assert.deepEqual(L.rate, { amount: 100, currency: 'USD' });

  const html = r.html();
  assert.ok(html.includes('"version":2'));
  assert.ok(!/AIS_LOGO|ais-logo|AI Automation Society/i.test(html));
  assert.ok(!html.includes('/*__WRAPPED_DATA__*/null'));
});

test('no rate given: leverage.rate is null; --lang wins', () => {
  const r = run(fakeHome(), '--lang', 'tr');
  assert.equal(r.status, 0, r.stderr);
  const d = r.json();
  assert.equal(d.leverage.rate, null);
  assert.equal(d.lang, 'tr');
});

test('no history from any tool: exit code 2', () => {
  const r = run(fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-empty-')));
  assert.equal(r.status, 2);
  assert.equal(r.stdout, '');
});

test('the story page and the scripts make no network calls; the page loads only Google Fonts', () => {
  const page = fs.readFileSync(path.join(ROOT, 'assets', 'template.html'), 'utf8');
  assert.doesNotMatch(page, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|<form|<iframe|<script[^>]+src=/);
  const hosts = new Set([...page.matchAll(/(?:href|src)="https?:\/\/([^/"]+)/g)].map(m => m[1]));
  assert.deepEqual([...hosts].sort(), ['fonts.googleapis.com', 'fonts.gstatic.com']);

  for (const dir of ['scripts', path.join('scripts', 'sources')]) {
    for (const f of fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.mjs'))) {
      const code = fs.readFileSync(path.join(ROOT, dir, f), 'utf8');
      assert.doesNotMatch(code, /fetch\(|node:(https?|net|tls|dgram|dns)\b/, f);
    }
  }
});
