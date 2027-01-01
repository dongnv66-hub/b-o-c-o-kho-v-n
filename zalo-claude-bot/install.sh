#!/bin/bash
set -e
echo "=== Cai dat Zalo-Claude Bot v2 ==="

# 1. Node.js 20
if ! command -v node &> /dev/null; then
  echo "[1/6] Cai Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
else
  echo "[1/6] Node.js da co: $(node -v)"
fi

# 2. System dependencies cho Playwright
echo "[2/6] Cai dependencies he thong..."
sudo apt-get update
sudo apt-get install -y \
  libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 \
  libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 \
  libxrandr2 libgbm1 libpango-1.0-0 libcairo2 \
  libasound2 libxshmfence1 fonts-noto-color-emoji

# 3. npm packages
echo "[3/6] Cai npm packages..."
npm install

# 4. Playwright Chromium
echo "[4/6] Cai Playwright Chromium..."
npx playwright install chromium

# 5. Tao thu muc secrets
echo "[5/6] Tao thu muc..."
mkdir -p secrets browser-data

# 6. .env
if [ ! -f .env ]; then
  cp .env.example .env
  echo "[6/6] Da tao file .env"
else
  echo "[6/6] File .env da ton tai"
fi

# Tao systemd service
echo ""
echo "Tao systemd service..."
WORK_DIR=$(pwd)
sudo tee /etc/systemd/system/zalo-bot.service > /dev/null << EOF
[Unit]
Description=Zalo Claude Bot v2
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$WORK_DIR
ExecStart=/usr/bin/node bot.js
Restart=always
RestartSec=10
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload

echo ""
echo "=== CAI DAT XONG ==="
echo ""
echo "Cac buoc tiep theo:"
echo "1. Sua file .env:           nano .env"
echo "   - Dien ANTHROPIC_API_KEY"
echo "   - Dien OWNER_ZALO_NAME"
echo ""
echo "2. Google Sheets (tuy chon):"
echo "   - Tao Service Account: console.cloud.google.com"
echo "   - Bat Google Sheets API + Google Drive API"
echo "   - Tai JSON key -> secrets/service_account.json"
echo "   - Share cac Google Sheets cho email service account"
echo ""
echo "3. Dang nhap Zalo:          npm run login"
echo "   (Quet QR tren dien thoai Zalo phu)"
echo ""
echo "4. Test thu:                npm start"
echo "5. Chay nen 24/7:           sudo systemctl enable --now zalo-bot"
echo "6. Xem log:                 sudo journalctl -u zalo-bot -f"
echo ""
