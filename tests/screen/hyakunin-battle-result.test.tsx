import { render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import poems from '../../packages/hyakunin/src/data/generated/poems.json';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';

const store = vi.hoisted(() => ({ battle: [] as unknown[] }));
vi.mock('../../packages/hyakunin/src/karuta/cards.ts', async (importOriginal) => ({ ...await importOriginal<object>(), imageCardsEnabled: true }));
vi.mock('../../packages/hyakunin/src/karuta/records.ts', async (importOriginal) => ({
  ...await importOriginal<object>(), readRecords: () => Promise.resolve({ practice: [], recall: [], battle: store.battle, room: [] }) }));
const { BattleResult } = await import('../../packages/hyakunin/src/karuta/BattleResult.tsx');
const { MyProfile } = await import('../../packages/hyakunin/src/karuta/ProfileCat.tsx');

const cards = makeCards(poems as Poem[]).slice(0, 12);
let root: HTMLDivElement;
beforeEach(() => { localStorage.clear(); store.battle = []; root = document.createElement('div'); document.body.append(root); });
afterEach(() => { render(null, root); root.remove(); });
async function show(node: ComponentChild) {
  await act(async () => { render(node, root); });
  for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); });
}
const me = (score: number) => ({ key: 'me', name: 'あなた', cat: 1, score, me: true });
const rival = (key: string, score: number) => ({ key, name: key, cat: 2, score });

test('対戦結果: 取った札が画像で並び、台の札の数と王冠が枚数に合う', async () => {
  await show(<BattleResult badge="Lv1" players={[me(4), rival('番長', 2)]} taken={cards.slice(0, 4)} stats={{ medianMs: 1234, mistakes: 0 }}><button type="button">もう一度</button></BattleResult>);
  const pictures = [...root.querySelectorAll<HTMLImageElement>('.karuta-battle-gains li img')];
  expect(pictures.map((image) => image.src.slice(-12))).toEqual(cards.slice(0, 4).map((card) => `f1s1_${String(card.poem.cardNo).padStart(3, '0')}.jpg`));
  const columns = [...root.querySelectorAll<HTMLElement>('.karuta-podium li')];
  expect(columns.map((column) => column.querySelectorAll('.karuta-podium__cards rect').length)).toEqual([4, 2]);
  expect(columns.map((column) => !!column.querySelector('.karuta-podium__crown'))).toEqual([true, false]);
  expect(root.textContent).toContain('あなたの勝ち');
  expect(root.querySelector('[data-points] dd')!.textContent).toBe('+8');
  expect(root.querySelector('.karuta-battle-titles')).toBeNull();
});

test('対戦結果: 1枚も取れなくても崩れず、負けと引き分けを区別する', async () => {
  await show(<BattleResult badge="Lv1" players={[me(0), rival('番長', 0), rival('日食', 7)]} taken={[]} stats={{ medianMs: null, mistakes: 0 }}><i /></BattleResult>);
  expect(root.textContent).toContain('日食の勝ち');
  expect(root.querySelector('.karuta-battle-gains__none')).not.toBeNull();
  expect([...root.querySelectorAll('.karuta-podium li')].map((column) => column.querySelectorAll('.karuta-podium__cards rect').length)).toEqual([0, 0, 7]);
  expect(root.querySelector('[data-points] dd')!.textContent).toBe('+0');
  await show(<BattleResult badge="1対1" players={[me(0), rival('相手', 0)]} taken={[]}><i /></BattleResult>);
  expect(root.textContent).toContain('引き分け');
  expect(root.querySelector('.karuta-podium__crown')).toBeNull();
  expect(root.querySelectorAll('.karuta-battle-facts > div').length).toBe(1);
});

test('対戦結果: この対戦で上がった称号だけがメダルで出る', async () => {
  const played = cards.slice(0, 10).map((card) => ({ poemId: card.poem.poemId, owner: 'me', ms: 1500 }));
  store.battle = [{ id: 'g1', date: '2026-12-22T00:00:00.000Z', kind: 'cpu', level: 1, fightLevel: 1, cpu: { id: 'c001', v: 1 }, mine: 10, theirs: 0, mistakes: 0, cpuFaults: 0, memorize: 0, cards: played }];
  await show(<BattleResult badge="Lv1" savedId="g1" players={[me(10), rival('番長', 0)]} taken={cards.slice(0, 10)}><i /></BattleResult>);
  expect([...root.querySelectorAll('.karuta-battle-titles .ha-medal')].map((medal) => medal.textContent)).toEqual(['札', '丁寧', '勝']);
});

test('猫: 30種から選び、続けて花（花なしか50種）を選ぶと残り、名前は花鳥風月に替わって選べない', async () => {
  localStorage.setItem('hyakunin.karuta.player-name.v1', JSON.stringify({ v: 1, code: '0000' }));
  await show(<MyProfile shown />);
  expect(root.textContent).not.toContain('猫の少将');
  const code = JSON.parse(localStorage.getItem('hyakunin.karuta.player-name.v1')!).code as string;
  expect(code).toMatch(/^kfb1:/);
  await act(async () => { root.querySelector<HTMLButtonElement>('.karuta-profile__cat')!.click(); });
  const choices = [...root.querySelectorAll<HTMLButtonElement>('.karuta-cat-choices button')];
  expect(choices.length).toBe(30);
  await act(async () => { choices[16].click(); });
  expect(JSON.parse(localStorage.getItem('hyakunin.karuta.player-cat.v1')!)).toEqual({ v: 1, cat: 17 });
  // 猫を選ぶと、その猫の花の一覧に替わる。先頭は花なし。
  const flowers = [...root.querySelectorAll<HTMLButtonElement>('.karuta-cat-choices button')];
  expect(flowers.length).toBe(51);
  expect(flowers[0].getAttribute('aria-label')).toBe('花なし');
  expect(flowers[0].getAttribute('aria-pressed')).toBe('true');
  // 花の下に小さく名前が出る。花なしは「なし」（2026-12-26 利用者指示）。
  expect(flowers.map((button) => button.querySelector('.karuta-cat-choices__name')!.textContent).slice(0, 3)).toEqual(['なし', '梅', '金盞花']);
  expect(new Set(flowers.map((button) => button.textContent)).size).toBe(51);
  expect(flowers[8].querySelector('img')!.getAttribute('src')).toContain('mascot/flower-coats/p17-f08.webp');
  await act(async () => { flowers[8].click(); });
  expect(JSON.parse(localStorage.getItem('hyakunin.karuta.player-cat.v1')!)).toEqual({ v: 1, cat: 817 });
  // 選んだ花の上に、名前の読みと、ふだん呼ぶ名前が吹き出しで出る（2026-12-26 利用者指示）。
  expect([...root.querySelectorAll('.karuta-flower-reading b')].map((line) => line.textContent)).toEqual(['るりからくさ', 'ネモフィラ']);
  expect(flowers[8].closest('li')!.querySelector('.karuta-flower-reading')).not.toBeNull();
  expect(root.querySelector('.karuta-profile__cat img')!.getAttribute('src')).toContain('p17-f08.webp');
  // 猫に戻って選び直しても、花はそのまま。
  await act(async () => { root.querySelector<HTMLButtonElement>('.karuta-cat-back')!.click(); });
  const again = [...root.querySelectorAll<HTMLButtonElement>('.karuta-cat-choices button')];
  expect(again.length).toBe(30);
  expect(again[16].getAttribute('aria-pressed')).toBe('true');
  await act(async () => { again[1].click(); });
  expect(JSON.parse(localStorage.getItem('hyakunin.karuta.player-cat.v1')!)).toEqual({ v: 1, cat: 802 });
  await act(async () => { root.querySelector<HTMLButtonElement>('.karuta-cat-choices button[aria-label="花なし"]')!.click(); });
  expect(JSON.parse(localStorage.getItem('hyakunin.karuta.player-cat.v1')!)).toEqual({ v: 1, cat: 2 });
  await act(async () => { root.querySelector<HTMLButtonElement>('.karuta-cat-back')!.click(); });
  await act(async () => { root.querySelectorAll<HTMLButtonElement>('.karuta-cat-choices button')[16].click(); });
  await act(async () => { root.querySelector<HTMLButtonElement>('.karuta-cat-choices button[aria-label="瑠璃唐草"]')!.click(); });
  await show(null);
  await show(<MyProfile shown={false} />);
  expect(root.querySelector('.karuta-profile__cat')!.getAttribute('aria-label')).toContain('三毛・瑠璃唐草');
  expect(JSON.parse(localStorage.getItem('hyakunin.karuta.player-name.v1')!).code).toBe(code);
});

test('対戦結果: 同じ部屋で続けた対戦の星が並び、1回目には出ない', async () => {
  await show(<BattleResult badge="1対1" players={[{ ...me(4), stars: ['win', 'lose', 'draw'] }, { ...rival('相手', 4), stars: ['lose', 'win', 'draw'] }]} taken={[]}><i /></BattleResult>);
  const stars = [...root.querySelectorAll<HTMLElement>('.karuta-podium__stars')];
  expect(stars.map((row) => row.textContent)).toEqual(['勝負分', '負勝分']);
  expect(stars[0]!.getAttribute('aria-label')).toBe('1勝1敗1分け');
  await show(<BattleResult badge="1対1" players={[{ ...me(4), stars: [] }, { ...rival('相手', 2), stars: [] }]} taken={[]}><i /></BattleResult>);
  expect(root.querySelector('.karuta-podium__stars')).toBeNull();
});
