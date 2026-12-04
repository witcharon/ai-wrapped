#!/usr/bin/env node
// AI Wrapped: reads your local AI coding history (Claude Code, Codex, Hermes, Cursor, and an optional
// claude.ai export) and builds a Wrapped-style story page. Everything stays on this computer.
//
//   node wrapped.mjs [--year 2026] [--name Alex] [--chat <claude.ai export .zip or folder>] [--lang tr|en]
//                    [--rate <hourly rate> --currency TRY|USD|EUR] [--out <dir>] [--no-open]
//
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { execSync, spawn } from 'node:child_process';
import { scanChatExport } from './chat-export.mjs';
import { dayKey, newAgg, scorePrompt } from './common.mjs';
import * as codex from './sources/codex.mjs';
import * as hermes from './sources/hermes.mjs';
import * as cursor from './sources/cursor.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.resolve(HERE, '..');
const BRAND = JSON.parse(fs.readFileSync(path.join(SKILL, 'brand.json'), 'utf8'));
const HOME = os.homedir();

// ---------- args ----------
const argv = process.argv.slice(2);
const arg = (name, def) => { const i = argv.indexOf('--' + name); return i === -1 ? def : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
const str = v => (v && v !== true ? String(v) : null);
const YEAR = Number(arg('year', new Date().getFullYear()));
const OPEN = !argv.includes('--no-open');
const CHAT = str(arg('chat', null));
const LANG_ARG = ['tr', 'en'].includes(arg('lang')) ? arg('lang') : null;
const RATE = Number(arg('rate', NaN));
const CURRENCY = (c => (['TRY', 'USD', 'EUR'].includes(c) ? c : 'TRY'))(String(str(arg('currency')) || '').toUpperCase());
const OUT_DIR = path.resolve(str(arg('out')) || path.join(HOME, BRAND.slug));
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');

// ---------- messages ----------
function localeLang() {
  const env = process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG;
  const loc = env && !/^(C|POSIX)\b/.test(env) ? env : Intl.DateTimeFormat().resolvedOptions().locale;
  return /^tr/i.test(loc || '') ? 'tr' : 'en';
}
let lang = LANG_ARG || localeLang(); // refined once we know how many prompts were Turkish
const n = x => Number(x).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
const P = BRAND.product;
const MSG = {
  en: {
    reading: (files, gb, dir) => `${P} ${YEAR}: reading ${files} Claude Code session files (${gb} GB) from ${dir}`,
    scanned: s => `  scanned in ${s}s`,
    found: (key, s, p) => `${key}: ${n(s)} sessions, ${n(p)} prompts`,
    nothing: () => `\nNo AI history from ${YEAR} was found on this computer (Claude Code, Codex, Hermes or Cursor), so there's nothing to wrap yet.\nOlder years: add --year ${YEAR - 1}. Claude app user? Export your data from claude.ai (Settings > Privacy > Export data) and add --chat <the zip>.`,
    chatEmpty: () => `\nThe chat export has no conversations in it.`,
    chatOtherYears: (c, yrs) => `\nThe chat export has ${n(c)} chats, but none from ${YEAR}. It has chats from ${yrs.join(', ')}. Try --year ${yrs[0]}.`,
    chatUnreadable: (c, m) => `\nThe chat export has ${n(c)} chats and ${n(m)} messages, but none could be read as your prompts. The export format may have changed.`,
    chatFailed: e => `Couldn't read the chat export: ${e}. Continuing without it.`,
    done: (t, model, persona) => `\nDone. ${n(t.prompts)} prompts, ${n(t.activeHours)} hours, ${t.activeDays} active days, top model ${model || 'n/a'}, personality: ${persona}.`,
    chat: c => `Claude app: ${n(c.conversations)} chats, ${n(c.messages)} messages, ${c.artifacts} artifacts.`,
    partial: d => `Note: your Claude Code history starts ${d}. Claude Code deletes transcripts after 30 days unless cleanupPeriodDays is raised.`,
  },
  tr: {
    reading: (files, gb, dir) => `${P} ${YEAR}: ${dir} içinden ${files} Claude Code oturum dosyası (${gb} GB) okunuyor`,
    scanned: s => `  ${s} sn'de tarandı`,
    found: (key, s, p) => `${key}: ${n(s)} oturum, ${n(p)} prompt`,
    nothing: () => `\nBu bilgisayarda ${YEAR} yılına ait yapay zekâ geçmişi bulunamadı (Claude Code, Codex, Hermes ya da Cursor); özetlenecek bir şey yok.\nÖnceki yıllar için --year ${YEAR - 1} ekle. Claude uygulamasını mı kullanıyorsun? claude.ai'den verini dışa aktar (Ayarlar > Gizlilik > Verileri dışa aktar) ve --chat <zip> ekle.`,
    chatEmpty: () => `\nSohbet dışa aktarımında hiç sohbet yok.`,
    chatOtherYears: (c, yrs) => `\nSohbet dışa aktarımında ${n(c)} sohbet var ama hiçbiri ${YEAR} yılından değil. Şu yıllardan sohbetler var: ${yrs.join(', ')}. --year ${yrs[0]} dene.`,
    chatUnreadable: (c, m) => `\nSohbet dışa aktarımında ${n(c)} sohbet ve ${n(m)} mesaj var ama hiçbiri prompt olarak okunamadı. Dışa aktarım biçimi değişmiş olabilir.`,
    chatFailed: e => `Sohbet dışa aktarımı okunamadı: ${e}. Onsuz devam ediliyor.`,
    done: (t, model, persona) => `\nBitti. ${n(t.prompts)} prompt, ${n(t.activeHours)} saat, ${t.activeDays} aktif gün, en çok kullanılan model ${model || '-'}, kişilik: ${persona}.`,
    chat: c => `Claude uygulaması: ${n(c.conversations)} sohbet, ${n(c.messages)} mesaj, ${c.artifacts} artifact.`,
    partial: d => `Not: Claude Code geçmişin ${d} tarihinde başlıyor. cleanupPeriodDays artırılmadıkça Claude Code 30 günden eski transkriptleri siler.`,
  },
};
const log = (...a) => process.stderr.write(a.join(' ') + '\n');
const say = (key, ...a) => log(MSG[lang][key](...a));

// ---------- merging ----------
function mergeAgg(acc, p) {
  for (const [k, v] of Object.entries(p)) {
    if (typeof v === 'number') acc[k] = (acc[k] || 0) + v;
    else if (Array.isArray(v) && k === 'sessions') acc[k] = (acc[k] || []).concat(v);
    else if (Array.isArray(v)) acc[k] = (acc[k] || new Array(v.length).fill(0)).map((x, i) => x + v[i]);
    else if (k === 'firstPrompt') { if (v && (!acc[k] || v.ts < acc[k].ts)) acc[k] = v; }
    else if (k === 'longestPrompt') { if (v && (!acc[k] || v.words > acc[k].words)) acc[k] = v; }
    else if (v && typeof v === 'object') {
      acc[k] ||= {};
      for (const [kk, vv] of Object.entries(v)) {
        if (typeof vv === 'number') acc[k][kk] = (acc[k][kk] || 0) + vv;
        else { const t = (acc[k][kk] ||= {}); for (const [a, b] of Object.entries(vv)) t[a] = (t[a] || 0) + b; }
      }
    }
  }
  return acc;
}
const orInto = (wall, m) => { for (let i = 0; i < wall.length; i++) wall[i] |= m[i]; };
const activeDays = A => Object.keys(A.days).filter(k => A.days[k].prompts || A.days[k].msgs).sort();
const modelTokens = m => m.input + m.output + m.cacheRead + m.cacheWrite;

// ---------- Claude Code ----------
let unscoredPrompts = 0; // bare slash commands in history.jsonl: counted as prompts, but the command name is not prompt text
async function scanClaudeCode() {
  const projectsDir = path.join(CLAUDE_DIR, 'projects');
  const walk = (dir, out) => {
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (e.name.endsWith('.jsonl')) {
        try { const st = fs.statSync(p); if (new Date(st.mtimeMs).getFullYear() >= YEAR) out.push({ p, size: st.size }); } catch {}
      }
    }
    return out;
  };
  const groups = [];
  for (const d of (fs.existsSync(projectsDir) ? fs.readdirSync(projectsDir, { withFileTypes: true }) : [])) {
    if (!d.isDirectory()) continue;
    const files = walk(path.join(projectsDir, d.name), []);
    if (files.length) groups.push({ files, size: files.reduce((a, f) => a + f.size, 0) });
  }
  const totalFiles = groups.reduce((a, g) => a + g.files.length, 0);
  const totalBytes = groups.reduce((a, g) => a + g.size, 0);
  if (totalFiles) say('reading', totalFiles, (totalBytes / 1e9).toFixed(2), projectsDir);

  // Scan in parallel; one project folder never splits across workers.
  const nWorkers = Math.max(1, Math.min(8, (os.cpus()?.length || 2) - 1, groups.length));
  const buckets = Array.from({ length: nWorkers }, () => ({ files: [], size: 0 }));
  groups.sort((a, b) => b.size - a.size);
  for (const g of groups) { const b = buckets.reduce((m, x) => (x.size < m.size ? x : m)); b.files.push(...g.files.map(f => f.p)); b.size += g.size; }
  const t0 = Date.now();
  let doneFiles = 0, lastPct = 0;
  const minuteMap = new Uint8Array(367 * 1440);
  const parts = await Promise.all(buckets.filter(b => b.files.length).map(b => new Promise((resolve, reject) => {
    const w = new Worker(path.join(HERE, 'scan-worker.mjs'), { workerData: { files: b.files, year: YEAR } });
    w.on('message', m => {
      if (m.progress) {
        doneFiles++;
        const pct = Math.floor((doneFiles / totalFiles) * 10) * 10;
        if (pct > lastPct) { lastPct = pct; log(`  ${pct}%`); }
      } else if (m.done) { orInto(minuteMap, m.minuteMap); resolve(m.done); }
    });
    w.on('error', reject);
  })));
  if (totalFiles) say('scanned', ((Date.now() - t0) / 1000).toFixed(1));
  const A = parts.reduce(mergeAgg, newAgg());

  // Older activity Claude Code keeps outside transcripts: history.jsonl (typed prompts) and
  // stats-cache.json (/stats daily totals) often reach further back.
  const transcriptDays = new Set(activeDays(A));
  try {
    for (const l of fs.readFileSync(path.join(CLAUDE_DIR, 'history.jsonl'), 'utf8').split('\n')) {
      if (!l) continue;
      let o; try { o = JSON.parse(l); } catch { continue; }
      const d = new Date(o.timestamp);
      if (d.getFullYear() !== YEAR) continue;
      const k = dayKey(d);
      if (transcriptDays.has(k)) continue;
      const t = String(o.display || '').trim();
      if (!t) continue;
      const dd = (A.days[k] ||= { prompts: 0, msgs: 0, minutes: 0, tokens: 0, sessions: 0, history: true });
      dd.prompts++; A.prompts++;
      A.hours[d.getHours()]++; A.weekdays[d.getDay()]++;
      if (/^\/\S+$/.test(t)) { A.slashPrompts++; unscoredPrompts++; } else scorePrompt(A, t);
      if (!A.firstPrompt || d.getTime() < A.firstPrompt.ts) A.firstPrompt = { ts: d.getTime(), text: t.replace(/\s+/g, ' ').slice(0, 160), project: o.project ? path.basename(o.project) : null };
    }
  } catch {}
  try {
    const sc = JSON.parse(fs.readFileSync(path.join(CLAUDE_DIR, 'stats-cache.json'), 'utf8'));
    for (const a of sc.dailyActivity || []) {
      if (!a.date?.startsWith(String(YEAR)) || transcriptDays.has(a.date)) continue;
      const dd = (A.days[a.date] ||= { prompts: 0, msgs: 0, minutes: 0, tokens: 0, sessions: 0, history: true });
      if (!dd.sessions && a.sessionCount) { dd.sessions = a.sessionCount; A.extraSessions = (A.extraSessions || 0) + a.sessionCount; }
      if (!dd.msgs && a.messageCount) dd.msgs = Math.round(a.messageCount / 2);
    }
  } catch {}
  const extraDays = Object.keys(A.days).filter(k => !transcriptDays.has(k)).length;
  return { key: 'claude-code', agg: A, minuteMap, files: totalFiles, extraDays };
}

// ---------- claude.ai chat export (optional) ----------
function scanChat() {
  try {
    const r = scanChatExport(CHAT, YEAR);
    if (r.chat.conversations) return { key: 'claude-app', agg: r.agg, minuteMap: r.minuteMap, chat: r.chat };
    // The file was read but nothing in it was usable: say why instead of building an empty chat slide.
    const sn = r.seen, yrs = Object.keys(sn.years).sort().reverse();
    if (!sn.conversations) say('chatEmpty');
    else if (!sn.inYear && yrs.length) say('chatOtherYears', sn.conversations, yrs);
    else {
      say('chatUnreadable', sn.conversations, sn.messages);
      log(`  chat fields: ${(sn.convKeys || []).join(', ') || '-'}`);
      log(`  message fields: ${(sn.msgKeys || []).join(', ') || '-'}`);
    }
  } catch (e) { say('chatFailed', e.message); }
  return null;
}

const t0 = Date.now();
const cc = await scanClaudeCode();
const scans = [cc, CHAT && scanChat(), ...[codex, hermes, cursor].map(m => m.scan({ year: YEAR, home: HOME }))]
  .filter(s => s && (s.agg.prompts || s.agg.sessions.length || Object.keys(s.agg.models).length));
const chat = scans.find(s => s.key === 'claude-app')?.chat || null;
const round1 = x => Math.round(x * 10) / 10;
const round2 = x => Math.round(x * 100) / 100;
const sumAgentMinutes = A => A.sessions.reduce((a, s) => a + s.activeMin, 0) + Math.round(A.subagentMinutes || 0);

const sources = scans.map(s => {
  const A = s.agg, days = activeDays(A);
  return {
    key: s.key, hours: round1(s.minuteMap.reduce((a, b) => a + b, 0) / 60),
    agentHours: round1(sumAgentMinutes(A) / 60),
    sessions: A.sessions.filter(x => x.prompts > 0).length + (A.extraSessions || 0), prompts: A.prompts,
    tokens: Object.values(A.models).reduce((a, m) => a + modelTokens(m), 0), firstDay: days[0] || null, lastDay: days.at(-1) || null,
  };
}).sort((a, b) => b.hours - a.hours);
for (const s of sources) say('found', s.key, s.sessions, s.prompts);

const A = scans.reduce((acc, s) => mergeAgg(acc, s.agg), newAgg());
if (!A.prompts) { say('nothing'); process.exit(2); }
const wall = new Uint8Array(367 * 1440);
for (const s of scans) orInto(wall, s.minuteMap);
const trShare = round2((A.trPrompts || 0) / Math.max(1, A.prompts - unscoredPrompts));
lang = LANG_ARG || (trShare >= 0.3 ? 'tr' : localeLang());

// ---------- models & value ----------
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const words = s => s.split('-').filter(w => w && w !== 'preview' && !/^\d{2,}$/.test(w)).map(cap).join(' ');
function prettyModel(id) {
  const s = id.replace(/^claude-/, '').replace(/-\d{8}$/, '').replace(/\[.*\]$/, '');
  let m = s.match(/^(opus|sonnet|haiku|fable|mythos)-(\d+)(?:-(\d{1,2}))?(?:-|$)/);
  if (m) return { family: m[1], ver: Number(m[2] + '.' + (m[3] || 0)), name: `${cap(m[1])} ${m[2]}${m[3] ? '.' + m[3] : ''}` };
  m = s.match(/^(\d+)(?:[-.](\d))?-(opus|sonnet|haiku)/);
  if (m) return { family: m[3], ver: Number(m[1] + '.' + (m[2] || 0)), name: `${cap(m[3])} ${m[1]}${m[2] ? '.' + m[2] : ''}` };
  if ((m = id.match(/^gpt-([\d.]+)(?:-(.+))?$/))) return { family: 'gpt', name: `GPT-${m[1]}${m[2] ? ' ' + words(m[2]) : ''}` };
  if (/^gemini-/.test(id)) return { family: 'gemini', name: words(id) };
  if (id === 'default' || id === 'cursor') return { family: 'cursor', name: 'Cursor Auto' };
  if (/^composer-/.test(id)) return { family: 'cursor', name: words(id) };
  return { family: 'other', name: id };
}
// USD per million tokens: [input, output, cache read]; null when unknown. Cache writes are billed at 1.25x input.
function price(id, { family, ver }) {
  switch (family) {
    case 'fable': case 'mythos': return ver >= 5.2 ? [8, 40, 0.2] : ver >= 5.1 ? [10, 50, 0.25] : [10, 50, 1];
    case 'opus': return ver >= 5.5 ? [4, 20, 0.2] : ver >= 4.5 ? [5, 25, 0.5] : [15, 75, 1.5];
    case 'sonnet': return ver >= 5.5 ? [2, 10, 0.1] : ver >= 5 ? [2, 10, 0.2] : [3, 15, 0.3];
    case 'haiku': return ver >= 5.5 ? [0.1, 0.5, 0.01] : ver >= 4.5 ? [1, 5, 0.1] : ver >= 3.5 ? [0.8, 4, 0.08] : [0.25, 1.25, 0.03];
  }
  // List prices as of the knowledge cutoff; verify.
  if (/^gpt-5(?:-high|\.1)?$|^gpt-5\.1-codex/.test(id) || id === 'composer-1') return [1.25, 10, 0.125];
  if (/^gemini-3-pro/.test(id)) return [2, 12, 0.2];
  return null;
}
const costOf = (id, m) => {
  const p = price(id, prettyModel(id));
  return p ? (m.input * p[0] + m.output * p[1] + m.cacheRead * p[2] + m.cacheWrite * p[0] * 1.25) / 1e6 : 0;
};
const modelRows = {};
let usd = 0, unpricedTokens = 0, tokIn = 0, tokOut = 0, tokCR = 0, tokCW = 0;
for (const [id, m] of Object.entries(A.models)) {
  const pm = prettyModel(id), cost = costOf(id, m);
  if (!price(id, pm)) unpricedTokens += modelTokens(m);
  usd += cost; tokIn += m.input; tokOut += m.output; tokCR += m.cacheRead; tokCW += m.cacheWrite;
  const r = (modelRows[pm.name] ||= { name: pm.name, family: pm.family, msgs: 0, tokens: 0, output: 0, usd: 0 });
  r.msgs += m.msgs; r.tokens += modelTokens(m); r.output += m.output; r.usd += cost;
}
const totalMsgs = Object.values(modelRows).reduce((a, r) => a + r.msgs, 0) || 1;
const models = Object.values(modelRows).sort((a, b) => b.msgs - a.msgs)
  .map(r => ({ ...r, share: r.msgs / totalMsgs, usd: Math.round(r.usd) }));

// ---------- days, streaks, time ----------
const activeDayKeys = activeDays(A);
let longest = 0, run = 0, prev = null, longestEnd = null;
for (const k of activeDayKeys) {
  const d = new Date(k + 'T12:00:00');
  run = prev && Math.round((d - prev) / 864e5) === 1 ? run + 1 : 1;
  if (run > longest) { longest = run; longestEnd = k; }
  prev = d;
}
const agentMinutes = sumAgentMinutes(A); // parallel sessions and subagents add up
let wallMinutes = 0; const wallByDay = {};
const Y0 = new Date(YEAR, 0, 1).getTime();
for (let i = 0; i < wall.length; i++) if (wall[i]) { wallMinutes++; const k = dayKey(new Date(Y0 + i * 60000)); wallByDay[k] = (wallByDay[k] || 0) + 1; }
const tokenDays = activeDayKeys.filter(k => A.days[k].tokens > 0).length || 1;
const biggest = activeDayKeys.reduce((b, k) => (!b || A.days[k].prompts > A.days[b].prompts ? k : b), null);
const sessionsMain = A.sessions.filter(s => s.prompts > 0);
const longestSession = sessionsMain.reduce((b, s) => (!b || s.activeMin > b.activeMin ? s : b), null);
const sortedLens = sessionsMain.map(s => s.activeMin).sort((a, b) => a - b);
const medianSession = sortedLens.length ? sortedLens[Math.floor(sortedLens.length / 2)] : 0;

// ---------- projects, use cases, tools ----------
const projMap = {};
for (const s of sessionsMain) {
  const name = s.project || 'unknown';
  const p = (projMap[name] ||= { name, minutes: 0, sessions: 0, prompts: 0 });
  p.minutes += s.activeMin; p.sessions++; p.prompts += s.prompts;
}
const projects = Object.values(projMap).sort((a, b) => b.minutes - a.minutes || b.prompts - a.prompts);
const caseMap = {};
for (const s of sessionsMain) { const c = (caseMap[s.cat] ||= { key: s.cat, sessions: 0, prompts: 0 }); c.sessions++; c.prompts += s.prompts; }
const caseTotal = sessionsMain.reduce((a, s) => a + s.prompts, 0) || 1;
const useCases = Object.values(caseMap).sort((a, b) => b.prompts - a.prompts).map(c => ({ ...c, share: c.prompts / caseTotal }));
const top = (o, k = 10) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, k).map(([name, count]) => ({ name, count }));
const toolTotal = Object.values(A.tools || {}).reduce((a, b) => a + b, 0);
const langTotal = Object.values(A.langs || {}).reduce((a, b) => a + b, 0) || 1;
const langs = top(A.langs, 8).map(l => ({ ...l, share: l.count / langTotal }));

// ---------- percentile (estimate, Claude Code only) ----------
// Benchmark: Anthropic's Claude Code cost docs say the average is about $13 per developer per
// active day, under $30 for 90% of users. Modeled as a log-normal with median $8.33, sigma 1.0.
function phi(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
const ccUsd = Object.entries(cc.agg.models).reduce((a, [id, m]) => a + costOf(id, m), 0);
const ccPerDay = ccUsd / (activeDays(cc.agg).filter(k => cc.agg.days[k].tokens > 0).length || 1);
const topRaw = ccPerDay > 0 ? (1 - phi((Math.log(ccPerDay) - Math.log(8.33)) / 1.0)) * 100 : 100;
const BUCKETS = [0.01, 0.1, 0.5, 1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50];
const topPct = BUCKETS.find(b => topRaw <= b) ?? null;

// ---------- personality ----------
const T = A.tools || {};
const builds = (T.Edit || 0) + (T.Write || 0) + (T.MultiEdit || 0) + (T.NotebookEdit || 0);
const reads = (T.Read || 0) + (T.Grep || 0) + (T.Glob || 0) + (T.WebFetch || 0) + (T.WebSearch || 0) + (T.LS || 0);
const hoursTotal = A.hours.reduce((a, b) => a + b, 0) || 1;
const share = (from, to) => { let k = 0; for (let h = from; h !== to; h = (h + 1) % 24) k += A.hours[h]; return k / hoursTotal; };
const sessionsN = Math.max(1, sessionsMain.length);
const activeDaysN = Math.max(1, activeDayKeys.length);
const clamp = x => Math.max(0, Math.min(1, x));
const caseShare = key => (caseMap[key]?.prompts || 0) / caseTotal;
const traits = {
  build: builds / Math.max(1, builds + reads),
  night: share(21, 4),
  early: share(5, 10),
  delegate: clamp((A.subagentsSpawned || 0) / sessionsN / 3),
  marathon: clamp(medianSession / 90),
  polite: clamp(((A.please || 0) + (A.thanks || 0)) / Math.max(1, A.prompts) / 0.25),
  toolsmith: clamp((((T.Skill || 0) + (T.MCP || 0)) / Math.max(1, toolTotal)) / 0.08 + (A.slashPrompts || 0) / Math.max(1, A.prompts) * 2),
  shipper: clamp((A.gitCommits || 0) / activeDaysN / 3),
  research: reads / Math.max(1, builds + reads),
  variety: clamp(projects.length / 25),
  speed: clamp(sessionsN / activeDaysN / 8),
};
const ARCHETYPES = [
  { key: 'architect', score: traits.build * 0.6 + traits.marathon * 0.4, colors: ['#FF6B35', '#FFD23F'] },
  { key: 'owl', score: traits.night * 1.6, colors: ['#5B2EFF', '#00E5FF'] },
  { key: 'lark', score: traits.early * 1.4, colors: ['#FFB703', '#FF5D8F'] },
  { key: 'delegator', score: traits.delegate * 1.1, colors: ['#00C2A8', '#B4FF39'] },
  { key: 'shipper', score: traits.shipper, colors: ['#FF3D71', '#FFC93C'] },
  { key: 'toolsmith', score: traits.toolsmith * 0.9, colors: ['#7B2FF7', '#F72585'] },
  { key: 'marathoner', score: traits.marathon * 0.85, colors: ['#0EAD69', '#3BCEAC'] },
  { key: 'speedrunner', score: (1 - traits.marathon) * 0.45 + traits.speed * 0.45, colors: ['#FF006E', '#3A86FF'] },
  { key: 'wordsmith', score: caseShare('writing') * 1.8, colors: ['#E63946', '#F1FAEE'] },
  { key: 'detective', score: caseShare('bugs') * 1.8 + traits.research * 0.15, colors: ['#2EC4B6', '#CBF3F0'] },
  { key: 'explorer', score: traits.variety * 0.6 + traits.research * 0.3, colors: ['#FB8500', '#8ECAE6'] },
  { key: 'diplomat', score: traits.polite * 0.8, colors: ['#FF8FAB', '#FFE5EC'] },
];
const persona = ARCHETYPES.reduce((b, a) => (a.score > b.score ? a : b));
const runnerUp = ARCHETYPES.filter(a => a !== persona).reduce((b, a) => (a.score > b.score ? a : b));
const meanHour = A.hours.reduce((a, k, h) => a + k * h, 0) / hoursTotal;
const code = [
  traits.build >= 0.3 ? 'B' : 'R',
  (A.subagentsSpawned || 0) / sessionsN >= 0.5 ? 'D' : 'S',
  traits.night > traits.early || meanHour >= 15 ? 'O' : 'L',
  medianSession >= 20 ? 'M' : 'Q',
].join('');

// ---------- name ----------
let name = arg('name', null);
if (!name || name === true) {
  try { name = execSync('git config --global user.name', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split(/\s+/)[0]; } catch {}
  if (!name) { try { name = os.userInfo().username; } catch { name = 'You'; } }
  name = cap(String(name));
}

// ---------- assemble ----------
const heat = {};
for (const k of activeDayKeys) heat[k] = A.days[k].prompts || Math.max(1, Math.round((A.days[k].msgs || 0) / 4));
const peakHour = A.hours.indexOf(Math.max(...A.hours));
const clockKey = peakHour >= 21 || peakHour < 4 ? 'owl' : peakHour < 10 ? 'lark' : peakHour < 13 ? 'morning' : peakHour < 18 ? 'afternoon' : 'evening';
const firstDay = activeDayKeys[0] || null, lastDay = activeDayKeys.at(-1) || null;
const codeFirstDay = activeDays(cc.agg)[0] || null;
const coverageGap = codeFirstDay ? Math.round((new Date(codeFirstDay) - new Date(`${YEAR}-01-01`)) / 864e5) : 0;
// Hours exist only for days whose transcripts survive, so the team comparison uses those days, not the whole year.
const workdays = Object.keys(wallByDay).length;
const agentHoursRaw = agentMinutes / 60;

const data = {
  version: 2, year: YEAR, name, lang, generatedAt: new Date().toISOString(),
  coverage: { firstDay, lastDay, codeFirstDay, partial: coverageGap > 20, fromHistoryDays: cc.extraDays, files: cc.files, chat: !!chat },
  sources: sources.map(({ key, hours, agentHours, sessions, prompts, tokens, firstDay, lastDay }) => ({ key, hours, agentHours, sessions, prompts, tokens, firstDay, lastDay })),
  totals: {
    sessions: sessionsMain.length + (A.extraSessions || 0), prompts: A.prompts || 0, replies: A.assistantTurns || 0,
    activeHours: Math.round(wallMinutes / 60), minutes: Math.round(wallMinutes), agentHours: Math.round(agentHoursRaw), activeDays: activeDayKeys.length, longestStreak: longest, streakEnd: longestEnd,
    tokens: tokIn + tokOut + tokCR + tokCW, input: tokIn, output: tokOut, cacheRead: tokCR, cacheWrite: tokCW,
    aiWords: A.claudeWords || 0, promptWords: A.promptWords || 0, linesWritten: A.linesWritten || 0,
    filesTouched: A.filesTouched || 0, subagents: A.subagentsSpawned || 0, commits: A.gitCommits || 0, pushes: A.gitPushes || 0,
    webSearches: A.webSearches || 0, webFetches: A.webFetches || 0, toolCalls: toolTotal, projects: projects.length,
    versions: Object.keys(A.versions || {}).length, medianSessionMin: medianSession,
    chats: chat?.conversations || 0, codeSessions: sessionsMain.filter(s => s.source !== 'claude-app').length, trShare,
  },
  chat,
  value: { usd: Math.round(usd), perActiveDay: round2(usd / tokenDays), topPct, unpricedTokens },
  leverage: {
    humanHours: Math.round(wallMinutes / 60), agentHours: Math.round(agentHoursRaw),
    parallel: wallMinutes ? round1(agentMinutes / wallMinutes) : null, workdays,
    fte: workdays ? round1(agentHoursRaw / (workdays * 8)) : null,
    usdPerAgentHour: agentMinutes ? round2(usd / agentHoursRaw) : null,
    rate: RATE > 0 ? { amount: RATE, currency: CURRENCY } : null,
  },
  models: models.slice(0, 6),
  projects: projects.slice(0, 5).map(p => ({ name: p.name, hours: round1(p.minutes / 60), sessions: p.sessions, prompts: p.prompts })),
  skills: top(A.skills, 5), slash: top(A.slash, 5), tools: top(A.tools, 8),
  mcp: top(Object.fromEntries(Object.entries(A.mcp || {}).filter(([k]) => !/^[0-9a-f]{8}-[0-9a-f]{4}/i.test(k))), 5), agentTypes: top(A.agentTypes, 5),
  langs, useCases: useCases.slice(0, 8),
  clock: { hours: A.hours, peakHour, key: clockKey }, weekdays: A.weekdays,
  heat,
  biggestDay: biggest ? { date: biggest, prompts: A.days[biggest].prompts, hours: round1((wallByDay[biggest] || 0) / 60), agentHours: round1(A.days[biggest].minutes / 60), sessions: A.days[biggest].sessions } : null,
  longestSession: longestSession ? { project: longestSession.project, minutes: longestSession.activeMin, date: dayKey(new Date(longestSession.start)), prompts: longestSession.prompts } : null,
  receipts: {
    absolutelyRight: A.absolutelyRight || 0, greatQuestion: A.greatQuestion || 0, please: A.please || 0, thanks: A.thanks || 0,
    sorry: A.sorry || 0, swears: A.swears || 0, pushback: A.pushback || 0, interrupts: A.interrupts || 0, allCaps: A.allCaps || 0,
    questions: A.questions || 0, wow: A.wow || 0, abi: A.abi || 0,
  },
  firstPrompt: A.firstPrompt ? { date: dayKey(new Date(A.firstPrompt.ts)), text: A.firstPrompt.text, project: A.firstPrompt.project } : null,
  entrypoints: A.entrypoints || {},
  personality: {
    key: persona.key, runnerUp: runnerUp.key, colors: persona.colors, code,
    traits: ['build', 'night', 'delegate', 'marathon'].map(key => ({ key, value: traits[key] })),
  },
};

// ---------- render ----------
fs.mkdirSync(OUT_DIR, { recursive: true });
const base = path.join(OUT_DIR, `${BRAND.slug}-${YEAR}`);
fs.writeFileSync(base + '.json', JSON.stringify(data, null, 2));
const inline = v => JSON.stringify(v).replace(/</g, '\\u003c');
const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(SKILL, 'assets', 'blurn-icon.png')).toString('base64');
const html = fs.readFileSync(path.join(SKILL, 'assets', 'template.html'), 'utf8')
  .replace('/*__WRAPPED_DATA__*/null', () => inline(data))
  .replace('/*__BRAND__*/null', () => inline(BRAND))
  .replaceAll('__BLURN_ICON__', () => icon);
const htmlPath = base + '.html';
fs.writeFileSync(htmlPath, html);

say('done', data.totals, models[0]?.name, persona.key);
if (chat) say('chat', chat);
if (data.coverage.partial) say('partial', codeFirstDay);
log(`  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(htmlPath);

if (OPEN) {
  try {
    if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', htmlPath], { detached: true, stdio: 'ignore' }).unref();
    else if (process.platform === 'darwin') spawn('open', [htmlPath], { detached: true, stdio: 'ignore' }).unref();
    else spawn('xdg-open', [htmlPath], { detached: true, stdio: 'ignore' }).unref();
  } catch {}
}
