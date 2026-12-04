// AI Wrapped: reads Cursor's chat/agent history (globalStorage/state.vscdb, table cursorDiskKV). Read-only.
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../sqlite.mjs';
import { createScan, toolInput } from './shared.mjs';

const DB_PATHS = home => [
  'Library/Application Support/Cursor/User/globalStorage/state.vscdb',
  '.config/Cursor/User/globalStorage/state.vscdb',
  'AppData/Roaming/Cursor/User/globalStorage/state.vscdb',
].map(p => path.join(home, p));

const toMs = v => typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) || 0 : 0;

// Every bubble of a composer in time order, including ones a checkpoint restore dropped from the visible
// conversation (they still happened). A bubble without its own timestamp borrows the previous visible one's
// (or the composer's creation time) so it lands on a day, but it never adds active time.
function timeline(composer, bubbles) {
  let headers = [];
  try { headers = JSON.parse(composer.headers || '[]'); } catch { /* order by timestamps alone */ }
  let last = composer.created;
  for (const h of Array.isArray(headers) ? headers : []) {
    const b = bubbles.get(h?.bubbleId);
    if (b) last = b.ts = toMs(b.created) || last;
  }
  for (const b of bubbles.values()) b.ts ||= toMs(b.created) || composer.created;
  return [...bubbles.values()].sort((a, b) => a.ts - b.ts);
}

// One composer (a chat or agent thread) is one session.
function scanComposer(s, composer, bubbles) {
  const S = s.session();
  for (const b of timeline(composer, bubbles)) {
    if (!s.touch(S, b.ts, !!toMs(b.created))) continue;
    const text = String(b.text || '').trim();
    if (b.type === 1) { if (text) s.prompt(S, b.ts, text, 'Cursor'); }
    else if (b.type === 2) {
      s.reply(S, b.ts, text);
      s.usage(S, b.ts, b.model || composer.model || 'cursor', { input: b.i, output: b.o }, 1);
      if (b.tool) s.tool(b.tool, toolInput(b.args));
    }
  }
  s.finish(S, 'Cursor');
}

function read(db, s, year) {
  const from = new Date(year, 0, 1).getTime(), to = new Date(year + 1, 0, 1).getTime();
  const composers = new Map();
  for (const c of db.iterate(`select substr(key, 14) id, json_extract(value, '$.createdAt') created,
      json_extract(value, '$.lastUpdatedAt') updated, json_extract(value, '$.modelConfig.modelName') model,
      json_extract(value, '$.fullConversationHeadersOnly') headers
      from cursorDiskKV where key >= 'composerData:' and key < 'composerData;'`)) {
    const created = toMs(c.created), updated = toMs(c.updated) || created;
    if (created < to && updated >= from) composers.set(c.id, { ...c, created });
  }
  if (!composers.size) return null;

  let cid = null, bubbles = new Map();
  const flush = () => { if (composers.has(cid)) scanComposer(s, composers.get(cid), bubbles); bubbles = new Map(); };
  for (const b of db.iterate(`select substr(key, 10) k, json_extract(value, '$.type') type, json_extract(value, '$.text') text,
      json_extract(value, '$.createdAt') created, json_extract(value, '$.tokenCount.inputTokens') i,
      json_extract(value, '$.tokenCount.outputTokens') o, json_extract(value, '$.modelInfo.modelName') model,
      json_extract(value, '$.toolFormerData.name') tool, json_extract(value, '$.toolFormerData.rawArgs') args
      from cursorDiskKV where key >= 'bubbleId:' and key < 'bubbleId;' order by key`)) {
    const sep = b.k.indexOf(':');
    const id = b.k.slice(0, sep);
    if (id !== cid) { flush(); cid = id; }
    if (composers.has(id)) bubbles.set(b.k.slice(sep + 1), b);
  }
  flush();
  return s.result();
}

export function scan({ year, home = os.homedir() }) {
  let db = null;
  try {
    for (const p of DB_PATHS(home)) if ((db = openDb(p))) break;
    if (!db) return null;
    return read(db, createScan({ key: 'cursor', year, home }), year);
  } catch { return null; }
  finally { try { db?.close(); } catch { /* already closed */ } }
}
