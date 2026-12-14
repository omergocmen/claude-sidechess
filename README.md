# sidechess — Claude Chess

Claude kod yazarken, sohbetin yanındaki panelde online satranç.

- `/chess` paneli açar.
- **⚡ Hızlı eşleş:** ortak lobide bekleyen biri varsa (puanı sana en yakın olan) onunla eşleşirsin; birkaç saniyelik aramada puanına yakın bekleyen biri yoksa, puanına yakın ve kendi oyun stili olan bir rakip oyuna girer.
- **Arkadaşla oyna:** 6 karakterlik oda kodu üretir; arkadaşın `/chess` açıp kodu girer.
- Elo puanı, galibiyet/mağlubiyet/beraberlik ve takma ad oturumlar arasında saklanır.
- Rakip hamle yapınca bildirim gelir, durum satırında sıra gösterilir; rövanşta renkler değişir.

Hamleler ücretsiz, herkese açık [ntfy.sh](https://ntfy.sh) üzerinden taşınır: oda kodunu bilen hamleleri görebilir. Mesajlarda yalnızca rastgele bir oyuncu kimliği, takma ad, puan ve hamleler bulunur. Gelen her mesaj doğrulanır; kuraldışı ya da sırası olmayan hamleler yok sayılır.

**Sıralama:** Online maçların sonucu, modun sahibinin çalıştırdığı küçük bir sıralama sunucusuna (`server/leaderboard.js`) gönderilir: rastgele bir kimlik, takma ad ve sonuç (kazandı/kaybetti/berabere). Bir maç ancak iki oyuncu da aynı sonucu bildirirse sayılır ve puanı sunucu hesaplar. Aynı ağdan (aynı IP) oynanan maçlar sıralamaya sayılmaz. Bağlantı şimdilik düz HTTP'dir.

**Özelleştirme:** ⚙ Ayarlar'dan 6 tahta teması (Ahşap, Turnuva, Okyanus, Neon, Gece, Mermer), 3 taş stili, ses ve efektler açılıp kapatılabilir.

**Sesler:** Ahşap tahtada ahşap taşların gerçek kayıtlarından üç paket (A Turnuva, B Kulüp, C Derin) ve eski sesler. Paketi ⚙ Ayarlar → Ses paketi'nden seç; dinlemek için `sounds/packs/preview.html` dosyasını tarayıcıda aç. Tüm kaynaklar Creative Commons 0 (kamu malı): `sounds/packs/LICENSES.md`. Sesleri yeniden üretmek için `tools/sesler/`.

### Kendi sıralama sunucunu kurmak

`server/` klasörünü bir Linux sunucuya kopyalayıp root olarak `bash install.sh` çalıştır: Node.js'i (gerekirse) kurar, `sidechess` adında bir systemd servisi açar ve 8787 portunu dinler. Sonra `hooks/register.tsx` içindeki `LEADERS` adresini kendi sunucuna çevir.

Satranç kuralları (rok, geçerken alma, terfi, mat, pat, 50 hamle, üç tekrar, yetersiz taş) perft testleriyle doğrulanmıştır.
