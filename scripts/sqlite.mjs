// AI Wrapped: read-only SQLite access with no dependencies.
// Uses node:sqlite (Node >= 22.5) when present, else the sqlite3 command-line tool, else gives up (null).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);

function nodeSqlite() {
  try { return require('node:sqlite'); } catch { return null; }
}

const literal = v => v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;

function cliDb(file) {
  const run = sql => {
    const r = spawnSync('sqlite3', ['-readonly', '-json', file, sql], { encoding: 'utf8', maxBuffer: 1 << 30 });
    if (r.error || r.status !== 0) throw new Error((r.stderr || r.error?.message || 'sqlite3 failed').trim());
    return r.stdout.trim() ? JSON.parse(r.stdout) : [];
  };
  try { run('select 1'); } catch { return null; }
  const all = (sql, params = []) => { let i = 0; return run(sql.replace(/\?/g, () => literal(params[i++]))); };
  return { all, iterate: all, close() {} };
}

// Opens a database read-only: { all(sql, params) -> rows[], iterate(sql, params) -> iterable rows, close() } | null.
export function openDb(file) {
  if (!fs.existsSync(file)) return null;
  const sqlite = nodeSqlite();
  if (sqlite?.DatabaseSync) {
    try {
      const db = new sqlite.DatabaseSync(file, { readOnly: true });
      return {
        all: (sql, params = []) => db.prepare(sql).all(...params),
        iterate: (sql, params = []) => { const st = db.prepare(sql); return st.iterate ? st.iterate(...params) : st.all(...params); },
        close: () => db.close(),
      };
    } catch { /* fall through to the CLI */ }
  }
  return cliDb(file);
}
