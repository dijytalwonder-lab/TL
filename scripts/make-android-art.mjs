// Draws the Android app icon + splash (SVG -> PNG via headless Chrome over a pipe, no network port) into android/app/src/main/res.
// Re-run after changing the art:  node scripts/make-android-art.mjs
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
const RES = path.resolve('android/app/src/main/res');
const INK = '#4a3a2c';

// a tiny floating diorama: green plate, cosy house, tree, sun and a heart (432 x 432 design space)
const ART = `
  <ellipse cx="216" cy="372" rx="120" ry="22" fill="#000" opacity="0.14"/>
  <g stroke="${INK}" stroke-width="6" stroke-linejoin="round">
    <polygon points="76,290 216,350 216,376 76,316" fill="#8a6a4a"/>
    <polygon points="216,350 356,290 356,316 216,376" fill="#6e533a"/>
    <polygon points="216,230 356,290 216,350 76,290" fill="#86c95e"/>
    <polygon points="120,288 180,262 240,288 180,314" fill="#d9d3c6" stroke-width="4"/>
    <polygon points="146,232 146,284 190,306 190,254" fill="#f6ead2"/>
    <polygon points="190,254 190,306 236,284 236,232" fill="#e2cfa8"/>
    <polygon points="140,236 190,206 242,236 190,262" fill="#d4574e"/>
    <polygon points="140,236 190,262 190,278 140,252" fill="#b8443d" stroke-width="3"/>
    <polygon points="190,262 242,236 242,252 190,278" fill="#a03a35" stroke-width="3"/>
    <rect x="160" y="276" width="14" height="24" rx="3" transform="skewY(26) translate(0 -88)" fill="#8a6038" stroke-width="3"/>
    <rect x="208" y="262" width="16" height="14" rx="2" fill="#9ad7f2" stroke-width="3" transform="skewY(-26) translate(0 143)"/>
    <circle cx="288" cy="270" r="30" fill="#62b846"/>
    <circle cx="276" cy="258" r="12" fill="#8ad468" stroke="none"/>
    <rect x="283" y="290" width="10" height="26" rx="3" fill="#8a6038" transform="translate(0 -4)"/>
    <circle cx="290" cy="248" r="5" fill="#ff6b9a" stroke="none"/><circle cx="302" cy="268" r="5" fill="#ffd23f" stroke="none"/>
  </g>
  <g>
    <circle cx="332" cy="112" r="40" fill="#ffd23f" opacity="0.35"/>
    <circle cx="332" cy="112" r="28" fill="#ffd23f" stroke="${INK}" stroke-width="6"/>
    <path d="M108 128 q-6 -26 22 -26 q8 -20 34 -10 q26 -6 28 20 q20 2 16 20 h-92 q-14 0 -8 -4 z" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round" transform="scale(0.8) translate(30 30)"/>
    <path d="M190 190 c-14 -20 -42 -4 -22 18 l22 22 l22 -22 c20 -22 -8 -38 -22 -18 z" fill="#ff6b8a" stroke="${INK}" stroke-width="6" stroke-linejoin="round" transform="translate(0 -52) scale(1)"/>
  </g>`;

const BG = '<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ec8f0"/><stop offset="0.65" stop-color="#cfeaf8"/><stop offset="1" stop-color="#fff0cf"/></linearGradient></defs>';
const page$ = (inner) => `<!doctype html><html><body style="margin:0;background:transparent">${inner}</body></html>`;
const svgDoc = (w, h, body, vb = '0 0 432 432') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}">${body}</svg>`;

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', pipe: true, args: ['--no-first-run'] });
const page = await browser.newPage();
async function render(html, w, h, file, transparent = true) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.setContent(html);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, omitBackground: transparent, clip: { x: 0, y: 0, width: w, height: h } });
}
const dens = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] };
for (const [d, [legacy, fg]] of Object.entries(dens)) {
  const dir = path.join(RES, `mipmap-${d}`);
  await render(page$(svgDoc(fg, fg, `<g transform="translate(216 216) scale(0.6) translate(-216 -222)">${ART}</g>`)), fg, fg, path.join(dir, 'ic_launcher_foreground.png'));
  const tile = (round) => svgDoc(legacy, legacy, `${BG}<clipPath id="c">${round ? '<circle cx="216" cy="216" r="216"/>' : '<rect width="432" height="432" rx="96"/>'}</clipPath><g clip-path="url(#c)"><rect width="432" height="432" fill="url(#bg)"/><g transform="translate(216 216) scale(0.95) translate(-216 -226)">${ART}</g></g>`);
  await render(page$(tile(false)), legacy, legacy, path.join(dir, 'ic_launcher.png'));
  await render(page$(tile(true)), legacy, legacy, path.join(dir, 'ic_launcher_round.png'));
}
fs.writeFileSync(path.join(RES, 'values/ic_launcher_background.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#A9DAF3</color>\n</resources>\n');
const pngSize = (f) => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const splashFiles = fs.readdirSync(RES).filter((d) => d.startsWith('drawable')).map((d) => path.join(RES, d, 'splash.png')).filter((f) => fs.existsSync(f));
for (const f of splashFiles) {
  const [w, h] = pngSize(f);
  const s = Math.min(w, h) * 0.55;
  const body = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd0f2"/><stop offset="0.6" stop-color="#d4eefb"/><stop offset="1" stop-color="#fff2d2"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>
    <svg x="${(w - s) / 2}" y="${h / 2 - s * 0.62}" width="${s}" height="${s}" viewBox="0 0 432 432">${ART}</svg>
    <text x="${w / 2}" y="${h / 2 + s * 0.52}" text-anchor="middle" font-family="'Arial Rounded MT Bold','Trebuchet MS','Segoe UI',sans-serif" font-weight="900" font-size="${s * 0.2}" fill="#fff" stroke="#e0803c" stroke-width="${s * 0.035}" paint-order="stroke" letter-spacing="${s * 0.012}">TINY LIFE</text>
    <text x="${w / 2}" y="${h / 2 + s * 0.52 + s * 0.12}" text-anchor="middle" font-family="'Trebuchet MS','Segoe UI',sans-serif" font-weight="700" font-size="${s * 0.06}" fill="#4a3a2c" letter-spacing="${s * 0.01}">A WHOLE LIFE IN A MINIATURE WORLD</text>`;
  await render(page$(svgDoc(w, h, body, `0 0 ${w} ${h}`)), w, h, f, false);
}
await browser.close();
console.log('icons + splash written:', splashFiles.length, 'splash files');
