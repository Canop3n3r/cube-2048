/**
 * Playwright: win-target tooltip on desktop hover + mobile tap.
 */
import { chromium } from 'playwright';
import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { extname, join } from 'path';

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = join(ROOT, 'dist');
const OUT = '/opt/cursor/artifacts';

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      let url = req.url?.split('?')[0] ?? '/';
      if (url.startsWith('/cube-2048')) url = url.slice('/cube-2048'.length) || '/';
      if (url === '/') url = '/index.html';
      const file = join(DIST, url);
      if (!file.startsWith(DIST) || !existsSync(file)) {
        res.writeHead(404);
        res.end('missing');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port });
    });
  });
}

async function assertTooltip(page) {
  const tip = page.locator('#win-tooltip');
  await tip.waitFor({ state: 'visible', timeout: 3000 });
  const text = await tip.innerText();
  if (!text.includes('8,589,934,592')) {
    throw new Error(`Tooltip missing win target: "${text}"`);
  }
  if (text.includes('^')) throw new Error(`Tooltip contains caret: "${text}"`);
  const box = await tip.boundingBox();
  if (!box) throw new Error('Tooltip has no box');
  const vp = page.viewportSize();
  if (box.x < -1 || box.x + box.width > vp.width + 1) {
    throw new Error(`Tooltip clips horizontally: ${JSON.stringify(box)} vp=${vp.width}`);
  }
  return text;
}

async function main() {
  const { server, port } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  try {
    // Desktop hover
    {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: 1,
        hasTouch: false,
        isMobile: false,
      });
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:${port}/cube-2048/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      await page.locator('#hud-brand').hover();
      await page.waitForTimeout(150);
      const text = await assertTooltip(page);
      await page.screenshot({
        path: join(OUT, 'cube2048-win-tooltip-desktop.png'),
        type: 'png',
      });
      console.log('desktop', text);
      await context.close();
    }

    // Mobile tap
    {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:${port}/cube-2048/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      await page.locator('#hud-brand').tap();
      await page.waitForTimeout(150);
      const text = await assertTooltip(page);
      await page.screenshot({
        path: join(OUT, 'cube2048-win-tooltip-mobile.png'),
        type: 'png',
      });
      console.log('mobile', text);
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
