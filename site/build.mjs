// Builds the static site into site/dist: node site/build.mjs
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { content } from './content.mjs';

const SITE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(SITE, '..');
const DIST = join(SITE, 'dist');
const ICON = join(ROOT, 'assets', 'blurn-icon.png');

const brand = JSON.parse(readFileSync(join(ROOT, 'brand.json'), 'utf8'));
const copy = content(brand, new Date().getFullYear());
const PATHS = { tr: { home: '/', privacy: '/gizlilik/' }, en: { home: '/en/', privacy: '/en/privacy/' } };
const LANGS = Object.keys(PATHS);
const FONTS = 'https://fonts.googleapis.com/css2?family=Instrument+Sans:ital,wght@0,400..700;1,400..700&family=Geist+Mono:wght@400;500&family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,700..800&display=swap';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const todo = s => s.replace(/\[(DOLDURULACAK|TO FILL):[^\]]*\]/g, m => `<mark class="todo">${m}</mark>`);
const abs = path => brand.siteUrl + path;

const SHAPES = {
  circle: '<circle cx="50" cy="50" r="48"/>',
  star: '<path d="M50 0l11 25 26-12-9 27 22 10-22 10 9 27-26-12-11 25-11-25-26 12 9-27L0 50l22-10-9-27 26 12z"/>',
  flower: '<circle cx="50" cy="27" r="25"/><circle cx="50" cy="73" r="25"/><circle cx="27" cy="50" r="25"/><circle cx="73" cy="50" r="25"/>',
  ribbon: '<path d="M4 70C20 30 36 30 50 50s30 20 46-20" fill="none" stroke-width="16" stroke-linecap="round"/>',
};
const shape = (kind, cls) => `<svg class="shape ${cls}" viewBox="0 0 100 100" aria-hidden="true">${SHAPES[kind]}</svg>`;

const copyButton = (t, cls, label) =>
  `<button type="button" class="${cls}" data-copy data-done="${esc(t.ui.copied)}">${label}</button>`;

function header(lang, page) {
  const t = copy[lang];
  const switcher = LANGS.map(l => `<a href="${PATHS[l][page]}" hreflang="${l}" lang="${l}"${l === lang ? ' aria-current="page"' : ''}>${l.toUpperCase()}</a>`).join('');
  return `<header class="container header">
  <div class="brand">
    <a class="logo" href="${brand.presenterUrl}" aria-label="${esc(t.ui.presenterHome)}"><img src="/blurn-icon.png" alt="" width="28" height="28">${esc(brand.presenter.toLowerCase())}<span>.</span></a>
    <a class="product" href="${PATHS[lang].home}" aria-label="${esc(t.ui.home)}">${esc(brand.product)}</a>
  </div>
  <div class="headerEnd">
    ${copyButton(t, 'key keyBlue copyKey', `<span class="wide">${esc(t.ui.copyLong)}</span><span class="narrow">${esc(t.ui.copyShort)}</span>`)}
    <a class="repoLink" href="${brand.repoUrl}">${esc(t.ui.github)}</a>
    <nav class="langSwitch" aria-label="${esc(t.ui.language)}">${switcher}</nav>
  </div>
  <a class="appLink" href="${brand.appStoreUrl}">${esc(t.ui.getApp)}</a>
</header>`;
}

function footer(lang) {
  const f = copy[lang].footer;
  return `<footer class="container">
  <div class="footer">
    <p><a href="${brand.presenterUrl}">${esc(f.presents)} · ${esc(f.presenterHost)}</a></p>
    <p>${esc(f.disclaimer)}</p>
    <p>${f.upstream}</p>
    <nav class="footerLinks"><a href="${PATHS[lang].privacy}">${esc(f.privacy)}</a><a href="${brand.repoUrl}">${esc(f.repo)}</a></nav>
  </div>
</footer>`;
}

function layout({ lang, page, title, description, body }) {
  const t = copy[lang];
  const alternates = LANGS.map(l => `<link rel="alternate" hreflang="${l}" href="${abs(PATHS[l][page])}">`).join('\n');
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#08090a">
<link rel="canonical" href="${abs(PATHS[lang][page])}">
${alternates}
<link rel="alternate" hreflang="x-default" href="${abs(PATHS.tr[page])}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(brand.product)}">
<meta property="og:locale" content="${t.locale}">
<meta property="og:url" content="${abs(PATHS[lang][page])}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${abs('/blurn-icon.png')}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="/blurn-icon.png">
<link rel="apple-touch-icon" href="/blurn-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="/style.css">
</head>
<body>
${header(lang, page)}
<main class="container main">
<div class="promptBox" id="prompt" hidden>
  <label for="prompt-text" class="note">${esc(t.ui.copyFallback)}</label>
  <textarea id="prompt-text" readonly rows="3">${esc(t.installPrompt)}</textarea>
</div>
${body}
</main>
${footer(lang)}
<script>
for (const b of document.querySelectorAll('[data-copy]')) b.addEventListener('click', async () => {
  const box = document.getElementById('prompt');
  try {
    await navigator.clipboard.writeText(box.querySelector('textarea').value);
    const label = b.innerHTML;
    b.textContent = b.dataset.done;
    setTimeout(() => { b.innerHTML = label; }, 1800);
  } catch {
    box.hidden = false;
    box.scrollIntoView({ block: 'center' });
    box.querySelector('textarea').select();
  }
});
</script>
</body>
</html>
`;
}

const sectionHead = (id, title, lede) => `<div class="secHead">
  <span class="num" aria-hidden="true">__NUM__</span>
  <h2 id="${id}">${esc(title)}</h2>
  ${lede ? `<p class="lede">${esc(lede)}</p>` : ''}
</div>`;

function home(lang) {
  const t = copy[lang];
  const { hero, moments, tools, privacy, ranking, faq } = t;
  const tones = ['orange', 'lime', 'violet', 'pink', 'sky', 'sun'];
  const tileShapes = ['circle', 'star', 'flower', 'ribbon', 'circle', 'star'];

  const body = `
<section class="hero" aria-labelledby="hero-title">
  <div class="heroText">
    <p class="eyebrow">${esc(hero.eyebrow)}</p>
    <h1 id="hero-title" class="title">${esc(hero.title)}</h1>
    <p class="lede">${esc(hero.lede)}</p>
    <div class="actions">
      ${copyButton(t, 'keyPrimary', esc(t.ui.copyHero))}
      <span class="note">${esc(hero.note)}</span>
    </div>
    <ol class="steps" aria-label="${esc(hero.stepsLabel)}">
      ${hero.steps.map(([title, line], i) => `<li><span class="stepNum" aria-hidden="true">${i + 1}</span><span><strong>${esc(title)}</strong><span>${esc(line)}</span></span></li>`).join('\n      ')}
    </ol>
  </div>
  <figure class="demo">
    ${shape('star', 'sun s1')}${shape('circle', 'pink s2')}${shape('flower', 'lime s3')}
    <div class="phone">
      <iframe src="/demo.html?demo=1&amp;lang=${lang}" title="${esc(hero.demoTitle)}" loading="lazy" allow="autoplay"></iframe>
    </div>
    <figcaption class="note">${esc(hero.demoCaption)}</figcaption>
  </figure>
</section>

<section class="sec" aria-labelledby="moments">
  ${sectionHead('moments', moments.title, moments.lede)}
  <ul class="tiles">
    ${moments.items.map((m, i) => `<li class="tile ${tones[i]}">
      ${shape(tileShapes[i], 'tileShape')}
      <span class="kicker">${esc(m.kicker)}</span>
      <span class="big">${esc(m.value)}</span>
      ${m.sub ? `<span class="sub">${esc(m.sub)}</span>` : ''}
      <span class="line">${esc(m.line)}</span>
    </li>`).join('\n    ')}
  </ul>
</section>

<section class="sec" aria-labelledby="tools">
  ${sectionHead('tools', tools.title, tools.lede)}
  <ul class="toolList">
    ${tools.items.map(([name, what]) => `<li><strong>${esc(name)}</strong><span>${esc(what)}</span></li>`).join('\n    ')}
  </ul>
</section>

<section class="sec" aria-labelledby="privacy">
  ${sectionHead('privacy', privacy.title)}
  <dl class="facts">
    ${privacy.items.map(([term, desc]) => `<div><dt>${esc(term)}</dt><dd>${esc(desc)}</dd></div>`).join('\n    ')}
  </dl>
  <a class="key" href="${PATHS[lang].privacy}">${esc(privacy.link)}</a>
</section>

${brand.apiUrl ? `<section class="sec" aria-labelledby="ranking">
  ${sectionHead('ranking', ranking.title)}
  <div class="rank">
    <div class="rankText">
      ${ranking.body.map(p => `<p>${esc(p)}</p>`).join('\n      ')}
      <p class="badge"><span>${esc(ranking.badge)}</span><strong>${esc(ranking.badgeValue)}</strong><em>${esc(ranking.sample)}</em></p>
    </div>
    <figure class="code">
      <figcaption class="note">${esc(ranking.codeCaption)}</figcaption>
      <pre tabindex="0"><code>${esc(`POST ${brand.apiUrl}/submit\n`)}${esc(JSON.stringify(t.submitExample, null, 2))}</code></pre>
      <p class="note">${esc(ranking.deleteNote)}</p>
    </figure>
  </div>
</section>` : ''}

<section class="sec" aria-labelledby="faq">
  ${sectionHead('faq', faq.title)}
  <div class="faq">
    ${faq.items.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${a}</p></details>`).join('\n    ')}
  </div>
</section>`;

  let n = 0;
  const numbered = body.replaceAll('__NUM__', () => String(++n).padStart(2, '0'));
  return layout({ lang, page: 'home', title: t.meta.title, description: t.meta.description, body: numbered });
}

function privacyPage(lang) {
  const d = copy[lang].privacyDoc;
  const block = b => Array.isArray(b) ? `<ul>${b.map(li => `<li>${todo(li)}</li>`).join('')}</ul>` : `<p>${todo(b)}</p>`;
  const body = `
<article class="doc">
  <div class="docHead">
    <h1 class="title">${esc(d.title)}</h1>
    <p class="updated">${esc(d.updated)}</p>
    <p>${esc(d.intro)}</p>
  </div>
  ${d.sections.map(([title, blocks]) => `<section><h2>${esc(title)}</h2>${blocks.map(block).join('')}</section>`).join('\n  ')}
</article>`;
  return layout({ lang, page: 'privacy', title: `${d.title} · ${brand.product}`, description: d.description, body });
}

function demo() {
  const icon = `data:image/png;base64,${readFileSync(ICON).toString('base64')}`;
  return readFileSync(join(ROOT, 'assets', 'template.html'), 'utf8')
    .replace('/*__BRAND__*/null', () => JSON.stringify(brand))
    .replaceAll('__BLURN_ICON__', () => icon);
}

function write(path, html) {
  const file = join(DIST, path, path.endsWith('.html') ? '' : 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

rmSync(DIST, { recursive: true, force: true });
for (const lang of LANGS) {
  write(PATHS[lang].home, home(lang));
  write(PATHS[lang].privacy, privacyPage(lang));
}
write('demo.html', demo());
copyFileSync(join(SITE, 'style.css'), join(DIST, 'style.css'));
copyFileSync(ICON, join(DIST, 'blurn-icon.png'));
console.log(`site/dist: ${LANGS.length * 2} pages + demo.html`);
