// Every visible word of the site, per language. Brand names and links come from brand.json.

export function content(brand, year) {
  const { product, presenter, presenterUrl, repoUrl, slug, upstream, consentVersion, company } = brand;
  const presenterHost = new URL(presenterUrl).host;
  const ranking = Boolean(brand.apiUrl); // the ranking and everything that describes it ships only when a service is behind it
  const mail = `<a href="mailto:${company.email}">${company.email}</a>`;

  const submitExample = lang => ({
    v: 1,
    id: '3f1c9a2e-7b44-4d0a-9e61-2a8f5c0d17b3',
    country: 'TR',
    year,
    lang,
    metrics: { activeHours: 688, agentHours: 1041, prompts: 9431, activeDays: 214, longestStreak: 41, tokens: 21400000000, usd: 18420 },
    sources: ['claude-code', 'codex', 'cursor'],
    topModel: 'Opus 5.5',
    persona: 'architect',
  });

  return {
    tr: {
      locale: 'tr_TR',
      installPrompt: `${repoUrl} adresindeki skill'i ~/.claude/skills/${slug} klasörüme kur, sonra /${slug} komutunu çalıştır.`,
      ui: {
        home: `${product} ana sayfa`,
        presenterHome: `${presenter} ana sayfası`,
        language: 'Dil',
        copyShort: 'Kopyala',
        copyLong: 'Kurulumu kopyala',
        copyHero: "Kurulum prompt'unu kopyala",
        copied: 'Kopyalandı',
        copyFallback: 'Pano izin vermedi. Metni seçip kendin kopyala:',
        github: 'GitHub',
      },
      meta: {
        title: `${product} · Yapay zekâyla geçen yılın hikâyesi`,
        description: 'Claude Code, Codex, Hermes ve Cursor geçmişini bilgisayarında okuyup müzikli bir hikâyeye ve paylaşılabilir bir karta çeviren Claude Code skill\'i. Hiçbir şey yüklenmez.',
      },
      hero: {
        eyebrow: `${product} · ${year}`,
        title: 'Yapay zekâyla geçen yılını bir hikâye gibi izle.',
        lede: 'Claude Code, Codex, Hermes ve Cursor geçmişini bilgisayarında okur. Saatlerini, modellerini, kaç kez "lütfen" dediğini müzikli bir hikâyeye ve paylaşılabilir bir karta döker. Hiçbir şey yüklenmez.',
        note: "Claude Code'a yapıştırman yeterli.",
        stepsLabel: '3 adımda',
        steps: [
          ['Kopyala', "Kurulum prompt'u panona gelir."],
          ["Claude Code'a yapıştır", 'Skill kurulur, geçmişin okunur.'],
          ['Hikâyeni izle', 'Tarayıcında açılır. Sesi aç.'],
        ],
        demoTitle: 'Canlı demo: örnek veriyle hikâye',
        demoCaption: 'Canlı demo, örnek veriyle. Dokun ya da ok tuşlarını kullan.',
      },
      moments: {
        title: 'Hikâyende neler var',
        lede: 'Buradaki rakamlar örnek. Seninkiler kendi geçmişinden gelir.',
        items: [
          { kicker: 'Saatler', value: '688 saat', line: 'Bu yıl birlikte ne kadar vakit geçirdiniz, en çok hangi saatte takıldın.' },
          { kicker: 'En çok kullandığın model', value: 'Opus 5.5', line: "Mesajlarının %58'i ona gitti. Diğerleri de hikâyede." },
          { kicker: 'Araçların', value: '4 araç', line: 'Claude Code, Codex, Hermes, Cursor. Hangisinde kaç saat.' },
          { kicker: 'Sayaçlar', value: '342 lütfen', sub: '289 eyvallah · 140 olmadı', line: 'Kaç kez rica ettin, teşekkür ettin, "olmadı" dedin. Hepsi sayıldı.' },
          { kicker: 'Kaldıraç', value: '1,5×', line: 'Sen bir saat çalışırken yapay zekâ bir buçuk saat çalıştı. Paralel ajanlar sağ olsun.' },
          { kicker: 'Kişiliğin', value: 'Mimar', sub: 'BDOM', line: 'Dört harflik tipin ve sonunda paylaşabileceğin bir kart.' },
        ],
      },
      tools: {
        title: 'Hangi geçmişi okur',
        lede: 'Bilgisayarında ne varsa onu. Kullanmadığın araç sessizce atlanır.',
        items: [
          ['Claude Code', 'Oturum kayıtları'],
          ['Codex', 'Oturum kayıtları'],
          ['Hermes', 'Oturum kayıtları'],
          ['Cursor', 'Yerel sohbet geçmişi'],
          ['Claude uygulaması', 'claude.ai dışa aktarım dosyası, eklersen'],
        ],
      },
      privacy: {
        title: 'Verin bilgisayarında kalır',
        items: [
          ['Yerelde çalışır', 'Geçmişini okuyan da hikâyeyi üreten de senin makinende çalışan bir betik. Sonuç tek bir HTML dosyası.'],
          ['Hiçbir şey yüklenmez', 'Hikâye dosyası internetten yalnızca yazı tiplerini çeker. Geçmişinden tek bir bilgi bile o isteğe girmez.'],
          ['Kart sır vermez', 'Paylaşım kartında prompt metnin, proje adların, sohbet başlıkların yer almaz.'],
          ...(ranking ? [['Sıralama senin kararın', 'Varsayılan olarak kapalı. Açarsan, gidecek sayıları göndermeden önce ekranda görürsün.']] : []),
        ],
        link: 'Gizlilik metninin tamamı',
      },
      ranking: {
        title: "Türkiye'de kaçıncısın?",
        body: [
          'Hikâyenin sonunda istersen yalnızca toplam sayılarını gönderirsin, karşılığında "Türkiye\'de ilk %7" gibi bir sonuç görürsün.',
          'Adın, projelerin, prompt\'ların ve IP adresin gitmez, saklanmaz. Yeterince kişi katılana kadar yüzde göstermiyoruz, üç kişilik sıralama kimseye bir şey anlatmaz.',
        ],
        badge: "Türkiye'de ilk",
        badgeValue: '%7',
        sample: 'örnek',
        codeCaption: 'Gönderilen her şey bu kadar (sayılar örnek):',
        deleteNote: 'Kaydını istediğin zaman silebilirsin.',
      },
      faq: {
        title: 'Sık sorulanlar',
        items: [
          ['Güvenli mi?', `Kodun tamamı <a href="${repoUrl}">GitHub'da</a> açık. Skill geçmiş dosyalarına yalnızca okumak için bakar, hiçbirini değiştirmez ya da silmez. ${ranking ? 'Sıralamayı açmadığın sürece bilgisayarından veri çıkmaz.' : 'Bilgisayarından veri çıkmaz.'}`],
          ["Windows'ta ya da Linux'ta çalışır mı?", 'Claude Code ve Node.js nerede çalışıyorsa orada çalışır: macOS, Windows ve Linux.'],
          ['Geçmişim neden kısa çıktı?', 'Claude Code, 30 günden eski oturumları varsayılan olarak siler. Daha uzun tutmak için <code>~/.claude/settings.json</code> dosyasında <code>cleanupPeriodDays</code> değerini büyüt, örneğin 365 yap. Silinmiş geçmiş geri gelmez ama gelecek yılın hikâyesi tam olur.'],
          ['Node.js gerekli mi?', 'Evet, Node.js 18 ya da üstü. Terminalde <code>node -v</code> yazarak bakabilirsin.'],
        ],
      },
      footer: {
        presents: `${presenter} sunar`,
        presenterHost,
        disclaimer: 'Hayran yapımı, gayriresmî bir projedir; Anthropic, OpenAI, Cursor ya da Spotify ile bağlantısı yoktur.',
        upstream: `${upstream.author}'in <a href="${upstream.url}">${upstream.name}</a> projesi üzerine kuruldu (${upstream.license}).`,
        privacy: 'Gizlilik',
        repo: 'GitHub',
      },
      submitExample: submitExample('tr'),
      privacyDoc: {
        banner: 'TASLAK — hukuki inceleme bekliyor',
        title: 'Gizlilik ve aydınlatma metni',
        description: `${product} skill'inin hangi veriye baktığı ve neyin bilgisayarında kaldığı${ranking ? ', isteğe bağlı sıralamada neyin gönderildiği' : ''}.`,
        updated: `Son güncelleme: ${consentVersion}`,
        intro: `${product}, ${presenter} tarafından sunulan ve Claude Code içinde çalışan bir skill. Bu metin skill'in bilgisayarında neye baktığını ve neyin orada kaldığını${ranking ? ', isteğe bağlı Türkiye sıralamasına katılırsan neyin gönderildiğini' : ''} anlatır.`,
        sections: [
          ['Veri sorumlusu', [
            [`Unvan: ${company.legalName}`, `Adres: ${company.registeredOffice}`, `İngiltere ve Galler'de ${company.companyNumber} numarayla kayıtlı şirket`, `İletişim: ${mail}`],
          ]],
          ['Skill bilgisayarında neyi okur', [
            'Bilgisayarında bulduğu şu kayıtları okur. Kullanmadığın aracı atlar.',
            ['Claude Code oturum kayıtları (<code>~/.claude</code>)', 'Codex oturum kayıtları (<code>~/.codex</code>)', 'Hermes oturum kayıtları (<code>~/.hermes</code>)', 'Cursor\'ın yerel sohbet verisi', 'claude.ai dışa aktarım dosyası, yalnızca sen eklersen'],
            'Bu kayıtlardan saat, gün, model, araç ve prompt sayısı gibi toplamlar hesaplar. Sonuç, bilgisayarına kaydedilen tek bir HTML dosyasıdır. Okuma ve hesaplama tamamen bilgisayarında yapılır. Bu veriler bize ya da başka birine gönderilmez.',
          ]],
          ['İnternete ne çıkar', [
            'Hikâye dosyası ve bu site, yazı tiplerini Google Fonts\'tan yükler. Bu isteklerde geçmişinden hiçbir bilgi yer almaz. Google, her web isteğinde olduğu gibi IP adresini görür.',
            'Bu site çerez ya da ziyaretçi analizi aracı kullanmaz.',
          ]],
          ...(ranking ? [['İsteğe bağlı Türkiye sıralaması', [
            'Sıralama varsayılan olarak kapalıdır. Açarsan, gönderilecek sayılar göndermeden önce ekranda gösterilir. Gönderilen alanlar:',
            ['Bilgisayarında rastgele üretilen bir kayıt kimliği (seni tanımlayan bir bilgi içermez)', 'Ülke (TR), yıl ve dil', 'Toplam aktif saat, ajan saati, prompt sayısı, aktif gün sayısı, en uzun seri', 'Toplam token ve tahmini liste fiyatı (USD)', 'Kullandığın araçların listesi, en çok kullandığın modelin adı ve kişilik tipin'],
            'Gönderilmeyen ve saklanmayanlar:',
            ['Adın ya da kullanıcı adın', 'Proje adları ve dosya yolları', 'Prompt ya da yanıt metinleri, sohbet başlıkları', 'IP adresin'],
            'Bu sayılar yalnızca katılımcılar arasındaki yüzdelik sırayı hesaplamak için kullanılır. Yeterli katılım olmadan yüzde gösterilmez.',
            'İşlemenin hukuki sebebi: [DOLDURULACAK: hukuki sebep]',
          ]],
          ['E-posta (isteğe bağlı)', [
            'E-posta bırakırsan açık onayınla alınır ve sıralama kayıtlarından ayrı tutulur. Kayıt kimliğinle ilişkilendirilmez. Onay verdiğin metnin sürümü e-postanla birlikte kaydedilir.',
            'E-postan yalnızca şu amaçla kullanılır: [DOLDURULACAK: kullanım amacı]',
          ]],
          ['Saklama süresi', [
            '[DOLDURULACAK: sıralama kayıtlarının ve e-postaların saklama süresi]',
          ]]] : []),
          ['Bu sitenin barındırılması', [
            'Bu site Hetzner Online GmbH\'nin Almanya\'daki sunucularında barındırılır.',
            'Barındırma altyapısı, her web sitesinde olduğu gibi standart erişim günlüğü (IP adresi, zaman, istenen sayfa) tutabilir. Bu günlükleri ziyaretçi analizi için kullanmayız.',
            ...(ranking ? ['[DOLDURULACAK: sıralama verisinin yurt dışına aktarımı]'] : []),
          ]],
          ...(ranking ? [['Silme', [
            'Sıralama kaydın, gönderimde kullanılan kayıt kimliğiyle silinir. E-postanı da istediğin zaman sildirebilirsin.',
            'Silme yolu: [DOLDURULACAK: silme yolu, ör. hikâyedeki silme düğmesi ya da iletişim adresi]',
          ]]] : []),
          ['Hakların', [
            `6698 sayılı KVKK'nın 11. maddesi kapsamında kişisel verilerinin işlenip işlenmediğini öğrenme, bilgi isteme, amacına uygun kullanılıp kullanılmadığını öğrenme, aktarıldığı üçüncü kişileri bilme, düzeltilmesini ya da silinmesini isteme, itiraz etme ve zararın giderilmesini isteme hakların var. Başvuru için: ${mail}`,
          ]],
          ['Bu metindeki değişiklikler', [
            `Metin değişirse yukarıdaki tarih${ranking ? ' ve onay metninin sürümü' : ''} güncellenir.`,
          ]],
        ],
      },
    },

    en: {
      locale: 'en_US',
      installPrompt: `Install the skill from ${repoUrl} into my ~/.claude/skills/${slug} folder, then run /${slug}.`,
      ui: {
        home: `${product} home`,
        presenterHome: `${presenter} home`,
        language: 'Language',
        copyShort: 'Copy',
        copyLong: 'Copy install',
        copyHero: 'Copy the install prompt',
        copied: 'Copied',
        copyFallback: 'The clipboard was blocked. Select the text and copy it yourself:',
        github: 'GitHub',
      },
      meta: {
        title: `${product} · Your year with AI, as a story`,
        description: 'A Claude Code skill that reads your Claude Code, Codex, Hermes and Cursor history on your computer and turns it into a story with music and a card to share. Nothing is uploaded.',
      },
      hero: {
        eyebrow: `${product} · ${year}`,
        title: 'Watch your year with AI play out like a story.',
        lede: 'It reads your Claude Code, Codex, Hermes and Cursor history on your own computer, then turns your hours, your models and every "please" into a story with music and a card to share. Nothing is uploaded.',
        note: 'Paste it into Claude Code. That is all.',
        stepsLabel: 'In 3 steps',
        steps: [
          ['Copy', 'The install prompt lands on your clipboard.'],
          ['Paste into Claude Code', 'It installs the skill and reads your history.'],
          ['Watch your story', 'It opens in your browser. Turn the sound on.'],
        ],
        demoTitle: 'Live demo: a story with sample data',
        demoCaption: 'Live demo with sample data. Tap, or use the arrow keys.',
      },
      moments: {
        title: 'What is in your story',
        lede: 'These numbers are a sample. Yours come from your own history.',
        items: [
          { kicker: 'Hours', value: '688 hours', line: 'How long you two spent together this year, and the hour you peaked.' },
          { kicker: 'Top model', value: 'Opus 5.5', line: '58% of your messages went its way. The rest of the lineup is in there too.' },
          { kicker: 'Your tools', value: '4 tools', line: 'Claude Code, Codex, Hermes, Cursor. How many hours in each.' },
          { kicker: 'Receipts', value: '342 pleases', sub: '289 thanks · 140 nopes', line: 'How often you asked nicely, said thanks or pushed back. All counted.' },
          { kicker: 'Leverage', value: '1.5×', line: 'For every hour you put in, AI put in an hour and a half. Thank the parallel agents.' },
          { kicker: 'Persona', value: 'The Architect', sub: 'BDOM', line: 'Your four-letter type, and a card to share at the end.' },
        ],
      },
      tools: {
        title: 'Which history it reads',
        lede: 'Whatever is on your computer. Tools you do not use are skipped quietly.',
        items: [
          ['Claude Code', 'Session logs'],
          ['Codex', 'Session logs'],
          ['Hermes', 'Session logs'],
          ['Cursor', 'Local chat history'],
          ['Claude app', 'Your claude.ai export, if you add it'],
        ],
      },
      privacy: {
        title: 'Your data stays on your computer',
        items: [
          ['Runs locally', 'A script on your own machine reads your history and builds the story. The result is a single HTML file.'],
          ['Nothing is uploaded', 'The story file only fetches its fonts from the internet. None of your history goes into that request.'],
          ['The card keeps secrets', 'The share card never shows your prompts, project names or chat titles.'],
          ...(ranking ? [['Ranking is your call', 'Off by default. If you turn it on, you see the exact numbers before anything is sent.']] : []),
        ],
        link: 'Read the full privacy notice',
      },
      ranking: {
        title: 'Where do you rank in Turkey?',
        body: [
          'At the end of the story you can send your totals, and only your totals. In return you see something like "top 7% in Turkey".',
          'Your name, projects, prompts and IP address are never sent or stored. We hold back percentages until enough people join, because a ranking of three tells nobody anything.',
        ],
        badge: 'Top in Turkey',
        badgeValue: '7%',
        sample: 'sample',
        codeCaption: 'This is everything that gets sent (sample numbers):',
        deleteNote: 'You can delete your entry at any time.',
      },
      faq: {
        title: 'Questions',
        items: [
          ['Is it safe?', `All of the code is open <a href="${repoUrl}">on GitHub</a>. The skill only reads your history files and never changes or deletes them. ${ranking ? 'Unless you turn the ranking on, no data leaves your computer.' : 'No data leaves your computer.'}`],
          ['Does it work on Windows or Linux?', 'It runs wherever Claude Code and Node.js run: macOS, Windows and Linux.'],
          ['Why is my history so short?', 'Claude Code deletes sessions older than 30 days by default. To keep more, raise <code>cleanupPeriodDays</code> in <code>~/.claude/settings.json</code>, for example to 365. Deleted history will not come back, but next year\'s story will be complete.'],
          ['Do I need Node.js?', 'Yes, Node.js 18 or newer. Type <code>node -v</code> in a terminal to check.'],
        ],
      },
      footer: {
        presents: `Presented by ${presenter}`,
        presenterHost,
        disclaimer: 'A fan-made, unofficial project. Not affiliated with Anthropic, OpenAI, Cursor or Spotify.',
        upstream: `Built on <a href="${upstream.url}">${upstream.name}</a> by ${upstream.author} (${upstream.license}).`,
        privacy: 'Privacy',
        repo: 'GitHub',
      },
      submitExample: submitExample('en'),
      privacyDoc: {
        banner: 'DRAFT — awaiting legal review',
        title: 'Privacy notice',
        description: `What the ${product} skill looks at and what stays on your computer${ranking ? ', and what the optional ranking sends' : ''}.`,
        updated: `Last updated: ${consentVersion}`,
        intro: `${product} is a skill that runs inside Claude Code, presented by ${presenter}. This notice explains what the skill looks at on your computer and what stays there${ranking ? ', and what is sent if you join the optional Turkey ranking' : ''}.`,
        sections: [
          ['Data controller', [
            [`Name: ${company.legalName}`, `Address: ${company.registeredOffice}`, `Company number ${company.companyNumber}, registered in England and Wales`, `Contact: ${mail}`],
          ]],
          ['What the skill reads on your computer', [
            'It reads the following records if it finds them, and skips tools you do not use.',
            ['Claude Code session logs (<code>~/.claude</code>)', 'Codex session logs (<code>~/.codex</code>)', 'Hermes session logs (<code>~/.hermes</code>)', 'Cursor\'s local chat data', 'Your claude.ai export, only if you add it'],
            'From these it works out totals such as hours, days, models, tools and prompt counts. The result is a single HTML file saved on your computer. All reading and counting happens on your computer. None of this data is sent to us or anyone else.',
          ]],
          ['What goes out to the internet', [
            'The story file and this site load their fonts from Google Fonts. Those requests carry nothing from your history. Like any web request, Google sees your IP address.',
            'This site uses no cookies and no visitor analytics.',
          ]],
          ...(ranking ? [['The optional Turkey ranking', [
            'The ranking is off by default. If you turn it on, the numbers are shown on screen before they are sent. Fields that are sent:',
            ['A random entry ID created on your computer (it says nothing about who you are)', 'Country (TR), year and language', 'Total active hours, agent hours, prompt count, active days, longest streak', 'Total tokens and an estimated list price (USD)', 'The list of tools you used, the name of your top model and your persona type'],
            'Never sent and never stored:',
            ['Your name or username', 'Project names and file paths', 'Prompt or reply text, chat titles', 'Your IP address'],
            'These numbers are used only to work out percentile ranks among participants. No percentage is shown until enough people have joined.',
            'Legal basis for processing: [TO FILL: legal basis]',
          ]],
          ['Email (optional)', [
            'If you leave an email, it is taken with your explicit consent and kept apart from ranking entries. It is never linked to your entry ID. The version of the consent text you agreed to is stored with it.',
            'Your email is used only for: [TO FILL: purpose]',
          ]],
          ['How long we keep it', [
            '[TO FILL: retention period for ranking entries and emails]',
          ]]] : []),
          ['How this site is hosted', [
            'This site is hosted on servers of Hetzner Online GmbH in Germany.',
            'Like any website, the hosting infrastructure may keep standard access logs (IP address, time, requested page). We do not use these logs for visitor analytics.',
            ...(ranking ? ['[TO FILL: international transfers of ranking data]'] : []),
          ]],
          ...(ranking ? [['Deleting', [
            'Your ranking entry is deleted using the entry ID it was sent with. You can also have your email deleted at any time.',
            'How to delete: [TO FILL: deletion path, e.g. the delete button in the story or a contact address]',
          ]]] : []),
          ['Your rights', [
            `Under Article 11 of Turkey's data protection law (KVKK, Law No. 6698) you can ask whether your personal data is processed, request information about it, learn whether it is used for its purpose, know who it is shared with, ask for it to be corrected or deleted, object, and claim compensation for damage. To apply: ${mail}`,
          ]],
          ['Changes to this notice', [
            `If this notice changes, the date above${ranking ? ' and the consent text version' : ''} is updated.`,
          ]],
        ],
      },
    },
  };
}
