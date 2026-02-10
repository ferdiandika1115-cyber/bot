const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto('https://chat.deepseek.com');

  console.log('🔐 SILAKAN LOGIN DEEPSEEK');
  console.log('⏳ SETELAH CHAT DEEPSEEK TERBUKA, TUNGGU 30 DETIK');
  console.log('❌ JANGAN TUTUP BROWSER MANUAL');

  // tunggu sampai textarea chat muncul (tanda login sukses)
  await page.waitForSelector('textarea', { timeout: 120000 });

  // kasih waktu tambahan biar aman
  await page.waitForTimeout(30000);

  await context.storageState({ path: 'deepseek-session.json' });
  console.log('✅ SESSION TERSIMPAN (deepseek-session.json)');

  await browser.close();
})();
