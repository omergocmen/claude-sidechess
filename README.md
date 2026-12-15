# Claude Sidechess ♟ Claude Code için satranç eklentisi

*[English below](#english) · Uygulama İngilizce ve Türkçe konuşur; varsayılan dil İngilizce.*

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
- **İngilizce ve Türkçe:** Uygulama İngilizce açılır; Türkçe için lobideki "Türkçe" düğmesine bas ya da Ayarlar → Dil / Language. Seçim saklanır.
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

**Claude Sidechess** (Claude Chess) is a free, open-source chess plugin for **Claude Code**. Type `/chess` and a side pane opens next to the chat, so you can play **online multiplayer chess while Claude is coding**. Instead of waiting for Claude to finish a task, play a game.

The app speaks **English and Turkish**. It starts in English; press **Türkçe** in the lobby (or Settings → Dil / Language) and every screen, message and result card switches to Turkish. The choice is kept for every session.

### Install

In a Claude Code terminal session:

```
/plugin install sidechess --marketplace omergocmen/claude-sidechess
```

Answer `y` to "Add marketplace?", pick the first scope (user) with Enter, then type `/chess`. From a shell, in one line:

```
claude plugin install sidechess --marketplace omergocmen/claude-sidechess
```

**In the Claude desktop app** (if `/plugin` does not work there): the **+** next to the message box → **Plugins** → **Add marketplace** → `omergocmen/claude-sidechess` → **Add plugin**. A plugin installed from the terminal also works in the desktop app's Code tab.

### Features

- **1, 5 and 10 minute games:** pick the time control in the lobby; each player has their own clock. Run out of time and you lose (a draw if your opponent has only a king left). The clock shows tenths in the last 20 seconds and turns red in the last 10.
- **Quick match:** you are paired within seconds with the waiting player who picked the same time control and is closest to your rating. If nobody is waiting, an opponent near your rating with a playing style of their own sits down, so there is no wait.
- **Play a friend:** a 6-character room code is made; your friend opens `/chess` and enters it.
- **Drag and drop:** pick a piece up, it follows the pointer, drop it. Click-click works too. Legal squares are dotted, and the squares you press and drop on are marked at once.
- **Real chess sounds:** recordings of wooden pieces on a wooden board: move, capture, check, castle, promotion, illegal move, game start and end. All free, Creative Commons 0.
- **Elo rating and leaderboard:** rating, wins/losses/draws and nick are kept; online games go to a shared leaderboard.
- **Nick:** "Change nick" in the lobby, or Settings → Account. 3–16 characters: letters, digits, `_ . -`.
- **Move your account:** Settings → Account → "Copy account code". Paste it in the same place on another computer or Claude install, and your rating, record and leaderboard place come with you; the account that install had is kept ("Back to previous account"). The code works like a password: share it with no one. It is a snapshot, so play from one install afterwards to keep one rating.
- **chess.com-style screen:** player bars, captured pieces and material lead, numbered move list, last move and check highlights, a result card over the board.
- **Looks:** 6 board themes (Wood, Tournament, Ocean, Neon, Night, Marble), 3 piece styles, 5 sound packs, sound and effect switches.
- **Full rules:** castling, en passant, promotion, checkmate, stalemate, fifty-move rule, threefold repetition, insufficient material; checked with perft tests.
- **Everywhere:** the Claude Code desktop app, terminal, VS Code and mobile.

### How it works, privacy

Moves travel over the free, public [ntfy.sh](https://ntfy.sh): anyone who knows a room code can see its moves. One live connection kept open to the room brings your opponent's move to the screen in about half a second; it needs Claude Code 2.1.345 or newer, and older versions fall back to asking every few seconds. Messages carry only a random player id, a nick, a rating and the moves. Every message is checked; illegal or out-of-turn moves are ignored.

**Leaderboard:** the result of an online game goes to a small leaderboard server (`server/leaderboard.js`): a random id, the nick and the result. A game counts only when both players report the same result, the server computes the ratings, and games played from the same IP do not count. The connection is plain HTTP for now. If the server cannot be reached, games go on; only the leaderboard is missing.

**Your own leaderboard server:** copy `server/` to a Linux server and run `bash install.sh` as root (it installs Node.js if needed and starts a systemd service named `sidechess` on port 8787). Then point `LEADERS` in `hooks/register.tsx` at your server.

### Sounds and licences

Pack A (Tournament) is the default. Settings → Sound pack switches to B (Club), C (Deep), D (Select: picked from 112 free variants) or Classic; listen to them in `sounds/packs/preview.html`. The source, author and cut of every sound are in `sounds/packs/LICENSES.md`. No chess.com or lichess sounds are used. On Windows the sounds play through the mod's own small PowerShell player (`sounds/player.ps1`); on macOS and Linux, through Claude Code's player.

### Development

```
claude plugin validate .
claude plugin test .
```

Code: MIT. Sounds: Creative Commons 0.

Keywords: Claude Code plugin, Claude Code mod, Claude chess, blitz chess, bullet chess, chess clock, chess in Claude Code, play chess while coding, Anthropic Claude, multiplayer chess, satranç.

## Lisans

Kod MIT. Sesler Creative Commons 0 (ayrıntı `sounds/packs/LICENSES.md`).
