// Lexicon tests: receipts and use-case detection in Turkish and English. All sentences are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categorize, newAgg, scorePrompt, scoreReply, CATEGORIES } from '../scripts/common.mjs';

const score = prompt => { const A = newAgg(); scorePrompt(A, prompt); return A; };
const counts = (key, prompts) => prompts.filter(p => score(p)[key] > 0);
const yes = (key, prompts) => assert.deepEqual(counts(key, prompts), prompts, `${key} should match`);
const no = (key, prompts) => assert.deepEqual(counts(key, prompts), [], `${key} should not match`);

test('newAgg has the new counters at zero', () => {
  const A = newAgg();
  assert.equal(A.abi, 0);
  assert.equal(A.trPrompts, 0);
});

test('scorePrompt returns the word count and adds it', () => {
  const A = newAgg();
  assert.equal(scorePrompt(A, 'şu butonu  düzelt lütfen'), 4);
  assert.equal(A.promptWords, 4);
});

test('please', () => {
  yes('please', ['lütfen şu testi düzelt', 'LÜTFEN dokunma', 'lutfen bak', 'lütfeeen bir daha', 'ltf hızlı ol',
    'rica etsem bunu da ekler misin', 'zahmet olmazsa logoyu büyüt', 'bi zahmet deploy et', 'müsaitsen bakar mısın', 'please fix the header', 'pls run it']);
  no('please', ['tamam', 'evet devam', 'olur öyle yap', 'düzeltir misin şunu', 'buna bakabilir misin', 'hata mesajı şu: "Lütfen tekrar deneyin"', 'no polite word here']);
});

test('thanks', () => {
  yes('thanks', ['teşekkürler, şimdi oldu', 'tesekkurler', 'teşekkür ederim', 'sağ ol', 'sagol kanka', 'eyvallah devam', 'eline sağlık', 'tşk', 'thanks!', 'thank you so much']);
  no('thanks', ['teşekkür sayfasını tasarla', 'sağ olarak hizala', 'sağ tarafa taşı', 'type the text']);
});

test('sorry', () => {
  yes('sorry', ['pardon yanlış yazdım', 'kusura bakma böldüm', 'özür dilerim', 'sorry, my mistake', 'my bad']);
  no('sorry', ['özür sayfası', 'kusursuz oldu']);
});

test('swears: explicit forms only, folded collisions stay clean', () => {
  yes('swears', ['amk yine mi', 'aq bu ne', 'mk çalışmadı', 'siktir et şunu', 'sikeyim böyle işi', 'lan bu ne', 'ulan yine', 'bu ne bok', 'boktan bir kod', 'salak mısın', 'aptal bir hata', 'wtf is this', 'fucking hell']);
  no('swears', ['sıkıntı yok', 'sıkı çalışalım', 'sık sık kaydet', 'SIKINTI VAR', 'sikinti yok', 'boks maçı', 'planı yaz', 'kalan süre', 'bloklar', 'amaç net', 'shitake recipe? no: shiitake']);
});

test('pushback', () => {
  yes('pushback', ['olmadı', 'olmamış.', 'yanlış yaptın', 'hâlâ çalışmıyor', 'hala calismiyor', 'yine bozuldu', 'yine aynı hata',
    'bunu istemedim', 'öyle demedim', 'tekrar dene', 'bozmuşsun', 'saçmalama', 'hayır öyle değil', 'hiçbir şey değişmedi', 'still not working', "that's wrong", 'try again']);
  no('pushback', ['yanlış anlama ama bir şey soracağım', 'hata var mı?', 'yanlışlıkla sildim, geri al', 'bu yanlış mı?', 'müsaitliğim olmadı bugün de', 'çalışmıyor diye bir rapor yaz', 'looks right']);
});

test('wow', () => {
  yes('wow', ['harika olmuş', 'süper olmuş', 'muhteşem', 'mükemmel çalışıyor', 'efsane', 'bayıldım', 'çok güzel', 'güzel olmuş', 'wow', 'perfect, ship it']);
  no('wow', ['super admin paneli', 'super().__init__()', 'wow efekti yaratalım', 'güzel bir başlık yaz', 'fine']);
});

test('abi (address terms)', () => {
  yes('abi', ['abi şuna bak', 'abicim düzelt', 'kanka deploy et', 'knk bu ne', 'hocam bir sorum var', 'reis devam', 'kardeşim bak', 'dostum harika', 'üstat yardım', 'bro fix this']);
  no('abi', ['ABI uyumluluğu bozuldu', 'kabin listesi', 'abonelik sayfası', 'kralice', 'ağaç yapısı']);
});

test('trPrompts: Turkish letters or function words', () => {
  yes('trPrompts', ['şunu düzelt', 'bunu yap', 'deploy et ve push la', 'evet', 'bu hata neden', 'selam']);
  no('trPrompts', ['fix the login bug', '/model', '[Image #1]', 'open /Users/x/Kişisel Dosyalarım/a.txt', 'ok', 'yes please']);
});

test('questions', () => {
  yes('questions', ['bu ne?', 'why?']);
  no('questions', ['bu bir soru değil']);
});

test('allCaps counts Turkish capitals', () => {
  yes('allCaps', ['ŞUNU HEMEN DÜZELT ÇABUK', 'FIX THIS RIGHT NOW']);
  no('allCaps', ['Şunu düzelt lütfen', 'ÇOK KISA', 'Fix This Title Case']);
});

test('scoreReply: catchphrases in both languages', () => {
  const A = newAgg();
  for (const r of ['Kesinlikle haklısın, düzeltiyorum.', 'Çok haklısınız.', "You're absolutely right!", 'Harika soru!', 'Güzel bir soru.', 'Great question.', 'Haklı olabilirsin, bakalım.', 'Bu bir soru mu?']) scoreReply(A, r);
  assert.equal(A.absolutelyRight, 3);
  assert.equal(A.greatQuestion, 3);
  assert.ok(A.claudeWords > 0);
});

test('CATEGORIES has the language-neutral keys', () => {
  assert.deepEqual(CATEGORIES.map(c => c[0]), ['build', 'bugs', 'automation', 'writing', 'data', 'research', 'design', 'devops', 'refactor', 'testing']);
});

test('categorize: each key in Turkish and English', () => {
  const cases = {
    build: ['yeni bir sayfa oluştur ve arayüzü geliştir', 'build a landing page component in react'],
    bugs: ['hatayı düzeltir misin, sayfaya girince çöküyor', 'fix this error, the app crashes'],
    automation: ['n8n ile otomasyon kuralım, webhook tetiklesin', 'automate this workflow with a cron agent'],
    writing: ['linkedin için bir gönderi metni yaz', 'write a blog post and a newsletter'],
    data: ['bu csv verisini analiz et, grafik çıkar', 'analyze this spreadsheet and build a report'],
    research: ['mcp nedir, bana açıkla', 'explain how does caching work'],
    design: ['yeni logo tasarımı ve renk paleti', 'design a logo and pick a font'],
    devops: ['sunucuya deploy et, docker kurulumu yap', 'deploy to vercel and set up dns'],
    refactor: ['bu modülü sadeleştir ve temizle', 'refactor and clean up this module'],
    testing: ['testleri yaz ve kodu incele', 'write tests and review coverage'],
  };
  for (const [key, texts] of Object.entries(cases)) for (const t of texts) assert.equal(categorize(t), key, t);
});

test('categorize: Turkish suffixes on stems', () => {
  for (const t of ['hata', 'hatayı', 'hatalar', 'düzelt', 'düzeltir misin']) assert.equal(categorize(t), 'bugs', t);
  for (const t of ['siteyi', 'sayfaya']) assert.equal(categorize(t), 'build', t);
});

test('categorize: English jargon inside Turkish sentences', () => {
  assert.equal(categorize('deploy et'), 'devops');
  assert.equal(categorize('commit at'), 'devops');
  assert.equal(categorize("push'la"), 'devops');
  assert.equal(categorize('bug var'), 'bugs');
  assert.equal(categorize('refactor edelim'), 'refactor');
  assert.equal(categorize('test yaz'), 'testing');
});

test('categorize: accentless and upper-case input', () => {
  assert.equal(categorize('HATAYI DÜZELT'), 'bugs');
  assert.equal(categorize('hatayi duzelt'), 'bugs');
  assert.equal(categorize('FIX THE BUG'), 'bugs');
});

test('categorize: code words do not inflate design', () => {
  assert.notEqual(categorize('edit the file style.css, the render fonksiyonu bozuk'), 'design');
  assert.equal(categorize('[Image #1] [Image #2] bunu düzelt'), 'bugs');
  assert.equal(categorize('open /tmp/image-video/thumbnail.png'), 'other');
});

test('categorize: a long paste cannot outvote the request', () => {
  assert.equal(categorize('hatayı düzelt: ' + 'video '.repeat(200)), 'bugs');
});

test('categorize: nothing matches gives other', () => {
  assert.equal(categorize(''), 'other');
  assert.equal(categorize('selam'), 'other');
});
