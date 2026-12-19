/**
 * Playwright capture: mid-merge VFX at 390×844 for Visual QA.
 * Seeds boards with high-value merges + multi-merge combos.
 */
import { chromium } from 'playwright';
import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { extname, join } from 'path';

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = join(ROOT, 'dist');
const OUT = '/opt/cursor/artifacts';
const W = 390;
const H = 844;

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

function indexOf(x, y, z) {
  return x + y * 4 + z * 16;
}

function emptyBoard() {
  return new Array(64).fill(0);
}

/** Identity quat [x,y,z,w] — screen Right → local +X for predictable merges. */
const IDENTITY = [0, 0, 0, 1];
/** Free non-snap orientation used to prove swipe never snaps the cube. */
const TILTED = (() => {
  const x = 0.12;
  const y = 0.28;
  const z = -0.08;
  const w = 0.95;
  const n = Math.hypot(x, y, z, w);
  return [x / n, y / n, z / n, w / n];
})();

function savePayload(board, orientation, score = 0) {
  return JSON.stringify({
    version: 2,
    board,
    score,
    best: Math.max(score, 2048),
    orientation,
    won: false,
    keepPlaying: false,
  });
}

/** Tier-3 + combo: several 32+32 → 64 merges on ArrowRight (+X). */
function boardCombo64() {
  const b = emptyBoard();
  // Lines along X at various Y/Z
  for (const [y, z] of [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
  ]) {
    b[indexOf(0, y, z)] = 32;
    b[indexOf(1, y, z)] = 32;
  }
  return b;
}

/** Tier-4/5: 128+128 and 256+256 for big celebration. */
function boardHighTier() {
  const b = emptyBoard();
  b[indexOf(0, 0, 0)] = 128;
  b[indexOf(1, 0, 0)] = 128;
  b[indexOf(0, 1, 0)] = 256;
  b[indexOf(1, 1, 0)] = 256;
  b[indexOf(0, 2, 0)] = 512;
  b[indexOf(1, 2, 0)] = 512;
  return b;
}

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

async function seedAndSwipe(page, port, board, orientation, outName) {
  const payload = savePayload(board, orientation, 9000);
  await page.addInitScript((raw) => {
    localStorage.setItem('cube2048:v1', raw);
    localStorage.setItem('cube2048:best', '9000');
  }, payload);

  await page.goto(`http://127.0.0.1:${port}/cube-2048/`, {
    waitUntil: 'networkidle',
  });
  await page.waitForTimeout(500);

  await page.screenshot({
    path: join(OUT, outName.replace('.png', '-before.png')),
    type: 'png',
  });

  // Kick compress via keyboard (ArrowRight → +X on identity / near-identity)
  await page.keyboard.press('ArrowRight');
  // Mid-merge: path trails + VFX fire ~196ms into 280ms slide
  await page.waitForTimeout(230);
  await page.screenshot({ path: join(OUT, outName), type: 'png' });
  await page.waitForTimeout(500);
  await page.screenshot({
    path: join(OUT, outName.replace('.png', '-after.png')),
    type: 'png',
  });

  // Prove swipe did not snap orientation back to a discrete pose.
  const stored = await page.evaluate(() => localStorage.getItem('cube2048:v1'));
  const parsed = JSON.parse(stored);
  return parsed.orientation;
}

async function main() {
  const { server, port } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 2,
  });

  try {
    const page = await context.newPage();
    const o1 = await seedAndSwipe(
      page,
      port,
      boardCombo64(),
      IDENTITY,
      'cube2048-merge-combo64-mid.png',
    );
    console.log('combo64 orientation after swipe', o1);
    await page.close();

    const page2 = await context.newPage();
    const o2 = await seedAndSwipe(
      page2,
      port,
      boardHighTier(),
      IDENTITY,
      'cube2048-merge-tier256-mid.png',
    );
    console.log('tier256 orientation after swipe', o2);
    await page2.close();

    // Orientation-stability visual: tilted free quat must survive a swipe.
    const page3 = await context.newPage();
    const o3 = await seedAndSwipe(
      page3,
      port,
      boardCombo64(),
      TILTED,
      'cube2048-merge-tilted-no-snap-mid.png',
    );
    const dot =
      o3[0] * TILTED[0] + o3[1] * TILTED[1] + o3[2] * TILTED[2] + o3[3] * TILTED[3];
    console.log('tilted orientation after swipe', o3, 'dot', dot);
    if (Math.abs(dot) < 0.97) {
      throw new Error(`Orientation snapped or drifted too far (dot=${dot})`);
    }
    await page3.close();

    console.log('Captured merge FX screenshots to', OUT);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
