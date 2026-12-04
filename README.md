# AI Wrapped

Yapay zekâyla geçen yılın, Spotify Wrapped tadında. Claude Code'da `/ai-wrapped` yazıyorsun; bilgisayarında zaten duran geçmişini okuyup bir hikâyeye çeviriyor: kaç saat çalıştığın, en çok hangi modeli kullandığın, en yoğun günün, kaç kez "lütfen" dediğin, ajanların senin yerine kaç saat çalıştığı ve sonunda sana bir yapay zekâ kişiliği. Kendi müziği var, en sonda da paylaşılabilir bir kart çıkıyor.

Claude Code, Codex, Hermes ve Cursor geçmişini birlikte okur; hangisi kuruluysa. İstersen claude.ai sohbet dışa aktarımını da ekleyebilirsin. Hikâye Türkçe ya da İngilizce olabilir.

Hayran yapımı, gayriresmî bir projedir; Anthropic, OpenAI, Cursor ya da Spotify ile bağlantısı yoktur.

Görseller uydurma bir kullanıcının örnek verisiyle çekildi.

| | | | |
|:---:|:---:|:---:|:---:|
| <img src="docs/cover.jpg" width="180" alt="Kapak"> | <img src="docs/hours.jpg" width="180" alt="Saatler"> | <img src="docs/sources.jpg" width="180" alt="Kullandığın araçlar"> | <img src="docs/receipts.jpg" width="180" alt="Sayaçlar"> |
| Kapak | Saatler | Araçlar | Sayaçlar |
| <img src="docs/leverage.jpg" width="180" alt="Kaldıraç"> | <img src="docs/persona.jpg" width="180" alt="Çalışma tarzı"> | <img src="docs/rank.jpg" width="180" alt="İsteğe bağlı Türkiye sıralaması"> | <img src="docs/summary-card1.jpg" width="180" alt="Paylaşım kartı"> |
| Kaldıraç | Çalışma tarzın | Sıralama (isteğe bağlı) | Paylaşım kartı |

## Kurulum

[Claude Code](https://claude.com/claude-code) ve Node 18 ya da üstü gerekir (`node --version`; yoksa [nodejs.org](https://nodejs.org)).

**En kolayı:** Claude Code'u aç ve şunu yapıştır:

```
https://github.com/witcharon/ai-wrapped adresindeki skill'i ~/.claude/skills/ai-wrapped klasörüme kur, sonra /ai-wrapped komutunu çalıştır.
```

**Ya da elle:**

```bash
git clone https://github.com/witcharon/ai-wrapped ~/.claude/skills/ai-wrapped
```

Windows (PowerShell):

```powershell
git clone https://github.com/witcharon/ai-wrapped "$env:USERPROFILE\.claude\skills\ai-wrapped"
```

## Çalıştırma

Claude Code'da yeni bir sohbet açıp yaz:

```
/ai-wrapped
```

Geçmişin taranır, sayfa oluşturulur ve tarayıcında açılır. Sesi aç, dokunarak ilerle. Sonunda bir renk seçip kartını kaydet.

Claude'suz da çalışır:

```bash
node ~/.claude/skills/ai-wrapped/scripts/wrapped.mjs
```

Sayfa `~/ai-wrapped/ai-wrapped-<yıl>.html` olarak kaydedilir. Tek bir dosyadır, istediğin zaman yeniden açabilirsin.

### Seçenekler

| Seçenek | Ne yapar |
|---|---|
| `--year 2025` | Önceki bir yılı çıkarır |
| `--name Ayşe` | Kapaktaki adı belirler |
| `--lang tr` / `--lang en` | Hikâyenin dili. Verilmezse prompt'larının en az %30'u Türkçeyse Türkçe, değilse sistem dili |
| `--rate 1500 --currency TRY` | Kaldıraç slaytına kendi saatlik ücretini ekler (`TRY`, `USD`, `EUR`; varsayılan `TRY`). Verilmezse hiçbir ücret varsayılmaz |
| `--chat <zip>` | claude.ai dışa aktarımını ekler (zip, açılmış klasör ya da `conversations.json`) |
| `--out <klasör>` | Çıktı klasörü |
| `--no-open` | Tarayıcıyı açmaz |

## Hangi araçlar okunur

| Araç | Okunan yer |
|---|---|
| Claude Code | `~/.claude/projects`, `~/.claude/history.jsonl`, `~/.claude/stats-cache.json` |
| Codex | `~/.codex/sessions`, `~/.codex/archived_sessions` |
| Hermes | `~/.hermes/state.db` |
| Cursor | `state.vscdb` (macOS: `~/Library/Application Support/Cursor/User/globalStorage/`) |
| Claude uygulaması | Yalnız `--chat` ile verdiğin dışa aktarım dosyası |

Kurulu olmayan araç sessizce atlanır. Hermes ve Cursor için Node 22.5+ ya da `sqlite3` komutu gerekir.

Claude uygulamasındaki sohbetlerini eklemek için: claude.ai ya da Claude Desktop'ta Ayarlar > Gizlilik > Verileri dışa aktar. Gelen e-postadaki bağlantı 24 saat geçerli; zip'i indir ve Claude'a yerini söyle ("dışa aktarımım ~/Downloads/data-2026-12-01.zip'te" gibi). Açmana gerek yok.

## Gizlilik

Her şey bilgisayarında çalışır, hiçbir şey yüklenmez. Sayfa açılırken yalnız yazı tipleri Google Fonts'tan indirilir; geçmişinden hiçbir bilgi gitmez. Sayfa yılın ilk prompt'unu, proje klasörü adlarını ve en uzun sohbetinin başlığını gösterir; paylaşım kartında bunların hiçbiri yer almaz.

Hikâyenin sonunda isteğe bağlı, anonim bir ülke sıralaması var. Varsayılan olarak kapalıdır; yalnız sen sayfadaki düğmeye kendin tıklarsan birkaç toplam sayı (saat, prompt, gün, seri, token, değer) gönderilir. Adın, prompt'ların, proje adların ve dosya yolların asla gönderilmez. Claude bu gönderimi senin yerine yapmaz.

## Tam bir yıl için

Claude Code varsayılan olarak 30 günden eski oturumları siler. Bir yılı tam tutmak için `~/.claude/settings.json` dosyasına ekle:

```json
{ "cleanupPeriodDays": 400 }
```

## Tahminler

Saatler duvar saatidir: herhangi bir araç çalışırken ya da sen yazarken geçen süre, 10 dakikadan uzun boşluklar kesilerek. "Ajan saati" ise her oturumun süresini ayrı ayrı toplar; paralel oturumlar ve alt ajanlar üst üste eklenir. Kaldıraç slaytındaki ekip kıyası bir tahmindir (günde 8 saat, saat kaydı olan günler üzerinden) ve para kıyası yalnız kendi girdiğin ücretle yapılır. Değer, liste fiyatlarıyla hesaplanmış bir tahmindir; fiyatı bilinmeyen modeller 0 sayılır. Kimsenin ödediği tutar değildir.

## Geliştirme

```bash
node --test                                          # testler
node site/build.mjs                                  # tanıtım sitesini site/dist'e üretir
node leaderboard/server.mjs --static site/dist       # sıralama servisi + site, yerelde
```

Ürün adı, bağlantılar ve skill adı `brand.json`'dan gelir. Ad değişirse üç yer birlikte değişmeli: `brand.json` (`slug`), `SKILL.md` başlığındaki `name` ve skill'in kurulduğu klasörün adı.

## Atıf ve lisans

Nate Herk'in [Claude Wrapped](https://github.com/nateherkai/claude-wrapped)'i (MIT) üzerine kurulmuştur. Bu proje de MIT lisanslıdır (`LICENSE`).

Blurn adı ve ikonu (`assets/blurn-icon.png`) Blurn'e aittir ve MIT lisansı kapsamında değildir.

---

## English

**AI Wrapped** is your year with AI, told like Spotify Wrapped. Type `/ai-wrapped` in Claude Code and it turns the history already on your computer (Claude Code, Codex, Hermes, Cursor, plus an optional claude.ai export) into a story in Turkish or English: your hours, top model, biggest day, the receipts, how many hours your agents worked, and an AI personality, with music and a share card at the end.

**Install:** paste this into Claude Code:

```
Install the skill from https://github.com/witcharon/ai-wrapped into my ~/.claude/skills/ai-wrapped folder, then run /ai-wrapped.
```

**Run:** `/ai-wrapped`, or `node ~/.claude/skills/ai-wrapped/scripts/wrapped.mjs`. Options: `--year`, `--name`, `--lang tr|en`, `--rate <amount> --currency TRY|USD|EUR`, `--chat <export>`, `--out <dir>`, `--no-open`.

**Privacy:** everything runs locally and nothing is uploaded. The anonymous country ranking at the end is optional and off by default; it only sends a few totals when you click the button yourself.

**Credits:** built on Nate Herk's [Claude Wrapped](https://github.com/nateherkai/claude-wrapped) (MIT). An unofficial fan project, not affiliated with Anthropic, OpenAI, Cursor or Spotify. The Blurn name and icon belong to Blurn and aren't covered by the MIT license.
