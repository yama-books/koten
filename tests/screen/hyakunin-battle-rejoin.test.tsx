import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import poems from '../../packages/hyakunin/src/data/generated/poems.json';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';

// A dropped seat: the screen should say why a rejoin failed and offer a new room (2026-12-21 利用者指示).
const fake = vi.hoisted(() => ({
  battle: {} as Record<string, unknown>,
}));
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
  readRecords: () => Promise.resolve({ battle: [], practice: [] }),
}));
const { Multiplayer } = await import('../../packages/hyakunin/src/karuta/Multiplayer.tsx');

let root: HTMLDivElement;
const restart = vi.fn();
const resume = vi.fn();
function battle(overrides: Record<string, unknown>) {
  fake.battle = {
    seat: { roomId: 'r', seat: 1, resumeSecret: 's', expiresAt: Date.now() + 60_000 }, host: null, pending: [], snapshot: null,
    status: 'offline', clock: null, clockChecking: false, busy: false, error: '', send: () => false,
    create: vi.fn(), join: vi.fn(), resume, reviewRequests: vi.fn(), approve: vi.fn(), leave: vi.fn(), restart, syncClock: vi.fn(),
    ...overrides,
  };
}
async function show() {
  await act(async () => { render(<Multiplayer endpoint="" poems={poems as Poem[]} initialInvite="" fullDeck roomCapacity={2} />, root); });
  // Let the card set finish loading, which enables the rejoin button.
  for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); });
}
const text = () => root.textContent ?? '';
const button = (label: string) => [...root.querySelectorAll('button')].find((item) => item.textContent === label);

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  restart.mockReset();
  resume.mockReset();
});
afterEach(() => {
  act(() => render(null, root));
  root.remove();
  vi.useRealTimers();
});

describe('a dropped battle seat', () => {
  it('offers the same seat while the room may still hold it', async () => {
    battle({});
    await show();
    expect(text()).toContain('接続が切れました。同じ席に戻るか、練習へ進めます。');
    // The button waits for the readings to be checked against the room's hash.
    await vi.waitFor(() => expect(button('同じ席に戻る')!.disabled).toBe(false));
    await act(async () => { button('同じ席に戻る')!.click(); });
    expect(resume).toHaveBeenCalled();
    expect(button('新しく部屋を作る')).toBeUndefined();
  });

  it('says the seat timed out once 20 seconds have passed, and offers a new room', async () => {
    battle({});
    await show();
    const later = performance.now() + 21_000;
    vi.spyOn(performance, 'now').mockReturnValue(later);
    battle({ error: 'RECONNECT_REQUIRED' });
    await show();
    expect(text()).toContain('接続が切れてから20秒を過ぎたため、この席には戻れません。');
    expect(text()).not.toContain('同じ席に戻るか');
    expect(button('同じ席に戻る')).toBeUndefined();
    button('新しく部屋を作る')!.click();
    expect(restart).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('gives the possible reasons when the refusal came sooner', async () => {
    battle({});
    await show();
    battle({ error: 'RECONNECT_REQUIRED' });
    await show();
    expect(text()).toContain('部屋が終わったか、別の画面からこの席に入り直した可能性があります。');
    expect(button('新しく部屋を作る')).toBeDefined();
  });

  it('says the room has ended', async () => {
    battle({ error: 'ROOM_EXPIRED' });
    await show();
    expect(text()).toContain('この部屋は終わりました。');
    expect(button('新しく部屋を作る')).toBeDefined();
  });
});

describe('the friend side before a room', () => {
  it('starts on three choices and opens the passphrase form for joining', async () => {
    localStorage.setItem('hyakunin.karuta.battle.v1', JSON.stringify({ opponent: 'friend' }));
    battle({ seat: null, status: 'idle' });
    await show();
    const create = button('部屋を作る部屋を作る');
    const modes = [...root.querySelectorAll<HTMLButtonElement>('.karuta-battle-mode')];
    expect(modes.map((item) => item.querySelector('b')?.textContent)).toEqual(['部屋を作る', '部屋に入る', '相手を探す']);
    expect(modes.every((item) => item.getAttribute('aria-expanded') === 'false')).toBe(true);
    expect(create).toBeUndefined();
    await act(async () => { modes[1].click(); });
    expect(modes[1].getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('.karuta-battle-code')).not.toBeNull();
    localStorage.clear();
  });
});
