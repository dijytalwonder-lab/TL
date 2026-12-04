// Headless Chrome helper (pipe transport = no network port, no server).
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const OUT = process.env.TL_SHOTS || path.join(HERE, 'shots');
fs.mkdirSync(OUT, { recursive: true });
export const PLAY = 'file:///' + path.resolve(HERE, '../../dist-web/play.html').split(path.sep).join('/').replace(/ /g, '%20');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ w = 844, h = 390, dpr = 1, mobile = true, extraArgs = [] } = {}) {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: 'new', pipe: true,
    // the real GPU by default: with the software renderer (TL_ANGLE=swiftshader) the game crawls at 3-6 fps and Chrome 158 stops delivering animation frames altogether after a time skip
    args: ['--use-gl=angle', '--use-angle=' + (process.env.TL_ANGLE || 'd3d11'), '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--no-first-run', `--window-size=${w},${h}`, ...extraArgs]
  });
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  page.on('requestfailed', (r) => logs.push('[requestfailed] ' + r.url()));
  const shot = async (name) => { const p = path.join(OUT, name + '.png'); await page.screenshot({ path: p }); console.log('shot', p); return p; };
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  return { browser, page, logs, shot, ev, sleep };
}
export async function boot(t, { wait = 2500 } = {}) {
  await t.page.goto(PLAY, { waitUntil: 'load' });
  await t.page.waitForFunction(() => window.__stage === 'ready', { timeout: 30000 }).catch(() => {});
  await sleep(wait);
  const err = await t.ev(() => { const e = document.getElementById('errlog'); return e ? e.textContent : ''; });
  if (err) console.log('ERRLOG:', err);
}
export function report(t) { console.log('--- console ---'); console.log(t.logs.length ? t.logs.join('\n') : '(none)'); }
