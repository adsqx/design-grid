import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const { server, url } = await serve();
try {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', console.error);
    await page.goto(url);
    const rows = await page.evaluate(() => window.runBenchmark());
    console.log('Chromium ' + browser.version() + ' / 1280×800 / 30 audits / 24 idle frames');
    console.table(rows);
    if (rows.at(-1).idleReads !== 0) throw new Error('Unexpected layout reads at rest');
  } finally { await browser.close(); }
} finally { server.close(); }
