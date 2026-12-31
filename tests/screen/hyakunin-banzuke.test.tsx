import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { Banzuke } from '../../packages/hyakunin/src/karuta/Banzuke.tsx';
import { addBout, addCpuBout, banzukeToken, joinBanzuke, knownRank, leaveBanzuke, rankIsDue, readBanzuke, weekBouts } from '../../packages/hyakunin/src/karuta/banzuke-store.ts';
import { myNameCode, playerName } from '../../packages/hyakunin/src/karuta/player-name.ts';
import { myCat } from '../../packages/hyakunin/src/karuta/player-cat.ts';
import { MyProfile } from '../../packages/hyakunin/src/karuta/ProfileCat.tsx';
import { drawNameCode } from '../../services/karuta-battle/player-names.mjs';
import { TITLE_IDS, weekOf, WEEK_MS } from '../../services/karuta-battle/banzuke.mjs';

// The own week and the banzuke (2026-12-23 利用者指示).
let root: HTMLDivElement;
const ask = vi.fn();
const closed = { open: false, rows: [], me: null };
const answer = (body: object, ok = true) => ask.mockImplementation(() => Promise.resolve({ ok, json: () => Promise.resolve(body) }));
const settle = async () => { for (let i = 0; i < 6; i++) await act(async () => { await Promise.resolve(); }); };
async function show() { await act(async () => { render(<Banzuke endpoint="https://battle.invalid" />, root); }); await settle(); }
const gear = () => root.querySelector<HTMLButtonElement>('button[aria-label="ランキングの設定"]')!;
const dialog = () => root.querySelector('dialog');
async function press(label: string) { await act(async () => { [...dialog()!.querySelectorAll('button')].find((item) => item.textContent === label)!.click(); }); await settle(); }
async function openSettings() { await act(async () => { gear().click(); }); await settle(); }
const toggle = () => root.querySelector<HTMLInputElement>('input[role="switch"]')!;
const sent = () => ask.mock.calls.map(([url, init]) => [String(url).replace('https://battle.invalid/v1/', ''), JSON.parse((init as RequestInit).body as string)]);

beforeEach(() => { localStorage.clear(); ask.mockReset(); vi.stubGlobal('fetch', ask); root = document.createElement('div'); document.body.append(root); });
afterEach(() => { render(null, root); root.remove(); vi.unstubAllGlobals(); });

it('keeps one result a match, the latest hundred against the CPU, and starts again on Monday', () => {
  const now = Date.UTC(2026, 11, 23);
  addBout('a', 'W', now); addBout('a', 'L', now); addBout('b', 'D', now);
  expect(weekBouts(now)).toEqual(['W', 'D']);
  for (let i = 0; i < 105; i++) addBout('n' + i, i < 5 ? 'W' : 'L', now, true);
  expect(weekBouts(now)).toEqual(['W', 'D', ...Array(100).fill('L')]);
  addBout('c', 'W', now);
  expect(weekBouts(now)).toHaveLength(103);
  expect(weekBouts(now + WEEK_MS)).toEqual([]);
});

it('shows the own week without the service', async () => {
  addBout('a', 'W'); addBout('b', 'L');
  ask.mockRejectedValue(new Error('offline'));
  await show();
  expect(root.querySelector('.karuta-week__stars')!.getAttribute('aria-label')).toBe('1勝1敗');
  expect(root.querySelector('.karuta-week')!.textContent).toContain('1勝1敗');
  expect([...root.querySelectorAll('.karuta-stamp')].slice(0, 3).map((item) => item.textContent)).toEqual(['勝', '負', '3']);
  expect(root.querySelector('.karuta-banzuke__court')).toBeNull();
  expect(sent()).toEqual([['banzuke', { token: banzukeToken() }]]);
});

it('starts on the ranking, leaves by one switch and stays out until chosen again', async () => {
  answer({ week: 1, now: closed, last: closed });
  await show();
  expect(toggle()).toBeNull();
  await openSettings();
  expect(toggle().checked).toBe(true);
  const token = banzukeToken();
  expect(token).toMatch(/^[0-9a-f]{64}$/);
  expect(sent().at(-1)).toEqual(['banzuke', { token }]);
  ask.mockClear();
  await act(async () => { toggle().click(); }); await settle();
  expect(dialog()!.textContent).toContain('ランキング用の記録は消えてしまいます');
  await press('キャンセル');
  expect(dialog()).toBeNull();
  expect(toggle().checked).toBe(true);
  expect(sent()).toEqual([]);
  answer({}, false);
  await act(async () => { toggle().click(); }); await settle();
  await press('反映をやめる');
  expect(root.querySelector('[role="alert"]')).not.toBeNull();
  expect(banzukeToken()).toBe(token);
  answer({ week: 1, now: closed, last: closed });
  await act(async () => { toggle().click(); }); await settle();
  await press('反映をやめる');
  expect(sent().some(([route, body]) => route === 'banzuke/leave' && body.token === token)).toBe(true);
  expect(banzukeToken()).toBeUndefined();
  expect(toggle().checked).toBe(false);
  ask.mockClear();
  await addCpuBout('https://battle.invalid', 'W', 6);
  expect(sent()).toEqual([]);
  expect(weekBouts()).toEqual(['W']);
  await act(async () => { toggle().click(); }); await settle();
  expect(banzukeToken()).toMatch(/^[0-9a-f]{64}$/);
  expect(banzukeToken()).not.toBe(token);
});

it('sends a CPU result with the name and the cat, and sends it again later when that fails', async () => {
  answer({}, false);
  await addCpuBout('https://battle.invalid', 'W', 6);
  const [route, body] = sent()[0]!;
  expect(route).toBe('banzuke/cpu');
  expect(Object.keys(body).sort()).toEqual(['cat', 'level', 'matchId', 'name', 'result', 'token']);
  expect(body.level).toBe(6);
  ask.mockClear();
  answer({ week: 1, now: closed, last: closed });
  await show();
  expect(sent()).toEqual([['banzuke/cpu', body], ['banzuke', { token: body.token }]]);
  ask.mockClear();
  await addCpuBout('https://battle.invalid', 'L', 3);
  expect(sent().map(([, { result }]) => result)).toEqual(['L']);
  expect(weekBouts()).toEqual(['W', 'L']);
});

it('lists ranks, cats and names, with the own rank beside the own week', async () => {
  joinBanzuke();
  const rows = ['太政大臣', '太政大臣', '右大臣'].map((rank) => ({ rank, name: drawNameCode(), cat: 2 }));
  answer({ week: 1, now: { open: true, rows, me: { rank: '歌人', record: 'WDL' } }, last: closed });
  await show();
  expect(root.querySelectorAll('.karuta-banzuke__rows li')).toHaveLength(3);
  expect(root.querySelector('.karuta-week')!.textContent).toContain('歌人');
  expect(root.querySelector('.karuta-week__stars')!.getAttribute('aria-label')).toBe('1勝1敗1分け');
  expect(root.querySelectorAll('.karuta-week__stars .karuta-stamp')).toHaveLength(15);
});

it('adds a row to the stamp card when more than fifteen matches count', async () => {
  joinBanzuke();
  answer({ week: 1, now: { open: false, rows: [], me: { rank: null, record: 'W'.repeat(18) } }, last: closed });
  await show();
  expect(root.querySelectorAll('.karuta-week__stars .karuta-stamp')).toHaveLength(20);
  expect(root.querySelectorAll('.karuta-week__stars [data-empty]')).toHaveLength(2);
});

it('shows the latest thirty stamps of a long week, and the whole week in the total', async () => {
  joinBanzuke();
  answer({ week: 1, now: { open: false, rows: [], me: { rank: null, record: 'L'.repeat(70) + 'W'.repeat(30) } }, last: closed });
  await show();
  expect(root.querySelectorAll('.karuta-week__stars .karuta-stamp')).toHaveLength(30);
  expect(root.querySelectorAll('.karuta-week__stars [data-empty]')).toHaveLength(0);
  expect([...root.querySelectorAll('.karuta-week__stars .karuta-stamp')].every((item) => item.textContent === '勝')).toBe(true);
  expect(root.querySelector('.karuta-week__total')!.textContent).toBe('30勝70敗');
});

it('gathers the icon, the name and the switch behind the gear, and changes the cat everywhere at once', async () => {
  answer({ week: 1, now: closed, last: closed });
  await act(async () => { render(<><MyProfile shown={false} /><Banzuke endpoint="https://battle.invalid" /></>, root); }); await settle();
  expect(gear().getAttribute('aria-expanded')).toBe('false');
  await openSettings();
  const panel = root.querySelector('.karuta-ranking-settings')!;
  expect(panel.textContent).toContain(playerName(myNameCode()));
  expect(panel.textContent).toContain('対戦成績をランキングに反映');
  await act(async () => { panel.querySelector<HTMLButtonElement>('#karuta-ranking-cat-trigger')!.click(); }); await settle();
  const other = myCat() === 17 ? '白猫' : '三毛';
  await act(async () => { panel.querySelector<HTMLButtonElement>(`button[aria-label="${other}"]`)!.click(); }); await settle();
  expect(myCat()).toBe(other === '三毛' ? 17 : 1);
  expect([...root.querySelectorAll('.karuta-profile__cat')].map((item) => item.getAttribute('aria-label'))).toEqual(Array(2).fill(`猫を選ぶ（いまは${other}）`));
  // 猫のあとは花を選ぶ。選ぶと閉じる。
  expect(panel.querySelector('#karuta-ranking-cat-trigger')!.getAttribute('aria-expanded')).toBe('true');
  await act(async () => { panel.querySelector<HTMLButtonElement>('button[aria-label="花なし"]')!.click(); }); await settle();
  expect(panel.querySelector('#karuta-ranking-cat-trigger')!.getAttribute('aria-expanded')).toBe('false');
});

it('says playing puts the name on, and a tap on 公卿 or 殿上人 tells what they were (2026-12-25)', async () => {
  joinBanzuke();
  const code = drawNameCode();
  answer({ week: 1, now: { open: true, rows: [{ rank: '太政大臣', name: code, cat: 3 }, { rank: '侍従', name: code, cat: 4 }], me: null }, last: closed });
  await show();
  expect(root.textContent).not.toContain('集まると');
  expect(root.querySelector('.karuta-banzuke .karuta-level-note')!.textContent).toBe('対戦するとランキングに載ります。');
  const heading = (name: string) => [...root.querySelectorAll<HTMLButtonElement>('.karuta-banzuke__group')].find((item) => item.textContent === name)!;
  expect(heading('公卿').getAttribute('aria-expanded')).toBe('false');
  expect(root.querySelector('.karuta-banzuke__about')).toBeNull();
  await act(async () => { heading('殿上人').click(); });
  expect(heading('殿上人').getAttribute('aria-expanded')).toBe('true');
  expect(root.querySelector('.karuta-banzuke__about')!.textContent).toContain('清涼殿');
  await act(async () => { heading('殿上人').click(); });
  expect(root.querySelector('.karuta-banzuke__about')).toBeNull();
});

it('closes the bubble of a heading on a tap elsewhere or Escape, and shows one at a time (2026-12-30)', async () => {
  answer({ week: 1, now: closed, last: closed });
  await show();
  const [court, hall] = [...root.querySelectorAll<HTMLButtonElement>('.karuta-banzuke__group')];
  const tap = (item: HTMLElement) => act(async () => { item.dispatchEvent(new Event('pointerdown', { bubbles: true })); item.click(); });
  const about = () => [...root.querySelectorAll('.karuta-banzuke__about')].map((item) => item.textContent);
  await tap(court!);
  expect(document.getElementById(court!.getAttribute('aria-controls')!)!.textContent).toContain('大納言');
  await tap(hall!);
  expect(about()).toHaveLength(1);
  expect(about()[0]).toContain('清涼殿');
  await tap(root.querySelector('.karuta-week')!);
  expect(about()).toEqual([]);
  await tap(court!);
  await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  expect(about()).toEqual([]);
});

it('keeps the own office as last read for this week only, and forgets it on leaving (2026-12-30)', async () => {
  joinBanzuke();
  expect(knownRank()).toBeNull();
  expect(rankIsDue()).toBe(false);
  addBout('a', 'W');
  expect(rankIsDue()).toBe(true);
  answer({ week: weekOf(Date.now()), now: { open: true, rows: [], me: { rank: '大納言', record: 'W' } }, last: closed });
  await readBanzuke('https://battle.invalid');
  expect(knownRank()).toBe('大納言');
  expect(knownRank(Date.now() + WEEK_MS)).toBeNull();
  // Not asked again until a new match or five minutes later.
  expect(rankIsDue()).toBe(false);
  addBout('b', 'L');
  expect(rankIsDue()).toBe(true);
  answer({}, false);
  await expect(readBanzuke('https://battle.invalid')).rejects.toThrow();
  expect(knownRank()).toBe('大納言');
  answer({});
  await leaveBanzuke('https://battle.invalid');
  expect(knownRank()).toBeNull();
});

it('keeps the note on climbing once the player is on it', async () => {
  joinBanzuke();
  answer({ week: 1, now: { open: true, rows: [{ rank: '侍従', name: drawNameCode(), cat: 4 }], me: { rank: '侍従', record: 'L' } }, last: closed });
  await show();
  expect(root.querySelector('.karuta-banzuke .karuta-level-note')!.textContent).toContain('大臣になれるのは、人間に勝った人だけです。');
});

it('sends the own learning titles and opens a person on a tap with the week and the titles, never a count (2026-12-26)', async () => {
  joinBanzuke();
  const code = drawNameCode();
  const titles = [[TITLE_IDS[0], 2], [TITLE_IDS[1], 4]] as const;
  answer({ week: 1, now: { open: true, rows: [{ rank: '太政大臣', name: code, cat: 3, record: 'WLW', titles: [...titles, ['made.up', 1]] }], me: null }, last: closed });
  await act(async () => { render(<Banzuke endpoint="https://battle.invalid" loadTitles={() => Promise.resolve(titles)} />, root); });
  await settle();
  expect(sent().find(([path]) => path === 'banzuke')![1]).toEqual({ token: banzukeToken(), titles });
  const who = root.querySelector<HTMLButtonElement>('.karuta-banzuke__who')!;
  expect(who.getAttribute('aria-expanded')).toBe('false');
  expect(root.querySelector('.karuta-banzuke__person')).toBeNull();
  await act(async () => { who.click(); });
  const person = root.querySelector('.karuta-banzuke__person')!;
  expect(person.querySelector('.karuta-banzuke__record')!.getAttribute('aria-label')).toBe('2勝1敗');
  expect(person.querySelectorAll('.karuta-stamp')).toHaveLength(3);
  expect(person.querySelectorAll('.karuta-banzuke__titles li')).toHaveLength(2);
  expect(person.querySelector('.karuta-banzuke__titles li')!.getAttribute('aria-label')).toMatch(/3段のうち2段$/);
  expect(person.textContent).not.toMatch(/回正解|首|習熟|ポイント/);
  await act(async () => { who.click(); });
  expect(root.querySelector('.karuta-banzuke__person')).toBeNull();
});

it('reads the banzuke without titles when they cannot be read', async () => {
  joinBanzuke();
  answer({ week: 1, now: closed, last: closed });
  await act(async () => { render(<Banzuke endpoint="https://battle.invalid" loadTitles={() => Promise.reject(new Error('x'))} />, root); });
  await settle();
  expect(sent().find(([path]) => path === 'banzuke')![1]).toEqual({ token: banzukeToken() });
});
