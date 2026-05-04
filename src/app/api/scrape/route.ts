import { NextResponse } from 'next/server';
import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import chromium from '@sparticuz/chromium';
import { Review, analyzeReviews } from '@/lib/analyzer';
import { prisma } from '@/lib/db';

// Initialize stealth plugin
puppeteer.use(StealthPlugin());

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { url, maxReviews = 50 } = body;

    if (!url || (!url.includes('google.com/maps') && !url.includes('maps.app.goo.gl'))) {
      return NextResponse.json({ error: 'Invalid Google Maps URL. Please use a full google.com/maps URL or a maps.app.goo.gl short link.' }, { status: 400 });
    }

    const isLocal = process.env.NODE_ENV === 'development';
    
    let executablePath: string | null = null;
    if (isLocal) {
      executablePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    } else {
      executablePath = await chromium.executablePath();
    }

    const browser = await puppeteer.launch({
      args: isLocal ? ['--no-sandbox', '--disable-setuid-sandbox'] : chromium.args,
      defaultViewport: { width: 1280, height: 720 },
      executablePath: executablePath || undefined,
      headless: true,
    });

    const page = await browser.newPage();
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'zh-TW,zh;q=0.9' });
    await page.setViewport({ width: 1280, height: 720 });
    
    console.log(`Navigating to: ${url}`);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });

    // Wait for shortlink redirect to settle
    await new Promise(r => setTimeout(r, 3000));
    
    // Bypass regional login restrictions and strip problematic parameters
    let currentUrl = page.url();
    try {
      const parsedUrl = new URL(currentUrl);
      
      // Strip parameters that can trigger login
      parsedUrl.searchParams.delete('authuser');
      parsedUrl.searchParams.delete('rclk');
      
      // Always ensure hl=zh-TW and gl=US are present
      const needsHl = !parsedUrl.searchParams.has('hl');
      const needsGl = !parsedUrl.searchParams.has('gl');
      
      if (needsHl || needsGl) {
        parsedUrl.searchParams.set('hl', 'zh-TW');
        parsedUrl.searchParams.set('gl', 'US');
        const newUrl = parsedUrl.toString();
        console.log(`Bypassing login wall via region override: ${newUrl.slice(0, 120)}...`);
        await page.goto(newUrl, { waitUntil: 'networkidle2', timeout: 60000 });
        await new Promise(r => setTimeout(r, 3000));
      } else {
        // If no redirect override needed, just wait for network idle
        await page.waitForNetworkIdle({ timeout: 5000 }).catch(() => {});
      }
    } catch (e) {
      console.log("Error parsing URL, proceeding with original:", e);
      await page.waitForNetworkIdle({ timeout: 5000 }).catch(() => {});
    }

    // Handle potential cookie consent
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

    // Wait for the place details panel to fully render
    console.log("Waiting for place details panel...");
    try {
      await page.waitForSelector('.DUwDvf, .lMbq3e, .qBF1Pd', { timeout: 10000 });
      console.log("Place details panel found.");
    } catch (e) {
      console.log("Place details panel not found, proceeding anyway...");
    }
    await new Promise(r => setTimeout(r, 2000));

    // Debug: log page URL and visible text
    const debugInfo = await page.evaluate(() => {
      const bodyText = document.body.innerText.slice(0, 500);
      const allButtons = Array.from(document.querySelectorAll('button, div[role="tab"]'))
        .map(b => (b as HTMLElement).innerText.trim())
        .filter(t => t.length > 0 && t.length < 50);
      
      // Try to extract store name
      const storeName = document.querySelector('.DUwDvf, .lMbq3e')?.textContent?.trim() || 
                        document.querySelector('h1')?.textContent?.trim() || '';
                        
      return { url: location.href, bodyText, buttons: allButtons.slice(0, 30), storeName };
    });
    console.log("Current URL:", debugInfo.url.slice(0, 120));
    console.log("Store Name found:", debugInfo.storeName);
    console.log("Buttons found:", debugInfo.buttons.join(' | '));

    const storeName = debugInfo.storeName;

    // Save debug screenshot
    try {
      await page.screenshot({ path: 'debug-api-scrape.png' });
    } catch (e) {}

    // Try to click the "Reviews" tab if available
    try {
      console.log("Attempting to find and click reviews tab...");

      const tabClicked = await page.evaluate(() => {
        // Find any clickable that contains "評論" or "Reviews"
        const clickables = Array.from(document.querySelectorAll('button, div[role="tab"], span, div'));
        
        // Priority 1: Exact match on button/tab
        for (const el of clickables) {
          const tag = el.tagName.toLowerCase();
          const role = el.getAttribute('role');
          const isContainer = tag === 'button' || role === 'tab' || role === 'button';
          if (!isContainer) continue;

          const text = (el as HTMLElement).innerText || '';
          if (text.trim() === '評論' || text.trim() === 'Reviews') {
            (el as HTMLElement).click();
            return { clicked: true, method: 'exact-container', text: text.trim() };
          }
        }

        // Priority 2: Leaf node match
        for (const el of clickables) {
          if (el.children.length > 0) continue;
          const text = (el.textContent || '').trim();
          if (text === '評論' || text === 'Reviews') {
            (el as HTMLElement).click();
            // Also try to click parent just in case
            if (el.parentElement) (el.parentElement as HTMLElement).click();
            return { clicked: true, method: 'leaf-node', text };
          }
        }
        
        return { clicked: false };
      });
      
      console.log("Tab click result:", JSON.stringify(tabClicked));
      
      if (tabClicked.clicked) {
        console.log("Reviews tab clicked. Waiting for content to load...");
        await new Promise(r => setTimeout(r, 5000));
      } else {
        console.log("Reviews tab not found. Trying fallback: scrolling to reviews section...");
        await page.evaluate(() => {
          const mainPanel = document.querySelector('.m6QErb.DxyBCb, [role="main"]');
          if (mainPanel) {
            mainPanel.scrollTop = mainPanel.scrollHeight;
          } else {
            window.scrollBy(0, 1000);
          }
        });
        await new Promise(r => setTimeout(r, 3000));
      }
    } catch (e) {
      console.log("Error during tab click:", e);
    }

    // Wait for reviews to load with more patience
    try {
      console.log("Waiting for review elements...");
      // Try multiple possible review selectors
      const reviewSelector = await Promise.race([
        page.waitForSelector('.jftiEf', { timeout: 20000 }).then(() => '.jftiEf'),
        page.waitForSelector('[jsaction*="pane.review.click"]', { timeout: 20000 }).then(() => '[jsaction*="pane.review.click"]'),
        page.waitForSelector('.wiI7pd', { timeout: 20000 }).then(() => '.wiI7pd')
      ]).catch(() => null);

      if (reviewSelector) {
        console.log(`Found review elements using selector: ${reviewSelector}`);
      } else {
        console.log("Timeout waiting for reviews specifically, trying to extract whatever is on page...");
      }
    } catch (e) {
      console.log("Timed out waiting for reviews.");
    }

    // Scroll to load more reviews
    let lastReviewCount = 0;
    let iterationsWithoutNewReviews = 0;

    console.log("Scrolling to load reviews...");

    for (let i = 0; i < 15; i++) { // Max 15 scroll attempts
      await page.evaluate(() => {
        // Find the scrollable container for reviews
        const containers = Array.from(document.querySelectorAll('.m6QErb'));
        const reviewContainer = containers.find(el => el.scrollHeight > el.clientHeight);
        if (reviewContainer) {
          reviewContainer.scrollTop = reviewContainer.scrollHeight;
        } else {
          window.scrollBy(0, 2000);
        }
      });

      await new Promise(r => setTimeout(r, 2000));
      
      const currentCount = await page.evaluate(() => document.querySelectorAll('.jftiEf, .wiI7pd').length);
      console.log(`Currently loaded elements: ${currentCount}`);
      
      if (currentCount >= maxReviews) break;
      if (currentCount === lastReviewCount) {
        iterationsWithoutNewReviews++;
      } else {
        iterationsWithoutNewReviews = 0;
      }
      if (iterationsWithoutNewReviews >= 3) break;
      lastReviewCount = currentCount;
    }

    // Extract data with more robust selectors
    const finalReviews: Review[] = await page.evaluate((max: number) => {
      const els = Array.from(document.querySelectorAll('.jftiEf, [jsaction*="pane.review.click"]')).slice(0, max);
      return els.map(el => {
        const username = el.querySelector('.d4r55, .XEoc4b')?.textContent?.trim() || 'Unknown User';
        const ratingAria = el.querySelector('.kvMYJc')?.getAttribute('aria-label') || '';
        const stars = parseInt(ratingAria.split(' ')[0], 10) || 
                      el.querySelectorAll('.active').length || 0; // Fallback for stars
        const time = el.querySelector('.rsqaWe, .DU9u9b')?.textContent?.trim() || '';
        const text = el.querySelector('.wiI7pd, .MyEned')?.textContent?.trim() || '';
        
        const images: string[] = [];
        el.querySelectorAll('button.Tya61d, img.k9S7ve').forEach(imgEl => {
          if (imgEl.tagName === 'IMG') {
            const src = (imgEl as HTMLImageElement).src;
            if (src) images.push(src);
          } else {
            const style = imgEl.getAttribute('style') || '';
            if (style.includes('background-image')) {
              const match = style.match(/url\("([^"]+)"\)/);
              if (match && match[1]) images.push(match[1]);
            }
          }
        });

        return { username, stars, time, text, images };
      }).filter(r => r.username !== 'Unknown User' || r.text.length > 0);
    }, maxReviews);

    await browser.close();

    // Analyze reviews
    const analysis = analyzeReviews(finalReviews);

    // Save to database
    try {
      await prisma.storeAnalysis.create({
        data: {
          storeName: storeName || 'Unknown Store',
          url,
          score: analysis.score,
          riskLevel: analysis.riskLevel,
          totalReviews: analysis.stats.totalReviews,
          averageRating: analysis.stats.averageRating,
          reviews: {
            create: finalReviews.map(r => ({
              username: r.username,
              stars: r.stars,
              time: r.time,
              text: r.text,
              images: r.images.join(','),
            })),
          },
        },
      });
    } catch (dbError) {
      console.error("Failed to save to database:", dbError);
    }

    return NextResponse.json({ reviews: finalReviews, analysis });
  } catch (error: any) {
    console.error("Scraping error:", error);
    return NextResponse.json({ error: error.message || 'An error occurred while scraping' }, { status: 500 });
  }
}
