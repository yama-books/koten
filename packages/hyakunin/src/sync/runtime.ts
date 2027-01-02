import { DECLINED_GRADE, type UserSettings } from '@koten/shared/domain/event';
import { openDatabase } from '@koten/shared/storage/db';
import { houseIdFor, decryptField, encryptField, isCiphertext } from '@koten/shared/sync/crypto';
import { seedSyncOutbox } from '@koten/shared/sync/seed';
import { flushOutbox, applyRemoteRecords } from '@koten/shared/sync/engine';
import { createRecord, createRecords, putSettings, watchCollection, watchSettings, authorizeHousehold } from '@koten/shared/sync/client';
import { groupCapability, joinGroup } from '@koten/shared/sync/group-client';
import type { SyncKind } from '@koten/shared/sync/codec';
import type { ApplicationPort } from '../ui/adapters/indexeddb-port.ts';
import { withRecordLock } from '../domain/record-lock.ts';
import type { GroupName } from '../karuta/player-name.ts';

export type SyncStatus = 'connecting' | 'connected' | 'offline' | 'error';
type SharedPreferences = Pick<UserSettings, 'reading' | 'writing' | 'order' | 'soundEnabled' | 'grade' | 'syncDeviceName' | 'syncPairingReceipt'> & {
  /** 対戦とランキングの名前の番号。この端末の設定には写さず、名前の置き場（player-name.ts）だけが持つ。 */
  battleName?: string;
  /** その名前をグループに初めて載せた時刻。2台がほぼ同時に載せたとき、先の名前を残すために使う。前の版は載せない。 */
  battleNameSince?: number };
const kinds: SyncKind[] = ['events', 'sessions', 'reports'];

function sharedPreferences(settings: UserSettings): SharedPreferences {
  return {
    reading: settings.reading, writing: settings.writing, order: settings.order,
    soundEnabled: settings.soundEnabled,
    // 「答えない」は載せない。ほかの端末で答えた学年を上書きしてしまうため。
    ...(settings.grade === undefined || settings.grade === DECLINED_GRADE ? {} : { grade: settings.grade }),
    // **同期グループの属性として扱う。** 作った端末の呼び名で、参加する側の確認に使う。
    // どちらの端末が送っても同じ値になるよう、受け取った側も自分の設定へ写す。
    ...(settings.syncDeviceName === undefined ? {} : { syncDeviceName: settings.syncDeviceName }),
    ...(settings.syncPairingReceipt === undefined ? {} : { syncPairingReceipt: settings.syncPairingReceipt }),
  };
}

export function validPreferences(value: unknown): value is SharedPreferences {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<SharedPreferences>;
  return ['no-ruby', 'historical', 'modern'].includes(item.reading ?? '')
    && ['vertical', 'horizontal'].includes(item.writing ?? '')
    && ['number', 'random'].includes(item.order ?? '')
    && typeof item.soundEnabled === 'boolean'
    && (item.grade === undefined || typeof item.grade === 'string')
    && (item.syncDeviceName === undefined || typeof item.syncDeviceName === 'string')
    && (item.syncPairingReceipt === undefined || typeof item.syncPairingReceipt === 'string')
    && (item.battleName === undefined || typeof item.battleName === 'string');
}

/** 名前が食い違ったとき、手元で覚えているほうを残すか。どちらの端末で比べても同じ答えになる。時刻のない名前どうしは、届いたほうに合わせる。 */
function keepsName(known: GroupName, other: GroupName): boolean {
  if (known.code === other.code) return true;
  return known.since < other.since || (known.since > 0 && known.since === other.since && known.code < other.code);
}

const validSince = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

type Names = Pick<typeof import('../karuta/player-name.ts'), 'keptNameCode' | 'keptGroupName' | 'adoptGroupName'>;
const importNames = (): Promise<Names> => import('../karuta/player-name.ts');

/** 画面の存続とは独立に、端末の同期設定が有効な間だけ稼働する。 */
/** `karuta` が真なら、かるたと決まり字の習得の記録も載せる（2026-12-04）。 */
export function startSync(settings: UserSettings, port: ApplicationPort, onSettings: (value: UserSettings) => void, onStatus: (status: SyncStatus) => void, options: { karuta?: boolean; importNames?: typeof importNames } = {}): () => void {
  const code = settings.syncCode;
  if (!settings.syncEnabled || !code) return () => {};
  let stopped = false;
  let db: IDBDatabase | null = null;
  let houseId = '';
  let unsubscribers: Array<() => void> = [];
  let stopKaruta: (() => void) | null = null;
  let flushing = false;
  let settingsReady = false;
  let preferencesApplied = false;
  let settingsDirty = false;
  let applyingRemote = false;
  let subscriptionFailed = false;
  let lastShared = '';
  let names: Names | null = null;
  let loadingNames = false;
  /** 同期グループの名前。**一度分かれば、この端末の名前より必ず優先する**——名前を変えないため（2026-12-31 利用者指示）。 */
  let groupName: GroupName | undefined;
  /** 受け取った設定の暗号文。サーバーに確かめ終わった知らせで同じものが届いても、2度は取り込まない。 */
  let receivedEnc: string | undefined;
  /** 送れなかった設定がある。あとで送り直す。 */
  let unsent = false;
  /** 中身が同じかどうかを比べる形。時刻は比べない（前の版が時刻を落としても、送り合いにならない）。 */
  const sharedKey = (preferences: SharedPreferences, battleName: string | undefined) => JSON.stringify({ ...preferences, ...(battleName === undefined ? {} : { battleName }) });
  /** 送る設定。グループの名前がまだなければ、この端末の名前をいまの時刻で載せる。 */
  const outgoing = (value: UserSettings) => {
    const kept = names?.keptNameCode();
    const name = groupName ?? (kept === undefined ? undefined : { code: kept, since: Date.now() });
    const preferences = sharedPreferences(value);
    const payload: SharedPreferences = { ...preferences, ...(name && { battleName: name.code, ...(name.since > 0 && { battleNameSince: name.since }) }) };
    return { payload, name, key: sharedKey(preferences, name?.code) };
  };
  const sent = ({ name, key }: ReturnType<typeof outgoing>) => {
    lastShared = key;
    if (name) learnName(name);
  };
  /** グループの名前を覚える。先に決まった名前を覚えていれば、そちらを残す。 */
  function learnName(name: GroupName) {
    if (!groupName || !keepsName(groupName, name)) groupName = name;
    names?.adoptGroupName(houseId, groupName);
  }
  let lastObserved = JSON.stringify(sharedPreferences(settings));
  const ready = new Set<SyncKind>();
  let sentInitial = false;
  let completing = false;
  let settingsObserved = false;
  let generation = 0;
  const received: Record<SyncKind, Promise<unknown>> = { events: Promise.resolve(), sessions: Promise.resolve(), reports: Promise.resolve() };
  const fail = () => { if (!stopped) onStatus(navigator.onLine ? 'error' : 'offline'); };

  async function completeInitial() {
    if (stopped || completing || !navigator.onLine || subscriptionFailed || !preferencesApplied || ready.size !== kinds.length || !sentInitial) return;
    completing = true;
    const currentGeneration = generation;
    try {
      const local = await port.loadSettings();
      if (stopped || currentGeneration !== generation || !local?.syncEnabled || local.syncCode !== code) return;
      if (local.syncJoinRequest) {
        const next = { ...local, syncPairingReceipt: local.syncJoinRequest, syncJoinRequest: undefined };
        const out = outgoing(next);
        const enc = await encryptField('settings', code!, out.payload);
        if (stopped || currentGeneration !== generation) return;
        if (await putSettings(houseId, { enc }) !== 'ok') { fail(); return; }
        if (stopped || currentGeneration !== generation) return;
        applyingRemote = true;
        const saved = await port.saveSettings(next);
        applyingRemote = false;
        if ('reason' in saved) { fail(); return; }
        sent(out);
        lastObserved = JSON.stringify(sharedPreferences(next));
        onSettings(next);
      }
      if (!stopped && currentGeneration === generation) onStatus('connected');
    } catch { applyingRemote = false; fail(); }
    finally { completing = false; }
  }

  async function flush() {
    if (stopped || !db || flushing || !navigator.onLine) return;
    flushing = true;
    try {
      const current = await port.loadSettings();
      if (stopped || !current?.syncEnabled || current.syncCode !== code) return;
      const result = await flushOutbox(db, code!, houseId, { createRecord, createRecords });
      if (result.failed) { sentInitial = false; fail(); }
      else { sentInitial = true; await completeInitial(); }
    } catch { sentInitial = false; fail(); }
    finally { flushing = false; }
  }

  async function publishSettings() {
    if (stopped || !settingsReady || !navigator.onLine) return;
    const local = await port.loadSettings();
    if (!local?.syncEnabled || local.syncCode !== code) return;
    const out = outgoing(local);
    if (out.key === lastShared) { preferencesApplied = true; unsent = false; return; }
    try {
      const enc = await encryptField('settings', code!, out.payload);
      if (stopped) return;
      if (await putSettings(houseId, { enc }) === 'ok') { sent(out); settingsDirty = false; preferencesApplied = true; unsent = false; }
      else { unsent = true; fail(); }
    } catch { unsent = true; fail(); }
  }

  /** 名前の部品が読めなくても同期は進め、あとで読み直す。グループの名前は `groupName` が覚えているので、その間も消さない。 */
  async function loadNames() {
    if (!options.karuta || names || loadingNames) return;
    loadingNames = true;
    try {
      const loaded = await (options.importNames ?? importNames)();
      if (stopped) return;
      names = loaded;
      // 開き直す前に覚えた名前も、あとから届いた名前と同じ決まりで比べる。
      const known = names.keptGroupName(houseId);
      if (known && (!groupName || keepsName(known, groupName))) groupName = known;
      if (groupName) names.adoptGroupName(houseId, groupName);
      if (preferencesApplied) await publishSettings();
    } catch { /* The retry timer tries again. */ }
    finally { loadingNames = false; }
  }

  async function receiveSettings(payload: unknown | null, fromServer: boolean) {
    if (stopped) return;
    // サーバーに確かめていない「設定なし」では何も送らない。すでにあるグループの名前や設定を、この端末の値で上書きしてしまうため。
    if (payload === null && !fromServer) return;
    if (payload === null) {
      settingsObserved = true;
      settingsReady = true;
      await publishSettings();
      void completeInitial();
      return;
    }
    const enc = typeof payload === 'object' && payload !== null ? (payload as { enc?: unknown }).enc : null;
    if (!isCiphertext(enc)) { fail(); return; }
    try {
      const remote = await decryptField('settings', code!, enc);
      if (!validPreferences(remote) || stopped) { fail(); return; }
      const remotePreferences = sharedPreferences(remote as UserSettings);
      // 名前のない設定も、サーバーに確かめるまでは使わない。この端末の名前や設定で、すでにある名前を消してしまうため。
      if (remote.battleName === undefined && !fromServer) return;
      if (enc === receivedEnc) return;
      receivedEnc = enc;
      lastShared = sharedKey(remotePreferences, remote.battleName);
      if (remote.battleName !== undefined) learnName({ code: remote.battleName, since: validSince(remote.battleNameSince) });
      settingsReady = true;
      if (settingsDirty) { await publishSettings(); void completeInitial(); return; }
      const local = await port.loadSettings();
      if (!local || !local.syncEnabled || local.syncCode !== code) return;
      const notify = settingsObserved && remote.syncPairingReceipt && remote.syncPairingReceipt !== local.syncPairingReceipt && remote.syncPairingReceipt !== local.syncJoinRequest;
      settingsObserved = true;
      if (JSON.stringify(sharedPreferences(local)) === JSON.stringify(remotePreferences)) {
        preferencesApplied = true;
        // 名前をまだ持たないグループ（前の版だけで使ってきたグループを含む）には、この端末の名前を載せる。
        await publishSettings();
        void completeInitial();
        return;
      }
      const next = { ...local, ...remotePreferences, key: 'user' as const };
      if (!('grade' in remote) && next.grade !== DECLINED_GRADE) delete next.grade;
      applyingRemote = true;
      const saved = await port.saveSettings(next);
      applyingRemote = false;
      if ('reason' in saved) { fail(); return; }
      preferencesApplied = true;
      lastObserved = JSON.stringify(remotePreferences);
      if (!stopped) onSettings(next);
      if (!stopped && notify) window.dispatchEvent(new Event('koten:pairing-complete'));
      await publishSettings();
      void completeInitial();
    } catch { applyingRemote = false; fail(); }
  }

  function subscribe() {
    unsubscribers.forEach((stop) => stop());
    unsubscribers = [];
    if (stopped) return;
    settingsReady = false;
    preferencesApplied = false;
    receivedEnc = undefined;
    ready.clear();
    generation += 1;
    subscriptionFailed = false;
    onStatus(navigator.onLine ? 'connecting' : 'offline');
    const watchFailed = () => { subscriptionFailed = true; fail(); };
    for (const kind of kinds) {
      const currentGeneration = generation;
      unsubscribers.push(watchCollection(houseId, kind, (records, fromServer) => {
        received[kind] = received[kind].then(async () => {
          if (stopped || !db || currentGeneration !== generation) return;
          const current = await port.loadSettings();
          if (stopped || !current?.syncEnabled || current.syncCode !== code) return;
          ready.delete(kind);
          // 読み込み・削除の途中には取り込まない（終わるのを待つ）。
          const result = await withRecordLock(async () =>
            stopped || currentGeneration !== generation ? { added: 0 } : applyRemoteRecords(db!, code!, kind, records));
          if (stopped || currentGeneration !== generation) return;
          if (result.added > 0 || kind === 'sessions') window.dispatchEvent(new Event('koten:remote-records'));
          if (fromServer) ready.add(kind);
          await completeInitial();
        }).catch(fail);
      }, watchFailed));
    }
    const settingsGeneration = generation;
    unsubscribers.push(watchSettings(houseId, (payload, fromServer) => { if (settingsGeneration === generation) void receiveSettings(payload, fromServer); }, watchFailed));
  }

  const onRecordSaved = () => { void flush(); };
  const onSettingsSaved = () => { void (async () => {
    if (applyingRemote) return;
    const local = await port.loadSettings();
    if (!local) return;
    const current = JSON.stringify(sharedPreferences(local));
    if (current !== lastObserved) { settingsDirty = true; lastObserved = current; }
    await publishSettings();
  })(); };
  const onOnline = () => { if (!stopped && db) { subscribe(); void flush(); } };
  const onOffline = () => { if (!stopped) onStatus('offline'); };
  window.addEventListener('koten:record-saved', onRecordSaved);
  window.addEventListener('koten:settings-saved', onSettingsSaved);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  const retry = window.setInterval(() => {
    if (subscriptionFailed && navigator.onLine) subscribe();
    if (settingsReady && (!preferencesApplied || unsent)) void publishSettings().then(completeInitial);
    void loadNames();
    void flush();
  }, 30_000);
  onStatus(navigator.onLine ? 'connecting' : 'offline');

  void (async () => {
    try {
      houseId = await houseIdFor(code);
      if (settings.syncProtocol === 'shared-v1') {
        await joinGroup(code);
        if (stopped) return;
        authorizeHousehold(houseId, await groupCapability(code));
      }
      const opened = await openDatabase();
      if (stopped) { if (opened.ok) opened.value.close(); return; }
      if (!opened.ok) { fail(); return; }
      db = opened.value;
      if (settings.syncSeededFor !== houseId) {
        if (!await seedSyncOutbox(db)) { fail(); return; }
        const latest = await port.loadSettings();
        if (latest?.syncCode === code && latest.syncEnabled) {
          const next = { ...latest, syncSeededFor: houseId };
          await port.saveSettings(next);
          if (!stopped) onSettings(next);
        }
      }
      await loadNames();
      if (stopped) return;
      subscribe();
      if (options.karuta) {
        const [{ startKarutaSync, defaultKarutaSyncDeps }] = await Promise.all([import('./karuta-sync.ts')]);
        const deps = await defaultKarutaSyncDeps();
        if (!stopped) stopKaruta = startKarutaSync(houseId, code, deps, fail);
      }
      await flush();
    } catch { fail(); }
  })();

  return () => {
    stopped = true;
    stopKaruta?.();
    unsubscribers.forEach((stop) => stop());
    window.clearInterval(retry);
    window.removeEventListener('koten:record-saved', onRecordSaved);
    window.removeEventListener('koten:settings-saved', onSettingsSaved);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
    db?.close();
  };
}
