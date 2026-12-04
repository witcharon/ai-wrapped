---
name: ai-wrapped
description: Use when someone says "ai wrapped", "/ai-wrapped", "my AI Wrapped", "my year with AI", "my year in Claude Code", "yapay zekâ yılım", "yapay zeka yılım", "wrapped'imi çıkar", "AI Wrapped'imi göster", or asks for a Spotify Wrapped style recap of how they used AI coding tools. Reads the local history of Claude Code, Codex, Hermes and Cursor on this computer (sessions, prompts, models, tools, projects, hours), plus a claude.ai chat export if they give one, then builds a Wrapped-style story page in Turkish or English with music, a quiz, an AI personality, and a shareable 1080x1920 card. Nothing is uploaded.
argument-hint: [path to claude.ai export zip] [--year 2026] [--name Alex] [--lang tr|en] [--rate 1500 --currency TRY]
---

# AI Wrapped

One command turns a person's AI coding history into a Spotify Wrapped style story: full-screen slides with a soundtrack, then a share card they can save and post. Everything runs on their computer. No API key, no install, no upload.

Reply to the user in their own language (Turkish or English), whatever language this file is in.

It reads every source it finds and tells one story from all of them. A tool that isn't installed is skipped silently.

- **Claude Code** session logs (`~/.claude`).
- **Codex** rollouts (`~/.codex/sessions`).
- **Hermes** agent history (`~/.hermes/state.db`).
- **Cursor** chat and agent history (Cursor's `state.vscdb`).
- **A claude.ai chat export**, only when the user provides one. It adds their Claude app chats to the story, plus an "In the Claude app" slide.

## Run it

1. Check Node is there (18 or newer; reading Hermes and Cursor needs Node 22.5+ or the `sqlite3` command, otherwise they're skipped):

   ```bash
   node --version
   ```

   If it's missing, tell them to install Node LTS from nodejs.org and stop.

2. Work out whether there's a chat export to include:
   - If they gave a path to a claude.ai export (a `.zip`, the unzipped folder, or `conversations.json`), pass it with `--chat`.
   - If they say they downloaded their export but didn't give a path, look for the newest `data-*.zip` in their Downloads folder, tell them which file you found, and confirm before using it. It holds their private chats.
   - Otherwise run without `--chat`. Don't ask about an export unless step 3 finds no history at all.

3. Build the Wrapped. Pass any other arguments they gave. The script prints progress to stderr (one line per tool it found) and the finished page path as the last line of stdout, then opens the page in their browser.

   ```bash
   node "<this skill folder>/scripts/wrapped.mjs" [--chat "<export path>"]
   ```

   - Big histories take a minute or two. Run it in the background if your harness allows, and tell them it's scanning.
   - `--lang tr` or `--lang en` picks the story's language. Without it, the story is Turkish when at least 30% of their prompts are Turkish, otherwise it follows the system locale. If they talk to you in one language and the story came out in the other, rerun with `--lang`.
   - `--rate <amount> --currency TRY|USD|EUR` (default TRY) adds their own hourly rate to the leverage slide. Only pass it when they tell you a rate; never guess one.
   - `--year 2025` builds an earlier year. `--name Alex` sets the name on the cover.
   - `--no-open` skips opening the browser. `--out <dir>` changes where files go (default `~/ai-wrapped/`).
   - If it exits saying there's no history, none of the tools has history for that year on this computer. If they mostly use the Claude app, walk them through the export: on claude.ai or Claude Desktop, Settings > Privacy > Export data. Anthropic emails a download link that expires after 24 hours and isn't available from the phone apps. On Team and Enterprise plans an owner may have to allow it. Then run again with `--chat`.
   - If it says it couldn't read the export, it still builds from the other sources. Tell them what failed.

4. Read the JSON written next to the page (`ai-wrapped-<year>.json`) and give them a short teaser in their language, without spoiling the reveals: their hours, which tools it found, and that a personality is waiting at the end. Don't reveal the top model, the personality, the value or the rank. Then give the page path and tell them to turn the sound on and tap through.

5. If `coverage.partial` is true in the JSON, tell them in one line: Claude Code deletes sessions older than 30 days by default, so the Claude Code part of their Wrapped starts on `coverage.codeFirstDay`. Adding `"cleanupPeriodDays": 400` to `~/.claude/settings.json` keeps a full year for next time. Don't change their settings for them unless they ask.

## The optional ranking

The last slides offer an optional, anonymous country ranking. It is off by default. Nothing is sent unless the user clicks the button in the page themselves, in their own browser. What it sends is a few totals (hours, prompts, days, streak, tokens, value), the tools used, the top model name and the personality key; never their name, prompts, project names, chat titles or file paths.

You must never submit to the ranking on the user's behalf: don't call its API, don't click it with a browser tool, don't script it. If they ask you to, tell them to click it in the page themselves.

## Privacy

- Files read, all read-only:
  - `~/.claude/projects/**.jsonl`, `~/.claude/history.jsonl`, `~/.claude/stats-cache.json` (or the same under `CLAUDE_CONFIG_DIR`)
  - `~/.codex/sessions/**` and `~/.codex/archived_sessions/**` (`rollout-*.jsonl`)
  - `~/.hermes/state.db`
  - Cursor's `User/globalStorage/state.vscdb` (macOS `~/Library/Application Support/Cursor/`, Linux `~/.config/Cursor/`, Windows `%APPDATA%\Cursor\`)
  - the claude.ai export file, if they point it at one
- Nothing leaves the machine unless the user opts in to the ranking in the page.
- The page shows the first prompt of the year, project folder names, and the title of their longest chat. The share card never shows prompt text, project names, or chat titles, so it's safe to post. Say so if they ask whether it's safe to share.

## Files

- `scripts/wrapped.mjs`: runs every reader, merges them, computes the stats, writes the JSON and the page.
- `scripts/scan-worker.mjs`: parses Claude Code transcripts on worker threads.
- `scripts/chat-export.mjs`: reads the claude.ai export (zip, folder, or `conversations.json`).
- `scripts/sources/`: the Codex, Hermes and Cursor readers.
- `scripts/common.mjs`: the scoring rules every reader shares (use cases, receipts in Turkish and English, word counts).
- `assets/template.html`: the story player, music, both languages, and the share card. The data, `brand.json` and the icon are inlined into it, so the output is one self-contained HTML file.
- `brand.json`: product name, links and the skill's slug.

## Estimates

- Hours are wall-clock time with any tool actively working or being prompted, with gaps over 10 minutes cut. Parallel sessions count once there. "Agent hours" add every session's active time, so parallel sessions add up.
- Leverage: parallel = agent hours / your hours. Workdays are the days that have time records (agent hours include subagents). FTE = agent hours / (workdays x 8). Value per agent hour = estimated value / agent hours. These are rough ratios, not a measure of output. A money rate appears only if they pass `--rate`; there is no default salary.
- Value uses list prices per million tokens: Anthropic's for Claude models, and a short list for GPT-5 / GPT-5.1 / GPT-5.1 Codex, Gemini 3 Pro and Cursor Composer 1. Models without a known price (for example Cursor "Auto" or newer Codex models) count as $0, and their tokens are reported as `value.unpricedTokens`. Chats add nothing, since the export has no token counts. It isn't what anyone paid.
- The top percent uses only Claude Code's own cost and days, from a log-normal fit to Anthropic's published Claude Code figure (about $13 per active day on average, under $30 for 90% of users). With no Claude Code data there is no top percent.
- The claude.ai export format isn't published. If a real export reads as zero chats, the script prints the field names it saw.
