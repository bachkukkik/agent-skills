#!/usr/bin/env node
// Usage: node check_page.cjs <index.html> <output-dir>
// Loads a single-file page at desktop and phone size and in the chat preview's sandbox.
// Prints PASS/WARN/FAIL lines and saves screenshots. Exit code 1 when anything FAILs.
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('/usr/lib/node_modules/@playwright/cli/node_modules/playwright-core');
const [, , file, out] = process.argv;
if (!file || !out) { console.error('usage: check_page.cjs <index.html> <output-dir>'); process.exit(2); }

let failed = 0;
const say = (level, name, detail = '') => { if (level === 'FAIL') failed++; console.log(level, name, detail ? '- ' + detail : ''); };

function browserPath() {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/ms-playwright';
  const dir = fs.readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort().pop();
  const sub = fs.readdirSync(path.join(root, dir)).find(d => d.startsWith('chrome-linux'));
  return path.join(root, dir, sub, 'chrome');
}

// Clicks each visible button once on a fresh state and reports those that change nothing.
async function deadButtons(page) {
  return page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), dead = [];
    const seen = [...document.querySelectorAll('button')].filter(b => b.offsetParent && !b.disabled).slice(0, 60);
    for (const b of seen) {
      if (!b.isConnected || !b.offsetParent) continue;
      let hit = false; const y = scrollY, h = location.hash;
      const mo = new MutationObserver(() => { hit = true; });
      mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      const label = (b.innerText || b.getAttribute('aria-label') || b.id || b.className).trim().slice(0, 30);
      b.click(); await wait(180); mo.disconnect();
      if (!hit && scrollY === y && location.hash === h) dead.push(label);
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
    }
    return dead;
  });
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const html = fs.readFileSync(file, 'utf8');
  const server = http.createServer((q, r) => {
    const head = { 'content-type': 'text/html; charset=utf-8' };
    if (q.url === '/sandbox') head['content-security-policy'] = 'sandbox allow-scripts';
    r.writeHead(q.url === '/favicon.ico' ? 204 : 200, head); r.end(q.url === '/favicon.ico' ? '' : html);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: browserPath(), headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

  const open = async (url, options) => {
    const ctx = await browser.newContext(options), page = await ctx.newPage(), errors = [], external = new Set();
    page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
    page.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
    page.on('dialog', d => d.dismiss());
    page.on('request', r => /^https?:/.test(r.url()) && !r.url().startsWith(base) && external.add(r.url().slice(0, 90)));
    await page.goto(base + url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(3500);
    return { ctx, page, errors, external };
  };

  for (const [name, options] of [['desktop', { viewport: { width: 1440, height: 900 } }],
    ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const { ctx, page, errors, external } = await open('/', options);
    await page.screenshot({ path: path.join(out, `first-${name}.jpg`), type: 'jpeg', quality: 80 });
    const m = await page.evaluate(() => ({ height: document.documentElement.scrollHeight,
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      small: [...document.querySelectorAll('button,a,input,select')].filter(e => { const r = e.getBoundingClientRect();
        return e.offsetParent && r.width && (r.height < 32 || r.width < 24) && getComputedStyle(e).display !== 'inline'; }).length }));
    say(m.over > 0 ? 'FAIL' : 'PASS', `${name}: no sideways scroll`, m.over > 0 ? `${m.over}px too wide` : '');
    const steps = Math.min(10, Math.ceil(m.height / options.viewport.height));
    for (let i = 1; i < steps; i++) {
      await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), (m.height - options.viewport.height) * i / (steps - 1));
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(out, `${name}-${i}.jpg`), type: 'jpeg', quality: 70 });
    }
    if (name === 'phone' && m.small) say('WARN', 'phone: small tap targets', `${m.small} controls under 32px high`);
    if (name === 'desktop') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      const dead = await deadButtons(page);
      say(dead.length ? 'WARN' : 'PASS', 'buttons respond', dead.length ? `no visible change from: ${dead.slice(0, 8).join(' | ')}` : '');
    }
    say(errors.length ? 'FAIL' : 'PASS', `${name}: no page errors`, errors.slice(0, 3).join(' | '));
    if (external.size) say('WARN', `${name}: loads from other sites`, [...external].slice(0, 3).join(' '));
    await ctx.close();
  }

  const box = await open('/sandbox', { viewport: { width: 1200, height: 800 } });
  const text = await box.page.evaluate(() => document.body.innerText.trim().length);
  say(box.errors.length || text < 200 ? 'FAIL' : 'PASS', 'works in the chat preview sandbox', box.errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();

  const submits = /<form\b/i.test(html) && /onsubmit|['"]submit['"]/.test(html) && !/new SubmitEvent/.test(html);
  say(submits ? 'FAIL' : 'PASS', 'no native form submit', submits ? 'the preview blocks it; use button click handlers' : '');
  if (/coming soon|lorem ipsum|เร็ว ๆ นี้|เร็วๆ นี้/i.test(html)) say('WARN', 'placeholder text found');
  console.log(`size ${(html.length / 1024).toFixed(0)} KB; screenshots in ${out}`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('FAIL checker could not run -', String(e).slice(0, 400)); process.exit(1); });
