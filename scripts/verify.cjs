/* Browser checks against a running preview or the published site: node scripts/verify.cjs <url>   (needs Playwright) */
const { chromium } = require('playwright');
const URL_ = process.argv[2] || 'http://localhost:4173/';
let bad = 0;
const ok = (name, pass, detail = '') => { if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`); };
const LAPTOP = { viewport: { width: 1100, height: 700 } }, PHONE = { viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (opts) => {
    const p = await (await browser.newContext(opts)).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await p.goto(URL_);
    await p.waitForSelector('.app.on', { timeout: 30000 });
    return p;
  };
  const walk = async (where, opts, pick, end) => {
    const p = await open({ ...opts, reducedMotion: 'reduce' });
    await p.locator('.picks button', { hasText: pick }).click();
    const seen = new Set(), cut = [];
    for (let i = 1; i <= 10; i++) {
      seen.add(await p.locator('.words h2').innerText());
      await p.locator('summary').click();
      const fits = await p.evaluate(() => { const n = document.querySelector('.nav').getBoundingClientRect(), c = document.querySelector('.card').getBoundingClientRect(); return n.bottom <= window.innerHeight + 1 && c.top > 40 && document.documentElement.scrollWidth <= window.innerWidth && document.querySelector('pre').textContent.length > 20; });
      if (!fits) cut.push(i);
      if (i < 10) await p.locator('.nav .main').click();
    }
    const last = await p.locator('pre').innerText();
    ok(`${where}: “${pick}” goes through 10 different steps, buttons always in view`, seen.size === 10 && !cut.length, cut.join());
    ok(`${where}: “${pick}” ends as expected`, last.includes(end), last.replace(/\s+/g, ' '));
    return p;
  };
  await walk('laptop', LAPTOP, 'Blood test', '"source": "test-1"');
  const p = await walk('phone', PHONE, 'With private data', '"source": "scan-1"');
  ok('a private detail is hidden from the second step on', !(await p.locator('.card').innerText()).includes('4471'));
  await p.locator('.nav .main').click();
  await p.fill('#q', 'Do you sell purple elephants?');
  await p.keyboard.press('Enter');
  for (let i = 0; i < 9; i++) await p.locator('.nav .main').click();
  ok('a question of your own that no page answers says so', (await p.locator('pre').textContent()).includes('"source": null'));

  const u = await open({ ...PHONE, reducedMotion: 'reduce' });
  await u.locator('.picks button', { hasText: 'Urgent' }).click();
  await u.locator('.nav .main').click();
  ok('an emergency shows what to do and goes no further', /emergency number/.test(await u.locator('.alarm').innerText()) && (await u.locator('.dots button:disabled').count()) === 8 && (await u.locator('.nav .main').innerText()) === 'Ask something else');

  const m = await open({ viewport: { width: 700, height: 480 } });
  const shot = async () => (await m.locator('canvas').screenshot()).toString('base64');
  await m.locator('.picks button').first().click();
  await m.waitForTimeout(500);
  const a = await shot();
  await m.waitForTimeout(1500);
  ok('the first step moves', a !== (await shot()));
  await m.waitForFunction(() => document.querySelector('.words h2')?.textContent.includes('checks it first'), null, { timeout: 40000 });
  ok('it goes on by itself', true);
  await m.locator('.nav button', { hasText: 'Pause' }).click();
  await m.waitForTimeout(7000);
  const b = await shot();
  await m.waitForTimeout(800);
  ok('after Pause the picture comes to rest', b === (await shot()));
  ok('no errors', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
