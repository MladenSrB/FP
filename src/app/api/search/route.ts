import { NextResponse } from 'next/server';
import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import chromium from '@sparticuz/chromium';

// @ts-ignore
puppeteer.use(StealthPlugin());

export interface SearchResult {
  name: string;
  rating: string;
  type: string;
  address: string;
  url: string;
  thumbnail: string;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { query, lat, lng } = body;

    if (!query || !lat || !lng) {
      return NextResponse.json(
        { error: '請提供搜尋關鍵字和定位資訊。' },
        { status: 400 }
      );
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

    const searchUrl = `https://www.google.com/maps/search/${encodeURIComponent(query)}/@${lat},${lng},15z?hl=zh-TW&gl=US`;

    console.log(`[Search API] Navigating to: ${searchUrl}`);
    await page.goto(searchUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise(r => setTimeout(r, 4000));

    // Extract search results
    const results: SearchResult[] = await page.evaluate(() => {
      const items = document.querySelectorAll('.Nv2PK');
      return Array.from(items).slice(0, 20).map(item => {
        const name = item.querySelector('.qBF1Pd')?.textContent?.trim() || '';
        const rating = item.querySelector('.MW4etd')?.textContent?.trim() || '';
        const typeAndAddr = item.querySelector('.W4Efsd')?.textContent?.trim() || '';
        const addressLine = item.querySelectorAll('.W4Efsd');
        const type = addressLine[0]?.textContent?.trim() || '';
        const address = addressLine[1]?.textContent?.trim() || '';
        const link = item.querySelector('a.hfpxzc')?.getAttribute('href') || '';
        const img = item.querySelector('.FQ2IWe img')?.getAttribute('src') || '';

        return {
          name,
          rating,
          type,
          address,
          url: link,
          thumbnail: img,
        };
      }).filter(r => r.name.length > 0);
    });

    await browser.close();

    console.log(`[Search API] Found ${results.length} results`);
    return NextResponse.json({ results });
  } catch (error: any) {
    console.error('[Search API] Error:', error);
    return NextResponse.json(
      { error: error.message || '搜尋時發生錯誤' },
      { status: 500 }
    );
  }
}
