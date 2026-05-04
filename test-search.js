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
  await page.setExtraHTTPHeaders({ 'Accept-Language': 'zh-TW,zh;q=0.9' });
  await page.setViewport({ width: 1280, height: 720 });

  // Search near NTU (公館) for noodles
  const lat = 25.0158;
  const lng = 121.5319;
  const query = '拉麵';
  const url = `https://www.google.com/maps/search/${encodeURIComponent(query)}/@${lat},${lng},15z?hl=zh-TW&gl=US`;
  
  console.log("Navigating to:", url);
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(r => setTimeout(r, 5000));

  // Try to find result items
  const results = await page.evaluate(() => {
    // Google Maps search results use .Nv2PK or similar containers
    const items = document.querySelectorAll('.Nv2PK');
    if (items.length > 0) {
      return Array.from(items).slice(0, 5).map(item => {
        const name = item.querySelector('.qBF1Pd')?.textContent || '';
        const rating = item.querySelector('.MW4etd')?.textContent || '';
        const reviewCount = item.querySelector('.UY7F9')?.textContent || '';
        const type = item.querySelector('.W4Efsd:nth-child(1)')?.textContent || '';
        const address = item.querySelector('.W4Efsd:nth-child(2)')?.textContent || '';
        const link = item.querySelector('a.hfpxzc')?.getAttribute('href') || '';
        const img = item.querySelector('.FQ2IWe img')?.getAttribute('src') || '';
        return { name, rating, reviewCount, type, address, link, img };
      });
    }
    
    // Fallback: try other selectors
    const altItems = document.querySelectorAll('[jsaction*="mouseover:pane"]');
    return { itemCount: items.length, altCount: altItems.length, sample: document.querySelector('.m6QErb')?.innerHTML?.slice(0, 500) || 'none' };
  });

  console.log("Results:", JSON.stringify(results, null, 2));
  
  await page.screenshot({ path: 'search-debug.png' });
  await browser.close();
})();
