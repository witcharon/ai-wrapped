// AI Wrapped: the bookkeeping every history reader shares (Codex, Hermes, Cursor).
// A reader feeds sessions, prompts, replies, token usage and tool calls; this turns them into the
// same aggregate + minute map the Claude Code scanner produces.
import path from 'node:path';
import { GAP_CAP_MS, categorize, dayKey, inc, newAgg, scorePrompt, scoreReply } from '../common.mjs';

export const LANGS = {
  ts: 'TypeScript', tsx: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', ipynb: 'Python', rb: 'Ruby', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', swift: 'Swift',
  c: 'C', h: 'C', cpp: 'C++', cc: 'C++', hpp: 'C++', cs: 'C#', php: 'PHP', scala: 'Scala', dart: 'Dart',
  lua: 'Lua', r: 'R', jl: 'Julia', ex: 'Elixir', exs: 'Elixir', sol: 'Solidity', zig: 'Zig', vue: 'Vue', svelte: 'Svelte',
  html: 'HTML', htm: 'HTML', css: 'CSS', scss: 'CSS', sass: 'CSS', less: 'CSS',
  md: 'Markdown', mdx: 'Markdown', txt: 'Plain text', rst: 'Plain text',
  json: 'JSON', jsonl: 'JSON', yaml: 'YAML', yml: 'YAML', toml: 'TOML', xml: 'XML', csv: 'CSV', tsv: 'CSV',
  sql: 'SQL', sh: 'Shell', bash: 'Shell', zsh: 'Shell', ps1: 'PowerShell', bat: 'Shell', dockerfile: 'Docker',
  svg: 'SVG', tf: 'Terraform', prisma: 'Prisma', graphql: 'GraphQL', gql: 'GraphQL',
};

const CANONICAL = {
  terminal: 'Bash', shell: 'Bash', run_terminal_cmd: 'Bash', exec_command: 'Bash',
  read_file: 'Read',
  write: 'Write', write_file: 'Write',
  patch: 'Edit', apply_patch: 'Edit', search_replace: 'Edit', edit_file: 'Edit',
  grep: 'Grep', search_files: 'Grep', codebase_search: 'Grep', file_search: 'Grep',
  web_search: 'WebSearch', web__run: 'WebSearch', web_extract: 'WebFetch',
  todo_write: 'TodoWrite', update_plan: 'TodoWrite',
};

// Maps another tool's name onto Claude Code's, so the toolbox slide is one list.
export const canonicalTool = name => CANONICAL[name] || name;

// Credits a folder to its project; the home folder itself (or nothing) falls back to the tool's name.
export function projectName(dir, home, fallback) {
  if (!dir || path.resolve(dir) === path.resolve(home)) return fallback;
  const root = dir.split(/[\\/]\.claude[\\/]worktrees[\\/]/)[0];
  return path.basename(root).replace(/[-_][0-9a-f]{6,}$/i, '') || fallback;
}

// Pulls the fields we score out of any tool's argument object, whatever each tool calls them.
export function toolInput(a) {
  if (typeof a === 'string') { try { a = JSON.parse(a); } catch { return {}; } }
  if (!a || typeof a !== 'object') return {};
  const command = a.command ?? a.cmd;
  return {
    command: Array.isArray(command) ? command.join(' ') : command,
    path: a.file_path ?? a.path ?? a.target_file,
    content: a.content ?? a.contents,
    newString: a.new_string ?? a.code_edit,
    patch: a.patch,
  };
}

const PATCH_FILE = /^\*\*\* (?:Add|Update) File: (.+)$/gm;

export function createScan({ key, year, home }) {
  const A = newAgg();
  const YEAR_START = new Date(year, 0, 1).getTime();
  const minuteMap = new Uint8Array(367 * 1440);
  const files = new Set();
  const info = { sessions: 0, prompts: 0, skipped: { imported: 0 }, notes: [] };
  const day = k => (A.days[k] ||= { prompts: 0, msgs: 0, minutes: 0, tokens: 0, sessions: 0 });
  const inYear = ts => Number.isFinite(ts) && ts > 0 && new Date(ts).getFullYear() === year;
  const mark = (from, to) => {
    const a = Math.max(0, Math.floor((from - YEAR_START) / 60000)), b = Math.min(minuteMap.length - 1, Math.floor((to - YEAR_START) / 60000));
    for (let i = a; i <= b; i++) minuteMap[i] = 1;
  };

  const session = () => ({ start: 0, end: 0, last: 0, activeMs: 0, prompts: 0, msgs: 0, tokens: 0, text: '', textPrompts: 0, days: new Set() });

  // Records that something happened at ts. Timed events add active time (gaps capped at GAP_CAP_MS);
  // estimated ones (timed: false) place the event in the session but never add time.
  function touch(S, ts, timed = true) {
    if (!inYear(ts)) return false;
    S.days.add(dayKey(new Date(ts)));
    if (!S.start || ts < S.start) S.start = ts;
    if (ts > S.end) S.end = ts;
    if (!timed) return true;
    if (S.last && ts > S.last) {
      const add = Math.min(ts - S.last, GAP_CAP_MS);
      S.activeMs += add; day(dayKey(new Date(ts))).minutes += add / 60000; mark(ts - add, ts);
    }
    if (ts > S.last) S.last = ts;
    return true;
  }

  function prompt(S, ts, text, project) {
    const d = new Date(ts);
    A.prompts++; S.prompts++; info.prompts++;
    day(dayKey(d)).prompts++;
    A.hours[d.getHours()]++; A.weekdays[d.getDay()]++;
    inc(A.entrypoints, key);
    const words = scorePrompt(A, text);
    if (S.textPrompts < 3) { S.text += ' ' + text.slice(0, 1500); S.textPrompts++; }
    if (!A.firstPrompt || ts < A.firstPrompt.ts) A.firstPrompt = { ts, text: text.replace(/\s+/g, ' ').slice(0, 160), project };
    if (!A.longestPrompt || words > A.longestPrompt.words) A.longestPrompt = { ts, words };
  }

  function reply(S, ts, text) {
    A.assistantTurns++; S.msgs++; day(dayKey(new Date(ts))).msgs++;
    if (text) scoreReply(A, text);
  }

  // u: { input, output, cacheRead, cacheWrite } for one model; S is null for usage outside a counted session.
  function usage(S, ts, model, u, msgs = 0) {
    const m = (A.models[model] ||= { msgs: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
    m.msgs += msgs;
    m.input += u.input || 0; m.output += u.output || 0; m.cacheRead += u.cacheRead || 0; m.cacheWrite += u.cacheWrite || 0;
    const tok = (u.input || 0) + (u.output || 0) + (u.cacheRead || 0) + (u.cacheWrite || 0);
    if (S) S.tokens += tok;
    day(dayKey(new Date(ts))).tokens += tok;
  }

  function touchFile(fp, weight) {
    const base = path.basename(fp).toLowerCase();
    const lang = LANGS[base === 'dockerfile' ? 'dockerfile' : base.includes('.') ? base.split('.').pop() : ''];
    if (lang) inc(A.langs, lang, weight);
    if (weight > 1 && files.size < 200000) files.add(fp);
  }

  // One tool call: raw name as the tool reported it, input from toolInput().
  function tool(rawName, input = {}) {
    if (/^mcp_/.test(rawName)) { inc(A.mcp, rawName.split(/_+/)[1] || 'mcp'); inc(A.tools, 'MCP'); return; }
    const name = canonicalTool(rawName);
    inc(A.tools, name);
    if (name === 'WebSearch') A.webSearches++;
    if (name === 'WebFetch') A.webFetches++;
    if (name === 'TodoWrite') A.todoUpdates++;
    const { command, path: fp, content, newString, patch } = input;
    if (typeof command === 'string') {
      if (/\bgit\b[^\n]*\bcommit\b/.test(command)) A.gitCommits++;
      if (/\bgit\b[^\n]*\bpush\b/.test(command)) A.gitPushes++;
    }
    if (typeof fp === 'string' && /^(Edit|Write|Read)$/.test(name)) touchFile(fp, name === 'Read' ? 1 : 3);
    if (name === 'Write' && typeof content === 'string') A.linesWritten += content.split('\n').length;
    if (name === 'Edit' && typeof newString === 'string') A.linesWritten += newString.split('\n').length;
    if (typeof patch === 'string' && patch.includes('*** Begin Patch')) {
      for (const m of patch.matchAll(PATCH_FILE)) touchFile(m[1].trim(), 3);
      A.linesWritten += patch.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).length;
    }
  }

  // Closes a counted (non-subagent) session that saw anything in the year.
  function finish(S, project, cwd = null) {
    if (!S.days.size) return;
    for (const k of S.days) day(k).sessions++;
    info.sessions++;
    A.sessions.push({
      project, cwd, start: S.start, end: S.end, activeMin: Math.round(S.activeMs / 60000),
      prompts: S.prompts, msgs: S.msgs, tokens: S.tokens, entry: key, cat: categorize(S.text),
      weekday: new Date(S.start).getDay(), source: key,
    });
  }

  function result() {
    if (!A.sessions.length && !Object.keys(A.models).length) return null;
    A.filesTouched = files.size;
    return { key, agg: A, minuteMap, info };
  }

  return { A, info, inYear, session, touch, prompt, reply, usage, tool, finish, result };
}
