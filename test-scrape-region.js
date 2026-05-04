const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  
  // Set US locale to bypass potential TW-specific anonymous viewing restrictions
  await page.setExtraHTTPHeaders({
    'Accept-Language': 'en-US,en;q=0.9'
  });
  await page.setViewport({ width: 1280, height: 720 });
  
  // Append hl=en and gl=US to the redirect URL or navigate directly
  console.log("Navigating...");
  await page.goto('https://maps.app.goo.gl/kTGCbqDDZ1k95aBDA', { waitUntil: 'networkidle2', timeout: 60000 });
  
  await new Promise(r => setTimeout(r, 3000));
  
  let currentUrl = page.url();
  console.log("Redirected URL:", currentUrl);
  
  if (!currentUrl.includes('hl=')) {
    const newUrl = currentUrl + (currentUrl.includes('?') ? '&' : '?') + 'hl=en&gl=US';
    console.log("Navigating to forced US region:", newUrl);
    await page.goto(newUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise(r => setTimeout(r, 4000));
  }
  
  console.log("Final URL:", page.url());
  
  const buttonTexts = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('button, div[role="tab"]')).map(b => (b.innerText || '').trim()).filter(t => t.length > 0);
  });
  
  console.log("Buttons:", buttonTexts.slice(0, 30));
  
  await browser.close();
})();
