import puppeteer from 'puppeteer-extra';
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
import fs from 'fs/promises';

// Initialize stealth plugin
const stealth = StealthPlugin();
puppeteer.use(stealth);

const url = process.argv[2];
const maxReviews = parseInt(process.argv[3]) || 50;

if (!url) {
  console.error("Usage: node scripts/manual_scrape.mjs <google-maps-url> [max-reviews]");
  process.exit(1);
}

// You might need to adjust this path based on your OS.
// MacOS default path:
const executablePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// Windows default path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
// Linux default path: '/usr/bin/google-chrome'

async function run() {
  console.log(`Starting manual stealth scrape for: ${url}`);
  console.log(`Targeting max ${maxReviews} reviews...`);

  try {
    const browser = await puppeteer.launch({
      executablePath,
      headless: false, // Run non-headless so you can see it and solve captchas if needed
      defaultViewport: null,
      args: ['--start-maximized', '--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    
    console.log(`Navigating to: ${url}`);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });

    // Wait for shortlink redirect to settle
    await new Promise(r => setTimeout(r, 3000));
    
    // Bypass regional login restrictions by forcing US region and ZH language
    const currentUrl = page.url();
    if (!currentUrl.includes('hl=')) {
      const separator = currentUrl.includes('?') ? '&' : '?';
      const newUrl = `${currentUrl}${separator}hl=zh-TW&gl=US`;
      console.log(`Bypassing login wall via region override (ZH): ${newUrl}`);
      await page.goto(newUrl, { waitUntil: 'networkidle2', timeout: 60000 });
      await new Promise(r => setTimeout(r, 3000));
    } else {
      await page.waitForNetworkIdle({ timeout: 5000 }).catch(() => {});
    }

    console.log("Checking for cookie consent...");
    try {
      await page.evaluate(() => {
        const consentButtons = Array.from(document.querySelectorAll('button'));
        const acceptButton = consentButtons.find(btn => 
          btn.innerText.includes('Accept all') || 
          btn.innerText.includes('全部接受') || 
          btn.innerText.includes('我同意')
        );
        if (acceptButton) acceptButton.click();
      });
      await new Promise(r => setTimeout(r, 2000));
    } catch (e) {
      // ignore consent errors
    }

    // Try to click the "Reviews" tab if available
    try {
      console.log("Searching for reviews tab...");
      const tabClicked = await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll('button, div[role="tab"]'));
        const reviewButton = buttons.find(btn => {
          const text = (btn as HTMLElement).innerText || '';
          return (text.includes('Reviews') || text.includes('評論')) && !text.includes('Write');
        });
        if (reviewButton) {
          (reviewButton as HTMLElement).click();
          return true;
        }
        return false;
      });
      
      if (tabClicked) {
        console.log("Found and clicked reviews tab.");
        await new Promise(r => setTimeout(r, 4000));
      } else {
        console.log("Reviews tab button not found, it might be already open.");
      }
    } catch (e) {
      console.log("Error during tab detection:", e);
    }

    // Wait for reviews to load
    try {
      console.log("Waiting for review elements (.jftiEf)...");
      await page.waitForSelector('.jftiEf', { timeout: 15000 });
      console.log("Found review elements!");
    } catch (e) {
      console.log("Selector .jftiEf not found. Attempting a scroll to trigger load...");
      await page.evaluate(() => window.scrollBy(0, 1000));
      try {
        await page.waitForSelector('.jftiEf', { timeout: 10000 });
        console.log("Found review elements after manual scroll!");
      } catch (e2) {
        console.error("Still could not find review elements. Please check the browser window manually.");
        await new Promise(r => setTimeout(r, 10000));
        await browser.close();
        return;
      }
    }

    // Scroll to load more reviews
    let reviewsData = [];
    let lastCount = 0;
    let sameCount = 0;

    console.log("Scrolling to load reviews...");

    while (reviewsData.length < maxReviews && sameCount < 5) {
      await page.evaluate(() => {
        const reviews = document.querySelectorAll('.jftiEf');
        if (reviews.length > 0) {
          // Find the actual scrollable container
          let target = reviews[0].parentElement;
          while (target && target.tagName !== 'BODY') {
            const style = window.getComputedStyle(target);
            const overflow = style.getPropertyValue('overflow-y');
            if (overflow === 'auto' || overflow === 'scroll' || target.scrollHeight > target.clientHeight) {
              target.scrollTop = target.scrollHeight;
              break;
            }
            target = target.parentElement;
          }
        } else {
          // Fallback scroll
          window.scrollBy(0, 1000);
        }
      });

      await new Promise(r => setTimeout(r, 2000));
      
      const elementsCount = await page.evaluate(() => document.querySelectorAll('.jftiEf').length);
      console.log(`Loaded ${elementsCount} reviews...`);
      
      if (elementsCount === lastCount) {
        sameCount++;
      } else {
        sameCount = 0;
      }
      lastCount = elementsCount;

      if (elementsCount >= maxReviews) break;
    }

    console.log("Extracting review data...");

    // Extract data
    reviewsData = await page.evaluate((max) => {
      const els = Array.from(document.querySelectorAll('.jftiEf')).slice(0, max);
      return els.map(el => {
        const username = el.querySelector('.d4r55')?.textContent?.trim() || 'Unknown User';
        const ratingAria = el.querySelector('.kvMYJc')?.getAttribute('aria-label') || '0';
        const stars = parseInt(ratingAria.split(' ')[0], 10) || 0;
        const time = el.querySelector('.rsqaWe')?.textContent?.trim() || '';
        const text = el.querySelector('.wiI7pd')?.textContent?.trim() || '';
        
        const images = [];
        el.querySelectorAll('button.Tya61d').forEach(btn => {
          const style = btn.getAttribute('style') || '';
          if (style.includes('background-image')) {
            const match = style.match(/url\("([^"]+)"\)/);
            if (match && match[1]) images.push(match[1]);
          }
        });

        return { username, stars, time, text, images };
      });
    }, maxReviews);

    console.log(`Successfully extracted ${reviewsData.length} reviews.`);

    const filename = `scraped_reviews_${Date.now()}.json`;
    await fs.writeFile(filename, JSON.stringify(reviewsData, null, 2));
    console.log(`Saved reviews to ${filename}`);

    await browser.close();
    console.log("Done!");
    
  } catch (error) {
    console.error("Scraping error:", error);
  }
}

run();
