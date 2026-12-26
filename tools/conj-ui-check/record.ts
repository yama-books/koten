// 記録。いまのレベル、苦手な種類の練習、設定の「記録」への入口。
import assert from 'node:assert/strict';
import { fillTable, saved, settle, type Context, type Size } from './harness.ts';

type Page = any;
/** 語の6マスを、正解 c 回・誤答 w 回にした記録。 */
const cells = (id: string, c: number, w: number) => Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`${id}:main:${i}`, { c, w }]));
const weakRecord = JSON.stringify({ slots: { ...cells('naku', 3, 0), ...cells('ari', 2, 1), ...cells('inu', 0, 3), ...cells('keri', 2, 1) } });
const range = JSON.stringify({ version: 1, preset: 'adjective' });
const openRecord = async (page: Page) => { await page.locator('#openRecord').click(); await settle(page); };
const state = (page: Page) => page.evaluate("({label:session.label,ids:session.itemIds,mode:session.mode,word:current.id,kind:broadKind(current.kind),results:session.results.length})");
const chip = async (page: Page) => (await page.locator('#rangeChip').textContent()).replace(/\s+/g, ' ').trim();
/** 残りを活用表で解いて、結果を開く。先頭の wrong 問は1マスまちがえる。 */
async function finish(page: Page, wrong = 0): Promise<string[]> {
  const kinds: string[] = [];
  for (let index = 0; !await page.evaluate("resultOpen()"); index++) {
    kinds.push(await page.evaluate('broadKind(current.kind)'));
    await fillTable(page, index < wrong ? 1 : 0);
    await page.evaluate('grade(false)');
    await saved(page);
    await page.evaluate('nextQuestion()');
  }
  await settle(page);
  return kinds;
}

export async function record(context: Context): Promise<void> {
  await Promise.all([practice(context, { width: 375, height: 667 }), practice(context, { width: 820, height: 1180 }), levels(context, { width: 320, height: 568 }), kinds(context), teacher(context), example(context), weakest(context), modes(context)]);
}

async function practice(context: Context, size: Size): Promise<void> {
  const page = await context.open(size, { storage: { katsuyoProtoV37: weakRecord, conjRangePreferences: range } });
  const tag = `${size.width}`;
  await openRecord(page);
  // 動詞を見ていても、助動詞を見ていても、4つの品詞の中でいちばん低い種類。
  assert.equal(await page.locator('#practiceWeak').innerText(), '苦手なナ変を10問練習', tag);
  await page.locator('[data-review-pos="aux"]').click();
  assert.equal(await page.locator('#practiceWeak').innerText(), '苦手なナ変を10問練習', tag);
  await page.locator('#practiceWeak').click();
  await settle(page);
  assert.deepEqual([await page.locator('#recordScreen').isVisible(), await chip(page), await page.locator('#sessionCount').innerText()], [false, '苦手：ナ変 ▾', '1 / 10'], tag);
  assert.deepEqual(new Set(await finish(page, 2)), new Set(['ナ変活用']), tag);
  assert.equal(await page.locator('#nextSession').innerText(), 'もう10問');
  // まちがえた問題をやり直しても、苦手の練習のまま。
  await page.locator('#retryMissed').click();
  assert.deepEqual([await chip(page), await page.locator('#sessionCount').innerText()], ['苦手：ナ変 ▾', '1 / 2']);
  await finish(page);
  await page.locator('#nextSession').click();
  assert.deepEqual([await chip(page), await page.locator('#sessionCount').innerText(), (await state(page)).kind], ['苦手：ナ変 ▾', '1 / 10', 'ナ変活用']);
  await finish(page);
  await page.locator('#normalSession').click();
  assert.deepEqual([await chip(page), (await state(page)).ids, await page.evaluate("rangeAllowsItem(current)")], ['出題：形容詞・形容動詞 ▾', null, true], tag);
  assert.deepEqual(await page.evaluate("[JSON.parse(localStorage.getItem('conjRangePreferences')).preset,rangeSelection.preset]"), ['adjective', 'adjective']);
  await finish(page);
  assert.deepEqual([await page.locator('#nextSession').innerText(), await page.locator('#normalSession').isVisible()], ['次の10問へ', false]);

  // 途中でやめる。出題設定を見て「とじる」なら続け、「この設定で始める」ならいつもの出題。
  await openRecord(page);
  await page.locator('#practiceWeak').click();
  const before = await state(page);
  await page.locator('#rangeChip').click();
  await page.locator('#closeStudy').click();
  assert.deepEqual(await state(page), before);
  await page.locator('#rangeChip').click();
  await page.locator('#startStudy').click();
  await settle(page);
  assert.equal(await chip(page), '出題：形容詞・形容動詞 ▾', '「この設定で始める」で、いつもの出題に戻らない');
  await page.context().close();
}

/** いまのレベルと、設定の「記録」。押すものの大きさ。 */
async function levels(context: Context, size: Size): Promise<void> {
  const page = await context.open(size, { reducedMotion: 'reduce' });
  await page.evaluate("Object.assign(activeLevels,{table:{yogen:4,aux:2},form:{yogen:3,aux:1},type:{yogen:2,aux:4},lemma:{yogen:1,aux:3}})");
  await openRecord(page);
  assert.equal(await page.locator('#practiceWeak').isVisible(), false, '解いていないのに苦手が出る');
  const rows = await page.locator('#recordLevels tr').evaluateAll((list: HTMLElement[]) => list.map((row) => [...row.children].map((one) => one.textContent!.trim())));
  assert.deepEqual(rows, [['', '用言', '助動詞'], ['活用表', '4', '2'], ['活用形', '3', '1'], ['活用の種類', '2', '4'], ['終止形', '1', '3']]);
  assert.equal(await page.locator('#recordLevelsNote').isVisible(), false);
  const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#recordScreen button:not(.kind-ring)')].filter((one) => { const box = one.getBoundingClientRect(); return box.width && (box.height < 43.5 || parseFloat(getComputedStyle(one).fontSize) < 14); }).map((one) => one.id || one.textContent));
  assert.deepEqual(small, []);
  assert.equal(await page.evaluate("document.querySelector('.record-shell').scrollWidth-document.querySelector('.record-shell').clientWidth"), 0);
  // WebKit は、マウスで押したボタンへフォーカスを移さない。戻り先を確かめるため、キーボードで開く。
  await page.locator('#openRecordSettings').press('Enter');
  assert.deepEqual([await page.locator('#settingsDialog').isVisible(), await page.locator('[data-settings-tab="record"]').getAttribute('aria-selected'), await page.locator('#exportRecord').isVisible()], [true, 'true', true]);
  await page.locator('#closeSettings').click();
  assert.deepEqual([await page.locator('#recordScreen').isVisible(), await page.evaluate('document.activeElement.id')], [true, 'openRecordSettings']);
  // 自分で決めているモードがあるときは、この表が何かを書く。
  await page.locator('#closeRecord').click();
  await page.evaluate("setManualLevel('table',6)");
  await openRecord(page);
  assert.equal(await page.locator('#recordLevelsNote').isVisible(), true);
  assert.equal(await page.locator('#recordLevels tr').nth(1).locator('td').first().innerText(), '4');
  await page.context().close();
}

/** 円から選ぶ練習と、判別で出せない種類。 */
async function kinds(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { storage: { katsuyoProtoV37: weakRecord, conjRangePreferences: range } });
  await openRecord(page);
  await page.locator('.kind-ring', { hasText: '四段' }).click();
  assert.equal(await page.locator('#practiceKind').innerText(), '四段を10問練習');
  const size = await page.locator('#practiceKind,#reviewModalClose').evaluateAll((list: HTMLElement[]) => list.map((one) => [one.getBoundingClientRect().height >= 43.5, parseFloat(getComputedStyle(one).fontSize) >= 14]));
  assert.deepEqual(size, [[true, true], [true, true]]);
  await page.locator('#practiceKind').click();
  await settle(page);
  assert.deepEqual([await chip(page), await page.locator('#reviewModal').isVisible(), await page.evaluate("document.body.classList.contains('review-modal-open')")], ['練習：四段 ▾', false, false]);
  assert.equal((await state(page)).kind, '四段活用');
  // 直前のモードのまま。例文は、選んだ種類のものだけ。
  await page.locator('[data-quiz-mode="form"]').click();
  await settle(page);
  await openRecord(page);
  await page.locator('.kind-ring', { hasText: 'ラ変' }).click();
  await page.locator('#practiceKind').click();
  await settle(page);
  assert.deepEqual([(await state(page)).mode, (await state(page)).kind], ['form', 'ラ変活用']);
  // 活用表にない語の例文（着る など）も、同じ種類なら出す。
  await openRecord(page);
  await page.locator('.kind-ring', { hasText: '上一段' }).click();
  await page.locator('#practiceKind').click();
  await settle(page);
  const others = await page.evaluate("[...new Set(quizRecords.filter(entry=>!items.some(item=>item.id===entry.itemId)&&quizEntryMatchesRange(entry)).map(entry=>broadKind(entry.tableItem.kind)))]");
  assert.deepEqual(others, ['上一段活用']);
  // そのモードに出せる問題がなければ、活用表。
  await page.evaluate("quizRecords=quizRecords.filter(one=>one.itemId!=='inu');quizMasterPractice.form=quizMasterPractice.form.filter(one=>one.itemId!=='inu')");
  await openRecord(page);
  await page.locator('#practiceWeak').click();
  await settle(page);
  assert.deepEqual([(await state(page)).mode, (await state(page)).word, await page.locator('[data-quiz-mode="table"]').getAttribute('aria-pressed')], ['table', 'inu', 'true']);
  await page.context().close();
}

/** 先生の範囲を使っているあいだは、範囲の外の種類を練習に出さない。 */
async function teacher(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { storage: { katsuyoProtoV37: weakRecord } });
  await page.evaluate("teacherRangeApply(ConjRange.encodeRangeCode(ConjRange.normalize({preset:'aux'},items),items))");
  await settle(page);
  await openRecord(page);
  assert.equal(await page.locator('#practiceWeak').innerText(), '苦手な「けり」を10問練習', '範囲の外のナ変をすすめる');
  await page.locator('.kind-ring', { hasText: '四段' }).click();
  assert.equal(await page.locator('#practiceKind').isVisible(), false);
  await page.locator('#reviewModalClose').click();
  await page.locator('[data-review-pos="aux"]').click();
  await page.locator('.kind-ring', { hasText: 'けり' }).click();
  await page.locator('#practiceKind').click();
  await settle(page);
  assert.deepEqual([await chip(page), (await state(page)).word], ['練習：けり ▾', 'keri']);
  await page.context().close();
}

/** 例題の窓では、送らなくても練習ボタンが見える。広い画面では、活用表の最後の行も隠さない。 */
async function example(context: Context): Promise<void> {
  for (const size of [{ width: 1280, height: 800 }, { width: 320, height: 568 }]) {
    const page = await context.open(size, { reducedMotion: 'reduce' });
    await openRecord(page);
    await page.locator('.kind-ring', { hasText: '四段' }).click();
    const seen = await page.evaluate(() => { const one = document.getElementById('practiceKind')!, box = one.getBoundingClientRect(); return [box.top + 2, box.bottom - 2].every((y) => document.elementFromPoint((box.left + box.right) / 2, y) === one); });
    assert.equal(seen, true, `${size.width}: 練習ボタンが窓の外`);
    await page.context().close();
  }
  for (const size of [{ width: 820, height: 1180 }, { width: 1440, height: 900 }]) {
    const page = await context.open(size, { reducedMotion: 'reduce' });
    await openRecord(page);
    for (const [pos, name] of [['verb', '四段'], ['aux', 'べし']]) {
      await page.locator(`[data-review-pos="${pos}"]`).click();
      await page.locator('.kind-ring', { hasText: name }).click();
      const covered = await page.evaluate(() => document.querySelector('#reviewKatsuyo tbody tr:last-child')!.getBoundingClientRect().bottom - document.getElementById('practiceKind')!.getBoundingClientRect().top);
      assert.ok(covered <= 0, `${size.width} ${name}: 命令形が ${covered}px 隠れる`);
      await page.locator('#reviewModalClose').click();
    }
    await page.context().close();
  }
}

/** 苦手としてすすめるのは、まちがいのある種類のうち、正答率がいちばん低いもの。 */
async function weakest(context: Context): Promise<void> {
  const cases: [string, object, string | null][] = [
    ['全問正解の四段は、語が多くて習熟度が低くてもすすめない', { ...cells('naku', 2, 0), ...cells('inu', 1, 1), ...cells('ari', 2, 1) }, '苦手なナ変を10問練習'],
    ['4つの品詞の中から選ぶ', { ...cells('naku', 2, 1), ...cells('inu', 1, 1), ...cells('keri', 0, 2) }, '苦手な「けり」を10問練習'],
    ['まちがいがない', { ...cells('naku', 2, 0), ...cells('inu', 2, 0) }, null],
    ['比べる種類がない', cells('naku', 1, 1), null],
  ];
  for (const [name, slots, want] of cases) {
    const page = await context.open({ width: 375, height: 667 }, { storage: { katsuyoProtoV37: JSON.stringify({ slots }) } });
    await openRecord(page);
    const button = page.locator('#practiceWeak');
    assert.equal(await button.isVisible() ? await button.innerText() : null, want, name);
    await page.context().close();
  }
}

/** 答えがいつも同じになるモードや、問題が少なすぎるモードでは、活用表で練習する。終わったら元のモードへ戻る。 */
async function modes(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 }, { reducedMotion: 'reduce', storage: { conjRangePreferences: range } });
  const start = async (from: string, pos: string, name: string) => {
    if (await page.locator('#quizMode').inputValue() !== from) await page.locator(`[data-quiz-mode="${from}"]`).click();
    await settle(page);
    await openRecord(page);
    await page.locator(`[data-review-pos="${pos}"]`).click();
    await page.locator('.kind-ring', { hasText: name }).first().click();
    await page.locator('#practiceKind').click();
    await settle(page);
    return [(await state(page)).mode, await page.locator('#sessionNotice').isVisible() ? await page.locator('#sessionNotice').innerText() : ''];
  };
  const moved = ['table', 'この練習は、活用表で出します。'];
  assert.deepEqual(await start('type', 'verb', '四段'), moved, 'チップに答えが出たまま「活用の種類」を問う');
  // モードを変えたら、いつもの出題。
  await page.locator('[data-quiz-mode="lemma"]').click();
  await settle(page);
  assert.deepEqual([await chip(page), (await state(page)).ids], ['出題：形容詞・形容動詞 ▾', null]);
  assert.deepEqual(await start('lemma', 'verb', '四段'), ['lemma', '']);
  assert.deepEqual(await start('lemma', 'aux', 'けり'), moved, 'チップに答えが出たまま「終止形」を問う');
  // 2026-12-25: 活用表用の用例が判別でも出るようになり、「しむ」は判別のまま練習できる。足りない活用形を補い、「らし」も練習できる。
  assert.deepEqual(await start('form', 'aux', 'しむ'), ['form', ''], '問題が足りているのに、活用表へ移る');
  await page.locator('[data-quiz-mode="lemma"]').click();
  await settle(page);
  assert.deepEqual(await start('form', 'aux', 'らし'), ['form', ''], '問題が足りているのに、活用表へ移る');
  await page.locator('[data-quiz-mode="lemma"]').click();
  await settle(page);
  // 問題が5つに届かない助動詞はもう無いので、「らし」を1問に減らして確かめる。
  assert.equal(await page.evaluate(`(()=>{const one=quizRecords.find(r=>r.itemId==='rashi_aux'&&r.formQuizEligible);
    quizRecords=quizRecords.filter(r=>r.itemId!=='rashi_aux'||r===one);return quizRecords.filter(r=>r.itemId==='rashi_aux').length})()`), 1);
  assert.deepEqual(await start('form', 'aux', 'らし'), moved, '同じ問題が10回続く');
  // 練習を続けて選んでも、終わったら、はじめのモードへ戻る。レベルを下げても練習は続く。
  await openRecord(page);
  await page.locator('[data-review-pos="aux"]').click();
  await page.locator('.kind-ring', { hasText: 'けり' }).first().click();
  await page.locator('#practiceKind').click();
  await settle(page);
  await page.evaluate("session={...session,results:session.results.concat(Array(10).fill({correct:false,revealed:false,level:3,points:0,marks:[],cells:{correct:0,total:3},misses:[],heading:'けり'}))};showResult()");
  await page.locator('#lowerLevel').click();
  await settle(page);
  assert.deepEqual([await chip(page), (await state(page)).ids], ['練習：けり ▾', ['keri']], 'レベルを下げると練習が終わる');
  await page.evaluate("session={...session,results:Array(10).fill({correct:true,revealed:false,level:3,points:0,marks:[],cells:{correct:3,total:3},misses:[],heading:'けり'})};showResult()");
  await page.locator('#normalSession').click();
  await settle(page);
  assert.deepEqual([(await state(page)).mode, await chip(page), await page.locator('[data-quiz-mode="form"]').getAttribute('aria-pressed')], ['form', '出題：形容詞・形容動詞 ▾', 'true'], '元のモードへ戻らない');
  await page.context().close();
}
