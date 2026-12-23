import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { Banzuke } from '../../packages/hyakunin/src/karuta/Banzuke.tsx';
import { addBout, banzukeToken, joinBanzuke, weekBouts } from '../../packages/hyakunin/src/karuta/banzuke-store.ts';
import { drawNameCode } from '../../services/karuta-battle/player-names.mjs';
import { WEEK_MS } from '../../services/karuta-battle/banzuke.mjs';

// The own week and the banzuke (2026-12-23 利用者指示).
let root: HTMLDivElement;
const ask = vi.fn();
const closed = { open: false, rows: [], me: null };
const answer = (body: object, ok = true) => ask.mockImplementation(() => Promise.resolve({ ok, json: () => Promise.resolve(body) }));
const settle = async () => { for (let i = 0; i < 6; i++) await act(async () => { await Promise.resolve(); }); };
async function show() { await act(async () => { render(<Banzuke endpoint="https://battle.invalid" />, root); }); await settle(); }
const toggle = () => root.querySelector<HTMLInputElement>('input[role="switch"]')!;
const sent = () => ask.mock.calls.map(([url, init]) => [String(url).replace('https://battle.invalid/v1/', ''), JSON.parse((init as RequestInit).body as string)]);

beforeEach(() => { localStorage.clear(); ask.mockReset(); vi.stubGlobal('fetch', ask); root = document.createElement('div'); document.body.append(root); });
afterEach(() => { render(null, root); root.remove(); vi.unstubAllGlobals(); });

it('keeps one result a match, fifteen a week, and starts again on Monday', () => {
  const now = Date.UTC(2026, 11, 23);
  addBout('a', 'W', now); addBout('a', 'L', now); addBout('b', 'D', now);
  expect(weekBouts(now)).toEqual(['W', 'D']);
  for (let i = 0; i < 20; i++) addBout('n' + i, 'L', now);
  expect(weekBouts(now)).toHaveLength(15);
  expect(weekBouts(now + WEEK_MS)).toEqual([]);
});

it('shows the own week without the service, and asks nothing about the player until they choose', async () => {
  addBout('a', 'W'); addBout('b', 'L');
  ask.mockRejectedValue(new Error('offline'));
  await show();
  expect(root.querySelector('.karuta-week__stars')!.getAttribute('aria-label')).toBe('1勝1敗');
  expect(root.querySelector('.karuta-week')!.textContent).toContain('1勝1敗');
  expect([...root.querySelectorAll('.karuta-stamp')].slice(0, 3).map((item) => item.textContent)).toEqual(['勝', '負', '3']);
  expect(root.querySelector('.karuta-banzuke')).toBeNull();
  expect(sent()).toEqual([['banzuke', {}]]);
});

it('joins and leaves by one switch, and keeps the token when leaving fails', async () => {
  answer({ week: 1, now: closed, last: closed });
  await show();
  expect(toggle().checked).toBe(false);
  await act(async () => { toggle().click(); }); await settle();
  const token = banzukeToken();
  expect(token).toMatch(/^[0-9a-f]{64}$/);
  expect(sent().at(-1)).toEqual(['banzuke', { token }]);
  answer({}, false);
  await act(async () => { toggle().click(); }); await settle();
  expect(root.querySelector('[role="alert"]')).not.toBeNull();
  expect(banzukeToken()).toBe(token);
  answer({ week: 1, now: closed, last: closed });
  await act(async () => { toggle().click(); }); await settle();
  expect(sent().some(([route, body]) => route === 'banzuke/leave' && body.token === token)).toBe(true);
  expect(banzukeToken()).toBeUndefined();
  expect(toggle().checked).toBe(false);
});

it('lists ranks, cats, names and stars, with the own rank beside the own week', async () => {
  joinBanzuke();
  const rows = [['太政大臣', 8], ['太政大臣', 8], ['右大臣', 7.5]].map(([rank, stars]) => ({ rank, stars, name: drawNameCode(), cat: 2 }));
  answer({ week: 1, now: { open: true, rows, me: { rank: '歌人', record: 'WDL' } }, last: closed });
  await show();
  expect(root.querySelectorAll('.karuta-banzuke__rows li')).toHaveLength(3);
  expect(root.querySelector('.karuta-week')!.textContent).toContain('歌人');
  expect(root.querySelector('.karuta-week__stars')!.getAttribute('aria-label')).toBe('1勝1敗1分け');
});
