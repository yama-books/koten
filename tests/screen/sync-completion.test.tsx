import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { startSync } from '../../packages/hyakunin/src/sync/runtime.ts';
import { initialSettings } from '../../packages/hyakunin/src/ui/settings.ts';
import { createMemoryPort } from '../../packages/hyakunin/src/domain/ports.ts';
import type { SyncKind } from '../../packages/shared/src/sync/codec.ts';
import type { UserSettings } from '../../packages/shared/src/domain/event.ts';
import { myNameCode } from '../../packages/hyakunin/src/karuta/player-name.ts';
import { drawNameCode } from '../../services/karuta-battle/player-names.mjs';

const NAME_KEY = 'hyakunin.karuta.player-name.v1';

const mock = vi.hoisted(() => ({
  records: {} as Record<string, (records: [], fromServer: boolean) => void>,
  settings: null as null | ((payload: unknown, fromServer?: boolean) => void),
  flush: vi.fn(async () => ({ sent: 0, failed: 0 })),
  apply: vi.fn(async () => ({ added: 0, duplicates: 0 })),
  put: vi.fn(async () => 'ok'),
}));
vi.mock('@koten/shared/storage/db', () => ({ openDatabase: async () => ({ ok: true, value: { close() {} } }) }));
vi.mock('@koten/shared/sync/seed', () => ({ seedSyncOutbox: async () => true }));
vi.mock('@koten/shared/sync/engine', () => ({ flushOutbox: mock.flush, applyRemoteRecords: mock.apply }));
vi.mock('@koten/shared/sync/crypto', () => ({
  houseIdFor: async () => 'house', isCiphertext: () => true,
  encryptField: async (_field: string, _code: string, value: unknown) => JSON.stringify(value),
  decryptField: async (_field: string, _code: string, enc: string) => JSON.parse(enc),
}));
vi.mock('@koten/shared/sync/client', () => ({
  createRecord: vi.fn(), createRecords: vi.fn(), putSettings: mock.put,
  watchCollection: (_house: string, kind: SyncKind, callback: typeof mock.records[string]) => { mock.records[kind] = callback; return () => {}; },
  watchSettings: (_house: string, callback: (payload: unknown, fromServer: boolean) => void) => { mock.settings = (payload, fromServer = true) => callback(payload, fromServer); return () => {}; },
}));
let stop: (() => void) | undefined;
beforeEach(() => {
  vi.clearAllMocks();
  mock.records = {}; mock.settings = null;
  mock.flush.mockResolvedValue({ sent: 0, failed: 0 });
  mock.apply.mockResolvedValue({ added: 0, duplicates: 0 });
  mock.put.mockResolvedValue('ok');
});
afterEach(() => { stop?.(); localStorage.removeItem(NAME_KEY); });

async function begin(joining = true, grade?: string) {
  let local: UserSettings = { ...initialSettings, syncEnabled: true, syncCode: 'abcdefghjkmnpqrs', syncSeededFor: 'house', ...(joining ? { syncJoinRequest: 'receipt-1' } : {}), ...(grade === undefined ? {} : { grade }) };
  const status = vi.fn();
  const port = { ...createMemoryPort(), loadSettings: async () => local, saveSettings: async (next: UserSettings) => { local = next; return { eventId: 'settings' }; }, saveLocalReport: async () => true };
  stop = startSync(local, port, (next) => { local = next; }, status);
  await vi.waitFor(() => expect(mock.settings).toBeTruthy());
  mock.settings!({ enc: JSON.stringify(initialSettings) });
  await vi.waitFor(() => expect(mock.flush).toHaveBeenCalled());
  return { status, local: () => local };
}

test('3種類のサーバー受信と送信が終わるまで完了せず、完了時に受領票を送る', async () => {
  const { status, local } = await begin();
  mock.records.events([], true); mock.records.sessions([], true); mock.records.reports([], false);
  await vi.waitFor(() => expect(mock.apply).toHaveBeenCalledTimes(3));
  expect(status).not.toHaveBeenCalledWith('connected');
  expect(local().syncJoinRequest).toBe('receipt-1');
  mock.records.reports([], true);
  await vi.waitFor(() => expect(status).toHaveBeenCalledWith('connected'));
  expect(local().syncJoinRequest).toBeUndefined();
  expect(local().syncPairingReceipt).toBe('receipt-1');
  expect(JSON.parse(mock.put.mock.calls.at(-1)![1].enc).syncPairingReceipt).toBe('receipt-1');
});

test('送信失敗時は完了を通知せず、再送成功後に完了する', async () => {
  mock.flush.mockResolvedValue({ sent: 0, failed: 1 });
  const { status } = await begin();
  for (const kind of ['events', 'sessions', 'reports']) mock.records[kind]([], true);
  await vi.waitFor(() => expect(mock.apply).toHaveBeenCalledTimes(3));
  expect(status).not.toHaveBeenCalledWith('connected');
  mock.flush.mockResolvedValue({ sent: 1, failed: 0 });
  window.dispatchEvent(new Event('koten:record-saved'));
  await vi.waitFor(() => expect(status).toHaveBeenCalledWith('connected'));
});

test('受信記録の保存失敗や受領票の送信失敗では参加完了にしない', async () => {
  mock.apply.mockRejectedValueOnce(new Error('storage failed'));
  const { status, local } = await begin();
  for (const kind of ['events', 'sessions', 'reports']) mock.records[kind]([], true);
  await vi.waitFor(() => expect(status).toHaveBeenCalledWith('error'));
  expect(status).not.toHaveBeenCalledWith('connected');
  mock.put.mockResolvedValue('error');
  mock.records.events([], true);
  await vi.waitFor(() => expect(mock.put).toHaveBeenCalled());
  expect(status).not.toHaveBeenCalledWith('connected');
  expect(local().syncJoinRequest).toBe('receipt-1');
});

test('同期元は既存の受領票で通知せず、新しい完了受領票で1回通知する', async () => {
  const notify = vi.fn();
  window.addEventListener('koten:pairing-complete', notify);
  try {
    const { local } = await begin(false);
    expect(notify).not.toHaveBeenCalled();
    mock.settings!({ enc: JSON.stringify({ ...initialSettings, syncPairingReceipt: 'new-receipt' }) });
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    mock.settings!({ enc: JSON.stringify({ ...initialSettings, syncPairingReceipt: 'new-receipt' }) });
    await vi.waitFor(() => expect(local().syncPairingReceipt).toBe('new-receipt'));
    expect(notify).toHaveBeenCalledTimes(1);
  } finally { window.removeEventListener('koten:pairing-complete', notify); }
});

test('「答えない」は同期に載せず、ほかの端末で答えた学年を上書きしない', async () => {
  const { local } = await begin(true, '答えない');
  // ほかの端末の設定に学年が無くても、この端末の「答えない」は消えない。
  expect(local().grade).toBe('答えない');
  for (const kind of ['events', 'sessions', 'reports']) mock.records[kind]([], true);
  await vi.waitFor(() => expect(mock.put).toHaveBeenCalled());
  for (const call of mock.put.mock.calls as unknown as [string, { enc: string }][]) expect(JSON.parse(call[1].enc)).not.toHaveProperty('grade');
  // ほかの端末で学年を答えていれば、そちらに合わせる。
  mock.settings!({ enc: JSON.stringify({ ...initialSettings, syncPairingReceipt: 'receipt-1', grade: '中二' }) });
  await vi.waitFor(() => expect(local().grade).toBe('中二'));
});

/** かるたも載せる同期を始め、同期先の設定を1度受け取る。 */
async function beginWithNames(remote: object | null, fromServer = true, options: Partial<Parameters<typeof startSync>[4]> = {}) {
  let local: UserSettings = { ...initialSettings, syncEnabled: true, syncCode: 'abcdefghjkmnpqrs', syncSeededFor: 'house' };
  const port = { ...createMemoryPort(), loadSettings: async () => local, saveSettings: async (next: UserSettings) => { local = next; window.dispatchEvent(new Event('koten:settings-saved')); return { eventId: 'settings' }; }, saveLocalReport: async () => true };
  stop = startSync(local, port, (next) => { local = next; }, vi.fn(), { karuta: true, ...options });
  await vi.waitFor(() => expect(mock.settings).toBeTruthy());
  mock.settings!(remote && { enc: JSON.stringify(remote) }, fromServer);
  return { port, local: () => local };
}
const sentNames = () => (mock.put.mock.calls as unknown as [string, { enc: string }][]).map((call) => JSON.parse(call[1].enc).battleName);
const twoNames = () => { const first = drawNameCode(); let second = drawNameCode(); while (second === first) second = drawNameCode(); return [first, second] as const; };

test('対戦の名前: 同期グループに名前があれば、保存が消えた端末も同じ名前に戻り、自分の名前では上書きしない', async () => {
  const [group, other] = twoNames();
  localStorage.setItem(NAME_KEY, JSON.stringify({ v: 1, code: other }));
  const { port, local } = await beginWithNames({ ...initialSettings, battleName: group });
  await vi.waitFor(() => expect(myNameCode()).toBe(group));
  expect(mock.put).not.toHaveBeenCalled();
  // 設定を変えて送るときも、グループの名前のまま。
  await port.saveSettings({ ...local(), soundEnabled: !local().soundEnabled });
  await vi.waitFor(() => expect(mock.put).toHaveBeenCalled());
  expect(new Set(sentNames())).toEqual(new Set([group]));
  expect(local()).not.toHaveProperty('battleName');
  // 名前を知らない前の版が設定を書き換えても、名前は変わらず、載せ直す。
  mock.put.mockClear();
  mock.settings!({ enc: JSON.stringify({ ...initialSettings, writing: 'horizontal' }) });
  await vi.waitFor(() => expect(sentNames()).toEqual([group]));
  expect(local().writing).toBe('horizontal');
  expect(myNameCode()).toBe(group);
});

test('対戦の名前: 名前のないグループにはこの端末の名前を1度だけ載せ、名前のない端末は何も引かない', async () => {
  const [mine] = twoNames();
  localStorage.setItem(NAME_KEY, JSON.stringify({ v: 1, code: mine }));
  await beginWithNames(initialSettings);
  await vi.waitFor(() => expect(sentNames()).toEqual([mine]));
  mock.settings!({ enc: (mock.put.mock.calls as unknown as [string, { enc: string }][])[0][1].enc });
  await new Promise((done) => setTimeout(done, 30));
  expect(mock.put).toHaveBeenCalledTimes(1);
  stop?.(); mock.put.mockClear(); mock.settings = null; localStorage.removeItem(NAME_KEY);
  await beginWithNames(initialSettings);
  await new Promise((done) => setTimeout(done, 30));
  expect(mock.put).not.toHaveBeenCalled();
  expect(localStorage.getItem(NAME_KEY)).toBeNull();
});

test('対戦の名前: この版が知らない名前は使わず、グループの値も書き換えない', async () => {
  const [mine] = twoNames();
  localStorage.setItem(NAME_KEY, JSON.stringify({ v: 1, code: mine }));
  const { port, local } = await beginWithNames({ ...initialSettings, battleName: 'kfb1:new-999:new-999' });
  await new Promise((done) => setTimeout(done, 30));
  expect(myNameCode()).toBe(mine);
  await port.saveSettings({ ...local(), soundEnabled: !local().soundEnabled });
  await vi.waitFor(() => expect(sentNames()).toEqual(['kfb1:new-999:new-999']));
});

test('対戦の名前: サーバーに確かめていない「設定なし」では送らず、届いたグループの名前に合わせる', async () => {
  const [group, mine] = twoNames();
  localStorage.setItem(NAME_KEY, JSON.stringify({ v: 1, code: mine }));
  const { port, local } = await beginWithNames(null, false);
  await port.saveSettings({ ...local(), soundEnabled: !local().soundEnabled });
  await new Promise((done) => setTimeout(done, 30));
  expect(mock.put).not.toHaveBeenCalled();
  mock.settings!({ enc: JSON.stringify({ ...initialSettings, battleName: group }) }, true);
  await vi.waitFor(() => expect(myNameCode()).toBe(group));
  await vi.waitFor(() => expect(mock.put).toHaveBeenCalled());
  expect(new Set(sentNames())).toEqual(new Set([group]));
});

test('対戦の名前: サーバーが「設定なし」と答えたら、この端末の名前で始める', async () => {
  const [mine] = twoNames();
  localStorage.setItem(NAME_KEY, JSON.stringify({ v: 1, code: mine }));
  await beginWithNames(null, false);
  await new Promise((done) => setTimeout(done, 30));
  expect(mock.put).not.toHaveBeenCalled();
  mock.settings!(null, true);
  await vi.waitFor(() => expect(sentNames()).toEqual([mine]));
});

test('対戦の名前: 名前の部品を読み込めなくても受信は始まり、グループの名前を消さず、読み直せたら合わせる', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  try {
    const [group, mine] = twoNames();
    localStorage.setItem(NAME_KEY, JSON.stringify({ v: 1, code: mine }));
    const importNames = vi.fn(() => import('../../packages/hyakunin/src/karuta/player-name.ts')).mockRejectedValueOnce(new Error('chunk failed'));
    const { port, local } = await beginWithNames({ ...initialSettings, battleName: group }, true, { importNames });
    await port.saveSettings({ ...local(), soundEnabled: !local().soundEnabled });
    await vi.waitFor(() => expect(mock.put).toHaveBeenCalled());
    expect(new Set(sentNames())).toEqual(new Set([group]));
    expect(myNameCode()).toBe(mine);
    vi.advanceTimersByTime(30_000);
    await vi.waitFor(() => expect(myNameCode()).toBe(group));
    expect(importNames).toHaveBeenCalledTimes(2);
  } finally { stop?.(); stop = undefined; vi.useRealTimers(); }
});

const settle = () => new Promise((done) => setTimeout(done, 30));
const sentPayloads = () => (mock.put.mock.calls as unknown as [string, { enc: string }][]).map((call) => JSON.parse(call[1].enc));

test('対戦の名前: サーバーに確かめていない「名前なしの設定」では何も送らず、確かめ終わってから載せる', async () => {
  const [group, mine] = twoNames();
  localStorage.setItem(NAME_KEY, JSON.stringify({ v: 1, code: mine }));
  const { port, local } = await beginWithNames(initialSettings, false);
  await port.saveSettings({ ...local(), soundEnabled: !local().soundEnabled });
  await settle();
  expect(mock.put).not.toHaveBeenCalled();
  mock.settings!({ enc: JSON.stringify({ ...initialSettings, battleName: group }) }, true);
  await vi.waitFor(() => expect(myNameCode()).toBe(group));
  await settle();
  expect(new Set(sentNames())).toEqual(new Set([group]));
  stop?.(); mock.put.mockClear(); mock.settings = null;
  localStorage.setItem(NAME_KEY, JSON.stringify({ v: 1, code: mine }));
  await beginWithNames(initialSettings, false);
  await settle();
  expect(mock.put).not.toHaveBeenCalled();
  mock.settings!({ enc: JSON.stringify(initialSettings) }, true);
  await vi.waitFor(() => expect(sentNames()).toEqual([mine]));
});

test('対戦の名前: 前の版が名前を消した直後に別の端末がつながっても、先に決まった名前へ戻す。開き直したあとも同じ', async () => {
  const [group, newcomer] = twoNames();
  await beginWithNames({ ...initialSettings, battleName: group, battleNameSince: 1000 });
  await vi.waitFor(() => expect(myNameCode()).toBe(group));
  const replaced = { ...initialSettings, battleName: newcomer, battleNameSince: 2000 };
  mock.settings!({ enc: JSON.stringify(replaced) });
  await vi.waitFor(() => expect(sentPayloads()).toMatchObject([{ battleName: group, battleNameSince: 1000 }]));
  expect(myNameCode()).toBe(group);
  // 閉じている間に変えられていた場合。
  stop?.(); mock.put.mockClear(); mock.settings = null;
  await beginWithNames(replaced);
  await vi.waitFor(() => expect(sentPayloads()).toMatchObject([{ battleName: group, battleNameSince: 1000 }]));
  expect(myNameCode()).toBe(group);
});

test('対戦の名前: 先に載った名前が届けば合わせ、後から載った名前が届けば1度だけ送り直す', async () => {
  const [first, second] = twoNames();
  const early = { ...initialSettings, battleName: first, battleNameSince: 1000 };
  const late = { ...initialSettings, battleName: second, battleNameSince: 2000 };
  // 後から載った名前を知っている端末は、先の名前に合わせて何も送らない。
  await beginWithNames(late);
  await vi.waitFor(() => expect(myNameCode()).toBe(second));
  mock.settings!({ enc: JSON.stringify(early) });
  await vi.waitFor(() => expect(myNameCode()).toBe(first));
  await settle();
  expect(mock.put).not.toHaveBeenCalled();
  // 先の名前を知っている端末は、1度だけ送り直す。
  mock.settings!({ enc: JSON.stringify(late) });
  await vi.waitFor(() => expect(sentNames()).toEqual([first]));
  mock.settings!({ enc: JSON.stringify(sentPayloads()[0]) });
  await settle();
  expect(mock.put).toHaveBeenCalledTimes(1);
});

test('対戦の名前: 載せた時刻が同じなら、受け取る順番によらず同じ名前に決まる', async () => {
  const [low, high] = [...twoNames()].sort() as [string, string];
  for (const order of [[low, high], [high, low]]) {
    await beginWithNames({ ...initialSettings, battleName: order[0], battleNameSince: 1000 });
    mock.settings!({ enc: JSON.stringify({ ...initialSettings, battleName: order[1], battleNameSince: 1000 }) });
    await settle();
    expect(myNameCode()).toBe(low);
    stop?.(); mock.settings = null; localStorage.removeItem(NAME_KEY);
  }
});

test('対戦の名前: 前の版が時刻を落としても名前は変わらず、別のグループでは前のグループの名前を押し通さない', async () => {
  const [group, other] = twoNames();
  await beginWithNames({ ...initialSettings, battleName: group, battleNameSince: 1000 });
  await vi.waitFor(() => expect(myNameCode()).toBe(group));
  mock.settings!({ enc: JSON.stringify({ ...initialSettings, battleName: group }) });
  await settle();
  expect(mock.put).not.toHaveBeenCalled();
  stop?.(); mock.settings = null;
  localStorage.setItem(NAME_KEY, JSON.stringify({ v: 1, code: group, house: 'another-house', since: 1 }));
  await beginWithNames({ ...initialSettings, battleName: other, battleNameSince: 2000 });
  await vi.waitFor(() => expect(myNameCode()).toBe(other));
  expect(mock.put).not.toHaveBeenCalled();
});

test('対戦の名前: 前の版の端末が時刻のない名前を載せたら、送り返さずに合わせる', async () => {
  const [group, other] = twoNames();
  await beginWithNames({ ...initialSettings, battleName: group, battleNameSince: 1000 });
  await vi.waitFor(() => expect(myNameCode()).toBe(group));
  mock.settings!({ enc: JSON.stringify({ ...initialSettings, battleName: other }) });
  await vi.waitFor(() => expect(myNameCode()).toBe(other));
  await settle();
  expect(mock.put).not.toHaveBeenCalled();
});

test('名前を送っている途中に設定を変えても、変える前の設定に戻らない', async () => {
  const [mine] = twoNames();
  localStorage.setItem(NAME_KEY, JSON.stringify({ v: 1, code: mine }));
  // 本物と同じく、送った内容はすぐ自分にも届き、サーバーの確認はあとから届く。
  const confirms: (() => void)[] = [];
  mock.put.mockImplementation((async (_house: string, { enc }: { enc: string }) => {
    queueMicrotask(() => mock.settings!({ enc }, true));
    await new Promise<void>((done) => { confirms.push(done); });
    return 'ok';
  }) as never);
  const { port, local } = await beginWithNames(initialSettings);
  await vi.waitFor(() => expect(confirms).toHaveLength(1));
  await settle();
  const writings: string[] = [];
  const save = port.saveSettings;
  port.saveSettings = async (next: UserSettings) => { writings.push(next.writing); return save(next); };
  await port.saveSettings({ ...local(), writing: 'horizontal' });
  confirms[0]!();
  await vi.waitFor(() => expect(confirms).toHaveLength(2));
  await settle();
  confirms[1]!();
  await settle();
  for (const done of confirms) done();
  await settle();
  expect(new Set(writings)).toEqual(new Set(['horizontal']));
  expect(local().writing).toBe('horizontal');
  expect(sentPayloads().at(-1)).toMatchObject({ writing: 'horizontal', battleName: mine });
});

test('対戦の名前: 名前を送り直せなかったら、30秒後にもう一度送る', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  try {
    const [group, newcomer] = twoNames();
    await beginWithNames({ ...initialSettings, battleName: group, battleNameSince: 1000 });
    await vi.waitFor(() => expect(myNameCode()).toBe(group));
    mock.put.mockResolvedValueOnce('error');
    mock.settings!({ enc: JSON.stringify({ ...initialSettings, battleName: newcomer, battleNameSince: 2000 }) });
    await vi.waitFor(() => expect(mock.put).toHaveBeenCalledTimes(1));
    await settle();
    vi.advanceTimersByTime(30_000);
    await vi.waitFor(() => expect(sentNames()).toEqual([group, group]));
    vi.advanceTimersByTime(30_000);
    await settle();
    expect(mock.put).toHaveBeenCalledTimes(2);
  } finally { stop?.(); stop = undefined; vi.useRealTimers(); }
});

/** 本物と同じく、送った内容をすぐ自分にも届ける。`confirm` が偽なら、サーバーが拒んで元の設定に戻す。 */
function echoPuts(confirm: boolean, rejectedTo?: object) {
  mock.put.mockImplementation((async (_house: string, { enc }: { enc: string }) => {
    mock.settings!({ enc }, true);
    await new Promise((done) => setTimeout(done, 5));
    if (!confirm) mock.settings!({ enc: JSON.stringify(rejectedTo) }, true);
    return confirm ? 'ok' : 'error';
  }) as never);
}

test('対戦の名前: 設定の違う2つの知らせが続けて届いても、最後の設定に落ち着き、1度だけ送る', async () => {
  const [group, newcomer] = twoNames();
  const { local } = await beginWithNames({ ...initialSettings, battleName: group, battleNameSince: 1000 });
  await vi.waitFor(() => expect(myNameCode()).toBe(group));
  echoPuts(true);
  const late = { ...initialSettings, battleName: newcomer, battleNameSince: 2000 };
  mock.settings!({ enc: JSON.stringify(late) });
  mock.settings!({ enc: JSON.stringify({ ...late, writing: 'horizontal' }) });
  await new Promise((done) => setTimeout(done, 150));
  expect(sentPayloads()).toMatchObject([{ battleName: group, writing: 'horizontal' }]);
  expect(local().writing).toBe('horizontal');
  expect(myNameCode()).toBe(group);
});

test('対戦の名前: サーバーが拒み続けても、名前を送り続けない', async () => {
  const [group, newcomer] = twoNames();
  await beginWithNames({ ...initialSettings, battleName: group, battleNameSince: 1000 });
  await vi.waitFor(() => expect(myNameCode()).toBe(group));
  const late = { ...initialSettings, battleName: newcomer, battleNameSince: 2000 };
  echoPuts(false, late);
  mock.settings!({ enc: JSON.stringify(late) });
  await new Promise((done) => setTimeout(done, 300));
  expect(mock.put.mock.calls.length).toBeGreaterThan(0);
  expect(mock.put.mock.calls.length).toBeLessThanOrEqual(3);
});
