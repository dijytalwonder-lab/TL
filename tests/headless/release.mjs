// QA for the build that actually ships (dist/, the one copied into the app): it boots, has NO test handles, shows no error card on a healthy start,
// a real error shows the friendly card with a working Restart, and the Android project carries the release settings.  Run after `npm run build`.
import path from 'node:path';
import fs from 'node:fs';
import { launch, sleep } from './lib.mjs';

const dist = path.resolve('dist');
let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const js = [], css = [];
html = html.replace(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/, (m, p) => { js.push(p); return ''; });
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)">/, (m, p) => { css.push(p); return ''; });
const code = fs.readFileSync(path.join(dist, js[0]), 'utf8');
const style = css.map((p) => fs.readFileSync(path.join(dist, p), 'utf8').replace(/url\(\.\//g, 'url(./assets/')).join('\n');
// file:// pages may not load module files, so the shipped bundle is inlined into a temporary page next to its assets (removed again below)
html = html.replace('</head>', () => '<style>\n' + style + '\n</style></head>').replace('</body>', () => '<script type="module">\n' + code.replace(/<\/script>/g, '<\\/script>') + '\n</script></body>');
const tmp = path.join(dist, '_release_check.html');
fs.writeFileSync(tmp, html);

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x) : ''); } };
const t = await launch({ w: 900, h: 420 });
try {
  const url = 'file:///' + tmp.split(path.sep).join('/').replace(/ /g, '%20');
  const ready = async () => { await t.page.waitForFunction(() => window.__stage === 'ready', { timeout: 60000 }).catch(() => {}); await sleep(3000); };
  const state = () => t.ev(() => ({ stage: window.__stage, hooks: typeof window.__TL, err: (document.getElementById('errlog') || {}).textContent || '', slow: !!document.getElementById('slowbox'), buttons: [...document.querySelectorAll('#title button, .panel button')].map((b) => b.textContent.trim()).slice(0, 6), restart: !!document.querySelector('#errlog button') }));
  await t.page.goto(url, { waitUntil: 'load' });
  await ready();
  let r = await state();
  ok('the shipped bundle boots to the title / name screen', r.stage === 'ready' && r.buttons.length > 0, r);
  ok('the shipped bundle exposes no test handles (window.__TL)', r.hooks === 'undefined', r);
  ok('a healthy start shows neither an error card nor the "still building" note', !r.err && !r.slow, r);
  // thrown from a script element of the page itself (an error thrown from the test driver would only read "Script error.")
  await t.ev(() => { const s = document.createElement('script'); s.textContent = 'setTimeout(() => { throw new Error("release-check boom"); }, 0)'; document.head.appendChild(s); });
  await sleep(1500);
  await t.shot('release-error-card');
  r = await state();
  ok('a real error shows the friendly card with the detail in small print and a Restart button', /Something went wrong/.test(r.err) && /release-check boom/.test(r.err) && r.restart, r);
  await Promise.all([t.page.waitForNavigation({ waitUntil: 'load', timeout: 60000 }).catch(() => {}), t.page.click('#errlog button')]);
  await ready();
  r = await state();
  ok('Restart reloads into a working game with the card gone', r.stage === 'ready' && !r.err, r);
  const pageErrors = t.logs.filter((l) => l.startsWith('[pageerror]') && !l.includes('release-check boom'));
  ok('no other page errors', pageErrors.length === 0, pageErrors);
} finally {
  await t.browser.close();
  fs.rmSync(tmp, { force: true });
}
const manifest = fs.readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8'), gradle = fs.readFileSync('android/app/build.gradle', 'utf8'), vars = fs.readFileSync('android/variables.gradle', 'utf8');
ok('Android: marked as a game (keeps landscape on Android 16 tablets), targets API 36, version 1.0.0', /android:appCategory="game"/.test(manifest) && /sensorLandscape/.test(manifest) && /targetSdkVersion = 36/.test(vars) && /versionName "1\.0\.0"/.test(gradle), {});
console.log('RESULT', pass, 'passed', fail, 'failed');
process.exitCode = fail ? 1 : 0;
