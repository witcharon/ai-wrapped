// AI Wrapped: reads Hermes Agent history (~/.hermes/state.db). Read-only.
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../sqlite.mjs';
import { createScan, projectName, toolInput } from './shared.mjs';

// Hermes feeds its own notices back in as user-role messages; these are not the human typing.
const SYSTEM_NOTICE = /^\[(IMPORTANT:|ASYNC DELEGATION)/;
// A message typed while the agent was busy arrives as "[OUT-OF-BAND USER MESSAGE ...]\n<what they typed>".
const STEER_HEADER = /^\[OUT-OF-BAND USER MESSAGE[^\]]*\]\s*/;

function humanText(m) {
  if (m.kind && m.kind !== 'steer') return null;
  const t = String(m.content || '').trim();
  if (STEER_HEADER.test(t)) return t.replace(STEER_HEADER, '').trim() || null;
  return t && !SYSTEM_NOTICE.test(t) ? t : null;
}

// Assistant tool_calls JSON; a "tool_call" entry batches several calls in arguments.calls.
function* toolCalls(json) {
  let list; try { list = JSON.parse(json); } catch { return; }
  for (const c of Array.isArray(list) ? list : []) {
    const name = c?.function?.name, args = c?.function?.arguments;
    const batch = name === 'tool_call' && toolArgs(args)?.calls;
    if (Array.isArray(batch)) { for (const x of batch) if (x?.name) yield { name: x.name, input: toolInput(x.arguments) }; }
    else if (name) yield { name, input: toolInput(args) };
  }
}
const toolArgs = a => { if (typeof a !== 'string') return a; try { return JSON.parse(a); } catch { return null; } };

function read(db, s, year, home) {
  const from = new Date(year, 0, 1).getTime() / 1000, to = new Date(year + 1, 0, 1).getTime() / 1000;
  const sessions = new Map();
  for (const r of db.all(`select id, source, parent_session_id parent, started_at started, cwd, git_repo_root root,
      json_extract(case when json_valid(model_config) then model_config end, '$._delegate_from') delegated from sessions`)) sessions.set(r.id, r);

  const tokens = new Map();
  for (const u of db.all(`select u.session_id sid, u.model, u.api_call_count n, u.input_tokens i, u.output_tokens o,
      u.cache_read_tokens cr, u.cache_write_tokens cw, coalesce(u.first_seen, s.started_at) ts
      from session_model_usage u join sessions s on s.id = u.session_id`)) {
    const ts = u.ts * 1000;
    if (!s.inYear(ts)) continue;
    s.usage(null, ts, u.model, { input: u.i, output: u.o, cacheRead: u.cr, cacheWrite: u.cw }, u.n || 0);
    tokens.set(u.sid, (tokens.get(u.sid) || 0) + (u.i || 0) + (u.o || 0) + (u.cr || 0) + (u.cw || 0));
  }

  let cur = null;
  const close = () => {
    if (!cur) return;
    if (cur.sub) { if (cur.seen) s.A.subagentsSpawned++; }
    else { cur.S.tokens = tokens.get(cur.id) || 0; s.finish(cur.S, cur.project, cur.cwd); }
  };
  for (const m of db.iterate(`select session_id sid, role, display_kind kind, timestamp ts,
      case when role = 'tool' then null else content end content, case when role = 'assistant' then tool_calls end calls
      from messages where timestamp >= ? and timestamp < ? order by session_id, timestamp, id`, [from, to])) {
    if (cur?.id !== m.sid) {
      close();
      const r = sessions.get(m.sid) || {};
      cur = {
        id: m.sid, S: s.session(), started: r.started || 0, cwd: r.root || r.cwd || null,
        sub: r.source === 'subagent' || r.delegated != null, project: projectName(r.root || r.cwd, home, 'Hermes'),
      };
    }
    // A forked session starts with a copy of its parent's history, stamped with the original times.
    if (m.ts < cur.started - 1) { s.info.skipped.forkCopies = (s.info.skipped.forkCopies || 0) + 1; continue; }
    const ts = m.ts * 1000;
    if (cur.sub) {
      cur.seen = true;
      if (m.calls) for (const c of toolCalls(m.calls)) s.tool(c.name, c.input);
      continue;
    }
    s.touch(cur.S, ts);
    if (m.role === 'user') {
      const text = humanText(m);
      if (text) s.prompt(cur.S, ts, text, cur.project);
      else s.info.skipped.notices = (s.info.skipped.notices || 0) + 1;
    } else if (m.role === 'assistant') {
      s.reply(cur.S, ts, m.content || '');
      if (m.calls) for (const c of toolCalls(m.calls)) s.tool(c.name, c.input);
    }
  }
  close();
  return s.result();
}

export function scan({ year, home = os.homedir() }) {
  let db = null;
  try {
    db = openDb(path.join(home, '.hermes', 'state.db'));
    if (!db) return null;
    return read(db, createScan({ key: 'hermes', year, home }), year, home);
  } catch { return null; }
  finally { try { db?.close(); } catch { /* already closed */ } }
}
