// Readers for Codex, Hermes and Cursor history, run against made-up fixtures in a temp home.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as codex from '../scripts/sources/codex.mjs';
import * as hermes from '../scripts/sources/hermes.mjs';
import * as cursor from '../scripts/sources/cursor.mjs';
import { canonicalTool } from '../scripts/sources/shared.mjs';

const sqlite = (() => { try { return createRequire(import.meta.url)('node:sqlite'); } catch { return null; } })();
const noSqlite = !sqlite?.DatabaseSync && 'node:sqlite is not available';

const tmpHome = () => fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-sources-'));
const at = (y, mo, d, h, mi, s = 0) => new Date(y, mo - 1, d, h, mi, s);
const iso = d => d.toISOString();
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

// ---------- Codex ----------
const line = (ts, type, payload) => JSON.stringify({ timestamp: iso(ts), type, payload });
const userMsg = (ts, text) => line(ts, 'response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text }] });
const botMsg = (ts, text) => line(ts, 'response_item', { type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] });
const tokens = (ts, input, cached, output) => line(ts, 'event_msg', { type: 'token_count', info: { total_token_usage: {
  input_tokens: input, cached_input_tokens: cached, cache_write_input_tokens: 0, output_tokens: output, total_tokens: input + output } } });
const rollout = (home, d, name, lines) =>
  write(path.join(home, '.codex', 'sessions', String(d.getFullYear()), '01', '01', `rollout-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01T00-00-00-${name}.jsonl`), lines.join('\n') + '\n');

function codexHome() {
  const home = tmpHome();
  const t = (h, m, s) => at(2026, 3, 10, h, m, s);
  rollout(home, t(10, 0), 'real', [
    line(t(10, 0), 'session_meta', { id: 'r1', cwd: '/work/demo-app', originator: 'codex_cli_rs', source: 'cli' }),
    line(t(10, 0), 'turn_context', { model: 'gpt-test' }),
    userMsg(t(10, 0), '<environment_context>made-up context</environment_context>'),
    userMsg(t(10, 0), 'please build a tiny landing page for a lemonade stand'),
    line(t(10, 0), 'event_msg', { type: 'item_completed', item: { type: 'UserMessage', content: 'please build a tiny landing page for a lemonade stand' } }),
    botMsg(t(10, 1), 'You are absolutely right, here it is.'),
    line(t(10, 2), 'response_item', { type: 'custom_tool_call', name: 'exec', input: 'await tools.exec_command({cmd: "git commit -m demo"})' }),
    tokens(t(10, 2), 1000, 400, 100),
    userMsg(t(10, 30), 'now fix the broken button'),
    botMsg(t(10, 31), 'Fixed.'),
    tokens(t(10, 31), 3000, 1000, 300),
  ]);
  rollout(home, t(11, 0), 'cowork', [
    line(t(11, 0), 'session_meta', { id: 'c1', originator: 'Claude Cowork', source: 'vscode' }),
    userMsg(t(11, 0), 'an imported prompt'), botMsg(t(11, 5), 'an imported reply'),
  ]);
  rollout(home, t(12, 0), 'collapsed', [
    line(t(12, 0), 'session_meta', { id: 'x1', originator: 'Codex Desktop', source: 'vscode' }),
    ...Array.from({ length: 6 }, (_, i) => [userMsg(t(12, 0), `imported prompt ${i}`), botMsg(t(12, 0), 'imported reply')]).flat(),
  ]);
  rollout(home, t(10, 5), 'subagent', [
    line(t(10, 5), 'session_meta', { id: 's1', originator: 'codex_cli_rs', source: { subagent: { other: 'reviewer' } } }),
    line(t(10, 5), 'turn_context', { model: 'gpt-review' }),
    userMsg(t(10, 5), 'review this diff'), botMsg(t(10, 6), 'Looks fine.'), tokens(t(10, 6), 500, 0, 50),
  ]);
  rollout(home, t(9, 0), 'broken', ['{"timestamp": "not json', '\u0000\u0001garbage', '']);
  rollout(home, at(2025, 6, 1, 9, 0), 'old', [
    line(at(2025, 6, 1, 9, 0), 'session_meta', { id: 'o1', originator: 'codex_cli_rs', source: 'cli' }),
    line(at(2025, 6, 1, 9, 0), 'turn_context', { model: 'gpt-old' }),
    userMsg(at(2025, 6, 1, 9, 0), 'an old prompt from last year'), botMsg(at(2025, 6, 1, 9, 2), 'old reply'),
  ]);
  return home;
}

test('codex: counts the real session, skips imports, keeps subagents out of prompts', () => {
  const r = codex.scan({ year: 2026, home: codexHome() });
  assert.equal(r.key, 'codex');
  assert.equal(r.info.sessions, 1);
  assert.equal(r.info.prompts, 2);
  assert.equal(r.info.skipped.imported, 2);
  const A = r.agg;
  assert.equal(A.prompts, 2);
  assert.equal(A.subagentsSpawned, 1);
  assert.equal(A.gitCommits, 1);
  assert.equal(A.tools.Bash, 1);
  assert.equal(A.absolutelyRight, 1);
  assert.equal(A.entrypoints.codex, 2);
  assert.deepEqual(A.models['gpt-test'], { msgs: 2, input: 2000, output: 300, cacheRead: 1000, cacheWrite: 0 });
  assert.equal(A.models['gpt-review'].msgs, 1);
  assert.equal(A.models['gpt-review'].input, 500);
  const [s] = A.sessions;
  assert.equal(s.project, 'demo-app');
  assert.equal(s.source, 'codex');
  assert.equal(s.entry, 'codex');
  assert.equal(s.prompts, 2);
  assert.equal(s.tokens, 3300);
  assert.equal(s.activeMin, 13); // 10:00 -> 10:02, then a 28 min gap capped at 10, then 10:30 -> 10:31
  assert.equal(A.days['2026-03-10'].minutes, 13);
  assert.ok(r.minuteMap.some(Boolean));
  assert.equal(A.firstPrompt.text, 'please build a tiny landing page for a lemonade stand');
});

test('codex: year filter and missing tool', () => {
  const home = codexHome();
  const old = codex.scan({ year: 2025, home });
  assert.equal(old.info.prompts, 1);
  assert.equal(codex.scan({ year: 2024, home }), null);
  assert.equal(codex.scan({ year: 2026, home: tmpHome() }), null);
});

// ---------- Hermes ----------
const sec = d => d.getTime() / 1000;

function hermesHome() {
  const home = tmpHome();
  fs.mkdirSync(path.join(home, '.hermes'));
  const db = new sqlite.DatabaseSync(path.join(home, '.hermes', 'state.db'));
  db.exec(`create table sessions (id text primary key, source text, parent_session_id text, model_config text, started_at real, cwd text, git_repo_root text, title text);
    create table messages (id integer primary key autoincrement, session_id text, role text, content text, tool_calls text, tool_name text, display_kind text, timestamp real);
    create table session_model_usage (session_id text, model text, api_call_count integer, input_tokens integer, output_tokens integer, cache_read_tokens integer, cache_write_tokens integer, first_seen real);`);
  const t = (h, m) => at(2026, 11, 20, h, m);
  const session = db.prepare('insert into sessions values (?, ?, ?, ?, ?, ?, ?, ?)');
  session.run('main', 'local', null, '{}', sec(t(9, 0)), '/work/garden-app', '/work/garden-app', 'A made-up title');
  session.run('helper', 'subagent', 'main', '{"_delegate_from":"main"}', sec(t(9, 10)), null, null, null);
  session.run('fork', 'local', 'main', '{}', sec(t(14, 0)), home, null, null);
  session.run('old', 'local', null, '{}', sec(at(2025, 5, 1, 9, 0)), null, null, null);
  const msg = db.prepare('insert into messages (session_id, role, content, tool_calls, tool_name, display_kind, timestamp) values (?, ?, ?, ?, ?, ?, ?)');
  const call = (name, args) => JSON.stringify([{ id: 'c', type: 'function', function: { name, arguments: args } }]);
  msg.run('main', 'user', 'please plan the garden watering schedule', null, null, null, sec(t(9, 0)));
  msg.run('main', 'assistant', 'Sure, running it.', call('terminal', { command: 'git push origin main' }), null, null, sec(t(9, 2)));
  msg.run('main', 'tool', 'ok', null, 'terminal', null, sec(t(9, 3)));
  msg.run('main', 'user', '[IMPORTANT: Background process finished]', null, null, 'process_complete', sec(t(9, 4)));
  msg.run('main', 'user', '[IMPORTANT: Background process finished]', null, null, null, sec(t(9, 5)));
  msg.run('main', 'user', '[ASYNC DELEGATION BATCH done]', null, null, 'async_delegation_complete', sec(t(9, 6)));
  msg.run('main', 'user', 'internal note', null, null, 'internal_notification', sec(t(9, 7)));
  msg.run('main', 'user', '[OUT-OF-BAND USER MESSAGE — sent while you were working]\nactually make it weekly', null, null, 'steer', sec(t(9, 8)));
  msg.run('main', 'assistant', 'Done.', JSON.stringify([{ function: { name: 'tool_call', arguments: { calls: [{ name: 'write_file', arguments: { path: 'plan.md', content: 'a\nb' } }] } } }]), null, null, sec(t(9, 9)));
  msg.run('helper', 'user', 'subagent task text', null, null, null, sec(t(9, 10)));
  msg.run('helper', 'assistant', 'subagent answer', null, null, null, sec(t(9, 11)));
  msg.run('fork', 'user', 'please plan the garden watering schedule', null, null, null, sec(t(9, 0)));
  msg.run('fork', 'user', 'what about the roses?', null, null, null, sec(t(14, 1)));
  msg.run('fork', 'assistant', 'Roses like mornings.', null, null, null, sec(t(14, 2)));
  msg.run('old', 'user', 'a prompt from last year', null, null, null, sec(at(2025, 5, 1, 9, 0)));
  const usage = db.prepare('insert into session_model_usage values (?, ?, ?, ?, ?, ?, ?, ?)');
  usage.run('main', 'claude-test', 3, 10, 200, 5000, 100, sec(t(9, 0)));
  usage.run('helper', 'claude-small', 1, 5, 50, 0, 0, sec(t(9, 10)));
  db.close();
  return home;
}

test('hermes: human prompts only, steers count, notices and subagents do not', { skip: noSqlite }, () => {
  const r = hermes.scan({ year: 2026, home: hermesHome() });
  assert.equal(r.key, 'hermes');
  const A = r.agg;
  assert.equal(r.info.sessions, 2);
  assert.equal(A.prompts, 3); // plan + steer in main, roses in fork
  assert.equal(A.subagentsSpawned, 1);
  assert.equal(A.gitPushes, 1);
  assert.equal(A.tools.Bash, 1);
  assert.equal(A.tools.Write, 1);
  assert.equal(A.linesWritten, 2);
  assert.equal(A.langs.Markdown, 3);
  assert.deepEqual(A.models['claude-test'], { msgs: 3, input: 10, output: 200, cacheRead: 5000, cacheWrite: 100 });
  assert.equal(A.models['claude-small'].msgs, 1);
  const main = A.sessions.find(s => s.project === 'garden-app');
  assert.equal(main.prompts, 2);
  assert.equal(main.tokens, 5310);
  assert.equal(main.activeMin, 9);
  const fork = A.sessions.find(s => s !== main);
  assert.equal(fork.project, 'Hermes'); // cwd is the home folder itself
  assert.equal(fork.prompts, 1);
  assert.ok(!JSON.stringify(r).includes('A made-up title'));
  assert.equal(hermes.scan({ year: 2025, home: hermesHome() }).agg.prompts, 1);
  assert.equal(hermes.scan({ year: 2024, home: hermesHome() }), null);
});

test('hermes: missing or corrupt database returns null without throwing', () => {
  assert.equal(hermes.scan({ year: 2026, home: tmpHome() }), null);
  const home = tmpHome();
  write(path.join(home, '.hermes', 'state.db'), 'this is not a database');
  assert.equal(hermes.scan({ year: 2026, home }), null);
});

// ---------- Cursor ----------
function cursorHome() {
  const home = tmpHome();
  const file = path.join(home, '.config', 'Cursor', 'User', 'globalStorage', 'state.vscdb');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new sqlite.DatabaseSync(file);
  db.exec('create table cursorDiskKV (key text unique on conflict replace, value blob)');
  const put = db.prepare('insert into cursorDiskKV values (?, ?)');
  const t = (h, m) => at(2025, 9, 5, h, m);
  put.run('composerData:c1', JSON.stringify({ composerId: 'c1', createdAt: t(10, 0).getTime(), lastUpdatedAt: t(11, 0).getTime(),
    modelConfig: { modelName: 'model-a' }, fullConversationHeadersOnly: [{ bubbleId: 'b1' }, { bubbleId: 'b2' }, { bubbleId: 'b3' }, { bubbleId: 'b5' }] }));
  put.run('bubbleId:c1:b1', JSON.stringify({ type: 1, text: 'please add a dark mode toggle', createdAt: iso(t(10, 0)) }));
  put.run('bubbleId:c1:b2', JSON.stringify({ type: 2, text: '', createdAt: iso(t(10, 3)), tokenCount: { inputTokens: 100, outputTokens: 20 },
    modelInfo: { modelName: 'model-b' }, toolFormerData: { name: 'run_terminal_cmd', rawArgs: JSON.stringify({ command: 'git commit -am toggle' }) } }));
  put.run('bubbleId:c1:b3', JSON.stringify({ type: 1, text: 'thanks, now the footer' }));
  put.run('bubbleId:c1:b5', JSON.stringify({ type: 2, text: 'Footer updated.', createdAt: iso(t(10, 40)), tokenCount: { inputTokens: 50, outputTokens: 10 },
    toolFormerData: { name: 'search_replace', rawArgs: JSON.stringify({ file_path: 'src/footer.tsx', old_string: 'a', new_string: 'b\nc' }) } }));
  put.run('bubbleId:c1:b4', JSON.stringify({ type: 1, text: 'a prompt dropped by a checkpoint restore', createdAt: iso(t(10, 20)) }));
  put.run('composerData:empty', JSON.stringify({ composerId: 'empty', createdAt: at(2026, 2, 1, 9, 0).getTime(), fullConversationHeadersOnly: [] }));
  db.close();
  return home;
}

test('cursor: a composer is a session; untimed bubbles count but add no time', { skip: noSqlite }, () => {
  const home = cursorHome();
  const r = cursor.scan({ year: 2025, home });
  assert.equal(r.key, 'cursor');
  const A = r.agg;
  assert.equal(r.info.sessions, 1);
  assert.equal(A.prompts, 3);
  assert.equal(A.thanks, 1);
  assert.equal(A.gitCommits, 1);
  assert.equal(A.tools.Bash, 1);
  assert.equal(A.tools.Edit, 1);
  assert.equal(A.langs.TypeScript, 3);
  assert.equal(A.linesWritten, 2);
  assert.deepEqual(A.models['model-b'], { msgs: 1, input: 100, output: 20, cacheRead: 0, cacheWrite: 0 });
  assert.equal(A.models['model-a'].msgs, 1);
  const [s] = A.sessions;
  assert.equal(s.project, 'Cursor');
  assert.equal(s.source, 'cursor');
  assert.equal(s.activeMin, 23); // 10:00 -> 10:03 (3), -> 10:20 (capped 10), -> 10:40 (capped 10)
  assert.equal(cursor.scan({ year: 2026, home }), null);
  assert.equal(cursor.scan({ year: 2025, home: tmpHome() }), null);
});

test('canonical tool names', () => {
  assert.equal(canonicalTool('terminal'), 'Bash');
  assert.equal(canonicalTool('apply_patch'), 'Edit');
  assert.equal(canonicalTool('codebase_search'), 'Grep');
  assert.equal(canonicalTool('something_new'), 'something_new');
});
