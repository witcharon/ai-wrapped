// AI Wrapped: reads OpenAI Codex history (~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl). Read-only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createScan, projectName, toolInput } from './shared.mjs';

function rolloutFiles(home, year) {
  const out = [];
  const walk = dir => {
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else {
        const m = e.name.match(/^rollout-(\d{4})-(\d{2})-.*\.jsonl$/);
        if (m && (+m[1] === year || (+m[1] === year - 1 && m[2] === '12'))) out.push(p);
      }
    }
  };
  walk(path.join(home, '.codex', 'sessions'));
  walk(path.join(home, '.codex', 'archived_sessions'));
  return out;
}

function readLines(file) {
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    try { out.push(JSON.parse(line)); } catch { /* torn last line of a live session */ }
  }
  return out;
}

// Rollouts copied in from another tool: a foreign originator, or every line stamped in the same instant.
function isImported(meta, lines) {
  if (meta.originator && !/codex/i.test(meta.originator)) return true;
  let n = 0, min = Infinity, max = -Infinity;
  for (const o of lines) { const t = Date.parse(o.timestamp); if (t) { n++; min = Math.min(min, t); max = Math.max(max, t); } }
  return n >= 10 && max - min < 2000;
}

const userText = content => (Array.isArray(content) ? content : [])
  .filter(c => c?.type === 'input_text' && typeof c.text === 'string' && !c.text.trimStart().startsWith('<'))
  .map(c => c.text).join('\n').trim();

const replyText = content => (Array.isArray(content) ? content : [])
  .filter(c => c?.type === 'output_text' && typeof c.text === 'string').map(c => c.text).join('\n');

// Code-mode Codex wraps tool use in one "exec" cell that calls tools.<name>(...); count those inner calls.
function toolCalls(p) {
  if (p.type === 'custom_tool_call' && p.name === 'exec') {
    const src = String(p.input || '');
    return [...src.matchAll(/\btools\.(\w+)\(/g)].map(m => ({ name: m[1], input: { command: src, patch: src } }));
  }
  if (p.name === 'wait') return [];
  if (p.type === 'custom_tool_call') return [{ name: p.name, input: { patch: String(p.input || '') } }];
  return [{ name: p.name, input: toolInput(p.arguments) }];
}

function usageDelta(total, prev) {
  const d = k => (total[k] || 0) - (prev && prev.total_tokens <= total.total_tokens ? prev[k] || 0 : 0);
  return { input: d('input_tokens') - d('cached_input_tokens'), output: d('output_tokens'), cacheRead: d('cached_input_tokens'), cacheWrite: d('cache_write_input_tokens') };
}

function scanFile(scan, file, home) {
  const lines = readLines(file);
  const meta = lines.find(o => o.type === 'session_meta')?.payload || {};
  if (isImported(meta, lines)) { scan.info.skipped.imported++; return; }
  const isSub = !!meta.source && typeof meta.source === 'object';
  const project = projectName(meta.cwd, home, 'Codex');
  const S = scan.session();
  let model = 'unknown', prevTotal = null, seen = false;
  for (const o of lines) {
    const p = o.payload || {};
    const ts = Date.parse(o.timestamp);
    if (o.type === 'turn_context' && p.model) model = p.model;
    const total = o.type === 'event_msg' && p.type === 'token_count' ? p.info?.total_token_usage : null;
    if (total) { if (scan.inYear(ts)) scan.usage(isSub ? null : S, ts, model, usageDelta(total, prevTotal)); prevTotal = total; }
    if (!scan.inYear(ts) || (o.type !== 'response_item' && o.type !== 'event_msg')) continue;
    seen = true;
    if (!isSub) scan.touch(S, ts);
    if (o.type === 'event_msg') { if (p.type === 'turn_aborted' && !isSub) scan.A.interrupts++; continue; }
    if (p.type === 'message' && p.role === 'assistant') {
      scan.usage(null, ts, model, {}, 1);
      if (!isSub) scan.reply(S, ts, replyText(p.content));
    } else if (p.type === 'message' && p.role === 'user' && !isSub) {
      const text = userText(p.content);
      if (text) scan.prompt(S, ts, text, project);
    } else if (p.type === 'function_call' || p.type === 'custom_tool_call') {
      for (const c of toolCalls(p)) scan.tool(c.name, c.input);
    }
  }
  if (isSub) { if (seen) scan.A.subagentsSpawned++; return; }
  scan.finish(S, project, meta.cwd || null);
}

export function scan({ year, home = os.homedir() }) {
  try {
    const files = rolloutFiles(home, year);
    if (!files.length) return null;
    const s = createScan({ key: 'codex', year, home });
    for (const f of files) {
      try { scanFile(s, f, home); } catch { s.info.skipped.unreadable = (s.info.skipped.unreadable || 0) + 1; }
    }
    return s.result();
  } catch { return null; }
}
