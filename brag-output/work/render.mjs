import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire('d:\\Propcinity\\package.json');
const { chromium } = require('playwright');

const COMP_DIR = path.resolve('d:\\Propcinity\\brag-output\\composition');
const WORK_DIR = path.resolve('d:\\Propcinity\\brag-output\\work');
const OUT_DIR = path.resolve('d:\\Propcinity\\brag-output');
const FFMPEG = 'C:\\Users\\Dishant\\.gemini\\antigravity\\brain\\ec485d84-33f2-4b2a-be37-61f75a67717b\\scratch\\tools\\node_modules\\ffmpeg-static\\ffmpeg.exe';

const FPS = 30;
const DURATION = 60.0;
const TOTAL_FRAMES = Math.round(DURATION * FPS); // 1800

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.join(rootDir, rel);
      if (!fullPath.startsWith(rootDir) || !fs.existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function runStills(page) {
  const stillsDir = path.join(WORK_DIR, 'stills');
  fs.mkdirSync(stillsDir, { recursive: true });

  // Settled stills for all 8 scenes + exact mid-transition boundary stills
  const shots = [
    { name: '01_hook_settled.png', t: 4.10 },
    { name: '01b_wipe_mid.png', t: 5.42 },
    { name: '02_brand_settled.png', t: 9.80 },
    { name: '03_brief_clicking.png', t: 16.45 },
    { name: '03b_brief_done.png', t: 19.20 },
    { name: '04_dossier_settled.png', t: 28.60 },
    { name: '04b_trans_4_to_5.png', t: 29.46 },
    { name: '05_compare_loan_settled.png', t: 37.10 },
    { name: '06_ai_advisor_settled.png', t: 44.60 },
    { name: '07_investors_settled.png', t: 52.20 },
    { name: '08_outro_settled.png', t: 57.80 },
  ];

  const t0 = Date.now();
  for (const s of shots) {
    await page.evaluate((ts) => window.renderFrame(ts), s.t);
    await page.screenshot({ path: path.join(stillsDir, s.name), type: 'png' });
  }
  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`Captured ${shots.length} stills in ${elapsed}s -> ${stillsDir}`);
}

async function runRender(browser, url) {
  const wavPath = path.join(WORK_DIR, 'soundtrack.wav');
  const outMp4 = path.join(OUT_DIR, 'brag.mp4');

  const WORKERS = 4;
  const pages = [];
  for (let w = 0; w < WORKERS; w++) {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      await window.initComposition();
      await Promise.all(Array.from(document.images).map((img) => img.decode().catch(() => {})));
    });
    pages.push({ context, page });
  }

  const ff = spawn(FFMPEG, [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-framerate', String(FPS),
    '-i', 'pipe:0',
    '-i', wavPath,
    '-map', '0:v:0',
    '-map', '1:a:0',
    '-c:v', 'libx264',
    '-crf', '18',
    '-preset', 'medium',
    '-pix_fmt', 'yuv420p',
    '-r', String(FPS),
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '48000',
    '-shortest',
    '-movflags', '+faststart',
    outMp4,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });

  const ffDone = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
  });

  const t0 = Date.now();
  try {
    for (let base = 0; base < TOTAL_FRAMES; base += WORKERS) {
      const batchSize = Math.min(WORKERS, TOTAL_FRAMES - base);
      const buffers = await Promise.all(
        Array.from({ length: batchSize }, async (_, idx) => {
          const f = base + idx;
          const ts = f / FPS;
          const page = pages[idx].page;
          await page.evaluate((sec) => window.renderFrame(sec), ts);
          return page.screenshot({ type: 'png' });
        })
      );
      for (const buf of buffers) {
        if (!ff.stdin.write(buf)) {
          await new Promise((res) => ff.stdin.once('drain', res));
        }
      }
      const doneCount = base + batchSize;
      if (doneCount % 200 === 0 || doneCount === TOTAL_FRAMES) {
        const pct = ((doneCount / TOTAL_FRAMES) * 100).toFixed(1);
        const secElapsed = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`Rendered ${doneCount}/${TOTAL_FRAMES} frames (${pct}%) in ${secElapsed}s`);
      }
    }
  } finally {
    for (const p of pages) {
      await p.context.close();
    }
  }
  ff.stdin.end();
  await ffDone;
  console.log(`Rendered full video -> ${outMp4}`);
}

async function main() {
  const mode = process.argv.includes('--render') ? 'render' : 'stills';
  const { server, url } = await startStaticServer(COMP_DIR);
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      await window.initComposition();
      // Wait for all images to decode
      await Promise.all(Array.from(document.images).map((img) => img.decode().catch(() => {})));
    });

    // Verify fonts loaded
    const loadedFonts = await page.evaluate(() =>
      Array.from(document.fonts).filter((f) => f.status === 'loaded').map((f) => f.family)
    );
    console.log('Loaded font families:', Array.from(new Set(loadedFonts)).join(', '));

    if (mode === 'stills') {
      await runStills(page);
    } else {
      await context.close();
      await runRender(browser, url);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
