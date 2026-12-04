import { DatabaseSync } from 'node:sqlite';

const RANKED = { activeHours: 'active_hours', prompts: 'prompts', longestStreak: 'longest_streak' };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  year INTEGER NOT NULL,
  country TEXT NOT NULL,
  lang TEXT NOT NULL,
  active_hours INTEGER NOT NULL,
  agent_hours INTEGER NOT NULL,
  prompts INTEGER NOT NULL,
  active_days INTEGER NOT NULL,
  longest_streak INTEGER NOT NULL,
  tokens INTEGER NOT NULL,
  usd INTEGER NOT NULL,
  sources TEXT NOT NULL,
  top_model TEXT,
  persona TEXT,
  updated_at TEXT NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS emails (
  email TEXT PRIMARY KEY,
  consent_version TEXT NOT NULL,
  lang TEXT NOT NULL,
  created_at TEXT NOT NULL
) WITHOUT ROWID;
`;

const today = () => new Date().toISOString().slice(0, 10);

export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA secure_delete = ON;');
  db.exec(SCHEMA);

  const upsert = db.prepare(`
    INSERT INTO submissions (id, year, country, lang, active_hours, agent_hours, prompts, active_days,
      longest_streak, tokens, usd, sources, top_model, persona, updated_at)
    VALUES (:id, :year, :country, :lang, :activeHours, :agentHours, :prompts, :activeDays,
      :longestStreak, :tokens, :usd, :sources, :topModel, :persona, :day)
    ON CONFLICT(id) DO UPDATE SET year = excluded.year, country = excluded.country, lang = excluded.lang,
      active_hours = excluded.active_hours, agent_hours = excluded.agent_hours, prompts = excluded.prompts,
      active_days = excluded.active_days, longest_streak = excluded.longest_streak, tokens = excluded.tokens,
      usd = excluded.usd, sources = excluded.sources, top_model = excluded.top_model,
      persona = excluded.persona, updated_at = excluded.updated_at`);
  const count = db.prepare('SELECT COUNT(*) AS n FROM submissions WHERE year = ? AND country = ?');
  const atLeast = Object.fromEntries(Object.entries(RANKED).map(([key, col]) => [key,
    db.prepare(`SELECT COUNT(*) AS n FROM submissions WHERE year = ? AND country = ? AND ${col} >= ?`)]));
  const delSubmission = db.prepare('DELETE FROM submissions WHERE id = ?');
  const addEmail = db.prepare(`INSERT INTO emails (email, consent_version, lang, created_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET consent_version = excluded.consent_version, lang = excluded.lang`);
  const delEmail = db.prepare('DELETE FROM emails WHERE email = ?');

  const countOf = (year, country) => count.get(year, country).n;

  return {
    countOf,
    submit(s, minN) {
      upsert.run({ ...s.metrics, id: s.id, year: s.year, country: s.country, lang: s.lang,
        sources: s.sources.join(','), topModel: s.topModel, persona: s.persona, day: today() });
      const n = countOf(s.year, s.country);
      const rank = {};
      for (const [key, stmt] of Object.entries(atLeast)) {
        const above = stmt.get(s.year, s.country, s.metrics[key]).n;
        rank[key] = n < minN ? null : { topPct: Math.max(1, Math.ceil((100 * above) / n)) };
      }
      return { n, rank };
    },
    deleteSubmission: (id) => delSubmission.run(id),
    addEmail: (e) => addEmail.run(e.email, e.consentVersion, e.lang, today()),
    deleteEmail: (email) => delEmail.run(email),
    close: () => db.close(),
  };
}
