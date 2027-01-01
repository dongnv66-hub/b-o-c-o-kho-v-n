const { chromium } = require('playwright');
const path = require('path');
require('dotenv').config();

const DATA_DIR = process.env.BROWSER_DATA_DIR || './browser-data';

async function login() {
  console.log('=== ĐĂNG NHẬP ZALO WEB ===\n');
  console.log('Mở trình duyệt... Anh quét QR code trên điện thoại Zalo phụ.\n');

  const browser = await chromium.launchPersistentContext(
    path.resolve(DATA_DIR),
    {
      headless: false,
      viewport: { width: 1280, height: 800 },
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    }
  );

  const page = browser.pages()[0] || await browser.newPage();
  await page.goto('https://chat.zalo.me/', { waitUntil: 'networkidle' });

  console.log('Đã mở Zalo Web. Hãy quét QR code bằng điện thoại.');
  console.log('Sau khi đăng nhập thành công, nhấn Ctrl+C để đóng.\n');
  console.log('Browser state sẽ được lưu tự động.\n');

  await page.waitForSelector('[data-id]', { timeout: 300000 });
  console.log('\n✅ Đăng nhập thành công! State đã lưu vào:', DATA_DIR);
  console.log('Bây giờ chạy: npm start\n');

  await browser.close();
}

login().catch(e => {
  console.error('Lỗi:', e.message);
  process.exit(1);
});
