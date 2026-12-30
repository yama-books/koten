import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { GradePicker, PRIMARY_GRADES, SECONDARY_GRADES } from '../../packages/shared/src/ui/components/GradePicker.tsx';
import { StatsNotice, STATS_NOTICE_TEXT } from '../../packages/shared/src/ui/components/StatsNotice.tsx';
import { createMemoryPort } from '../../packages/hyakunin/src/domain/ports.ts';
import { canSendStats } from '../../packages/hyakunin/src/domain/stats.ts';
import { Home } from '../../packages/hyakunin/src/ui/screens/Home.tsx';

let root: HTMLDivElement | undefined;
const settings = { key: 'user', reading: 'no-ruby', writing: 'vertical', order: 'number', soundEnabled: false, noticeConfirmed: false } as const;
const appSpecPath = join(process.cwd(), 'docs/APP_SPEC.md');
const hasAppSpec = existsSync(appSpecPath);
if (!hasAppSpec) console.info('N-1: docs/APP_SPEC.md が公開ツリーに無いため、仕様書との照合をskipします。');

function collectSources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? collectSources(join(directory, entry.name)) : entry.name.endsWith('.tsx') || entry.name.endsWith('.ts') ? [join(directory, entry.name)] : []);
}

function collectFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? collectFiles(join(directory, entry.name)) : [join(directory, entry.name)]);
}

function mount(view: ComponentChildren) {
  root = document.createElement('div');
  document.body.append(root);
  render(view, root);
  return root;
}

async function mountHome(noticeConfirmed = false, grade?: string) {
  const port = createMemoryPort();
  await port.saveSettings({ ...settings, noticeConfirmed, ...(grade !== undefined && { grade }) });
  root = document.createElement('div');
  document.body.append(root);
  await act(async () => {
    render(<Home port={{ ...port, saveLocalReport: async () => true }} poems={[] as never[]} questions={[]} />, root!);
    await Promise.resolve();
    await Promise.resolve();
  });
  return { root, port };
}

function clickButton(container: HTMLElement, label: string) {
  const button = Array.from(container.querySelectorAll('button')).find((candidate) => candidate.textContent === label);
  expect(button).toBeTruthy();
  button!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
});

const appSpecTest = hasAppSpec ? test : test.skip;
appSpecTest('N-1: 統計案内の確定文は APP_SPEC §11 の引用と完全一致する', () => {
  const source = readFileSync(appSpecPath, 'utf8');
  const sectionStart = source.indexOf('## 11.');
  const nextSection = source.indexOf('\n## ', sectionStart + 1);
  const section = source.slice(sectionStart, nextSection === -1 ? undefined : nextSection);
  const confirmedText = section?.match(/^> (.+)$/m)?.[1];
  expect(confirmedText).toBeTruthy();
  expect(STATS_NOTICE_TEXT).toBe(confirmedText);
});

appSpecTest('N-1a: 非公開ツリーでは仕様書照合をskipしない', () => {
  expect(hasAppSpec).toBe(true);
});

test('N-1b: 仕様書照合のskip条件は仕様書の不在だけである', () => {
  expect(hasAppSpec).toBe(existsSync(appSpecPath));
});

test('N-2: 統計案内は説明だけでオプトアウト UI がない', () => {
  const view = mount(<StatsNotice />);
  expect(view.querySelectorAll('button, input, select, textarea')).toHaveLength(0);
  expect(view.textContent).toContain(STATS_NOTICE_TEXT);
  // 問いかけは学年の見出しが1つだけ担う。案内に見出しを重ねない（依頼者指示・2026-09-07）。
  expect(view.querySelector('h1, h2, h3')).toBeNull();
  expect(view.querySelector('input[type="checkbox"]')).toBeNull();
});

test('N-3: 第一段の学年は指定された4区分と順序に固定される', () => {
  expect(PRIMARY_GRADES).toEqual(['中一', '中二', '中三', 'その他']);
});

test('N-4: 第二段の学年は指定された5区分と順序に固定される', () => {
  expect(SECONDARY_GRADES).toEqual(['小学生', '高一', '高二', '高三', '大人']);
});

test('N-5: 第二段はその他で現れ中一では現れない', async () => {
  const view = mount(<GradePicker onChange={() => {}} />);
  expect(view.textContent).not.toContain('小学生');
  await act(() => { clickButton(view, '中一'); });
  expect(view.textContent).not.toContain('小学生');
  await act(() => { clickButton(view, 'その他'); });
  expect(view.textContent).toContain('小学生');
});

// 2026-12-30: お知らせは初めての画面に出さず、3日目のアンケートの中で初めて出す（利用者指示）。
test('N-6: 初めて開いた人には、集計のお知らせもアンケートも出さない', async () => {
  localStorage.clear();
  const mounted = await mountHome();
  expect(mounted.root.querySelector('.onboarding')).toBeNull();
  expect(mounted.root.textContent).not.toContain(STATS_NOTICE_TEXT);
});

test('N-7: お知らせを出していない間は、確認済みにしない（＝何も送らない）', async () => {
  const mounted = await mountHome();
  const saved = await mounted.port.loadSettings();
  expect(saved?.noticeConfirmed).toBe(false);
  expect(canSendStats(saved)).toBe(false);
});

test('N-8: タイトルが起動直後の最初の見出しになる', async () => {
  const mounted = await mountHome();
  expect(mounted.root.querySelector('h1')?.textContent).toBe('百人一首練習帳');
});

describe('the grade survey on the third day of use', () => {
  const visited = (...days: string[]) => localStorage.setItem('hyakunin:visit-days', JSON.stringify(days));
  const survey = () => document.querySelector('[aria-label="アンケート"]');
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  test.each([true, false])('does not ask on the first or second day (notice confirmed: %s)', async (confirmed) => {
    visited('2000-01-01');
    await mountHome(confirmed);
    expect(survey()).toBeNull();
    expect(JSON.parse(localStorage.getItem('hyakunin:visit-days')!)).toHaveLength(2);
  });

  test('N-10: お知らせはアンケートの中で初めて出し、タイトルより後ろ、ボタンより前に置く', async () => {
    visited('2000-01-01', '2000-01-02');
    const mounted = await mountHome();
    const notice = survey()!.querySelector('.stats-notice')!;
    expect(notice.textContent).toBe(STATS_NOTICE_TEXT);
    expect(survey()!.textContent).toContain('学年を答えない場合も、集計は行います。');
    const after = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(mounted.root.querySelector('h1.wordmark')!.compareDocumentPosition(notice) & after).toBeTruthy();
    expect(notice.compareDocumentPosition(survey()!.querySelector('.grade-survey__actions')!) & after).toBeTruthy();
    // 見せただけでは確認済みにしない。
    expect(canSendStats(await mounted.port.loadSettings())).toBe(false);
  });

  test('N-10a: 答えると、学年と確認済みを一緒に保存する', async () => {
    visited('2000-01-01', '2000-01-02');
    const mounted = await mountHome();
    await act(() => { clickButton(mounted.root, 'その他'); });
    await act(() => { clickButton(mounted.root, '高一'); });
    await act(async () => { clickButton(mounted.root, '答える'); await Promise.resolve(); });
    expect(await mounted.port.loadSettings()).toMatchObject({ noticeConfirmed: true, grade: '高一' });
  });

  test('N-10b: 「答えない」は確認済みと一緒に保存し、人数を数えられるようにする', async () => {
    visited('2000-01-01', '2000-01-02');
    const mounted = await mountHome();
    await act(async () => { clickButton(mounted.root, '答えない'); await Promise.resolve(); });
    const saved = await mounted.port.loadSettings();
    expect(saved).toMatchObject({ noticeConfirmed: true, grade: '答えない', noticeConfirmedOn: new Date().toISOString().slice(0, 10) });
    expect(canSendStats(saved)).toBe(true);
    expect(survey()).toBeNull();
  });

  test('N-10d: 別の端末の「答えない」が同期で届いても、選んでいない学年で「答える」を押せない', async () => {
    visited('2000-01-01', '2000-01-02');
    const mounted = await mountHome(false, '答えない');
    const answer = Array.from(mounted.root.querySelectorAll('button')).find((button) => button.textContent === '答える')!;
    expect(answer.disabled).toBe(true);
  });

  test('N-10e: 別の端末で答えた学年は、「答えない」で消えない', async () => {
    visited('2000-01-01', '2000-01-02');
    const mounted = await mountHome(false, '中二');
    await act(async () => { clickButton(mounted.root, '答えない'); await Promise.resolve(); });
    expect(await mounted.port.loadSettings()).toMatchObject({ noticeConfirmed: true, grade: '中二' });
  });

  test('N-10c: アンケート中は追加案内と同期の案内を重ねず、終わったあとに出す', async () => {
    visited('2000-01-01', '2000-01-02');
    const mounted = await mountHome();
    expect(mounted.root.querySelector('.install-guide')).toBeNull();
    expect(mounted.root.querySelector('.sync-intro')).toBeNull();
    await act(async () => { clickButton(mounted.root, '答えない'); await Promise.resolve(); });
    expect(mounted.root.querySelector('.install-guide--first')).not.toBeNull();
    expect(mounted.root.querySelector('.sync-intro')).not.toBeNull();
  });

  test('N-9: 前からの利用者（確認済み）には、お知らせを繰り返さない', async () => {
    visited('2000-01-01', '2000-01-02');
    await mountHome(true);
    expect(survey()).not.toBeNull();
    expect(survey()!.querySelector('.stats-notice')).toBeNull();
  });

  test('asks once on the third day, saves the grade and thanks', async () => {
    visited('2000-01-01', '2000-01-02');
    const mounted = await mountHome(true);
    expect(survey()?.textContent).toContain('利用状況アンケートにご協力ください。');
    const answer = Array.from(mounted.root.querySelectorAll('button')).find((button) => button.textContent === '答える')!;
    expect(answer.disabled).toBe(true);
    await act(() => { clickButton(mounted.root, '中二'); });
    expect(answer.disabled).toBe(false);
    await act(async () => { answer.click(); await Promise.resolve(); });
    expect(await mounted.port.loadSettings()).toMatchObject({ grade: '中二' });
    expect(survey()?.textContent).toContain('ご回答ありがとうございます。');
    await act(() => { clickButton(mounted.root, 'OK'); });
    expect(survey()).toBeNull();
  });

  test('never asks again after 答えない', async () => {
    visited('2000-01-01', '2000-01-02');
    let mounted = await mountHome(true);
    await act(() => { clickButton(mounted.root, '答えない'); });
    expect(survey()).toBeNull();
    expect((await mounted.port.loadSettings())?.grade).toBe('答えない');
    render(null, mounted.root); mounted.root.remove(); root = undefined;
    mounted = await mountHome(true);
    expect(survey()).toBeNull();
  });

  test('does not ask someone who came by a numbered URL', async () => {
    visited('2000-01-01', '2000-01-02');
    window.history.replaceState(null, '', '/?from=61&to=70');
    try {
      await mountHome(true);
      expect(survey()).toBeNull();
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });
});

test('N-10: 禁止語検査の走査対象は非空で新しい共有 UI も含む', () => {
  const noPressureSource = readFileSync(join(process.cwd(), 'tests/screen/no-pressure.test.tsx'), 'utf8');
  expect(noPressureSource).toContain("join(process.cwd(), 'packages/shared/src/ui')");
  const uiRootsForN10 = [join(process.cwd(), 'packages/hyakunin/src/ui'), join(process.cwd(), 'packages/shared/src/ui')];
  const files = uiRootsForN10.flatMap(collectSources);
  expect(files.length).toBeGreaterThan(0);
  expect(files.some((file) => file.endsWith('StatsNotice.tsx'))).toBe(true);
  expect(files.some((file) => file.endsWith('GradePicker.tsx'))).toBe(true);
});

test('N-11: 新しい共有 UI は通信と直接ストレージと時刻を参照しない', () => {
  const files = ['StatsNotice.tsx', 'GradePicker.tsx'].map((name) => readFileSync(join(process.cwd(), 'packages/shared/src/ui/components', name), 'utf8'));
  for (const source of files) for (const forbidden of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'localStorage', 'Date.now']) expect(source).not.toContain(forbidden);
});

test('N-12: telemetry 配下は学年区分の具体値を持たない', () => {
  const root = join(process.cwd(), 'packages/shared/src/telemetry');
  const files = collectFiles(root);
  expect(files.length).toBeGreaterThan(0);
  const source = files.map((file) => readFileSync(file, 'utf8')).join('\n');
  for (const grade of [...PRIMARY_GRADES, ...SECONDARY_GRADES]) expect(source).not.toContain(grade);
});

test('N-13: 統計案内の確定文を持つ packages 配下の原本は StatsNotice 1件だけ', () => {
  const packagesRoot = join(process.cwd(), 'packages');
  const files = collectFiles(packagesRoot).filter((file) => /\.(?:ts|tsx|json)$/.test(file) && !/[\\/](?:dist|node_modules)[\\/]/.test(file));
  expect(files.length).toBeGreaterThan(0);
  const matches = files.filter((file) => readFileSync(file, 'utf8').includes(STATS_NOTICE_TEXT));
  expect(matches).toHaveLength(1);
  expect(matches[0].endsWith('StatsNotice.tsx')).toBe(true);
});

test('N-14: 統計案内と学年選択は StatsPayload を組み立てない', () => {
  const files = ['StatsNotice.tsx', 'GradePicker.tsx'].map((name) => readFileSync(join(process.cwd(), 'packages/shared/src/ui/components', name), 'utf8'));
  for (const source of files) expect(source).not.toContain('StatsPayload');
});

async function guideTextFor(userAgent: string, maxTouchPoints = 0) {
  const original = Object.getOwnPropertyDescriptor(window.navigator, 'userAgent');
  const originalTouch = Object.getOwnPropertyDescriptor(window.navigator, 'maxTouchPoints');
  Object.defineProperty(window.navigator, 'userAgent', { configurable: true, value: userAgent });
  Object.defineProperty(window.navigator, 'maxTouchPoints', { configurable: true, value: maxTouchPoints });
  try {
    const mounted = await mountHome(true);
    return mounted.root.querySelector('.install-guide')?.textContent ?? '';
  } finally {
    if (original) Object.defineProperty(window.navigator, 'userAgent', original);
    if (originalTouch) Object.defineProperty(window.navigator, 'maxTouchPoints', originalTouch);
  }
}

// 発注066 3.2 で、両方の手順を並べる形から端末を判定して片方だけ出す形へ変えた。
// 「端末別に案内する」という趣旨は変えず、両方向で確かめる。片方だけでは判定が死んでいても緑になる。
test('N-15: ホーム画面への追加方法を端末別に案内する', async () => {
  const ios = await guideTextFor('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15');
  expect(ios).toContain('共有ボタンからホーム画面に追加すると、アプリとして扱えます');
  expect(ios).not.toContain('メニューの');

  const other = await guideTextFor('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0');
  expect(other).toContain('メニューの「ホーム画面に追加」でアプリとして扱えます');
  expect(other).not.toContain('共有ボタン');

  // iPadOS 13 以降の Safari は Macintosh を名乗る。UA だけで切ると iPad が Android 側へ落ちる。
  const ipad = await guideTextFor('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5);
  expect(ipad).toContain('共有ボタンからホーム画面に追加すると');
});

// 案内の文面・ボタンは conj・vintage-kana とそろえる（共有ボタンの図形つき、「今は追加しない」「今後は表示しない」）。
test('073-5: 追加案内は他アプリと同じ文面とボタンで、CSSに二重のstandalone判定がない', async () => {
  const mounted = await mountHome(true);
  const guide = mounted.root.querySelector('.install-guide--first')!;
  const buttons = Array.from(guide.querySelectorAll('button')).map((button) => button.textContent);
  expect(buttons).toEqual(expect.arrayContaining(['今は追加しない', '今後は表示しない']));
  expect(guide.querySelector<HTMLButtonElement>('.install-guide__dismiss')?.textContent).toBe('今後は表示しない');
  const styles = readFileSync(join(process.cwd(), 'packages/hyakunin/src/styles.css'), 'utf8');
  expect(styles).not.toContain('display-mode: standalone');
});

test('N-16: ホームの入口は説明、開始、方法選択、確認の順に並ぶ', async () => {
  const mounted = await mountHome();
  const panel = mounted.root.querySelector('.range-panel')!;
  // **要素そのものを並べる。** 文字列の出現位置で見ると、説明文が入口の名前を含むため
  // 「とりあえず始める」ボタンを消しても順序が保たれ、緑のまま通る（検収 V-1 の指摘4）。
  const named = (label: string) => Array.from(panel.querySelectorAll('button')).find((button) => button.textContent?.trim() === label) ?? null;
  const ordered: [string, Element | null][] = [
    ['説明', panel.querySelector('.hy-range-v02-help')],
    ['とりあえず始める', named('とりあえず始める')],
    ['学習方法を選ぶ', named('学習方法を選ぶ')],
    ['歌を確認', named('歌を確認')],
    ['作者を確認', named('作者を確認')],
  ];
  for (const [name, node] of ordered) expect(node, `${name} が無い`).not.toBeNull();
  for (let index = 1; index < ordered.length; index += 1) {
    const [previousName, previous] = ordered[index - 1];
    const [name, node] = ordered[index];
    expect(
      previous!.compareDocumentPosition(node!) & Node.DOCUMENT_POSITION_FOLLOWING,
      `${name} が ${previousName} より後ろに無い`,
    ).toBeTruthy();
  }
});
