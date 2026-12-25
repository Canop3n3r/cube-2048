/**
 * Playwright captures: 2048³ brand in the HUD at mobile 390×844 and desktop 1280×800.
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

async function shot(browser, port, { width, height, isMobile, outName }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: isMobile ? 2 : 1,
    hasTouch: isMobile,
    isMobile,
  });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/cube-2048/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);

  const title = await page.title();
  if (title !== '2048³') throw new Error(`Unexpected <title>: ${title}`);

  const brand = page.locator('.hud-brand');
  const text = (await brand.innerText()).replace(/\s+/g, '');
  if (text !== '2048³' && text !== '20483') {
    // innerText may flatten <sup>3</sup> to "20483" — require the superscript node.
    const hasSup = await brand.locator('sup').count();
    if (hasSup < 1) throw new Error(`Brand missing <sup>: "${text}"`);
    const sup = await brand.locator('sup').innerText();
    if (sup.trim() !== '3') throw new Error(`Unexpected superscript: "${sup}"`);
  } else if (text === '20483') {
    const hasSup = await brand.locator('sup').count();
    if (hasSup < 1) throw new Error('Brand flattened without <sup> element');
  }

  const box = await brand.boundingBox();
  if (!box || box.y > 80) throw new Error(`Brand not in header: ${JSON.stringify(box)}`);

  await page.screenshot({ path: join(OUT, outName), type: 'png' });
  await context.close();
  console.log('Wrote', outName, 'title=', title, 'brand=', text, 'box=', box);
}

async function main() {
  const { server, port } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  try {
    await shot(browser, port, {
      width: 390,
      height: 844,
      isMobile: true,
      outName: 'cube2048-brand-mobile-2048cubed.png',
    });
    await shot(browser, port, {
      width: 1280,
      height: 800,
      isMobile: false,
      outName: 'cube2048-brand-desktop-2048cubed.png',
    });
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
