import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Serve only these fixtures in memory. No listening socket or external requests.
  const origin = 'http://127.0.0.1';
  const files = ['index.html', 'demo.css', 'demo.mjs', 'fake-transport.mjs', 'room.mjs'];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const name = url.pathname.slice(1);
    if (url.origin !== origin || !files.includes(name)) {
      errors.push(url.href);
      return route.abort();
    }
    return route.fulfill({ path: fileURLToPath(new URL(name, import.meta.url)),
      contentType: name.endsWith('.mjs') ? 'text/javascript' : undefined });
  });
  await page.clock.install();
  await page.goto(origin + '/index.html');
  page.setDefaultTimeout(4000);
  for (const n of [2, 3, 4]) {
    await page.selectOption('#capacity', String(n));
    assert.equal(await page.locator('.seat').count(), n);
    for (const width of [320, 375, 414, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('.card')].every(el => el.offsetWidth >= 44 && el.offsetHeight >= 44)),
      'fit and targets at ' + width);
    }
    for (const button of await page.locator('.ready').all()) await button.press('Enter');
    await page.clock.runFor(3100);
    const prompt = await page.textContent('#prompt');
    const card = page.locator('[data-seat="1"] .card').filter({ hasText: prompt });
    const id = await card.getAttribute('data-poem-id');
    await card.press('Space');
    const taken = page.locator('.card[data-owner="1"][data-poem-id="' + id + '"]');
    assert.equal(await taken.count(), n);
    assert.deepEqual(await taken.locator('.card-label').allTextContents(), Array(n).fill(''));
    assert.equal(await page.locator('.card').count(), 5 * n);
    await page.clock.fastForward(70000);
    await page.waitForSelector('#demo[data-phase="RESULTS"]');
    assert.equal(await page.textContent('#prompt'), '席1の勝ち');
    await page.click('#restart');
    assert.equal(await page.locator('.card[data-owner="1"]').count(), 0);
    console.log(n + ' seats: keyboard, shared removal, results, restart, layout PASS');
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(await page.evaluate(async () => [localStorage.length, sessionStorage.length,
    (await indexedDB.databases()).length]), [0, 0, 0]);
  console.log('No unexpected requests, page errors or browser records PASS');
} finally {
  await browser.close();
}
