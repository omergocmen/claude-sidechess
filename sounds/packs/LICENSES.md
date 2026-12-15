# Ses paketleri: kaynaklar ve lisanslar

`A`, `B` ve `C` paketlerindeki her ses, ahşap satranç taşlarının ve ahşap tahtaların **gerçek kayıtlarından** kesildi. Sentez yok; bir ses birden çok vuruşun üst üste ya da art arda konmasıyla yapıldıysa, her vuruş aşağıdaki kayıtlardan birinden gelir.

**Lisans kuralı:** yalnızca **Creative Commons 0** (kamu malı, CC0 1.0). Her kaynağın Freesound sayfası 14 Aralık 2026'da tek tek açıldı. Sayfadaki lisans satırının "Creative Commons 0" olduğu ve `creativecommons.org/publicdomain/zero/1.0/` adresine bağlandığı görüldü (her sayfada bu ifade tam bir kez, lisans kutusunda geçiyor). CC0 atıf istemez; yine de kaynaklar burada açıkça listeleniyor. lichess'in `standard` sesleri, chess.com'un dosyaları ve CC-BY / NC / lisansı belirsiz hiçbir dosya kullanılmadı.

`eski/` klasörü, modun önceki sürümündeki sentez seslerdir (bu repoda üretilmişlerdi). `eski/castle.wav` ve `eski/promote.wav`, `eski/move.wav`'ın kopyasıdır: eski pakette bu iki olayın ayrı sesi yoktu.

## D paketi (Seçki) ve A/illegal.wav

2026-12-15'te 112 CC0 varyant arasından kulakla seçildi. Hepsi gerçek kayıt (ahşap satranç taşı, domino, tahta blok, zil, glokenşpil); sentez yok. Her kaynağın Freesound sayfası açılıp lisans satırının "Creative Commons 0" olduğu ve `creativecommons.org/publicdomain/zero/1.0/` adresine bağlandığı doğrulandı. Aralıklar Freesound'un `-hq.mp3` önizlemesine göredir. İşleme: 60 Hz yüksek geçiren süzgeç, sessizlik kesme, 10–480 ms yumuşak bitiş, tepe en çok −1,1 dBFS, olaylar arası eşit algılanan seviye (seçme bilerek kısık), 16-bit PCM mono 44,1 kHz WAV.

| Dosya | Olay | Kaynak ve kesilen aralık | Lisans |
|---|---|---|---|
| `move.wav` | Hamle | [Chess Pieces Move (Far)](https://freesound.org/people/JJTaynos/sounds/733932/) (JJTaynos, #733932), 14.368–14.461 sn | Creative Commons 0 |
| `capture.wav` | Taş alma | [Domino pieces 1](https://freesound.org/people/Macif/sounds/329099/) (Macif, #329099), 21.326–21.398 sn; [Chess Pieces Move (Close)](https://freesound.org/people/JJTaynos/sounds/733927/) (JJTaynos, #733927), 38.437–38.537 sn, 22 ms'de | Creative Commons 0 |
| `check.wav` | Şah | [Board game taps and clatter.WAV](https://freesound.org/people/taure/sounds/569788/) (taure, #569788), 28.089–28.174 sn; [Wood block hit](https://freesound.org/people/thomasjaunism/sounds/218460/) (thomasjaunism, #218460), 0.000–0.178 sn, 4 ms'de | Creative Commons 0 |
| `castle.wav` | Rok | [Chess Pieces Move (Close)](https://freesound.org/people/JJTaynos/sounds/733927/) (JJTaynos, #733927), 38.437–38.537 sn; [Chess Pieces Move (Close)](https://freesound.org/people/JJTaynos/sounds/733927/) (JJTaynos, #733927), 30.129–30.222 sn, 135 ms'de | Creative Commons 0 |
| `promote.wav` | Terfi | [Chess Pieces Move (Close)](https://freesound.org/people/JJTaynos/sounds/733927/) (JJTaynos, #733927), 38.437–38.537 sn; [bell ding 1.wav](https://freesound.org/people/5ro4/sounds/611113/) (5ro4, #611113), 0.050–0.572 sn, 40 ms'de | Creative Commons 0 |
| `select.wav` | Seçme | [Quick Clack](https://freesound.org/people/effectator/sounds/443328/) (effectator, #443328), 0.000–0.097 sn | Creative Commons 0 |
| `start.wav` | Oyun başı | [Board Start.mp3](https://freesound.org/people/el_boss/sounds/546121/) (el_boss, #546121), 0.028–0.590 sn | Creative Commons 0 |
| `found.wav` | Rakip bulundu | [Wood block hit](https://freesound.org/people/thomasjaunism/sounds/218460/) (thomasjaunism, #218460), 0.000–0.172 sn; [Wood block hit](https://freesound.org/people/thomasjaunism/sounds/218460/) (thomasjaunism, #218460), 0.000–0.178 sn, 150 ms'de | Creative Commons 0 |
| `win.wav` | Kazanma | [Short Success Sound Glockenspiel Treasure Video Game.mp3](https://freesound.org/people/FunWithSound/sounds/456965/) (FunWithSound, #456965), 0.074–1.226 sn | Creative Commons 0 |
| `lose.wav` | Kaybetme | [Chess_foley.mp3](https://freesound.org/people/Amatsuuu/sounds/629181/) (Amatsuuu, #629181), 10.948–11.110 sn; [Chess_foley.mp3](https://freesound.org/people/Amatsuuu/sounds/629181/) (Amatsuuu, #629181), 13.516–13.671 sn, 230 ms'de | Creative Commons 0 |
| `draw.wav` | Berabere | [Chess Pieces Move (Far)](https://freesound.org/people/JJTaynos/sounds/733932/) (JJTaynos, #733932), 14.368–14.461 sn; [Chess Pieces Move (Far)](https://freesound.org/people/JJTaynos/sounds/733932/) (JJTaynos, #733932), 14.368–14.461 sn, 200 ms'de | Creative Commons 0 |
| `illegal.wav` | Geçersiz hamle | [Chess_foley.mp3](https://freesound.org/people/Amatsuuu/sounds/629181/) (Amatsuuu, #629181), 3.128–3.360 sn | Creative Commons 0 |

Yukarıdaki dosyalar `sounds/packs/D/` altındadır; `illegal.wav` aynı dosya olarak `sounds/packs/A/` içinde de var (geçersiz hamle sesi her pakette oradan çalar). Aşağıdaki tablo `A`, `B`, `C` paketlerinin kaynaklarını gösterir; `tools/sesler/` betikleri bu üç paketi üretir.

## Kullanılan kaynaklar

| # | Başlık | Yapan | Sayfa | Lisans | Kayıt | Nereden ne kesildi |
|---|---|---|---|---|---|---|
| 467282 | Chess Pieces hitting wooden board.wav | XfiXy8 | https://freesound.org/people/XfiXy8/sounds/467282/ | Creative Commons 0 | Tam bir satranç takımının tahtaya düşürülmesi (yakın mikrofon). | A/win 0.020–0.440 sn; B/start 0.020–0.470 sn |
| 546121 | Board Start.mp3 | el_boss | https://freesound.org/people/el_boss/sounds/546121/ | Creative Commons 0 | Ahşap tahtaya taşların saçılması; bir satranç oyununun "tahta kuruldu" sesi olarak kaydedilmiş. | A/start 0.020–0.440 sn; C/win 0.020–0.470 sn |
| 555190 | Board Game Pieces.WAV | taure | https://freesound.org/people/taure/sounds/555190/ | Creative Commons 0 | Ahşap oyun taşları: kutuda sallanma, sonra tahtaya konma ve kaydırma. Yalnızca 54–119. saniyelerdeki tek tek konma tıkları kullanıldı. | B/move 91.931–92.041 sn; B/capture 110.570–110.690 sn; B/check 99.897–99.987 sn; B/check 116.565–116.675 sn; B/castle 104.053–104.163 sn; B/castle 101.847–101.967 sn; B/promote 118.449–118.519 sn; B/promote 54.388–54.468 sn; B/promote 91.931–92.051 sn; B/select 113.436–113.486 sn; B/found 116.565–116.655 sn; B/found 91.931–92.041 sn; B/win 118.449–118.529 sn; B/win 101.847–101.927 sn; B/win 91.931–92.051 sn; B/lose 101.847–101.967 sn; B/lose 104.053–104.153 sn; B/lose 113.436–113.516 sn; B/lose 116.565–116.645 sn; B/draw 99.897–99.997 sn; B/draw 99.897–100.007 sn |
| 569788 | Board game taps and clatter.WAV | taure | https://freesound.org/people/taure/sounds/569788/ | Creative Commons 0 | Ahşap bir taşla tahtaya tık tık vurma; sonra tahtanın atılması. Yalnızca baştaki tek vuruşlar kullanıldı. | C/move 22.265–22.385 sn; C/check 1.692–1.842 sn; C/castle 28.088–28.198 sn; C/castle 16.008–16.128 sn; C/promote 21.847–21.917 sn; C/promote 19.869–19.939 sn; C/promote 30.122–30.242 sn; C/select 1.949–2.004 sn; C/found 21.044–21.144 sn; C/found 22.265–22.375 sn; C/win 30.976–31.056 sn; C/win 38.514–38.594 sn; C/win 28.088–28.208 sn; C/draw 16.008–16.118 sn; C/draw 16.008–16.128 sn |
| 629181 | Chess_foley.mp3 | Amatsuuu | https://freesound.org/people/Amatsuuu/sounds/629181/ | Creative Commons 0 | Satranç taşlarının ahşap masaya ve tahtaya vurması (ağır, tok). | C/capture 0.749–0.919 sn; C/lose 0.749–0.889 sn |
| 629182 | Chess_foley_1.mp3 | Amatsuuu | https://freesound.org/people/Amatsuuu/sounds/629182/ | Creative Commons 0 | Satranç taşlarının birbirine çarpması: alma sesindeki "tak" katmanı buradan. | A/capture 14.330–14.420 sn; A/promote 23.424–23.534 sn; B/capture 25.017–25.097 sn; B/promote 25.017–25.117 sn; C/capture 27.013–27.093 sn |
| 707342 | Forcefully knocking over chess piece, with roll FINAL.wav | mht23SD | https://freesound.org/people/mht23SD/sounds/707342/ | Creative Commons 0 | Bir taşın devrilip tahtaya vurması ve hafifçe yuvarlanması (şahın devrilmesi). | A/lose 0.240–0.860 sn; C/lose 0.240–0.840 sn |
| 733927 | Chess Pieces Move (Close) | JJTaynos | https://freesound.org/people/JJTaynos/sounds/733927/ | Creative Commons 0 | Tahtada taş oynatma, yakın mikrofon. Kayıttaki nefes sesleri kullanılmadı: yalnızca 60–150 ms'lik temiz vuruşlar kesildi. | A/move 38.444–38.584 sn; A/check 30.133–30.242 sn; A/check 40.952–41.072 sn; A/promote 24.412–24.502 sn; A/promote 38.444–38.584 sn; A/select 18.639–18.699 sn; A/win 35.683–35.773 sn; A/win 38.444–38.584 sn |
| 733932 | Chess Pieces Move (Far) | JJTaynos | https://freesound.org/people/JJTaynos/sounds/733932/ | Creative Commons 0 | Tahtaya taş koyma, uzak mikrofon. Nefesler yine dışarıda bırakıldı. | A/capture 14.367–14.517 sn; A/castle 19.496–19.616 sn; A/castle 30.516–30.656 sn; A/promote 25.086–25.176 sn; A/found 57.507–57.607 sn; A/found 52.608–52.728 sn; A/win 19.496–19.586 sn; A/draw 30.516–30.636 sn; A/draw 30.516–30.656 sn |
| 849792 | Small Chess Set | IENBA | https://freesound.org/people/IENBA/sounds/849792/ | Creative Commons 0 | Küçük, hafif bir takımın ahşap yüzeye düşürülmesi. | B/win 13.150–13.600 sn; C/start 15.450–15.870 sn |

Ses dosyası olarak Freesound'un herkese açık önizlemesi (`cdn.freesound.org/previews/…-hq.mp3`) kullanıldı. Hepsi önce 44.1 kHz mono'ya çevrildi, sonra yukarıdaki aralıklar kesildi.

## Bakılıp kullanılmayanlar

Hepsi CC0'dı. Ses ya da kayıt niteliği yüzünden kullanılmadılar:

- 646781 *chess-piece-bounce* (pbimal): açıklamasına göre **plastik** taş; ahşap değil.
- 351518 *chess_move_on_alabaster* (mh2o): kaymaktaşı tahta ve taş; ahşap değil.
- 396705 *dragslide1* (ChaosEntertainment): kayma kısmı işlenmiş, düz bir gürültü bandı gibi; sondaki vuruş çok kısık (≈ −50 dB). Temiz bir "hamle" çıkmadı.
- 366065 *chess pieces.wav* (simone_ds): gürültü tabanı yüksek, kuyruğu uzun ve yankılı.
- 556387 (zachrau), 755250 (IENBA), 765866 (MattyCauldron), 801350 (Alnotreally), 371352 (Iamgiorgio), 475437 (o_ciz, satranç saati): gürültülü, çok kısık ya da diğerlerine göre daha az temiz.

## Nasıl işlendi

`tools/sesler/` içindeki betiklerle (`fetch.sh` indirir, `build.py` kurar). Her ses için:

1. Vuruşun başlangıcından 2 ms önce kesilir. Parça boyu 55–150 ms (`select` 50–60 ms; `start`, `win`, `lose` gibi birleşik sesler 0,2–0,8 sn).
2. 70–90 Hz yüksek geçiren süzgeç (uğultu ve nefesin alt kısmı gider). `select` 200 Hz–7 kHz arasına daraltılır, `629182`'deki tak katmanı 400–1000 Hz üstünden alınır.
3. 1,5 ms'lik giriş, parçanın son %45'ine kosinüs çıkış (fade-out).
4. Birleşik seslerde vuruşlar ms hassasiyetinde yerleştirilir (örn. rok: şah, 120–130 ms sonra kale).
5. Ses düzeyi: K ağırlıklı (EBU R128 süzgeci) **100 ms** pencerede en yüksek ses −20 LUFS'a getirilir, tepe en çok **−1 dBFS**. Tepe aşılırsa 1 ms ileri bakan bir sınırlayıcı en fazla 5 dB kısar. `select` bilerek 9 dB daha kısıktır (−29).
6. 16 bit PCM, mono, 44.1 kHz WAV (yalnızca `fmt ` ve `data` parçaları: Windows'taki `System.Media.SoundPlayer` bunu sorunsuz çalar). Her dosya 70 KB'ın altında.

**Neden −16 değil −20, neden 100 ms?** EBU'nun "short-term" penceresi 3 sn, "momentary" penceresi 400 ms. 100–150 ms'lik bir tık bu pencerelerin içinde sessizlikle ortalanır ve olduğundan çok kısık ölçülür. Tepesi −1 dBFS'teki temiz bir vuruş 400 ms'de ancak −23…−28 LUFS çıkar. −16'ya çekmek için 7–12 dB sınırlamak gerekirdi; bu da vuruşun "tak"ını ezerdi. Bunun yerine kulağın kısa sesleri topladığı süreye yakın 100 ms'lik bir pencere kullanıldı. Bütün olaylar −20'ye hizalandı ki birbirinin yanında aynı yükseklikte dursunlar. Her dosyanın ölçümü aşağıda; 400 ms'lik standart değer de var.

## Ölçümler

| Dosya | Süre | LUFS (100 ms) | LUFS (400 ms, momentary) | Tepe dBFS | Sınırlama dB |
|---|---|---|---|---|---|
| A/move.wav | 145 ms | -20.0 | -26.0 | -3.95 | 0.0 |
| A/capture.wav | 173 ms | -20.0 | -26.0 | -5.04 | 0.0 |
| A/check.wav | 220 ms | -20.1 | -25.2 | -1.0 | 0.1 |
| A/castle.wav | 275 ms | -20.0 | -23.6 | -2.9 | 0.0 |
| A/promote.wav | 295 ms | -20.0 | -25.7 | -1.87 | 0.0 |
| A/select.wav | 65 ms | -29.0 | -35.0 | -10.06 | 0.0 |
| A/start.wav | 425 ms | -20.0 | -24.0 | -5.96 | 0.0 |
| A/found.wav | 245 ms | -20.1 | -24.5 | -1.0 | 0.2 |
| A/win.wav | 755 ms | -20.0 | -23.4 | -3.95 | 0.0 |
| A/lose.wav | 625 ms | -22.8 | -28.6 | -1.0 | 3.8 |
| A/draw.wav | 315 ms | -20.0 | -23.0 | -3.91 | 0.0 |
| B/move.wav | 115 ms | -20.7 | -26.8 | -1.0 | 0.8 |
| B/capture.wav | 140 ms | -20.8 | -26.8 | -1.0 | 1.4 |
| B/check.wav | 195 ms | -21.0 | -27.0 | -1.0 | 1.1 |
| B/castle.wav | 245 ms | -21.8 | -25.7 | -1.0 | 2.0 |
| B/promote.wav | 255 ms | -20.3 | -26.3 | -1.0 | 0.4 |
| B/select.wav | 55 ms | -29.0 | -35.0 | -7.58 | 0.0 |
| B/start.wav | 455 ms | -20.0 | -23.0 | -5.73 | 0.0 |
| B/found.wav | 225 ms | -20.7 | -26.5 | -1.0 | 0.8 |
| B/win.wav | 755 ms | -20.7 | -24.5 | -1.0 | 0.8 |
| B/lose.wav | 455 ms | -21.8 | -27.3 | -1.0 | 2.0 |
| B/draw.wav | 275 ms | -21.2 | -24.2 | -1.0 | 1.2 |
| C/move.wav | 125 ms | -21.6 | -27.6 | -1.0 | 1.8 |
| C/capture.wav | 190 ms | -20.0 | -26.0 | -3.28 | 0.0 |
| C/check.wav | 155 ms | -21.7 | -27.7 | -1.0 | 1.8 |
| C/castle.wav | 255 ms | -20.2 | -25.6 | -1.0 | 0.3 |
| C/promote.wav | 265 ms | -20.0 | -24.3 | -2.18 | 0.0 |
| C/select.wav | 60 ms | -29.0 | -35.0 | -8.32 | 0.0 |
| C/start.wav | 425 ms | -20.0 | -25.0 | -7.66 | 0.0 |
| C/found.wav | 235 ms | -21.6 | -24.8 | -1.0 | 1.8 |
| C/win.wav | 775 ms | -20.2 | -24.8 | -1.0 | 0.3 |
| C/lose.wav | 755 ms | -20.0 | -25.3 | -3.54 | 0.0 |
| C/draw.wav | 295 ms | -21.4 | -24.4 | -1.0 | 1.6 |
