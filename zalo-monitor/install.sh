#!/bin/bash
echo "╔══════════════════════════════════════╗"
echo "║   ZALO MONITOR v2.0 - Cài đặt       ║"
echo "╚══════════════════════════════════════╝"
echo ""

# Install dependencies
echo "→ Cài đặt dependencies..."
npm install

# Create directories
echo "→ Tạo thư mục..."
mkdir -p browser-data secrets workspace

# Copy env
if [ ! -f .env ]; then
  cp .env.example .env
  echo "→ Tạo .env từ .env.example"
  echo "  ⚠️  Sửa .env: thêm ANTHROPIC_API_KEY"
else
  echo "→ .env đã tồn tại"
fi

echo ""
echo "╔══════════════════════════════════════╗"
echo "║   Hướng dẫn sử dụng:                ║"
echo "║                                      ║"
echo "║   1. Sửa .env (API key, tên Zalo)   ║"
echo "║   2. npm run login  (quét QR)        ║"
echo "║   3. npm start      (chạy bot)       ║"
echo "║                                      ║"
echo "║   Lệnh từ Zalo:                      ║"
echo "║   • Hỏi số liệu tài chính           ║"
echo "║   • Yêu cầu viết code/script         ║"
echo "║   • Kiểm tra monitor/cảnh báo        ║"
echo "║   • Chạy script đã tạo               ║"
echo "║   • Sửa code bot (self-modify)       ║"
echo "╚══════════════════════════════════════╝"
