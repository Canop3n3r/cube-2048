/**
 * Capture populated boards proving rear tiles show through glass faces.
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

/** 4×4×4 board with several depth stacks so rear tiles sit behind front ones. */
function depthDemoPayload() {
  const SIZE = 4;
  const board = Array(64).fill(0);
  const idx = (x, y, z) => x + y * SIZE + z * SIZE * SIZE;
  // Stacks along Z (into the camera with default ¾ view)
  board[idx(1, 1, 0)] = 2;
  board[idx(1, 1, 1)] = 4;
  board[idx(1, 1, 2)] = 8;
  board[idx(1, 1, 3)] = 16;

  board[idx(2, 2, 0)] = 4;
  board[idx(2, 2, 1)] = 8;
  board[idx(2, 2, 2)] = 16;
  board[idx(2, 2, 3)] = 32;

  board[idx(0, 2, 0)] = 2;
  board[idx(0, 2, 2)] = 4;
  board[idx(0, 2, 3)] = 8;

  board[idx(3, 0, 0)] = 2;
  board[idx(3, 0, 1)] = 2;
  board[idx(3, 1, 2)] = 4;
  board[idx(2, 0, 3)] = 8;

  return {
    version: 2,
    board,
    score: 240,
    best: 240,
    // Slight yaw so stacks aren't perfectly edge-on
    orientation: [0, 0.08, 0, 0.997],
    won: false,
    keepPlaying: false,
  };
}

async function shot(browser, port, { width, height, isMobile, outName }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: isMobile ? 2 : 1,
    hasTouch: isMobile,
    isMobile,
  });
  const page = await context.newPage();
  await page.addInitScript((payload) => {
    localStorage.setItem('cube2048:v1', JSON.stringify(payload));
    localStorage.setItem('cube2048:best', String(payload.best));
  }, depthDemoPayload());
  await page.goto(`http://127.0.0.1:${port}/cube-2048/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#boot-loader.hidden, body.booted', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(900);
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
      outName: 'cube2048-translucent-desktop.png',
    });
    await shot(browser, port, {
      width: 390,
      height: 844,
      isMobile: true,
      outName: 'cube2048-translucent-mobile-portrait.png',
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
