#!/usr/bin/env bash
# Installs the sidechess leaderboard as a systemd service on port 8787.
# Run as root on the server, next to leaderboard.js:
#   bash install.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
APP=/opt/sidechess
DATA=/var/lib/sidechess
PORT="${PORT:-8787}"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js yok, kuruluyor…"
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update -y && apt-get install -y nodejs
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y nodejs
  elif command -v yum >/dev/null 2>&1; then
    yum install -y nodejs
  else
    echo "Node.js kurulamadı: paket yöneticisi bulunamadı." >&2
    exit 1
  fi
fi

MAJOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if [ "$MAJOR" -lt 14 ]; then
  echo "Node.js $(node -v 2>/dev/null) çok eski; en az 14 gerekli. https://nodejs.org/en/download adresinden güncelleyin." >&2
  exit 1
fi

id -u sidechess >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin sidechess
mkdir -p "$APP" "$DATA"
install -m 0644 "$HERE/leaderboard.js" "$APP/leaderboard.js"
# node may be a link into /root (nvm), which the service cannot see:
# the service runs its own copy of the binary.
install -m 0755 "$(readlink -f "$(command -v node)")" "$APP/node"
chown -R sidechess:sidechess "$DATA"

cat > /etc/systemd/system/sidechess.service <<EOF
[Unit]
Description=sidechess leaderboard
After=network.target

[Service]
User=sidechess
Environment=PORT=$PORT
Environment=DATA=$DATA
ExecStart=$APP/node $APP/leaderboard.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=$DATA
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now sidechess
systemctl restart sidechess

if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow "$PORT"/tcp
fi
if command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
  firewall-cmd --permanent --add-port="$PORT"/tcp && firewall-cmd --reload
fi

sleep 2
curl -fsS "http://127.0.0.1:$PORT/v1/health" && echo && echo "sidechess sıralama sunucusu çalışıyor: port $PORT"
