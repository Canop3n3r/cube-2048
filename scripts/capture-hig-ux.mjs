/**
 * Playwright HIG UX captures + touch-target / overflow assertions.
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

async function assertTouchTargets(page) {
  const ids = ['#hud-brand', '#btn-sound', '#btn-undo', '#btn-new'];
  for (const sel of ids) {
    const box = await page.locator(sel).boundingBox();
    if (!box) throw new Error(`Missing ${sel}`);
    if (box.height < 44 - 0.5 || box.width < 44 - 0.5) {
      throw new Error(`${sel} touch target too small: ${JSON.stringify(box)}`);
    }
  }
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      bodyScrollWidth: document.body.scrollWidth,
    };
  });
  if (overflow.scrollWidth > overflow.clientWidth + 1) {
    throw new Error(`Horizontal overflow: ${JSON.stringify(overflow)}`);
  }
}

async function shot(browser, port, { width, height, isMobile, outName, assertTargets }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: isMobile ? 2 : 1,
    hasTouch: isMobile,
    isMobile,
  });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/cube-2048/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  // Ensure boot loader is gone
  await page.waitForSelector('#boot-loader.hidden, body.booted', { timeout: 5000 }).catch(() => {});
  if (assertTargets) await assertTouchTargets(page);
  await page.screenshot({ path: join(OUT, outName), type: 'png' });
  console.log('Wrote', outName);
  await context.close();
}

async function main() {
  const { server, port } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  try {
    await shot(browser, port, {
      width: 1280,
      height: 800,
      isMobile: false,
      outName: 'cube2048-hig-desktop-34.png',
      assertTargets: true,
    });
    await shot(browser, port, {
      width: 390,
      height: 844,
      isMobile: true,
      outName: 'cube2048-hig-mobile-portrait.png',
      assertTargets: true,
    });
    await shot(browser, port, {
      width: 844,
      height: 390,
      isMobile: true,
      outName: 'cube2048-hig-mobile-landscape.png',
      assertTargets: true,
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
