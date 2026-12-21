/**
 * Playwright captures: Sound toggle layout at desktop 1280×720 and mobile 390×844.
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
  await page.waitForTimeout(400);
  const btn = page.locator('#btn-sound');
  await expectVisible(btn);
  const box = await btn.boundingBox();
  if (!box || box.width < 8 || box.height < 8) {
    throw new Error(`Sound button missing/too small in ${outName}`);
  }
  // Leave unmuted for the shot so the default "Sound" chip is visible in the HUD.
  const label = await btn.innerText();
  if (!/Sound/i.test(label)) throw new Error(`Unexpected sound label: ${label}`);
  // Sanity: button must sit in the top HUD, not overlapping joysticks.
  if (box.y > height * 0.25) {
    throw new Error(`Sound button not in HUD (y=${box.y}) for ${outName}`);
  }
  await page.screenshot({ path: join(OUT, outName), type: 'png' });
  // Also exercise mute toggle once without failing the shot.
  await btn.click();
  await page.waitForTimeout(80);
  await context.close();
  console.log('Wrote', outName, 'btn=', label, 'box=', box);
}

async function expectVisible(locator) {
  const visible = await locator.isVisible();
  if (!visible) throw new Error('Sound button not visible');
}

async function main() {
  const { server, port } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  try {
    await shot(browser, port, {
      width: 1280,
      height: 720,
      isMobile: false,
      outName: 'cube2048-desktop-audio.png',
    });
    await shot(browser, port, {
      width: 390,
      height: 844,
      isMobile: true,
      outName: 'cube2048-mobile-audio.png',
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
