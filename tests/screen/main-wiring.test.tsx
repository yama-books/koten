import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { App } from '../../packages/hyakunin/src/main.tsx';
import { createMemoryPort } from '../../packages/hyakunin/src/domain/ports.ts';
import { planQuestions } from '../../packages/hyakunin/src/domain/entry.ts';

const poems = readFileSync(join(process.cwd(), 'packages/hyakunin/src/data/generated/poems.json'), 'utf8');
const question = ['p001', 'p010', 'p011', 'p012', 'p021', 'p100'].map((poemId) => ({ questionId: `q${poemId.slice(1)}`, poemId, skill: 'text' as const, type: 'blank' as const, blankUnit: 'word' as const, blankedKu: [1], rung: 1, prompt: '＿', answer: '白妙の', answerHistorical: 'しろたへの', answerModern: 'しろたえの', acceptedAnswers: ['白妙の', 'しろたへの'], partialAnswers: [], candidates: [], normalization: 'kana' as const, note: null, sourceRef: 'fixture', reviewStatus: 'human-confirmed' as const, confirmationMode: 'individual' as const, confirmedBy: 'tester', confirmedOn: '2026-09-01', proposedBy: 'tester', batchEvidenceRef: null }));
const originalFetch = globalThis.fetch;
let root: HTMLDivElement | undefined;

beforeEach(() => {
  expect(question.length).toBeGreaterThan(0);
});

function installFetch() {
  (globalThis as unknown as { fetch: typeof fetch }).fetch = async (url) => {
    const name = String(url).split('/').pop()!;
    const bodies: Record<string, string> = { 'poems.json': poems, 'questions.blank.json': JSON.stringify(question), 'questions.author.json': '[]' };
    return { ok: true, status: 200, json: async () => JSON.parse(bodies[name] ?? '[]') } as Response;
  };
}

async function mount(search: string, customPort = { ...createMemoryPort(), saveLocalReport: async () => true }) {
  window.history.replaceState(null, '', `/${search}`);
  installFetch();
  root = document.createElement('div');
  document.body.append(root);
  await act(async () => {
    render(<App port={customPort} />, root!);
  });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  return { view: root, port: customPort };
}

async function start() {
  await act(async () => { Array.from(root!.querySelectorAll('button')).find((button) => button.textContent === 'とりあえず始める')!.click(); await Promise.resolve(); });
  // v0.3a: 新規開始は回の保存の受領を待ってから画面を移す。
  for (let i = 0; i < 3; i++) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(root!.querySelector('input[placeholder]')).not.toBeNull();
  expect(root!.textContent).not.toContain('開始前の確認');
}

const currentNumber = () => root!.querySelector('.session .nav-edge .progress')?.textContent?.replace('番', '');

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
  (globalThis as unknown as { fetch: typeof fetch }).fetch = originalFetch;
  window.history.replaceState(null, '', '/');
});

test('main-wiring: importing the entry does not require an app mount', async () => {
  expect(document.getElementById('app')).toBeNull();
  await expect(import('../../packages/hyakunin/src/main.tsx?without-mount')).resolves.toHaveProperty('App');
});

test('main-wiring: the range in the URL reaches the first question', async () => {
  const { view } = await mount('?from=10&to=20');
  await start();
  expect(currentNumber()).toBe('10');
});

test('main-wiring: the range in the URL is not widened to the whole set', async () => {
  const { view } = await mount('?from=10&to=20');
  await start();
  expect(currentNumber()).not.toBe('1');
  expect(currentNumber()).not.toBe('100');
});

test('main-wiring: 21首の新規開始は最初の20首だけを出す', async () => {
  const events = Array.from({ length: 20 }, (_, index) => ({ eventId: `e${index + 1}`, product: 'hyakunin' as const, poemId: `p${String(index + 1).padStart(3, '0')}`, sessionId: 'old', itemKey: 'x', kind: 'answer' as const, method: 'choice' as const, outcome: 'correct' as const, hintUsed: false, effectiveMethod: 'choice' as const, delta: 1, localDate: '2026-09-01', sameSessionRepeat: false, appVersion: 'x', dataVersion: 1, masteryRulesVersion: 1 }));
  const base = createMemoryPort();
  const { view } = await mount('?from=1&to=21', { ...base, listEvents: async () => events, saveLocalReport: async () => true });
  await start();
  expect(currentNumber()).toBe('21');
  expect(currentNumber()).not.toBe('1');
});

test('main-wiring: 復元は保存済みの回を新規保存せず再開する', async () => {
  const base = createMemoryPort();
  const saved = { sessionId: 'resume-session', product: 'hyakunin' as const, from: 10, to: 10, entry: 'quick' as const, order: 'number' as const, seed: 'resume-seed', startedOn: '2026-09-01', completed: false, questionCount: 1 };
  await base.saveSession(saved);
  const savedIds: string[] = [];
  const port = { ...base, saveSession: async (session: typeof saved) => { savedIds.push(session.sessionId); return base.saveSession(session); }, saveLocalReport: async () => true };
  const { view } = await mount('?from=1&to=1', port);
  await act(() => { Array.from(view.querySelectorAll('button')).find((button) => button.textContent === '続きから再開')!.click(); });
  for (let i = 0; i < 3; i++) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(currentNumber()).toBe('10');
  expect(savedIds).toEqual([]);
});

test('main-wiring: 復元は保存済みseedのランダム順を再現する', async () => {
  const base = createMemoryPort();
  const saved = { sessionId: 'random-resume', product: 'hyakunin' as const, from: 1, to: 21, entry: 'learn' as const, order: 'random' as const, seed: 'fixed-resume-seed', startedOn: '2026-09-01', completed: false, questionCount: 5 };
  await base.saveSession(saved);
  const { view } = await mount('?from=50&to=60', { ...base, saveLocalReport: async () => true });
  await act(() => { Array.from(view.querySelectorAll('button')).find((button) => button.textContent === '続きから再開')!.click(); });
  for (let i = 0; i < 3; i++) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  const expected = planQuestions('learn', question, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20], saved.seed, 'random')[0]!;
  expect(expected).toBeDefined();
  expect(currentNumber()).toBe(String(Number(expected.poemId.slice(1))));
});

test('main-wiring: 保存済みの未完了な再確認には復元の誘いを出さない', async () => {
  const base = createMemoryPort();
  const saved = { sessionId: 'old-review', product: 'hyakunin' as const, from: 1, to: 21, entry: 'review' as const, order: 'number' as const, seed: 'old-review-seed', startedOn: '2026-09-01', completed: false, questionCount: 5 };
  await base.saveSession(saved);
  const { view } = await mount('?from=1&to=21', { ...base, saveLocalReport: async () => true });
  expect(view.textContent).not.toContain('続きから始める');
  expect(view.textContent).not.toContain('の続きがあります');
  expect(view.textContent).toContain('とりあえず始める');
});

test('main-wiring: an invalid range falls back to the whole set and says so', async () => {
  const { view } = await mount('?from=abc&to=zzz');
  expect(view.textContent).toContain('範囲を読み込めなかったため、全範囲を表示しています。');
  expect((view.querySelectorAll('input[type="number"]')[0] as HTMLInputElement).value).toBe('1');
  expect((view.querySelectorAll('input[type="number"]')[1] as HTMLInputElement).value).toBe('100');
});

test('main-wiring: the session id does not change when settings change mid-session', async () => {
  const base = createMemoryPort();
  const sessions: string[] = [];
  const port = { ...base, saveSession: async (session: Parameters<typeof base.saveSession>[0]) => { sessions.push(session.sessionId); return base.saveSession(session); }, saveLocalReport: async () => true };
  await mount('?from=10&to=20', port);
  await start();
  await act(async () => {
    Array.from(root!.querySelectorAll('button')).find((button) => button.classList.contains('reading-toggle'))!.click();
    await Promise.resolve();
  });
  expect(sessions).toHaveLength(1);
  expect(sessions[0]).toBe((await base.loadLastSession())?.sessionId);
});

async function finish() {
  const input = root!.querySelector('input[placeholder]') as HTMLInputElement;
  await act(() => { input.value = '白妙の'; input.dispatchEvent(new InputEvent('input', { bubbles: true, data: '白妙の', inputType: 'insertText' })); });
  await act(async () => { root!.querySelector('button.primary')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); await Promise.resolve(); });
  // 最後の問題のボタンは「結果を見る」で、押すとそのまま結果へ進む（2026-10-02 に完了の画面を外した）。
  const toResult = root!.querySelector('button.primary')!;
  expect(toResult.textContent).toBe('結果を見る');
  await act(async () => { toResult.dispatchEvent(new MouseEvent('click', { bubbles: true })); await Promise.resolve(); await Promise.resolve(); });
}

test('main: 学習を終えると completed: true で保存される', async () => {
  const base = createMemoryPort();
  await mount('?from=10&to=10', { ...base, saveLocalReport: async () => true });
  await start();
  await finish();
  expect((await base.loadLastSession())?.completed).toBe(true);
});

test('main: セッションの判定が結果の内訳へ渡る', async () => {
  await mount('?from=10&to=10');
  await start();
  await finish();
  expect(root!.textContent).toContain('正答1問');
});

test('main: 保存されたイベントから習熟度の変化を表示する', async () => {
  await mount('?from=10&to=10');
  await start();
  await finish();
  // 変化は帯の右に「前 → 後」で出す（依頼者・2026-10-01）。
  expect(root!.textContent).toContain('0% → 7.2%');
});

test('main: 再確認はまちがえた歌だけを出す', async () => {
  await mount('?from=10&to=12');
  await start();
  for (let index = 0; index < 3; index += 1) {
    const input = root!.querySelector('input[placeholder]') as HTMLInputElement;
    const answer = index === 0 ? 'ちがう答え' : '白妙の';
    await act(() => { input.value = answer; input.dispatchEvent(new InputEvent('input', { bubbles: true, data: answer, inputType: 'insertText' })); });
    await act(async () => { root!.querySelector('button.primary')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); await Promise.resolve(); });
    await act(async () => { root!.querySelector('button.primary')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); await Promise.resolve(); await Promise.resolve(); });
  }
  await act(() => { Array.from(root!.querySelectorAll('button')).find((button) => button.textContent === 'まちがえた歌だけをもう一度')!.click(); });
  expect(currentNumber()).toBe('10');
  expect(root!.querySelector('.session .nav-edge .progress')?.textContent).toBe('10番');
});

// v0.3a: 新規開始は回の保存の受領を確かめてから画面を移す。保存できなければ開始せず、その旨を出す。
test('main: 回を保存できなければ開始せず失敗を表示する', async () => {
  const base = createMemoryPort();
  const port = { ...base, saveSession: async () => ({ reason: 'write-failed' as const }), saveLocalReport: async () => true };
  await mount('?from=10&to=10', port);
  await act(async () => { Array.from(root!.querySelectorAll('button')).find((button) => button.textContent === 'とりあえず始める')!.click(); });
  for (let i = 0; i < 3; i++) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(root!.querySelector('input[placeholder]')).toBeNull();
  expect(root!.textContent).toContain('練習を開始できませんでした');
});

test('main: 結果の読み込み中は完了前に文言を表示する', async () => {
  const base = createMemoryPort();
  let gate = false;
  let resolveEvents: ((events: readonly []) => void) | undefined;
  const port = { ...base, listEvents: async () => !gate ? [] : new Promise<readonly []>((resolve) => { resolveEvents = resolve; }), saveLocalReport: async () => true };
  await mount('?from=10&to=10', port);
  await start();
  const input = root!.querySelector('input[placeholder]') as HTMLInputElement;
  await act(() => { input.value = '白妙の'; input.dispatchEvent(new InputEvent('input', { bubbles: true, data: '白妙の', inputType: 'insertText' })); });
  await act(async () => { root!.querySelector('button.primary')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); await Promise.resolve(); });
  gate = true;
  await act(async () => { root!.querySelector('button.primary')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); await Promise.resolve(); });
  expect(root!.textContent).toContain('結果を読み込んでいます。');
  await act(async () => { resolveEvents!([]); await Promise.resolve(); });
  expect(root!.textContent).toContain('今回の結果');
});

test('main: 同期していない端末では送信待ちを溜めない', async () => {
  // 保存の口（appendEvent / saveSession / saveReport）は同期の有無を知らないまま
  // syncOutbox へ 1 件積む。同期を使わない利用者の端末で溜まり続けないよう、
  // 設定を読み終えて「同期はしていない」と分かった時点で捨てる。
  let cleared = 0;
  const port = { ...createMemoryPort(), saveLocalReport: async () => true, clearSyncQueue: async () => { cleared += 1; } };
  await mount('?from=10&to=10', port);
  expect(cleared).toBeGreaterThan(0);
});

test('main: 設定を読み終える前は送信待ちを捨てない', async () => {
  // 設定が null の間は「同期しているか」がまだ分からない。
  // ここで捨てると、同期中の端末の未送信分を消してしまう。
  let cleared = 0;
  const base = createMemoryPort();
  const port = {
    ...base,
    loadSettings: () => new Promise<null>(() => {}),
    saveLocalReport: async () => true,
    clearSyncQueue: async () => { cleared += 1; },
  };
  await mount('?from=10&to=10', port);
  expect(cleared).toBe(0);
});

test('main: 記録一覧に歌の初句が届く', async () => {
  // **配線の釘。** 集計と画面はそれぞれ試験を持つが、歌が Home → main → History と
  // 実際に渡っていなければ、一覧は番号だけのまま黙って戻る。
  // `?from=1&to=100` で開き、本物の poems.json から初句が出ることで見る。
  const base = createMemoryPort();
  await base.appendEvent({
    eventId: 'ku-wiring-1', product: 'hyakunin', poemId: 'p001', sessionId: 's', itemKey: 'p001:text',
    kind: 'answer', method: 'choice', outcome: 'correct', hintUsed: false, effectiveMethod: 'choice',
    delta: 3, localDate: '2026-09-01', sameSessionRepeat: false, appVersion: 'test', dataVersion: 1, masteryRulesVersion: 1,
  });
  const port = { ...base, saveLocalReport: async () => true };
  await mount('?from=1&to=100', port);

  await act(async () => { Array.from(root!.querySelectorAll('button')).find((b) => b.textContent === 'これまでの記録')!.click(); await Promise.resolve(); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  const group = root!.querySelector<HTMLButtonElement>('.history-group');
  expect(group, '一覧のまとまりが出ていない').not.toBeNull();
  await act(async () => { group!.click(); });

  // 「番」は見出しが持つ。行には番号だけが出る。
  expect(root!.querySelector('.history-entry:not(.history-head) .history-entry__no')?.textContent).toBe('1');
  expect(root!.querySelector('.history-entry:not(.history-head) .history-entry__ku')?.textContent).toBe('秋の田の');
});
