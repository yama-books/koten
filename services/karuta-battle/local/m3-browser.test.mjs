import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { startLocal } from './m2d-runtime.mjs';

const root = fileURLToPath(new URL('../../../packages/hyakunin/', import.meta.url));
const base = 'http://127.0.0.1:8077';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const heading = (page, name) => page.getByRole('heading', { name, exact: true });

async function app(endpoint, enabled) {
  process.env.VITE_BASE_PATH = '/';
  process.env.VITE_HYAKUNIN_KARUTA_RELEASE = '1';
  if (enabled) process.env.VITE_HYAKUNIN_MULTIPLAYER_ENABLED = '1';
  else delete process.env.VITE_HYAKUNIN_MULTIPLAYER_ENABLED;
  process.env.VITE_HYAKUNIN_MULTIPLAYER_ENDPOINT = endpoint;
  const server = await createServer({ root, server: { host: '127.0.0.1', port: 8077, strictPort: true },
    clearScreen: false });
  try { await server.listen(); return server; }
  catch (error) { await server.close(); throw error; }
}

async function browserPage(browser, endpoint, width) {
  const context = await browser.newContext({ viewport: { width, height: 820 }, reducedMotion: 'reduce' });
  const traffic = [];
  const frames = [];
  const external = [];
  const faults = [];
  await context.route('**/*', async (route) => {
    const { origin } = new URL(route.request().url());
    if (origin === base || origin === endpoint) return route.continue();
    external.push(origin);
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => faults.push(error.message));
  page.on('request', (request) => {
    if (new URL(request.url()).origin === endpoint) traffic.push(new URL(request.url()).pathname);
  });
  page.on('websocket', (socket) => {
    if (new URL(socket.url()).host !== new URL(endpoint).host) return;
    traffic.push('/v1/ws');
    socket.on('framereceived', ({ payload }) => {
      try { const m = JSON.parse(payload.toString()); if (m.type === 'SNAPSHOT') frames.push(m); } catch { /* Non-data frame. */ }
    });
  });
  return { page, context, traffic, frames, external, faults };
}

async function waitForFrame(peer, criteria) {
  for (let i = 0; i < 600; i++) {
    const frame = peer.frames.find(criteria);
    if (frame) return frame;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail('Expected UI WebSocket snapshot did not arrive: ' + JSON.stringify(
    peer.frames.slice(-4).map(({ revision, matchId, roundId, epoch, payload }) =>
      ({ revision, matchId, roundId, epoch, phase: payload.phase, players: payload.players }))));
}

async function openHome(peer) {
  await peer.page.goto(base);
  await button(peer.page, 'かるた練習').waitFor();
}
const phase = (name) => (m) => m.payload.phase === name;

async function checksLayout(peers) {
  for (const { page } of peers) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.ok(await page.locator('.karuta-board .karuta-card').evaluateAll((buttons) =>
      buttons.length === 3 && buttons.every((button) => button.getBoundingClientRect().height >= 44 &&
        button.getBoundingClientRect().width >= 44)));
  }
}

async function prepare(peer) {
  const { page } = peer;
  const ready = button(page, '準備できました');
  const readyEnabled = ready.and(page.locator(':enabled'));
  const measure = button(page, '時計を合わせ直す');
  const checking = page.getByRole('status').filter({ hasText: '時計を合わせています' });
  const maxRemeasurements = 3;
  let remeasurements = 0;
  try {
    while (true) {
      // After every click, including the last one, wait for a result.
      await readyEnabled.or(measure).first().waitFor({ timeout: 12000 });
      if (await readyEnabled.isVisible()) {
        await ready.click();
        return;
      }
      if (remeasurements === maxRemeasurements) break;
      await measure.click();
      remeasurements++;
    }
  } catch (cause) {
    throw new Error('Clock preparation did not complete: ' + JSON.stringify(await status()), { cause });
  }
  assert.fail('Clock remained unstable: ' + JSON.stringify(await status()));

  async function status() {
    return {
      remeasurements,
      clockChecking: await checking.isVisible(),
      readyVisible: await ready.isVisible(),
      readyEnabled: await readyEnabled.isVisible(),
      remeasureVisible: await measure.isVisible(),
      alerts: await page.getByRole('alert').allTextContents(),
    };
  }
}

async function readPractice(peer) {
  return peer.page.evaluate(async () => {
    const { readRecords } = await import('/src/karuta/records.ts');
    return readRecords();
  });
}

async function playRound(peers, matchId, roundId, winner) {
  const opened = await waitForFrame(peers[winner], (m) =>
    phase('ROUND_OPEN')(m) && m.matchId === matchId && m.roundId === roundId);
  const page = peers[winner].page;
  await page.getByRole('group', { name: '読み札' }).waitFor();
  const prompt = await page.getByRole('group', { name: '読み札' }).textContent();
  assert.ok(prompt && /[ぁ-ん]/.test(prompt) && !prompt.includes('fiction'));
  const card = page.locator(`button[data-poem-id="${opened.payload.prompt}"]`);
  await card.press('Enter');
  const result = await Promise.all(peers.map((peer) => waitForFrame(peer, (m) =>
    phase('ROUND_REVIEW')(m) && m.matchId === matchId && m.roundId === roundId)));
  assert.ok(result.every((m) => m.payload.slots.find(({ id }) => id === opened.payload.prompt).owner !== null));
  return result[0];
}

test('local app connects four invitations, restores a seat, rematches and enters guarded practice',
  { timeout: 250_000 }, async (t) => {
    const browser = await chromium.launch({ args: ['--no-proxy-server'] });
    t.after(() => browser.close());
    const endpoint = await startLocal(t, new URL('../wrangler.hyakunin-local.jsonc', import.meta.url));
    let site = await app(endpoint, false);
    t.after(() => site?.close());
    const off = await browserPage(browser, endpoint, 375);
    await openHome(off);
    assert.equal(await button(off.page, 'かるた対戦').count(), 0);
    await button(off.page, 'かるた練習').click();
    await heading(off.page, 'かるた練習').waitFor();
    assert.deepEqual(off.traffic, []);
    await off.context.close();
    await site.close();
    site = await app(endpoint, true);

    const [a, b, c, d] = await Promise.all([320, 375, 414, 768].map((width) => browserPage(browser, endpoint, width)));
    const peers = [a, b, c, d];
    await Promise.all(peers.map(openHome));
    assert.ok(peers.every(({ traffic }) => traffic.length === 0));

    // Use the existing product practice UI to create a saved attempt and an interrupted session.
    await button(d.page, 'かるた練習').click();
    await button(d.page, 'とりあえず始める').click();
    await button(d.page, 'とばす').waitFor({ state: 'visible' });
    if (!(await button(d.page, 'とばす').isEnabled())) {
      const begin = button(d.page, 'はじめる');
      if (await begin.isVisible()) await begin.click();
    }
    await button(d.page, 'とばす').click({ timeout: 20_000 });
    await d.page.waitForFunction(async () => {
      const { readRecords } = await import('/src/karuta/records.ts');
      return (await readRecords()).practice.length > 0;
    });
    await button(d.page, '中断').click();
    await button(d.page, '中断して後で続ける').click();
    await button(d.page, 'かるた対戦').waitFor();
    const baseline = await readPractice(d);
    assert.ok(baseline.practice.length > 0);

    await button(a.page, 'かるた対戦').press('Enter');
    await a.page.getByRole('radio', { name: '友だちと対戦' }).check();
    await button(a.page, '4人の部屋を作る').click();
    const link = a.page.getByLabel('招待リンク', { exact: true });
    await link.waitFor();
    const invitation = await link.inputValue();
    const code = await a.page.locator('section[aria-label="招待"] strong').textContent();
    assert.match(code, /^\d{6}$/);
    for (const guest of [b, d]) {
      await guest.page.goto(invitation);
      await heading(guest.page, 'かるた対戦').waitFor();
      assert.equal(new URL(guest.page.url()).hash, '');
      await button(guest.page, '参加する').click();
    }
    await button(c.page, 'かるた対戦').click();
    await c.page.getByRole('radio', { name: '友だちと対戦' }).check();
    await c.page.getByLabel('招待リンクまたは6桁の番号').fill(code);
    await button(c.page, '参加する').click();
    await c.page.getByRole('alert').filter({ hasText: 'ホストの承認' }).waitFor();
    await button(a.page, '参加申請を確認する').click();
    await button(a.page, '承認する').click();
    await button(c.page, '参加する').click();
    await Promise.all(peers.map(({ page }) => page.locator('.karuta-board').waitFor()));
    await checksLayout(peers);
    for (const peer of peers) await prepare(peer);
    const first = await waitForFrame(a, phase('COUNTDOWN'));
    const matched = await playRound(peers, first.matchId, '1', 0);
    assert.equal(matched.payload.players.find(({ seat }) => seat === 1).score, 1);
    await a.page.locator('.karuta-taken-row[data-mine] li[data-poem-id]').first().waitFor();

    const oldSeat = await c.page.locator('.karuta-invite__players li[data-me] strong').textContent();
    await c.page.reload();
    await waitForFrame(a, (m) => phase('PAUSED')(m) && m.matchId === first.matchId);
    await button(c.page, 'かるた対戦').click();
    await button(c.page, '同じ席に戻る').click();
    await c.page.locator('.karuta-invite__players li[data-me] strong').filter({ hasText: oldSeat }).waitFor();
    for (const peer of peers) await prepare(peer);
    await playRound(peers, first.matchId, '2', 0);
    await playRound(peers, first.matchId, '3', 0);
    await Promise.all(peers.map(({ page }) => heading(page, '対戦結果').waitFor()));
    assert.deepEqual(await readPractice(d), baseline);

    await Promise.all(peers.slice(0, 3).map(({ page }) => button(page, '再戦する').click()));
    await heading(a.page, '対戦結果').waitFor();
    await button(d.page, '再戦する').click();
    const second = await waitForFrame(a, (m) => phase('COUNTDOWN')(m) && m.matchId !== first.matchId);
    assert.ok(second.payload.players.every(({ score }) => score === 0));
    for (let i = 1; i <= 3; i++) await playRound(peers, second.matchId, String(i), 0);
    await heading(d.page, '対戦結果').waitFor();

    await button(d.page, '取れなかった札を復習する').click();
    await heading(d.page, 'かるた練習').waitFor();
    await d.page.getByText('選んだ歌（3首）', { exact: true }).first().waitFor();
    assert.deepEqual(await readPractice(d), baseline);
    assert.equal(await d.page.evaluate(() => sessionStorage.getItem('hyakunin-karuta-local-seat-v1')), null);
    await button(d.page, 'この設定で札を並べる').click();
    const guard = d.page.getByRole('dialog').filter({ hasText: '新しく始めますか？' });
    await guard.waitFor();
    await guard.getByRole('button', { name: '続きから始める' }).waitFor();
    await guard.getByRole('button', { name: '閉じる' }).click();
    await guard.waitFor({ state: 'hidden' });
    assert.deepEqual(await readPractice(d), baseline);
    await button(d.page, 'この設定で札を並べる').click();
    await guard.getByRole('button', { name: '新しく始める' }).click();
    const beginReview = button(d.page, '始める');
    await beginReview.click();
    await button(d.page, 'とばす').click();
    await d.page.waitForFunction(async (count) => {
      const { readRecords } = await import('/src/karuta/records.ts');
      return (await readRecords()).practice.length > count;
    }, baseline.practice.length);
    const afterReview = await readPractice(d);
    const previousIds = new Set(baseline.practice.map(({ id }) => id));
    assert.deepEqual(afterReview.practice.filter(({ id }) => previousIds.has(id)), baseline.practice);
    assert.deepEqual(afterReview.recall, baseline.recall);
    const added = afterReview.practice.filter(({ id }) => !previousIds.has(id));
    assert.equal(added.length, 1);
    assert.ok(['p001', 'p002', 'p003'].includes(added[0].poemId));

    const unavailable = await browserPage(browser, endpoint, 375);
    await openHome(unavailable);
    await unavailable.page.route(endpoint + '/v1/**', (route) => route.abort());
    await button(unavailable.page, 'かるた対戦').click();
    await unavailable.page.getByRole('radio', { name: '友だちと対戦' }).check();
    await button(unavailable.page, '4人の部屋を作る').click();
    await unavailable.page.getByRole('alert').filter({ hasText: '対戦サービスにつながりません' }).waitFor();
    await button(unavailable.page, '通常の練習へ').click();
    await heading(unavailable.page, 'かるた練習').waitFor();
    for (const peer of [...peers, off, unavailable]) {
      assert.deepEqual(peer.external, []);
      assert.deepEqual(peer.faults, []);
    }
    t.diagnostic(JSON.stringify({ browser: browser.version(), widths: [320, 375, 414, 768], players: 4,
      matches: 2, defaultOffTraffic: 0, guardedPractice: true, preservedPracticeRows: baseline.practice.length, newReviewRows: added.length }));
  });
