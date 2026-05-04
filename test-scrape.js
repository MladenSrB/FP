const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());
const fs = require('fs');

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  
  await page.goto('https://maps.app.goo.gl/kTGCbqDDZ1k95aBDA', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 5000));
  
  console.log("Current URL:", page.url());
  
  // Try to click the rating container
  const clicked = await page.evaluate(() => {
    const ratingContainer = document.querySelector('.F7nice') || document.querySelector('.skqShb');
    if (ratingContainer) {
      ratingContainer.click();
      return true;
    }
    return false;
  });
  
  console.log("Clicked rating container:", clicked);
  
  await new Promise(r => setTimeout(r, 4000)); // wait for panel to open
  
  console.log("Taking screenshot...");
  await page.screenshot({ path: 'debug2.png' });
  const content = await page.content();
  fs.writeFileSync('debug2.html', content);
  
  await browser.close();
})();
