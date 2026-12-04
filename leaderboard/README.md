# Leaderboard (optional, off in this release)

**Status: off.** `apiUrl` in `brand.json` is empty, so the story has no ranking slide and sends nothing, and the site and privacy notice don't mention a ranking. To turn it on: host this service, set `apiUrl` (for example `https://wrapped.blurn.app/api`), fill the remaining `[DOLDURULACAK]` / `[TO FILL]` fields of the privacy notice in `site/content.mjs`, and put the ranking paragraphs back into the root `README.md` and `SKILL.md` (including the rule that Claude never submits on the user's behalf).

A single-process, dependency-free Node service. A Wrapped story can send it anonymous yearly totals, but only if the user opts in. In return the user sees a "top X% in Türkiye" rank. It can also keep an email address for updates, again only with consent. It can serve the static site from the same process.

## Run

Requires Node >= 22.13 (`node:sqlite`; 22.5–22.12 need `--experimental-sqlite`).

```sh
node leaderboard/server.mjs --port 8787 --db leaderboard.db --static site/dist --min-n 30
node --test test/leaderboard.test.mjs
```

| Flag | Default | |
|---|---|---|
| `--port` | `8787` | `0` picks a free port |
| `--host` | `127.0.0.1` | `0.0.0.0` in a container |
| `--db` | `leaderboard.db` | SQLite file; must be on persistent disk |
| `--static` | none | serve this directory at `/` |
| `--min-n` | `30` | below this many submissions per year+country, ranks are `null` |
| `--trust-proxy` | off | rate-limit by the first `X-Forwarded-For` entry. Turn it on only behind a proxy that sets this header |

Docker (build from the repo root): `docker build -f leaderboard/Dockerfile .`, then mount a volume at `/data`.

## Endpoints

All under `/api`. Every request body must be JSON (`Content-Type: application/json`, ≤ 4 KB). CORS is `*` with no credentials, so it works from `file://`.

- `POST /api/submit` `{ v: 1, id: <uuid>, country: 'TR', year, lang, metrics: { activeHours, agentHours, prompts, activeDays, longestStreak, tokens, usd }, sources: [...], topModel?, persona? }`
  returns `{ ok, n, minN, rank: { activeHours, prompts, longestStreak } }`. Each rank entry is `{ topPct }`, or `null` while `n < minN`. Sending the same `id` again updates the existing record.
- `POST /api/delete` `{ id }` → `{ ok: true }`
- `POST /api/email` `{ email, consent: true, consentVersion, lang }` → `{ ok: true }`
- `POST /api/email/delete` `{ email }` → `{ ok: true }`
- `GET /api/stats?year=2026&country=TR` → `{ n, minN }`

`topPct` is the share of the same year+country submissions whose value is greater than or equal to yours. It is rounded up to a whole percent and is never below 1. Unknown fields, out-of-range values and unknown enum values return 400. Delete calls answer `{ ok: true }` even when nothing matched.

Error statuses: 400 invalid, 404, 405, 413 too large, 415 not JSON, 429 rate-limited (10 writes per minute per client), 500. Error bodies are `{ ok: false, error }` and never include a stack trace.

## Stored data

```
submissions(id, year, country, lang, active_hours, agent_hours, prompts, active_days,
            longest_streak, tokens, usd, sources, top_model, persona, updated_at)   -- numbers rounded to integers
emails(email, consent_version, lang, created_at)                                      -- email lowercased, unique
```

Both tables are `WITHOUT ROWID`, so insertion order isn't kept. `updated_at` and `created_at` are dates with no time of day. Nothing links the two tables: there is no shared key and no submission id in `emails`. `PRAGMA secure_delete` is on, so deleted rows are overwritten in the file.

## Not stored

IP addresses, User-Agent, Origin, Referer, query strings and request bodies never go into the database or the log. The access log has only `METHOD /path STATUS`. Rate-limit counters live in memory and reset every minute. Names, project names, prompt text, chat titles and file paths are never accepted, because unknown fields are rejected.

## Backups and deletion

The whole state is the single SQLite file. Back it up with `sqlite3 leaderboard.db ".backup copy.db"` or by copying it while the service is stopped. Deletes do not reach backups that already exist. Keep backups short-lived, or replay deletions after a restore. To delete everything, stop the service and remove the file.
