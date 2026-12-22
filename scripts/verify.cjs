/* Browser checks against a running preview or the published site: node scripts/verify.cjs <url> [part]   (needs Playwright)
   The parts (walk, ends, moves) don't depend on each other and can run at the same time. */
const { chromium } = require('playwright');
const URL_ = process.argv[2] || 'http://localhost:4173/', PART = process.argv[3];
let bad = 0;
const ok = (name, pass, detail = '') => { if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`); };
const LAPTOP = { viewport: { width: 1100, height: 700 } }, PHONE = { viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true }, SMALL = { viewport: { width: 360, height: 600 } };

(async () => {
  const browser = await chromium.launch(), errors = [];
  const open = async (opts) => {
    const p = await (await browser.newContext(opts)).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => (m.type() === 'error' || /THREE|shader/i.test(m.text())) && errors.push(m.text().slice(0, 300)));
    await p.goto(URL_);
    await p.waitForSelector('.app.on', { timeout: 30000 });
    return p;
  };
  const title = (p) => p.locator('.words h2').innerText(), press = (p, name) => p.locator('.nav button', { hasText: name }).click();
  const details = async (p) => { await press(p, 'Details'); const x = { text: await p.locator('aside dl').innerText(), points: await p.locator('aside dt').count(), data: await p.locator('aside pre').innerText() }; await p.locator('aside button').click(); return x; };
  const walk = async (where, opts, pick, end) => {
    const p = await open({ ...opts, reducedMotion: 'reduce' });
    await p.locator('.picks button', { hasText: pick }).click();
    const seen = new Set(), cut = [], thin = [], leaks = [];
    for (let i = 1; i <= 10; i++) {
      await p.waitForSelector('.words h2');
      seen.add(await title(p));
      const fits = await p.evaluate(() => {
        const inside = (e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; };
        const words = document.querySelector('.words').getBoundingClientRect(), nav = document.querySelector('.nav').getBoundingClientRect(), p = document.querySelector('.words p').getBoundingClientRect();
        const covers = innerWidth < 900 && p.bottom > nav.top + 1;
        return [...document.querySelectorAll('.nav button, .time, header button')].every(inside) && words.top > innerHeight * 0.3 && !covers && document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.board span')].filter((e) => e.style.visibility === 'visible').every(inside);
      });
      if (!fits) cut.push(i);
      const d = await details(p);
      if (d.points < 5 || d.data.length < 20) thin.push(i);
      if (i > 1 && /4471/.test(d.text + d.data + (await p.locator('.board').textContent()) + (await p.locator('.words').innerText()))) leaks.push(i);
      if (i === 10) ok(`${where}: “${pick}” ends as expected`, d.data.includes(end), d.data.replace(/\s+/g, ' '));
      else await press(p, 'Next');
    }
    ok(`${where}: “${pick}” goes through 10 different steps, with everything in view`, seen.size === 10 && !cut.length, cut.join());
    ok(`${where}: every step has its full explanation and its values`, !thin.length, thin.join());
    return { p, leaks };
  };

  if (!PART || PART === 'walk') {
    await walk('laptop', LAPTOP, 'Blood test', '"source": "test-1"');
    const { leaks } = await walk('phone', PHONE, 'With private data', '"source": "scan-1"');
    ok('a private detail is hidden from the second step on', !leaks.length, leaks.join());
  }
  if (!PART || PART === 'ends') {
    const s = await walk('small phone', SMALL, 'Medical advice', '"source": "advice-1"');
    await press(s.p, 'Ask again');
    await s.p.fill('#q', 'Do you sell purple elephants?');
    await s.p.keyboard.press('Enter');
    for (let i = 0; i < 9; i++) await press(s.p, 'Next');
    ok('a question of your own that no page answers says so', (await details(s.p)).data.includes('"source": null'));

    const u = await open({ ...PHONE, reducedMotion: 'reduce' });
    await u.locator('.picks button', { hasText: 'Urgent' }).click();
    await press(u, 'Next');
    ok('an emergency shows what to do and goes no further', /emergency number/.test(await u.locator('.alarm').innerText()) && !(await u.locator('.nav button', { hasText: 'Next' }).count()) && (await u.locator('.nav .next').innerText()) === 'Ask again');
  }
  if (!PART || PART === 'moves') {
    const m = await open({ viewport: { width: 520, height: 480 } });
    const shot = async () => (await m.locator('canvas').screenshot()).toString('base64');
    const moves = async (ms) => { const a = await shot(); await m.waitForTimeout(ms); return a !== (await shot()); };
    ok('the heart beats', await moves(700));
    await m.locator('header button', { hasText: 'Stop motion' }).click();
    await m.waitForTimeout(3500);
    ok('Stop motion stops it', !(await moves(900)));
    await m.locator('.picks button').first().click();
    await m.waitForSelector('.words h2');
    await m.waitForTimeout(1500);
    ok('the film moves', await moves(900));
    await m.waitForFunction(() => document.querySelector('.words h2')?.textContent.includes('before any AI'), null, { timeout: 60000 });
    ok('it goes on by itself', true);
    await press(m, 'Pause');
    await m.waitForTimeout(4500);
    ok('Pause stops every movement', !(await moves(900)));
    await m.locator('.time input').focus();
    await m.keyboard.press('End');
    await m.waitForFunction(() => document.querySelector('.words h2')?.textContent === 'And back to you');
    ok('the time line leads to any moment', true);
    await m.keyboard.press('Home');
    await m.waitForFunction(() => document.querySelector('.words h2')?.textContent.includes('leave your screen'));
    ok('and back again', true);
    await m.locator('header button').click();
    await m.waitForSelector('#q');
    await m.waitForTimeout(5000);
    ok('a new question starts at the heart', (await m.locator('.board span').count()) === 0 && (await moves(700)));
  }
  ok('no errors', !errors.length, [...new Set(errors)].slice(0, 3).join(' | '));
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
