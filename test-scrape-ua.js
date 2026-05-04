const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1280,720', '--lang=zh-TW,zh;q=0.9']
  });
  const page = await browser.newPage();
  await page.setExtraHTTPHeaders({
    'Accept-Language': 'zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7'
  });
  await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36');
  await page.setViewport({ width: 1280, height: 720 });
  
  await page.goto('https://maps.app.goo.gl/kTGCbqDDZ1k95aBDA', { waitUntil: 'networkidle2', timeout: 60000 });
  
  // Wait a bit to ensure it settles
  await new Promise(r => setTimeout(r, 5000));
  
  console.log("Current URL:", page.url());
  
  // Dump all button texts to see what's available
  const buttonTexts = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('button, div[role="tab"]')).map(b => (b.innerText || '').trim()).filter(t => t.length > 0);
  });
  
  console.log("Buttons:", buttonTexts.slice(0, 30));
  
  await browser.close();
})();
