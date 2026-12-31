// カード図鑑。リストに持っている最上位のカードを出すこと、用例札の条件・案内・表と裏の組み方。
import assert from 'node:assert/strict';
import { buildSeries } from '../../conj/kotodama-release/series-catalog.mjs';
import { fillTable, saved, settle, showTable, type Context } from './harness.ts';

const KEY = 'koten:conj:kotodama:trial:v1';
const deck = buildSeries().cards as any[];
/** 持ち札と、配り方の途中経過を入れた記録。 */
const state = (ids: string[], release?: object) => JSON.stringify({
  version: 1, policyVersion: 'policy-v1', counts: {}, total: 0, seen: {}, milestones: {}, packs: {},
  inventory: Object.fromEntries(ids.map((id) => [id, { total: 1, earned: 1, pack: 0 }])),
  release: { version: 'release-candidate-1', graded: 40, lastGrant: 30, credits: {}, repeat: null, seen: {}, ...release },
});
const open = async (page: any) => { await page.evaluate("document.getElementById('kdEntry').click()"); await settle(page); };
const group = async (page: any, id: string) => { await page.evaluate(`document.getElementById('kd-group-${id}').click()`); await settle(page); };
const hint = (page: any) => page.evaluate("document.querySelector('#kdVariants .kd-series-hint')?.textContent??''");
const cover = (page: any, id: string) => page.evaluate(`(()=>{const tile=document.querySelector('#kd-group-${id} .kd-tile');
  return [['kd-SR','kd-R','kd-basic','kd-N','kd-locked-face'].find(name=>tile.classList.contains(name)),tile.querySelector('.kd-word')?.textContent];})()`);

async function covers(context: Context): Promise<void> {
  const ids = ['ru_aux:N:0', 'ru_aux:v2:form:main:0', 'raru_aux:N:0', 'raru_aux:R:1', 'zu:N:0', 'zu:R:0', 'example:aux-zu-006', 'su_aux:v2:form:main:1'];
  const page = await context.open({ width: 375, height: 667 }, { storage: { [KEY]: state(ids, { modes: { ru_aux: ['table', 'form'], raru_aux: ['table'] } }) } });
  await open(page);
  assert.deepEqual(await cover(page, 'ru_aux'), ['kd-basic', 'る'], '基本と活用形なら基本');
  assert.deepEqual(await cover(page, 'raru_aux'), ['kd-R', 'らる'], 'R を持っていれば R');
  assert.deepEqual(await cover(page, 'zu'), ['kd-SR', 'ず'], '用例札を持っていれば用例札。表紙には助動詞を出す');
  assert.equal((await cover(page, 'su_aux'))[0], 'kd-N', '活用形だけなら活用形');
  assert.equal((await cover(page, 'keri'))[0], 'kd-locked-face', '未獲得');
  await group(page, 'raru_aux');
  assert.match(await hint(page), /2つ以上の出題モードで正解/, '1つのモードだけでは、条件を案内する');
  await group(page, 'ru_aux');
  assert.match(await hint(page), /集めるほど/, '条件を満たしたあとの案内');
  await group(page, 'zu');
  assert.equal(await hint(page), '', '用例札を持っていれば案内しない');
  await page.context().close();
}

/** 2つ目のモードで正解し、ほかの札がそろっていれば、必ず用例札が届く。1つのモードだけなら届かない。 */
async function earn(context: Context): Promise<void> {
  const rest = deck.filter((card) => card.grammarId === 'keri' && !['example', 'complete'].includes(card.kind)).map((card) => card.cardId);
  await Promise.all([[['form'], true], [[], false]].map(async ([modes, arrives]) => {
    const page = await context.open({ width: 390, height: 664 }, { storage: {
      conjRangePreferences: JSON.stringify({ version: 1, preset: 'aux' }), [KEY]: state(rest, { credits: { keri: 9 }, modes: { keri: modes } }) } });
    await page.evaluate("window.__cards=[];addEventListener('koten:conj-card',event=>window.__cards.push(event.detail.id))");
    await showTable(page, 'keri');
    await fillTable(page);
    await page.evaluate('grade()');
    await saved(page);
    await page.waitForFunction(`JSON.parse(localStorage.getItem('${KEY}')).release.modes?.keri?.includes('table')`);
    await settle(page);
    assert.equal((await page.evaluate('window.__cards')).includes('example:aux-keri-001'), arrives, `けり: 前に正解したモード ${modes}`);
    if (arrives) { await open(page); assert.deepEqual(await cover(page, 'keri'), ['kd-SR', 'けり']); }
    await page.context().close();
  }));
}

/** QR の同期で解答とカードが届いた端末。前に別の端末で解いた分も、用例札の条件に数える。 */
async function synced(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 });
  await open(page);
  await group(page, 'keri');
  assert.match(await hint(page), /2つ以上の出題モードで正解/);
  const at = '2026-12-01T00:00:00.000Z';
  await page.evaluate(async (records: any) => {
    const api = (window as any).ConjRecordTransfer, ledger = api.read(localStorage);
    await api.commitImport(localStorage, { incoming: { ...ledger, events: records, backups: [] }, cards: ['keri:N:0'], sources: { 'keri:N:0': 'far-1' } });
  }, [
    { id: 'far-1', at, delta: { correct: 1, total: 1, slots: { 'keri:main:2': { c: 1 } } }, recent: '1', quizEvents: [] },
    { id: 'far-2', at, delta: { points: 1 }, recent: '1', quizEvents: [{ itemId: 'keri', quizMode: 'form', correct: true }] },
  ]);
  await page.waitForFunction("document.querySelector('#kdVariants .kd-series-hint')?.textContent.includes('集めるほど')");
  assert.deepEqual(await cover(page, 'keri'), ['kd-basic', 'けり']);
  await page.context().close();
}

/** 28枚の表と裏。文句が見出し・説明・枠に触れず、助動詞に色が付き、裏の用例と訳が枠に収まること。 */
async function faces(context: Context, size: { width: number; height: number }): Promise<void> {
  const examples = deck.filter((card) => card.kind === 'example');
  const page = await context.open(size, { storage: { [KEY]: state(examples.map((card) => card.cardId)) } });
  await open(page);
  for (const card of examples) {
    const tag = `${size.width}×${size.height} ${card.cardId}`;
    await group(page, card.grammarId);
    await page.evaluate(`document.getElementById(${JSON.stringify('kd-art-' + card.cardId)}).click()`);
    await settle(page);
    const front = await page.evaluate(() => {
      const face = document.querySelector('.kd-front-content')!, box = (name: string) => face.querySelector(name)!.getBoundingClientRect();
      const all = face.getBoundingClientRect(), phrase = box('.kd-phrase'), foot = box('.kd-fc-foot'), rank = box('.kc-rank');
      return { text: [...face.querySelectorAll('.kd-phrase-line')].map((line) => line.textContent), key: !!face.querySelector('.kd-phrase em')?.textContent,
        spill: phrase.left < all.left + 6 || phrase.right > all.right - 6, head: phrase.top < box('.kd-fc-head').bottom, foot: phrase.bottom > foot.top,
        out: foot.bottom > all.bottom || [...face.querySelectorAll('.kd-fc-foot > *')].some((one) => { const r = one.getBoundingClientRect(); return r.right > rank.left && r.bottom > rank.top && r.top < rank.bottom && one.textContent!.length * parseFloat(getComputedStyle(one).fontSize) > rank.left - r.left; }) };
    });
    assert.deepEqual(front, { text: card.lines, key: true, spill: false, head: false, foot: false, out: false }, `${tag}: 表`);
    await page.evaluate("document.getElementById('kdFlip').click()");
    await settle(page);
    const back = await page.evaluate(() => {
      const copy = document.getElementById('kdVerticalCopy')!;
      return { parts: ['.kc-example mark', '.kc-translation', '.kc-source'].filter((name) => !copy.querySelector(name)?.textContent), wide: copy.scrollWidth > copy.clientWidth + 2, tall: copy.scrollHeight > copy.clientHeight + 2 };
    });
    assert.deepEqual(back, { parts: [], wide: false, tall: false }, `${tag}: 裏`);
    await page.evaluate("document.getElementById('kdDetailClose').click()");
  }
  await page.context().close();
}

export async function cards(context: Context): Promise<void> {
  await Promise.all([covers(context), earn(context), synced(context)]);
  await Promise.all([{ width: 320, height: 568 }, { width: 402, height: 760 }, { width: 1280, height: 800 }].map((size) => faces(context, size)));
}
