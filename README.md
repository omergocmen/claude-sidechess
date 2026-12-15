# Claude Sidechess ♟ Claude Code için satranç eklentisi

**Claude kod yazarken sen satranç oyna.** Claude Sidechess (Claude Chess), [Claude Code](https://claude.com/claude-code) için bir eklenti (mod): `/chess` yazınca sohbetin yanında bir panel açılır ve gerçek rakiplere karşı online satranç oynarsın. Claude bir görevi bitirene kadar beklemek yerine bir oyun at.

![Claude Sidechess: Claude Code yan panelinde satranç tahtası, sürüklenen at](docs/board.png)

## Kurulum

Claude Code'u terminalde açıp şunu yaz:

```
/plugin install sidechess --marketplace omergocmen/claude-sidechess
```

"Add marketplace?" sorusuna `y` de, kapsam olarak ilk seçeneği (kullanıcı) Enter ile seç. Sonra `/chess` yaz.

Kabuktan tek satırda:

```
claude plugin install sidechess --marketplace omergocmen/claude-sidechess
```

**Claude masaüstü uygulamasında** (`/plugin` çalışmıyorsa): mesaj kutusunun yanındaki **+** → **Plugins** → **Add marketplace** → `omergocmen/claude-sidechess` → **Add plugin**. Terminalden kurulan eklenti masaüstü uygulamasının Code sekmesinde de çalışır.

## Özellikler

- **1, 5 ve 10 dakikalık oyunlar:** Lobide süreyi seç; her oyuncunun kendi saati var. Süren biterse kaybedersin (rakibin yalnız şahı kaldıysa berabere). Son 20 saniyede saat onda birleri de gösterir, son 10 saniyede kırmızıya döner.
- **Hızlı eşleş:** Lobide bekleyen, aynı süreyi seçmiş ve puanı sana en yakın oyuncuyla saniyeler içinde eşleşirsin. Kimse yoksa puanına yakın, kendi oyun stili olan bir rakip oyuna girer; bekleme yok.
- **Arkadaşla oyna:** 6 karakterlik oda kodu üretilir, arkadaşın `/chess` açıp kodu girer.
- **Sürükle-bırak:** Taşı tut, imleçle birlikte gelir, bırak. İstersen tıkla-tıkla da oynarsın. Gidebileceği kareler noktayla gösterilir.
- **Gerçek satranç sesleri:** Ahşap tahtada ahşap taşların gerçek kayıtları: hamle, taş alma, şah, rok, terfi, geçersiz hamle, oyun başı ve sonu. Hepsi ücretsiz ve Creative Commons 0.
- **Elo puanı ve sıralama:** Puan, galibiyet/mağlubiyet/beraberlik ve takma ad saklanır; online maçlar ortak sıralamaya yazılır.
- **Takma ad:** Lobideki "Adını değiştir" ya da Ayarlar → Hesap. 3–16 karakter: harf, rakam, `_ . -`.
- **Hesabı taşı:** Ayarlar → Hesap → "Hesap kodunu kopyala". Başka bir bilgisayarda ya da Claude kurulumunda aynı yere yapıştırınca puanın, istatistiklerin ve sıralamadaki yerin seninle gelir; o kurulumdaki önceki hesap yedekte kalır ("Önceki hesaba dön"). Kod bir parola gibidir, kimseyle paylaşma.
- **chess.com tarzı ekran:** Oyuncu çubukları, alınan taşlar ve malzeme farkı, numaralı hamle listesi, son hamle ve şah vurgusu.
- **Temalar:** 6 tahta teması (Ahşap, Turnuva, Okyanus, Neon, Gece, Mermer), 3 taş stili, ses ve efekt ayarları.
- **Tam kurallar:** Rok, geçerken alma, terfi, mat, pat, 50 hamle, üç tekrar, yetersiz taş; perft testleriyle doğrulandı.
- **Her yerde:** Claude Code masaüstü uygulaması, terminal, VS Code ve mobil.

## Nasıl çalışır, gizlilik

Hamleler ücretsiz ve herkese açık [ntfy.sh](https://ntfy.sh) üzerinden taşınır: oda kodunu bilen hamleleri görebilir. Oda konusuna açık tutulan tek bir bağlantı sayesinde rakibin hamlesi yarım saniye içinde ekranda olur. Anlık bağlantı Claude Code 2.1.345 ya da daha yenisini ister; daha eski sürümde mod birkaç saniyede bir sorarak devam eder. Mesajlarda yalnızca rastgele bir oyuncu kimliği, takma ad, puan ve hamleler bulunur. Gelen her mesaj doğrulanır; kuraldışı ya da sırası gelmemiş hamleler yok sayılır.

**Sıralama:** Online maçların sonucu küçük bir sıralama sunucusuna (`server/leaderboard.js`) gönderilir: rastgele bir kimlik, takma ad ve sonuç. Bir maç ancak iki oyuncu da aynı sonucu bildirirse sayılır ve puanı sunucu hesaplar; aynı IP'den oynanan maçlar sayılmaz. Bağlantı şimdilik düz HTTP'dir. Sunucuya ulaşılamazsa oyun etkilenmez, yalnızca sıralama görünmez.

**Kendi sıralama sunucun:** `server/` klasörünü bir Linux sunucuya kopyalayıp root olarak `bash install.sh` çalıştır (Node.js'i gerekirse kurar, 8787 portunda `sidechess` adlı bir systemd servisi açar). Sonra `hooks/register.tsx` içindeki `LEADERS` adresini kendi sunucuna çevir.

## Sesler ve lisanslar

Varsayılan paket A (Turnuva): ahşap tahtada ahşap taşların gerçek kayıtları. Ayarlar → Ses paketi'nden B (Kulüp), C (Derin), D (Seçki: 112 ücretsiz varyant arasından seçilmiş) ya da Eski paketlerine geçebilirsin; dinlemek için `sounds/packs/preview.html`. Her sesin kaynağı, yapanı ve kesilen aralığı `sounds/packs/LICENSES.md` dosyasında. chess.com ya da lichess sesleri kullanılmadı.

Windows'ta sesler modun kendi küçük PowerShell oynatıcısıyla (`sounds/player.ps1`) çalınır; macOS ve Linux'ta Claude Code'un ses çalıcısı kullanılır.

## Geliştirme

```
claude plugin validate .
claude plugin test .
```

---

## English

**Claude Sidechess** (Claude Chess) is a free, open-source chess plugin for **Claude Code**. Type `/chess` and a side panel opens next to the chat, so you can play **online multiplayer chess while Claude is coding**.

- **1, 5 and 10 minute games** with a clock per player (blitz and bullet), lost on time.
- **Quick match** pairs you with the waiting player closest to your Elo rating who picked the same time control, within seconds; private games with a 6-character room code. Moves arrive in about half a second over a live ntfy.sh connection.
- **Drag-and-drop** pieces that follow your cursor, legal-move hints, chess.com-style player bars, captured pieces and move list.
- **Real wooden chess sounds** (move, capture, check, castle, promotion, illegal move), all CC0 / public domain.
- Elo rating, leaderboard, 6 board themes, 3 piece styles; works in the Claude desktop app, terminal, VS Code and mobile.

Install from a Claude Code terminal session:

```
/plugin install sidechess --marketplace omergocmen/claude-sidechess
```

Keywords: Claude Code plugin, Claude Code mod, Claude chess, blitz chess, bullet chess, chess clock, chess in Claude Code, play chess while coding, Anthropic Claude, multiplayer chess, satranç.

## Lisans

Kod MIT. Sesler Creative Commons 0 (ayrıntı `sounds/packs/LICENSES.md`).
