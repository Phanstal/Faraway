import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const outDir = fileURLToPath(new URL('../snapshots/', import.meta.url));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = normalize(join(root, decodeURIComponent(path)));
  if (!file.startsWith(normalize(root))) {
    response.writeHead(403).end('forbidden');
    return;
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404).end('not found');
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
await mkdir(outDir, { recursive: true });

const browser = await launchBrowser();
const shots = [];

async function launchBrowser() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM,
    // Local cache fallbacks so the script also runs without `playwright install`.
    process.platform === 'win32'
      ? 'C:\\Users\\JXKJ\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe'
      : undefined,
  ].filter(Boolean);

  try {
    return await chromium.launch();
  } catch (error) {
    for (const executablePath of candidates) {
      try {
        return await chromium.launch({ executablePath });
      } catch {
        // try the next candidate
      }
    }
    throw error;
  }
}

async function surfaceShot({ name, width, height, surface, selector, prepare }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.goto(`${origin}/index.html?surface=${surface}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  if (prepare) await prepare(page);
  await page.waitForTimeout(450);
  const target = selector ? page.locator(selector) : page;
  await target.screenshot({ path: join(outDir, `${name}.png`) });
  const box = await target.boundingBox();
  shots.push({ name, width: box?.width ?? 0, height: box?.height ?? 0 });
  await context.close();
}

await surfaceShot({
  name: 'window-timer-idle',
  width: 460,
  height: 700,
  surface: 'window',
  selector: '.app-window',
});

await surfaceShot({
  name: 'window-timer-running',
  width: 460,
  height: 700,
  surface: 'window',
  selector: '.app-window',
  prepare: async (page) => {
    await page.getByRole('button', { name: 'Code', exact: true }).click();
    await page.getByRole('button', { name: 'Start session' }).click();
    await page.waitForTimeout(2200);
  },
});

await surfaceShot({
  name: 'window-statistics-daily',
  width: 460,
  height: 700,
  surface: 'window',
  selector: '.app-window',
  prepare: async (page) => {
    await page.getByRole('button', { name: 'Statistics' }).click();
  },
});

await surfaceShot({
  name: 'window-statistics-weekly',
  width: 460,
  height: 700,
  surface: 'window',
  selector: '.app-window',
  prepare: async (page) => {
    await page.getByRole('button', { name: 'Statistics' }).click();
    await page.getByRole('button', { name: 'Weekly', exact: true }).click();
  },
});

await surfaceShot({
  name: 'window-settings',
  width: 460,
  height: 700,
  surface: 'window',
  selector: '.app-window',
  prepare: async (page) => {
    await page.getByRole('button', { name: 'Settings' }).click();
  },
});

await surfaceShot({
  name: 'popover-idle',
  width: 360,
  height: 640,
  surface: 'popover',
  selector: '.popover',
});

await surfaceShot({
  name: 'popover-window-hidden',
  width: 360,
  height: 640,
  surface: 'popover',
  selector: '.popover',
  prepare: async (page) => {
    // Same path the native host uses when the window is collapsed.
    await page.evaluate(() => window.__faraway.action('windowHidden'));
  },
});

await surfaceShot({
  name: 'rest-prompt',
  width: 1280,
  height: 820,
  surface: 'rest',
  selector: '.rest-card',
});

await surfaceShot({
  name: 'rest-countdown',
  width: 1280,
  height: 820,
  surface: 'rest',
  selector: '.rest-card',
  prepare: async (page) => {
    await page.getByRole('button', { name: 'Start 20-second eye break' }).click();
    await page.waitForTimeout(1200);
  },
});

await browser.close();
server.close();

console.log(JSON.stringify({ origin, shots }, null, 2));
