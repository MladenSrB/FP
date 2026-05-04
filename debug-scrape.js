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
  await page.setViewport({ width: 1280, height: 900 });

  // Step 1: Navigate to short URL
  const url = 'https://maps.app.goo.gl/kTGCbqDDZ1k95aBDA';
  console.log('Step 1: Navigating to', url);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 3000));
  console.log('  Redirected to:', page.url());
  await page.screenshot({ path: 'debug-step1.png' });

  // Step 2: Apply region bypass
  const currentUrl = page.url();
  const sep = currentUrl.includes('?') ? '&' : '?';
  const newUrl = `${currentUrl}${sep}hl=zh-TW&gl=US`;
  console.log('Step 2: Region bypass ->', newUrl.slice(0, 100) + '...');
  await page.goto(newUrl, { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(r => setTimeout(r, 4000));
  await page.screenshot({ path: 'debug-step2.png' });

  // Step 3: Check what's on the page
  const pageState = await page.evaluate(() => {
    const allText = document.body.innerText.slice(0, 2000);
    const tabs = Array.from(document.querySelectorAll('button, div[role="tab"]'))
      .map(b => ({ text: b.innerText.trim(), tag: b.tagName, role: b.getAttribute('role'), ariaLabel: b.getAttribute('aria-label') }))
      .filter(b => b.text.length > 0 && b.text.length < 50);
    
    // Check for login wall
    const hasLoginWall = allText.includes('登入') && allText.includes('受限');
    
    // Check for reviews
    const reviewElements = document.querySelectorAll('.jftiEf');
    const reviewTexts = document.querySelectorAll('.wiI7pd');
    
    return {
      hasLoginWall,
      tabs: tabs.slice(0, 20),
      reviewElementCount: reviewElements.length,
      reviewTextCount: reviewTexts.length,
      textSnippet: allText.slice(0, 500)
    };
  });
  
  console.log('Step 3: Page state:');
  console.log('  Login wall?', pageState.hasLoginWall);
  console.log('  Review elements (.jftiEf):', pageState.reviewElementCount);
  console.log('  Review texts (.wiI7pd):', pageState.reviewTextCount);
  console.log('  Tabs:', pageState.tabs.map(t => t.text).join(' | '));
  console.log('  Text snippet:', pageState.textSnippet.slice(0, 200));

  // Step 4: Try clicking reviews tab
  console.log('Step 4: Clicking reviews tab...');
  const clicked = await page.evaluate(() => {
    const allClickable = Array.from(document.querySelectorAll('button, div[role="tab"]'));
    for (const el of allClickable) {
      const text = el.innerText.trim();
      const aria = el.getAttribute('aria-label') || '';
      if ((text === '評論' || aria.includes('評論') || text === 'Reviews') && !text.includes('寫')) {
        el.click();
        return { clicked: true, text, aria };
      }
    }
    return { clicked: false };
  });
  console.log('  Result:', clicked);
  
  await new Promise(r => setTimeout(r, 5000));
  await page.screenshot({ path: 'debug-step4.png' });

  // Step 5: Check for reviews after clicking
  const afterClick = await page.evaluate(() => {
    const reviewElements = document.querySelectorAll('.jftiEf');
    const reviewTexts = document.querySelectorAll('.wiI7pd');
    
    // Also look for any scrollable container
    const scrollContainers = Array.from(document.querySelectorAll('.m6QErb')).map(el => ({
      ariaLabel: el.getAttribute('aria-label') || '',
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      childCount: el.children.length
    }));
    
    // Get first review text if any
    const firstReview = reviewTexts.length > 0 ? reviewTexts[0].textContent?.slice(0, 100) : null;
    
    return {
      reviewElementCount: reviewElements.length,
      reviewTextCount: reviewTexts.length,
      scrollContainers,
      firstReview
    };
  });
  
  console.log('Step 5: After clicking reviews:');
  console.log('  Review elements:', afterClick.reviewElementCount);
  console.log('  Review texts:', afterClick.reviewTextCount);
  console.log('  Scroll containers:', afterClick.scrollContainers);
  console.log('  First review:', afterClick.firstReview);

  // Step 6: If reviews found, try scrolling
  if (afterClick.reviewElementCount > 0 || afterClick.reviewTextCount > 0) {
    console.log('Step 6: Scrolling to load more...');
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => {
        const containers = Array.from(document.querySelectorAll('.m6QErb'));
        const reviewContainer = containers.find(el => el.scrollHeight > el.clientHeight);
        if (reviewContainer) reviewContainer.scrollTop = reviewContainer.scrollHeight;
      });
      await new Promise(r => setTimeout(r, 2000));
      const count = await page.evaluate(() => document.querySelectorAll('.jftiEf').length);
      console.log(`  Scroll ${i+1}: ${count} reviews`);
    }
    await page.screenshot({ path: 'debug-step6.png' });
  } else {
    console.log('Step 6: NO REVIEWS FOUND. Dumping page HTML...');
    // Get the side panel HTML
    const panelHtml = await page.evaluate(() => {
      const panel = document.querySelector('.bJzME') || document.querySelector('[role="main"]');
      return panel ? panel.innerHTML.slice(0, 3000) : 'NO PANEL FOUND';
    });
    console.log(panelHtml.slice(0, 1000));
    await page.screenshot({ path: 'debug-step6-noreview.png' });
  }

  await browser.close();
  console.log('\nDone. Check debug-step*.png for screenshots.');
})();
