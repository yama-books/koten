import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import poems from '../../packages/hyakunin/src/data/generated/poems.json';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import { weekOf } from '../../services/karuta-battle/banzuke.mjs';
import { decodePool, HYAKUNIN_POEM_IDS, HYAKUNIN_VERSION } from '../../services/karuta-battle/hyakunin-deck.mjs';

// Random matches with strangers, and the range of poems for both kinds of battle (2026-12-22 利用者指示).
const fake = vi.hoisted(() => ({ battle: {} as Record<string, unknown>, write: vi.fn(() => Promise.resolve()) }));
vi.mock('../../packages/hyakunin/src/karuta/multiplayer-transport.ts', async (importOriginal) => ({
  ...await importOriginal<object>(),
  useBattle: () => fake.battle,
}));
vi.mock('../../packages/hyakunin/src/karuta/cards.ts', async (importOriginal) => ({
  ...await importOriginal<object>(),
  imageCardsEnabled: false,
  prepareCardSet: () => Promise.resolve(),
}));
vi.mock('../../packages/hyakunin/src/karuta/records.ts', async (importOriginal) => ({
  ...await importOriginal<object>(),
  writeRecord: fake.write,
  readRecords: () => Promise.resolve({ battle: [], practice: [] }),
}));
const { addBout } = await import('../../packages/hyakunin/src/karuta/banzuke-store.ts');
const { Multiplayer } = await import('../../packages/hyakunin/src/karuta/Multiplayer.tsx');

let root: HTMLDivElement;
const send = vi.fn(() => true);
const create = vi.fn();
const match = vi.fn();
const restart = vi.fn();
const slots = (HYAKUNIN_POEM_IDS as readonly string[]).slice(0, 4).map((id) => ({ id, label: id, owner: null, missed: false }));
function room(present: number, phase = 'LOBBY', ready = false) {
  setBattle({ seat: { roomId: 'r', seat: 1, resumeSecret: 's', expiresAt: Date.now() + 600_000, random: true }, status: 'live', clock: 0,
    snapshot: { type: 'SNAPSHOT', matchId: 'm', revision: 1, payload: {
      phase, capacity: 2, players: Array.from({ length: present }, (_, i) => ({ seat: i + 1, ready: i === 0 && ready, score: 0, attempted: false })), slots,
      connectedSeats: Array.from({ length: present }, (_, i) => i + 1), prompt: null, startAt: null, deadlineAt: null,
      datasetVersion: HYAKUNIN_VERSION, expiresAt: Date.now() + 600_000 } } });
}
function setBattle(over: object) {
  fake.battle = { seat: null, host: null, pending: [], snapshot: null, status: 'idle', clock: null, clockChecking: false, busy: false, error: '', send,
    create, match, join: vi.fn(), resume: vi.fn(), reviewRequests: vi.fn(), approve: vi.fn(), leave: vi.fn(), restart, syncClock: vi.fn(), ...over };
}
async function show() {
  await act(async () => { render(<Multiplayer endpoint="" poems={poems as Poem[]} initialInvite="" fullDeck roomCapacity={2} />, root); });
  for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); });
  // The first visit checks the readings of the whole deck before anything can start.
  for (let i = 0; i < 100 && !vi.isFakeTimers() && text().includes('札を準備しています'); i++) await act(async () => { await new Promise((done) => setTimeout(done, 10)); });
}
const text = () => root.textContent ?? '';
const button = (label: string) => [...root.querySelectorAll('button')].find((item) => item.textContent === label);

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  send.mockClear();
  create.mockClear(); match.mockClear(); restart.mockClear();
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  act(() => render(null, root));
  root.remove();
});

const click = (item: HTMLElement | undefined) => act(async () => { item!.click(); });
const radio = (label: string) => [...root.querySelectorAll('label')].find((item) => item.textContent === label)?.querySelector('input') ?? undefined;
const mode = (label: string) => [...root.querySelectorAll<HTMLButtonElement>('.karuta-battle-mode')].find((item) => item.textContent!.startsWith(label));
const enter = (label: string, value: string) => act(async () => {
  const input = root.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('change', { bubbles: true }));
});

describe('the records and the ranking', () => {
  const open = (id: string) => click(root.querySelector<HTMLButtonElement>(id)!);
  it('opens each from the top of the screen, one at a time, for both kinds of battle', async () => {
    const ask = vi.fn(() => Promise.reject(new Error('offline')));
    vi.stubGlobal('fetch', ask);
    setBattle({});
    await show();
    expect(ask).not.toHaveBeenCalled();
    await open('#karuta-banzuke-trigger');
    expect(root.querySelector('.karuta-week')!.textContent).toContain('0勝0敗');
    await open('#karuta-records-trigger');
    expect(root.querySelector('#karuta-banzuke-trigger')!.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('#karuta-records')!.textContent).toContain('ここに戦績が残ります');
    await click(radio('人間と対戦'));
    expect(root.querySelector('#karuta-banzuke-trigger')).not.toBeNull();
    vi.unstubAllGlobals();
  });
  it('shows the own office on the ranking button once this week has a match (2026-12-30)', async () => {
    const ask = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ week: weekOf(Date.now()), now: { open: true, rows: [], me: { rank: '大納言', record: 'W' } }, last: { open: false, rows: [], me: null } }) }));
    vi.stubGlobal('fetch', ask);
    const label = () => root.querySelector('#karuta-banzuke-trigger small')!.textContent;
    setBattle({});
    await show();
    expect(label()).toBe('参加中');
    act(() => render(null, root));
    addBout('a', 'W');
    await show();
    expect(label()).toBe('大納言');
    expect(ask).toHaveBeenCalledTimes(1);
    // Soon after and without a new match it is not asked again; offline, the office read before stays.
    act(() => render(null, root));
    await show();
    expect(label()).toBe('大納言');
    expect(ask).toHaveBeenCalledTimes(1);
    act(() => render(null, root));
    addBout('b', 'L');
    ask.mockImplementation(() => Promise.reject(new Error('offline')));
    await show();
    expect(label()).toBe('大納言');
    vi.unstubAllGlobals();
  });
});

describe('the CPU settings', () => {
  it('shows the strength once, with only the two ends under the bar', async () => {
    setBattle({});
    await show();
    const panel = root.querySelector('.karuta-level-panel')!;
    expect(panel.textContent!.match(/Lv4/g)).toHaveLength(1);
    expect([...panel.querySelectorAll('.karuta-speed-labels > span')].map((item) => item.textContent)).toEqual(['やさしい', 'つよい']);
  });

  it('keeps the note about the shared name out of the row that places the cat', async () => {
    setBattle({});
    await show();
    expect(text()).not.toContain('猫と名前は対戦相手に表示されます');
    await click(radio('人間と対戦'));
    expect(text()).toContain('猫と名前は対戦相手に表示されます');
    expect(root.querySelector('.karuta-profile__row')!.textContent).not.toContain('表示されます');
  });
});

describe('the range of poems', () => {
  it('warns about a small range, stops a tiny one, and no longer explains CPU personalities', async () => {
    setBattle({});
    await show();
    expect(text()).not.toContain('CPU にも性格があり');
    expect(root.querySelector('.karuta-range-bubble__count')!.textContent).toBe('100首');
    await enter('最後の番', '6');
    expect(text()).toContain('この範囲は6首なので、札は6枚になります。');
    expect(button('CPU と対戦する')!.disabled).toBe(false);
    await enter('最後の番', '3');
    expect(text()).toContain('対戦には4首以上が必要です。');
    expect(button('CPU と対戦する')!.disabled).toBe(true);
  });

  it('deals only the poems of the theme against the CPU', async () => {
    setBattle({});
    await show();
    await click(radio('テーマで選ぶ'));
    await click(radio('夏'));
    await click(button('CPU と対戦する'));
    const dealt = [...root.querySelectorAll<HTMLElement>('.karuta-card')].map((card) => card.dataset.poemId).sort();
    expect(dealt).toEqual(['p002', 'p036', 'p081', 'p098']);
  });

  it('sends the narrowed range with a friend room, and nothing for all hundred', async () => {
    setBattle({});
    await show();
    await click(radio('人間と対戦'));
    await click(mode('部屋を作る'));
    await click(button('部屋を作る'));
    expect(create.mock.calls[0][3]).toBeUndefined();
    await enter('最後の番', '5');
    await click(button('部屋を作る'));
    expect(decodePool(create.mock.calls[1][3])).toEqual(['p001', 'p002', 'p003', 'p004', 'p005']);
  });
});

describe('the names players see', () => {
  const named = (names?: Record<string, string>) => {
    room(2);
    Object.assign((fake.battle.snapshot as { payload: object }).payload, { names });
  };
  it('shows the name this device was given and keeps it', async () => {
    setBattle({});
    await show();
    await click(radio('人間と対戦'));
    const mine = root.querySelector('.karuta-my-name b')!.textContent;
    expect(mine).toMatch(/^.+の.+$/);
    expect(root.querySelector('.karuta-my-name input')).toBeNull();
    act(() => render(null, root));
    await show();
    await click(radio('人間と対戦'));
    expect(root.querySelector('.karuta-my-name b')!.textContent).toBe(mine);
  });
  it('shows the opponent by name, and as 相手 when their app sends none or an unknown code', async () => {
    named({ 1: '0000', 2: '0101' });
    await show();
    expect(text()).toContain('犬の中将');
    for (const names of [undefined, { 2: '9999' }]) {
      named(names);
      await show();
      expect(text()).not.toContain('犬の中将');
      expect(text()).toContain('相手');
    }
  });
  it('tells two players with the same name apart', async () => {
    named({ 1: '0101', 2: '0101' });
    await show();
    expect(text()).toContain('犬の中将（B）');
  });
});

describe('a random match', () => {
  it('starts from its own choice beside the friend room', async () => {
    setBattle({});
    await show();
    await click(radio('人間と対戦'));
    await click(mode('相手を探す'));
    await click(button('相手を探し始める'));
    expect(match).toHaveBeenCalledTimes(1);
  });

  it('hides the cards while alone, then offers the CPU after thirty seconds', async () => {
    setBattle({});
    await show();
    vi.useFakeTimers();
    room(1);
    await show();
    expect(text()).toContain('相手を探しています');
    expect(root.querySelector('.karuta-board')).toBeNull();
    expect(button('CPU と対戦する')).toBeUndefined();
    await act(async () => { vi.advanceTimersByTime(30_000); });
    expect(text()).toContain('まだ相手が見つかりません。CPU と対戦しますか？');
    await click(button('CPU と対戦する'));
    expect(restart).toHaveBeenCalled();
  });

  it('gets ready by itself a minute after both players sit down', async () => {
    room(1);
    await show();
    vi.useFakeTimers();
    room(2);
    await show();
    expect(root.querySelector('.karuta-board')).not.toBeNull();
    expect(text()).toContain('秒で始まります');
    expect(text()).not.toContain('友だちがまだ');
    await act(async () => { vi.advanceTimersByTime(59_000); });
    expect(send).not.toHaveBeenCalledWith('READY');
    await act(async () => { vi.advanceTimersByTime(1_500); });
    expect(send).toHaveBeenCalledWith('READY');
  });

  it('measures the clock again by itself after a failed check', async () => {
    vi.useFakeTimers();
    room(1);
    Object.assign(fake.battle, { clock: null });
    await show();
    await act(async () => { vi.advanceTimersByTime(1_600); });
    expect(fake.battle.syncClock).toHaveBeenCalledTimes(1);
  });

  it('does not count down for an opponent who left', async () => {
    room(1);
    await show();
    vi.useFakeTimers();
    room(2); await show();
    await act(async () => { vi.advanceTimersByTime(30_000); });
    room(1); await show();
    await act(async () => { vi.advanceTimersByTime(29_000); });
    expect(text()).toContain('相手を探しています');
    await act(async () => { vi.advanceTimersByTime(40_000); });
    expect(send).not.toHaveBeenCalled();
  });

  it('offers a new search when the room closes, and explains the daily limit without a passphrase', async () => {
    room(1, 'CLOSED');
    await show();
    expect(text()).toContain('相手が見つからないまま、待ち時間が終わりました。');
    await click(button('もう一度相手を探す'));
    expect(match).toHaveBeenCalledTimes(1);
    setBattle({ seat: { roomId: 'r', seat: 1, resumeSecret: 's', expiresAt: 0, random: true }, status: 'offline', error: 'RECONNECT_REQUIRED' });
    await show();
    expect(text()).toContain('「もう一度相手を探す」を押してください。');
    expect(button('新しく部屋を作る')).toBeUndefined();
  });
});
