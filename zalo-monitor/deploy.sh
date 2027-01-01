#!/bin/bash
set -e

echo "╔════════════════════════════════════════════╗"
echo "║   ZALO MONITOR v2.0 - Deploy to VPS        ║"
echo "╚════════════════════════════════════════════╝"
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
  echo "❌ Node.js chưa cài. Cài đặt..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
echo "✓ Node.js $(node --version)"

# Check PM2
if ! command -v pm2 &> /dev/null; then
  echo "→ Cài PM2..."
  sudo npm install -g pm2
fi
echo "✓ PM2 installed"

# Install Playwright system deps
echo "→ Cài Playwright dependencies..."
npx playwright install-deps chromium 2>/dev/null || true
npx playwright install chromium 2>/dev/null || true

# Install npm dependencies
echo "→ Cài npm dependencies..."
npm install --production

# Create directories
mkdir -p browser-data secrets workspace logs

# Setup .env
if [ ! -f .env ]; then
  cp .env.example .env
  echo ""
  echo "⚠️  CẦN CẤU HÌNH .env:"
  echo "   1. ANTHROPIC_API_KEY=sk-ant-xxxxx"
  echo "   2. OWNER_ZALO_NAME=Nguyễn Văn Đồng"
  echo ""
  echo "Sửa .env rồi chạy lại script này."
  exit 0
fi

# Check API key
if grep -q "sk-ant-xxxxx" .env; then
  echo ""
  echo "⚠️  Chưa cấu hình ANTHROPIC_API_KEY trong .env"
  echo "   Sửa .env rồi chạy lại."
  exit 0
fi

echo ""
echo "╔════════════════════════════════════════════╗"
echo "║   BƯỚC TIẾP THEO                           ║"
echo "╠════════════════════════════════════════════╣"
echo "║                                            ║"
echo "║   1. Đăng nhập Zalo (cần màn hình):        ║"
echo "║      npm run login                          ║"
echo "║      → Quét QR bằng Zalo nick phụ           ║"
echo "║                                            ║"
echo "║   2. Chạy bot:                              ║"
echo "║      pm2 start ecosystem.config.js          ║"
echo "║                                            ║"
echo "║   3. Xem log:                               ║"
echo "║      pm2 logs zalo-monitor                  ║"
echo "║                                            ║"
echo "║   4. Auto-start khi reboot:                 ║"
echo "║      pm2 startup && pm2 save                ║"
echo "║                                            ║"
echo "╚════════════════════════════════════════════╝"
