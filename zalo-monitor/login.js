const { chromium } = require('playwright');
const path = require('path');
require('dotenv').config();

const DATA_DIR = process.env.BROWSER_DATA_DIR || './browser-data';

async function login() {
  console.log('╔══════════════════════════════════════╗');
  console.log('║   ZALO MONITOR - Đăng nhập nick phụ  ║');
  console.log('╚══════════════════════════════════════╝\n');
  console.log('Mở trình duyệt... Quét QR code bằng Zalo nick phụ.\n');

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

  console.log('Đã mở Zalo Web. Quét QR bằng nick Zalo phụ.');
  console.log('Sau khi đăng nhập, nhấn Ctrl+C.\n');

  await page.waitForSelector('[data-id]', { timeout: 300000 });
  console.log('\n✓ Đăng nhập thành công! State lưu tại:', DATA_DIR);
  console.log('Chạy: npm start\n');

  await browser.close();
}

login().catch(e => {
  console.error('Lỗi:', e.message);
  process.exit(1);
});
