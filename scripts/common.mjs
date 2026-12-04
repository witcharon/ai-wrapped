// AI Wrapped: helpers shared by the scanners and the claude.ai chat export reader.

export const GAP_CAP_MS = 10 * 60 * 1000; // idle gaps longer than this do not count as active time

// Lowercases and strips diacritics so "Lütfen", "LUTFEN" and "lutfen" all read "lutfen".
// Every lexicon below is written in this folded form. "I"/"İ"/"ı" all become "i": English "FIX" stays "fix".
function fold(s) {
  return s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');
}

// Builds one boundary-aware regex from lexicon entries (regex source in folded form).
// A trailing "-" marks a stem that takes any suffix ("hata-" matches "hatayi", "hatalar");
// spaces match any whitespace. JS \b is ASCII-only, so boundaries use \p{L}.
function lexicon(entries) {
  const alts = entries.map(e => e.replace(/-$/, "[\\p{L}']*").replace(/ /g, '\\s+'));
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
}
const has = (re, s) => s.search(re) !== -1;

// Use-case "genres", scored from the first prompts of each session or chat. Keys are language-neutral.
export const CATEGORIES = Object.entries({
  build: ['build-', 'app', 'apps', 'website-', 'site-', 'landing page', 'component-', 'frontend', 'front-end', 'react', 'next\\.?js', 'ui', 'page', 'feature-', 'implement-', 'dashboard-', 'game-', 'prototype-', 'mvp', 'extension-',
    'uygulama-', 'sayfa-', 'arayuz-', 'ozellik-', 'olustur-', 'gelistir-', 'kodla-', 'oyun-', 'eklenti-', 'yap(?:alim|ar misin|abilir misin)'],
  bugs: ['bug-', 'error-', 'fix-', 'broken', 'crash-', 'failing', 'fails', "doesn'?t work", 'not working', 'issue-', 'traceback', 'exception-', 'stack trace', 'debug-',
    'hata-', 'duzelt-', 'duzel(?:di|medi|miyor)', 'bozuk-', 'bozul-', 'calismi(?:yor|yo)-', 'calismadi-', 'sorun-', 'cokuyor', 'coktu'],
  automation: ['automat-', 'workflow-', 'n8n', 'zapier', 'make\\.com', 'agent-', 'cron', 'schedul-', 'webhook-', 'integration-', 'mcp', 'pipeline-', 'bot', 'bots', 'scrap(?:e|er|ing)',
    'otomasyon-', 'otomati[gk]-', 'ajan-', 'entegrasyon-', 'kazi(?:ma|yici)-'],
  writing: ['write', 'writing', 'rewrite', 'post', 'posts', 'linkedin', 'email-', 'copy', 'copywriting', 'blog-', 'article-', 'caption-', 'newsletter-', 'youtube', 'outline', 'tweet-', 'thread', 'hook-', 'title-', 'description-', 'proposal-',
    'yazi(?!lim)-', 'metin-', 'icerik-', 'makale-', 'baslik-', 'aciklama-', 'gonderi-', 'paylasim-', 'senaryo-', 'bulten-', 'e-?posta-', 'mail-', 'yaz(?:ar misin|abilir misin)'],
  data: ['data', 'analy[sz]-', 'csv', 'spreadsheet-', 'excel', 'chart-', 'report-', 'metrics', 'sql', 'database-', 'numbers', 'stats', 'forecast-',
    'veri-', 'analiz-', 'tablo-', 'grafik-', 'rapor-', 'istatistik-', 'veritaban-', 'tahmin-', 'fatura-', 'muhasebe-'],
  research: ['research-', 'explain-', 'what is', 'how does', 'how do', 'learn-', 'compare', 'summari[sz]e', 'understand', 'teach', 'why does', 'find out',
    'arastir-', 'acikla-', 'ogren-', 'karsilastir-', 'ozetle-', 'anlat-', 'nedir', 'nasil calis-', 'neden', 'ne demek'],
  design: ['design-', 'logo-', 'thumbnail-', 'animation-', 'animate', 'font-', 'typography', 'brand-', 'figma', 'photo-', 'image', 'images', 'illustration-', 'icon', 'icons', 'mockup-', 'poster-', 'video-', 'music',
    'tasarim-', 'gorsel-', 'resim-', 'fotograf-', 'renk-', 'yazi tipi-', 'marka-', 'kapak-', 'afis-', 'animasyon-', 'muzik-', 'ikon-', 'kurgu-'],
  devops: ['deploy-', 'install-', 'setup', 'set up', 'config-', 'configur-', 'server-', 'docker-', 'git (?:push|pull|commit|clone|init|status|log|diff|merge|rebase|branch|checkout)', 'github', 'repo-', 'vercel', 'netlify', 'env', 'ssh', 'vps', 'aws', 'domain-', 'dns', 'ci', 'kubernetes', 'nginx',
    'kurulum-', 'kur(?:alim|ar misin|abilir misin|mak|man)', 'kurul(?:sun|du|ur)', 'yayin(?:a|la)-', 'sunucu-', 'ayarla-', 'yapilandir-', 'commit-', 'push-'],
  refactor: ['refactor-', 'clean\\s*up', 'organi[sz]e', 'rename-', 'simplif-', 'restructur-', 'reorgani[sz]e', 'migrat-', 'tidy',
    'temizle-', 'sadelestir-', 'basitlestir-', 'duzenle-', 'yeniden (?:yaz|duzenle|adlandir)-', 'tasi(?:ma|yalim|yin)-', 'goc-', 'toparla-'],
  testing: ['test-', 'review-', 'audit-', 'verify', 'check', 'qa', 'lint-', 'coverage',
    'incele-', 'denetle-', 'dogrula-', 'kontrol-', 'gozden gecir-'],
}).map(([key, words]) => [key, lexicon(words)]);

// Paste placeholders ("[Image #1]"), URLs, file paths and quoted text (error messages, other people's words)
// carry no intent of the user's own but are full of words like "image" or "please".
const NOISE = /\[(?:Image|Pasted text)[^\]]*\]|\S*[/\\]\S*|"[^"\n]*"|“[^”\n]*”/g;

// Each distinct word counts once, so one long paste cannot outvote the request.
export function categorize(text) {
  if (!text) return 'other';
  const t = fold(text.replace(NOISE, ' '));
  let cat = 'other', best = 0;
  for (const [key, re] of CATEGORIES) {
    const n = new Set(t.match(re)).size;
    if (n > best) { best = n; cat = key; }
  }
  return cat;
}

export const pad = n => (n < 10 ? '0' + n : '' + n);
export const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

export function wordCount(s) {
  let n = 0, inWord = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const ws = c === 32 || c === 10 || c === 9 || c === 13;
    if (!ws && !inWord) { n++; inWord = true; } else if (ws) inWord = false;
  }
  return n;
}

export function newAgg() {
  return {
    files: 0, bytes: 0, subagentFiles: 0, subagentMinutes: 0,
    models: {},               // model -> { msgs, input, output, cacheRead, cacheWrite }
    tools: {}, skills: {}, slash: {}, mcp: {}, agentTypes: {}, langs: {},
    hours: new Array(24).fill(0), weekdays: new Array(7).fill(0),
    days: {},                 // YYYY-MM-DD -> { prompts, msgs, minutes, tokens, sessions }
    sessions: [],
    prompts: 0, promptWords: 0, slashPrompts: 0,
    please: 0, thanks: 0, sorry: 0, swears: 0, pushback: 0, allCaps: 0, questions: 0, wow: 0, abi: 0, trPrompts: 0,
    interrupts: 0, absolutelyRight: 0, greatQuestion: 0, claudeWords: 0, assistantTurns: 0,
    gitCommits: 0, gitPushes: 0, webSearches: 0, webFetches: 0, subagentsSpawned: 0, todoUpdates: 0,
    linesWritten: 0, filesTouched: 0,
    entrypoints: {}, versions: {},
    firstPrompt: null, longestPrompt: null,
  };
}

// The receipts. Turkish forms are listed explicitly: folding makes "sık" read "sik", so short swear stems would misfire.
const RECEIPTS = Object.entries({
  please: ['please', 'pls', 'plz', 'lu+tfe+n', 'lutfn', 'ltf', 'rica (?:etsem|ediyorum|ederim)', 'zahmet olmazsa', 'bi(?:r)? zahmet', 'musaitsen'], // "-ebilir misin" is plain Turkish phrasing, like English "could you", so it is not counted
  thanks: ['thank you', 'thanks', 'thx', 'ty', 'appreciate it', 'tesekkurler', 'tesekkur ed(?:erim|eriz)', 'tsk', 'tskler','sag\\s*ol(?:un|asin|asiniz|sun)?', 'eyvallah', 'eyv', 'eline saglik', 'emegine saglik', 'minnettar-'],
  sorry: ['sorry', 'my bad', 'apologies', 'pardon', 'kusura bakma-', 'ozur dil-', 'affedersin-', 'benim hatam'],
  swears: ['wtf', 'wth', 'ffs', 'fuck-', 'shit', 'shitty', 'bullshit', 'damn-', 'goddamn', 'ugh+', 'bruh',
    'amk', 'aq', 'amq', 'mk', 'amina', 'aminakoy-', 'siktir-', 'hassiktir', 'sikeyim', 'sikerim', 'sikiyim', 'sikik', 'siktigim-', 'yarrak-', 'orospu-',
    'bok', 'boktan', 'boku', 'bokunu', 'salak-', 'aptal-', 'gerizekali-', 'kahretsin', 'lanet olsun',
    'lan', 'ulan'], // lan/ulan: rude, never affectionate like abi, so they count as swears
  pushback: ["that'?s wrong", "still (?:not|broken|doesn'?t|isn'?t)", 'not what i (?:asked|wanted)', "doesn'?t work", 'try again', 'you broke', 'nope',
    '(?:^|hala |yine |gene |maalesef |hayir,? |hic )olm(?:adi|amis|uyor)', 'olm(?:adi|amis|uyor)(?=\\s*(?:[.!?,]|$))', 'yanlis(?!lik| anla(?:ma|mayin|masin)\\b| m[iu]\\b)-', 'hala (?:calism|olm|ayni|bozuk|hata)-', 'yine (?:bozul|ayni|olmadi|hata|calism)-', 'tekrar bozul-',
    'duzelmedi', 'duzelmemis', 'ise yara(?:madi|miyor)', 'degismedi', 'degismemis',
    '(?:bunu|bunlari|bu sekilde) istemedim', '(?:oyle|boyle|bunu) demedim', 'tekrar dene', 'bozmussun', 'bozdun', 'mahvett-', 'sacma-', 'hayir oyle degil', 'oyle degil'],
  wow: ['wow(?! efekt)', 'amazing', 'incredible', 'perfect', 'beautiful', 'love it', 'nailed it', 'awesome', 'insane',
    'harika-', 'super(?! admin|\\s*\\()', 'supersin', 'muhtesem-', 'mukemmel-', 'efsane-', 'bayil-', 'cok guzel', 'guzel olmus', 'enfes', 'helal', 'aferin', 'bravo', 'vay', 'oha'],
  abi: ['abi', 'abicim', 'abim', 'abiler', 'kanka-', 'kanki', 'knk', 'hocam', 'reis', 'reisim', 'kardes', 'kardesim', 'kardo', 'dostum', 'ustat', 'ustadim', 'ustam', 'birader', 'kral', 'kralim', 'aga', 'agam', 'moruk', 'bro', 'dude'],
}).map(([key, words]) => [key, lexicon(words)]);

// Turkish if at least two Turkish-only letters / function words (one for one-word prompts).
const TR_LETTER = /[ğışİĞŞı]/g;
const TR_WORDS = lexicon(['bir', 'bu', 'su', 've', 'da', 'de', 'ki', 'et', 'ile', 'icin', 'ama', 'gibi', 'daha', 'cok', 'mi', 'mu', 'ne', 'nasil', 'neden', 'degil', 'bunu', 'sunu', 'bana', 'sana', 'simdi', 'sonra',
  'tamam', 'evet', 'hayir', 'devam', 'yap', 'olsun', 'yok', 'olarak', 'gore', 'kadar', 'artik', 'bence', 'hadi', 'selam', 'merhaba']);
const isTurkish = (raw, t) => (raw.match(TR_LETTER) || []).length + (t.match(TR_WORDS) || []).length >= (wordCount(raw) > 1 ? 2 : 1);

// Counts one human prompt into the aggregate: words, the receipts, questions, ALL CAPS and language.
// Returns the prompt's word count.
export function scorePrompt(A, prompt) {
  const words = wordCount(prompt);
  A.promptWords += words;
  const clean = prompt.replace(NOISE, ' ').replace(/\bABIs?\b/g, '');
  const t = fold(clean);
  for (const [key, re] of RECEIPTS) if (has(re, t)) A[key]++;
  if (prompt.includes('?')) A.questions++;
  if (isTurkish(clean, t)) A.trPrompts++;
  const letters = prompt.replace(/\P{L}/gu, '');
  if (letters.length >= 12 && letters.replace(/\P{Lu}/gu, '').length / letters.length > 0.75) A.allCaps++;
  return words;
}

const ABSOLUTELY_RIGHT = lexicon(['absolutely right', 'kesinlikle hakli-', 'cok hakli-', 'son derece hakli-']);
const GREAT_QUESTION = lexicon(['great question', '(?:harika|guzel|cok iyi|muhtesem) (?:bir )?soru-']);

// Counts one assistant reply's text: words and the catchphrases.
export function scoreReply(A, text) {
  A.claudeWords += wordCount(text);
  const t = fold(text);
  if (has(ABSOLUTELY_RIGHT, t)) A.absolutelyRight++;
  if (has(GREAT_QUESTION, t)) A.greatQuestion++;
}
