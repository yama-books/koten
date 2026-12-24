import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import poems from '../../packages/hyakunin/src/data/generated/poems.json';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import { HYAKUNIN_POEM_IDS, HYAKUNIN_VERSION } from '../../services/karuta-battle/hyakunin-deck.mjs';

// When friends do not all come, the host is asked whether to fill the empty seats with CPUs (2026-12-21 利用者指示).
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
const { Multiplayer } = await import('../../packages/hyakunin/src/karuta/Multiplayer.tsx');

let root: HTMLDivElement;
const send = vi.fn(() => true);
const create = vi.fn();
const slots = (HYAKUNIN_POEM_IDS as readonly string[]).slice(0, 4).map((id) => ({ id, label: id, owner: null, missed: false }));
function lobby(seat: number, players: { seat: number; ready: boolean }[], bots: { seat: number; id: string; level: number }[] = []) {
  fake.battle = {
    seat: { roomId: 'r', seat, resumeSecret: 's', expiresAt: Date.now() + 600_000 }, host: null, pending: [],
    snapshot: { type: 'SNAPSHOT', matchId: 'm', revision: 1, payload: {
      phase: 'LOBBY', capacity: 4, ...(bots.length ? { bots } : {}),
      players: players.map((player) => ({ ...player, score: 0, attempted: false })), slots,
      connectedSeats: players.map((player) => player.seat), prompt: null, startAt: null, deadlineAt: null,
      datasetVersion: HYAKUNIN_VERSION, expiresAt: Date.now() + 600_000 } },
    status: 'live', clock: 0, clockChecking: false, busy: false, error: '', send,
    create, join: vi.fn(), resume: vi.fn(), reviewRequests: vi.fn(), approve: vi.fn(), leave: vi.fn(), restart: vi.fn(), syncClock: vi.fn(),
  };
}
async function show() {
  await act(async () => { render(<Multiplayer endpoint="" poems={poems as Poem[]} initialInvite="" fullDeck roomCapacity={2} />, root); });
  for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); });
}
const text = () => root.textContent ?? '';
const button = (label: string) => [...root.querySelectorAll('button')].find((item) => item.textContent === label);

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  send.mockClear();
  create.mockClear();
  localStorage.clear();
});
afterEach(() => {
  act(() => render(null, root));
  root.remove();
});

describe('filling empty seats with CPUs', () => {
  it('asks the ready host and sends one CPU for each empty seat', async () => {
    lobby(1, [{ seat: 1, ready: true }, { seat: 2, ready: true }]);
    await show();
    expect(text()).toContain('友だちがまだ2人来ていません。CPU を入れて始めますか？');
    await act(async () => { button('CPU を入れて始める')!.click(); });
    expect(send).toHaveBeenCalledWith('FILL_CPUS', { cpus: expect.any(Array) });
    const [, payload] = send.mock.calls.at(-1) as unknown as [string, { cpus: { id: string; level: number }[] }];
    expect(payload.cpus).toHaveLength(2);
    expect(new Set(payload.cpus.map(({ id }) => id)).size).toBe(2);
  });

  it('waits on request, and can be asked again', async () => {
    lobby(1, [{ seat: 1, ready: true }]);
    await show();
    await act(async () => { button('もう少し待つ')!.click(); });
    expect(text()).not.toContain('来ていません');
    await act(async () => { button('CPU を入れて始める')!.click(); });
    expect(text()).toContain('友だちがまだ3人来ていません。');
    expect(send).not.toHaveBeenCalled();
  });

  it('waits for everyone present to be ready, and is not offered to the others', async () => {
    lobby(1, [{ seat: 1, ready: true }, { seat: 2, ready: false }]);
    await show();
    expect(button('CPU を入れて始める')!.disabled).toBe(true);
    expect(text()).toContain('来ている人が全員「準備できました」を押すと選べます。');
    lobby(2, [{ seat: 1, ready: true }, { seat: 2, ready: true }]);
    await show();
    expect(text()).not.toContain('来ていません');
  });

  it('keeps the strength of a CPU already in the room', async () => {
    lobby(1, [{ seat: 1, ready: true }, { seat: 4, ready: true }], [{ seat: 4, id: 'c010', level: 7 }]);
    await show();
    expect(text()).toContain('友だちがまだ2人来ていません。');
    await act(async () => { button('CPU を入れて始める')!.click(); });
    const [, payload] = send.mock.calls.at(-1) as unknown as [string, { cpus: { id: string; level: number }[] }];
    expect(payload.cpus.map(({ level }) => level)).toEqual([7, 7]);
    expect(payload.cpus.some(({ id }) => id === 'c010')).toBe(false);
  });

  it('makes a room for the friends chosen, with CPUs on top', async () => {
    localStorage.setItem('hyakunin.karuta.battle.v1', JSON.stringify({ opponent: 'friend' }));
    fake.battle = { seat: null, host: null, pending: [], snapshot: null, status: 'idle', clock: null, clockChecking: false,
      busy: false, error: '', send, create, join: vi.fn(), resume: vi.fn(), reviewRequests: vi.fn(), approve: vi.fn(),
      leave: vi.fn(), restart: vi.fn(), syncClock: vi.fn() };
    await show();
    const trigger = root.querySelector<HTMLButtonElement>('#karuta-room-create-trigger')!;
    await act(async () => { trigger.click(); });
    const seat = (n: number) => root.querySelector<HTMLButtonElement>(`button[aria-label^="${n}番目の席"]`)!;
    // Second seat: empty → friend; third seat: empty → friend → CPU.
    await act(async () => { seat(3).click(); });
    await act(async () => { seat(4).click(); });
    await act(async () => { seat(4).click(); });
    const make = [...root.querySelectorAll<HTMLButtonElement>('#karuta-room-create button.primary')].find((item) => item.textContent === '部屋を作る')!;
    await vi.waitFor(() => expect(make.disabled).toBe(false));
    await act(async () => { make.click(); });
    expect(create).toHaveBeenCalledWith('upright', [expect.objectContaining({ level: 4 })], 3, undefined);
  });

  it('keeps the cards this player took once the match ends, and only then', async () => {
    fake.write.mockClear();
    lobby(1, [{ seat: 1, ready: true }, { seat: 2, ready: true }], [{ seat: 3, id: 'c010', level: 4 }, { seat: 4, id: 'c011', level: 4 }]);
    await show();
    expect(fake.write).not.toHaveBeenCalled();
    const snapshot = (fake.battle as { snapshot: { payload: Record<string, unknown> } }).snapshot;
    fake.battle = { ...fake.battle, snapshot: { ...snapshot, payload: { ...snapshot.payload, phase: 'RESULTS',
      slots: slots.map((slot, i) => ({ ...slot, owner: [1, 2, 1, 3][i] })) } } };
    await show();
    await show();
    expect(fake.write).toHaveBeenCalledTimes(1);
    expect(fake.write).toHaveBeenCalledWith('battle', expect.objectContaining({ id: 'room-m-1', kind: 'room', people: 2, cpus: 2, total: 4,
      cards: [slots[0].id, slots[2].id] }));
  });
});

describe('the one look at the clues in a game with people', () => {
  const open = (matchId: string, roundId: string) => {
    lobby(1, [{ seat: 1, ready: true }, { seat: 2, ready: true }]);
    const battle = fake.battle as { snapshot: { matchId: string; roundId?: string; epoch?: number; payload: Record<string, unknown> } };
    Object.assign(battle.snapshot, { matchId, roundId, epoch: 1 });
    Object.assign(battle.snapshot.payload, { capacity: 2, phase: 'ROUND_OPEN', prompt: slots[0].id, startAt: Date.now(), deadlineAt: Date.now() + 20_000 });
  };
  const cat = () => root.querySelector<HTMLButtonElement>('.karuta-clue-cat')!;
  const clues = () => root.querySelectorAll('.karuta-card-clue').length;

  it('shows the clues for one round only, and comes back in the next game', async () => {
    open('m1', 'r1');
    await show();
    expect(cat().disabled).toBe(false);
    await act(async () => { cat().click(); });
    expect(clues()).toBe(slots.length);
    expect(cat().disabled).toBe(true);
    open('m1', 'r2');
    await show();
    expect(clues()).toBe(0);
    expect(cat().disabled).toBe(true);
    open('m2', 'r1');
    await show();
    expect(cat().disabled).toBe(false);
  });
  it('can be used while memorizing, and then not again in that game', async () => {
    lobby(1, [{ seat: 1, ready: true }, { seat: 2, ready: true }]);
    Object.assign((fake.battle as { snapshot: { payload: Record<string, unknown> } }).snapshot.payload, { capacity: 2 });
    await show();
    expect(cat().textContent).toBe('決まり字を1回だけ見ることができます');
    await act(async () => { cat().click(); });
    expect(clues()).toBe(slots.length);
    open('m', 'r1');
    await show();
    expect(clues()).toBe(0);
    expect(cat().disabled).toBe(true);
  });
});
