#!/bin/bash
# Cài đặt Zalo-Claude Bot trên VPS Ubuntu/Debian

set -e
echo "=== Cài đặt Zalo-Claude Bot ==="

# 1. Cài Node.js 20
if ! command -v node &> /dev/null; then
  echo "[1/5] Cài Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
else
  echo "[1/5] Node.js đã có: $(node -v)"
fi

# 2. Cài dependencies cho Playwright
echo "[2/5] Cài dependencies hệ thống..."
sudo apt-get update
sudo apt-get install -y \
  libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 \
  libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 \
  libxrandr2 libgbm1 libpango-1.0-0 libcairo2 \
  libasound2 libxshmfence1 fonts-noto-color-emoji

# 3. Cài npm packages
echo "[3/5] Cài npm packages..."
npm install

# 4. Cài Playwright browsers
echo "[4/5] Cài Playwright Chromium..."
npx playwright install chromium

# 5. Tạo file .env
if [ ! -f .env ]; then
  cp .env.example .env
  echo "[5/5] Đã tạo file .env - CẦN SỬA API KEY!"
  echo ""
  echo "⚠️  Sửa file .env:"
  echo "   nano .env"
  echo "   - Điền ANTHROPIC_API_KEY"
  echo "   - Điền OWNER_ZALO_NAME"
else
  echo "[5/5] File .env đã tồn tại"
fi

# 6. Tạo systemd service
echo ""
echo "Tạo systemd service..."
WORK_DIR=$(pwd)
sudo tee /etc/systemd/system/zalo-bot.service > /dev/null << EOF
[Unit]
Description=Zalo Claude Bot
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
echo "=== CÀI ĐẶT XONG ==="
echo ""
echo "Các bước tiếp theo:"
echo "1. Sửa file .env:     nano .env"
echo "2. Đăng nhập Zalo:    npm run login"
echo "   (Quét QR trên điện thoại Zalo phụ)"
echo "3. Test thử:          npm start"
echo "4. Chạy nền 24/7:     sudo systemctl enable --now zalo-bot"
echo "5. Xem log:           sudo journalctl -u zalo-bot -f"
echo ""
