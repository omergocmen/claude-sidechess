#!/bin/bash
# sidechess ses paketleri: kaynak kayıtları Freesound'dan indirir ve
# build.py'nin okuduğu 44.1 kHz mono float WAV'lara çevirir.
# Kullanım: bash tools/sesler/fetch.sh <boş-klasör>
# Sonra:    SIDECHESS_SRC=<klasör>/wav python3 tools/sesler/build.py <çıktı>
# Gerekenler: curl, ffmpeg; build.py için python3 + numpy scipy soundfile pyloudnorm.
# İndirilen dosyalar yalnızca veri olarak okunur, hiçbiri çalıştırılmaz.
set -euo pipefail
out="${1:?klasör ver}"
mkdir -p "$out/mp3" "$out/wav"
# Kimlik ve önizleme adresi. Hepsinin lisansı Creative Commons 0
# (sayfaları 2026-12-14'te tek tek kontrol edildi; bkz. sounds/packs/LICENSES.md).
while read -r id url; do
  [ -z "$id" ] && continue
  for i in $(seq 1 10); do
    code=$(curl -s -L -o "$out/mp3/$id.mp3" -w '%{http_code}' -A 'Mozilla/5.0' "$url") || code=0
    [ "$code" = 200 ] && break
    sleep 8 # Freesound hız sınırı
  done
  [ "$code" = 200 ] || { echo "indirilemedi: $id" >&2; exit 1; }
  ffmpeg -v error -y -i "$out/mp3/$id.mp3" -ac 1 -ar 44100 -c:a pcm_f32le "$out/wav/$id.wav"
  echo "tamam $id"
done <<'EOF'
467282 https://cdn.freesound.org/previews/467/467282_9895957-hq.mp3
546121 https://cdn.freesound.org/previews/546/546121_9129912-hq.mp3
555190 https://cdn.freesound.org/previews/555/555190_2940947-hq.mp3
569788 https://cdn.freesound.org/previews/569/569788_2940947-hq.mp3
629181 https://cdn.freesound.org/previews/629/629181_13772767-hq.mp3
629182 https://cdn.freesound.org/previews/629/629182_13772767-hq.mp3
707342 https://cdn.freesound.org/previews/707/707342_15272986-hq.mp3
733927 https://cdn.freesound.org/previews/733/733927_15803939-hq.mp3
733932 https://cdn.freesound.org/previews/733/733932_15803939-hq.mp3
849792 https://cdn.freesound.org/previews/849/849792_9616576-hq.mp3
EOF
