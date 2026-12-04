import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, test } from 'vitest';
import type { SessionResult } from '../../packages/hyakunin/src/domain/result.ts';
import { Result } from '../../packages/hyakunin/src/ui/screens/Result.tsx';

let root: HTMLDivElement | undefined;
const base: SessionResult = {
  range: { from: 3, to: 5 }, questionCount: 4,
  breakdown: { viewed: 1, correct: 1, partial: 1, needsReview: 0, incorrect: 1 },
  allCorrect: false,
  changes: [{ poemId: 'p003', before: 12, after: 21 }],
  poems: [
    { poemId: 'p003', cardNo: 3, kind: 'correct', percent: 21, color: 'red', untouched: false, authorUnconfirmed: true, authorPercent: null },
    { poemId: 'p004', cardNo: 4, kind: null, percent: 0, color: 'gray', untouched: true, authorUnconfirmed: true, authorPercent: null },
    { poemId: 'p005', cardNo: 5, kind: 'incorrect', percent: 0, color: 'red', untouched: false, authorUnconfirmed: false, authorPercent: 90 },
  ],
  retryCardNumbers: [3, 5],
  retryQuestionIds: ['p003-ku1', 'p005-ku2'],
  recommendation: { poemId: 'p004', tier: 4, reason: 'まだ確認していない歌です', percent: 0 },
  points: 137,
};

/** 初句を出すのに歌の本文が要る（2026-09-16）。**番号から本文を推測させない。** */
const poems = [
  { poemId: 'p001', cardNo: 1, ku: ['秋の田の', 'かりほの庵の', '苫をあらみ', 'わが衣手は', '露にぬれつつ'] },
  { poemId: 'p004', cardNo: 4, ku: ['田子の浦に', 'うち出でて見れば', '白妙の', '富士の高嶺に', '雪は降りつつ'], author: { canonical: '山部赤人' } },
] as never[];

function mount(result: SessionResult = base, handlers = { onRetryWeak: (_questionIds: readonly string[]) => {}, onRetrySame: () => {}, onHome: () => {} }) {
  root = document.createElement('div');
  document.body.append(root);
  render(<Result result={result} poems={poems} {...handlers} />, root);
  return root;
}

afterEach(() => { if (root) { render(null, root); root.remove(); root = undefined; } });

// 2026-10-02（依頼者）：「対象範囲:」「問題数:」の名札をやめ、ポイントの上に 1 行で添える。
test('result: 対象範囲と問題数をポイントの上に1行で表示する', () => {
  const view = mount();
  expect(view.querySelector('.result-meta')?.textContent).toBe('3番〜5番・4問');
  const [meta, points] = documentOrder(view, [view.querySelector('.result-meta'), view.querySelector('.result-points')]);
  expect(meta).toBeLessThan(points);
});
// 表記は「わからない」（依頼者・2026-09-16）。**保存は閲覧のままだが、押したのは「わからない！」である。**
test('result: 内訳を表示する', () => { const view = mount(); for (const text of ['わからない1問', '正答1問', '△ 仮名遣い確認1問', '誤答1問']) expect(view.textContent).toContain(text); });
test('result: 内訳に「閲覧」の語を出さない', () => expect(mount().textContent).not.toContain('閲覧'));
// 「要確認」は読み未確認の内部区分で、学習者には誤答の意味に読まれる（実機確認・2026-09-05）。内部の5区分は維持し、表示から落とす。
test('result: 内訳に「要確認」を出さない', () => { const view = mount({ ...base, breakdown: { ...base.breakdown, needsReview: 3 } }); expect(view.textContent).not.toContain('要確認'); });
test('result: 全問正解の回に花丸画像が出る', () => { const view = mount({ ...base, allCorrect: true }); expect(view.textContent).toContain('全問花丸'); expect(view.querySelector('img[src*="perfect-hanamaru"]')).not.toBeNull(); });
test('result: 部分正解を含む回に花丸が出ない', () => { const view = mount(); expect(view.textContent).not.toContain('全問花丸'); });
test('result: 変化がある歌を表に表示する', () => { const view = mount(); expect(view.textContent).toContain('3'); expect(view.textContent).not.toContain('p003'); expect(view.textContent).toContain('12%'); expect(view.textContent).toContain('21%'); });
test('result: 変化がないとき表の代わりに文言を表示する', () => { const view = mount({ ...base, changes: [] }); expect(view.textContent).toContain('変化はありません'); expect(view.querySelector('.result-changes')).toBeNull(); });
/** 今回まちがえた歌が無い回。「次に確認する」は従来のおすすめ一首になる（2026-10-02）。 */
const noRetry: SessionResult = { ...base, retryCardNumbers: [], retryQuestionIds: [] };
test('result: 該当なしのとき提案を出さない', () => { const view = mount({ ...noRetry, recommendation: undefined }); expect(view.textContent).not.toContain('次に確認する'); });
// 発注075 §3-3: おすすめは歌番号と理由だけにし、習熟度%を併記しない。数値は詳細の中で読む。
test('result: まちがえた歌が無い回は、次のおすすめ一件を理由とともに表示する', () => { const view = mount(noRetry); expect(view.textContent).toContain('4番'); expect(view.textContent).toContain('まだ確認していない歌です'); });
/** 番号の升で行を引く。「番」は見出しへ移ったので、本文の照合では割合の数字と紛れる。 */
function rowOf(view: HTMLElement, no: string) {
  // 「次に確認する歌」も同じ升を使う（2026-10-02）。歌ごとの状態は詳細の中から引く。
  return Array.from(detailsOf(view).querySelectorAll('li.history-entry:not(.history-head)'))
    .find((node) => node.querySelector('.history-entry__no')?.textContent === no)!;
}

test('result: 未着手は0%と書かない', () => {
  // 記録一覧と同じ出し方に揃えた（2026-09-22）。文字ではなく破線の帯と「—」で示す。
  const item = rowOf(mount(), '4');
  expect(item.textContent).toContain('—');
  expect(item.textContent).not.toContain('0%');
  expect(item.querySelector('[role="meter"]')?.getAttribute('aria-label')).toContain('未着手');
});
test('result: 学習済みで0%の首は0%と書く', () => { expect(rowOf(mount(), '5').textContent).toContain('0%'); });
test('result: 作者未確認を作者イベントがない首にだけ併記する', () => {
  // 「作者 未確認」の文字は段階の印に替えた（2026-09-22）。意味は読み上げ名が持つ。
  const view = mount();
  expect(rowOf(view, '4').querySelector('.author-stage')?.getAttribute('aria-label')).toBe('作者: まだ確認していません');
  expect(rowOf(view, '5').querySelector('.author-stage')?.getAttribute('aria-label')).not.toBe('作者: まだ確認していません');
});
test('result: 作者未確認で80%に達した首だけ次の確認先を強調する', () => {
  const cases = [
    { ...base.poems[0]!, percent: 80, color: 'blue' as const, authorUnconfirmed: true },
    { ...base.poems[1]!, percent: 79, color: 'blue' as const, untouched: false, authorUnconfirmed: true },
    { ...base.poems[2]!, percent: 80, color: 'blue' as const, authorUnconfirmed: false },
  ];
  const view = mount({ ...base, poems: cases });
  const rows = Array.from(detailsOf(view).querySelectorAll('li.history-entry:not(.history-head)'));
  // 「作者も確認」の文字は印の強調に替えた（2026-09-22）。意味は読み上げ名が持つ。
  expect(rows[0]?.querySelector('.author-stage')?.getAttribute('aria-label')).toBe('作者：未確認');
  expect(rows[0]?.classList.contains('history-entry--author-cap')).toBe(true);
  expect(rows[1]?.querySelector('.author-stage')?.getAttribute('aria-label')).toBe('作者: まだ確認していません');
  expect(rows[1]?.classList.contains('history-entry--author-cap')).toBe(false);
  expect(rows[2]?.querySelector('.author-stage')?.getAttribute('aria-label')).not.toBe('作者：未確認');
});
test('result: 学習済みの首は色付きメーターと数値を表示する', () => {
  const item = rowOf(mount(), '3');
  expect(item.querySelector('.mastery-meter')?.className).toContain('mastery-meter--red');
  expect(item.querySelector('[role="meter"]')?.getAttribute('aria-valuenow')).toBe('21');
  expect(item.textContent).toContain('21%');
});
test('result: まちがえた歌だけをもう一度に対象の問題IDを渡す', async () => { let received: readonly string[] = []; const view = mount(base, { onRetryWeak: (questionIds) => { received = questionIds; }, onRetrySame: () => {}, onHome: () => {} }); await act(() => { Array.from(view.querySelectorAll('button')).find((button) => button.textContent === 'まちがえた歌だけをもう一度')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); expect(received).toEqual(['p003-ku1', 'p005-ku2']); });
test('result: 要確認がないとき再確認ボタンを出さない', () => { const view = mount({ ...base, retryCardNumbers: [], retryQuestionIds: [] }); expect(view.textContent).not.toContain('まちがえた歌だけをもう一度'); });
test('result: 首は残っていても再出題する問題がなければボタンを出さない', () => { const view = mount({ ...base, retryCardNumbers: [3, 5], retryQuestionIds: [] }); expect(view.textContent).not.toContain('まちがえた歌だけをもう一度'); });
test('result: 再確認の文言は歌だけに限定する', () => { const view = mount(); expect(view.textContent).toContain('まちがえた歌だけをもう一度'); expect(view.textContent).not.toContain('要確認の首をふくむ範囲をもう一度'); });
test('result: 同じ範囲をもう一度は常に出す', () => { const view = mount({ ...base, retryCardNumbers: [] }); expect(view.textContent).toContain('同じ範囲をもう一度'); });
// 074 工程13 の「同じ空欄」は作者問題を含む再確認の説明として狭い（発注075 §1）。
// 件数と問題IDの規則は 074 のまま。文言だけを「同じ出題内容」へ置き換え、二件数の弁別も残す。
test('074-13: 再確認の説明は同じ出題内容と実際の問題数を、異なる二件数で示す', () => {
  const one = mount({ ...base, retryQuestionIds: ['p003-ku1'] });
  expect(one.textContent).toContain('同じ出題内容で1問くりかえし練習します。');
  render(null, one); one.remove(); root = undefined;
  const three = mount({ ...base, retryQuestionIds: ['p003-ku1', 'p004-ku2', 'p005-ku3'] });
  expect(three.textContent).toContain('同じ出題内容で3問くりかえし練習します。');
});
test('result: 再確認は渡された飛び飛びの問題を順序どおり保つ', async () => { let received: readonly string[] = []; const view = mount({ ...base, retryQuestionIds: ['p005-ku2', 'p003-ku1'] }, { onRetryWeak: (questionIds) => { received = questionIds; }, onRetrySame: () => {}, onHome: () => {} }); await act(() => { Array.from(view.querySelectorAll('button')).find((button) => button.textContent === 'まちがえた歌だけをもう一度')!.click(); }); expect(received).toEqual(['p005-ku2', 'p003-ku1']); });
test('result: 再確認ボタンは一つだけ表示する', () => { const view = mount(); expect(Array.from(view.querySelectorAll('button')).filter((button) => button.textContent === 'まちがえた歌だけをもう一度')).toHaveLength(1); });
test('result: 各操作の説明は同じまとまりに入る', () => { const view = mount(); for (const button of Array.from(view.querySelectorAll('.result-actions button'))) expect(button.parentElement?.className).toContain('practice-choice'); expect(view.textContent).toContain('同じ範囲でもう一度出題します。'); });

// --- 発注057 R5：変化表の％だけを小数第1位まで ---
// 表は帯に替えた（依頼者・2026-10-01）。**前と後の数字は帯の右に残す**ので、丸めの約束はそのまま見る。
const endpoints = (view: HTMLElement) => Array.from(view.querySelectorAll('.result-change__from, .result-change__to')).map((cell) => cell.textContent);
test('result: 変化表の長い小数を小数第1位まで丸める', () => {
  const view = mount({ ...base, changes: [{ poemId: 'p003', before: 0, after: 18.400000000000002 }] });
  const cells = endpoints(view);
  expect(cells).toEqual(['0%', '18.4%']);
  expect(view.textContent).not.toContain('18.400000000000002');
});

test('result: 変化表は整数に .0 を足さず端点をそのまま出す', () => {
  const view = mount({ ...base, changes: [{ poemId: 'p003', before: 20, after: 100 }, { poemId: 'p004', before: 0.8, after: 0 }] });
  const cells = endpoints(view);
  expect(cells).toEqual(['20%', '100%', '0.8%', '0%']);
});

// --- 発注075：結果より先に再練習へ進める ---

/** 文書順の位置。`compareDocumentPosition` は前後しか返さないので、走査して番号を振る。 */
function documentOrder(view: HTMLElement, nodes: (Element | null | undefined)[]): number[] {
  const all = Array.from(view.querySelectorAll('*'));
  return nodes.map((node) => { const index = node ? all.indexOf(node) : -1; if (index < 0) throw new Error('要素が見つかりません'); return index; });
}
const actionsOf = (view: HTMLElement) => view.querySelector('.result-actions') as HTMLElement;
const detailsOf = (view: HTMLElement) => view.querySelector('details.result-details') as HTMLDetailsElement;
const buttonNamed = (view: HTMLElement, name: string) => Array.from(view.querySelectorAll('button')).find((button) => button.textContent === name);

test('075: 次の操作は内訳の後・学習記録の詳細の前に置く', () => {
  const view = mount();
  const [summary, breakdown, actions, recommend, details] = documentOrder(view, [
    view.querySelector('.result-summary'), view.querySelector('.result-breakdown'), actionsOf(view),
    view.querySelector('#recommend-heading'), detailsOf(view),
  ]);
  expect(summary).toBeLessThan(breakdown);
  expect(breakdown).toBeLessThan(actions);
  expect(actions).toBeLessThan(recommend);
  expect(recommend).toBeLessThan(details);
});

test('075: 再練習の操作は詳細の外にある', () => {
  const view = mount();
  const details = detailsOf(view);
  for (const name of ['まちがえた歌だけをもう一度', '同じ範囲をもう一度']) {
    const button = buttonNamed(view, name)!;
    expect(button, name).toBeTruthy();
    expect(details.contains(button), `${name} が詳細の中にある`).toBe(false);
  }
});

test('075: 詳細は初期状態で閉じている', () => {
  const view = mount();
  const details = detailsOf(view);
  expect(details.open).toBe(false);
  expect(details.hasAttribute('open')).toBe(false);
  expect(details.querySelector('summary')?.textContent).toBe('学習記録の詳細');
});

test('075: 詳細は開閉できて、開いた後も操作が残る', () => {
  const view = mount();
  const details = detailsOf(view);
  details.open = true;
  expect(buttonNamed(view, '同じ範囲をもう一度')).toBeTruthy();
  expect(details.contains(buttonNamed(view, '同じ範囲をもう一度')!)).toBe(false);
});

test('075: 詳細の中は注記・習熟度の変化・歌ごとの状態の順に持つ', () => {
  const view = mount();
  const details = detailsOf(view);
  expect(details.textContent).toContain('習熟度は、これまでの学習記録をもとにした目安です。今回の正答率ではありません。');
  const [note, changes, poems] = documentOrder(view, [
    details.querySelector('.result-details__note'), view.querySelector('#changes-heading'), view.querySelector('#poems-heading'),
  ]);
  expect(note).toBeLessThan(changes);
  expect(changes).toBeLessThan(poems);
  expect(details.querySelector('#changes-heading')).not.toBeNull();
  expect(details.querySelector('#poems-heading')).not.toBeNull();
  expect(details.querySelector('.result-change__from')?.textContent).toBe('12%');
  // 見出しの行は数えない。記録一覧と同じ器（`history-list`）を使うようになった。
  expect(details.querySelectorAll('li.history-entry:not(.history-head)')).toHaveLength(3);
});

test('075: 詳細は一段だけで、入れ子の開閉を持たない', () => {
  const view = mount();
  expect(view.querySelectorAll('details')).toHaveLength(1);
});

test('075: 操作をページ末尾へ複製しない', () => {
  const view = mount();
  expect(Array.from(view.querySelectorAll('button')).filter((button) => button.textContent === '同じ範囲をもう一度')).toHaveLength(1);
  expect(view.querySelectorAll('.result-actions')).toHaveLength(1);
});

test('075: 詳細を閉じたまま、キーボードで両方の再練習へ到達できる', () => {
  const view = mount();
  const focusables = Array.from(view.querySelectorAll<HTMLElement>('button, summary, [tabindex]'))
    .filter((node) => !node.hasAttribute('disabled') && node.getAttribute('tabindex') !== '-1' && !node.closest('[aria-hidden="true"]'));
  const names = focusables.map((node) => node.textContent);
  expect(names).toContain('まちがえた歌だけをもう一度');
  expect(names).toContain('同じ範囲をもう一度');
  // 操作可能な要素を `aria-hidden` で隠さない。
  for (const node of focusables) expect(node.closest('[aria-hidden="true"]')).toBeNull();
});

test('075: おすすめは「○番」で示し、習熟度%を併記しない', () => {
  const view = mount(noRetry);
  const section = view.querySelector('.result-recommend') as HTMLElement;
  expect(section.textContent).toContain('4番');
  expect(section.textContent).toContain('まだ確認していない歌です');
  expect(section.textContent).not.toContain('%');
  expect(section.textContent).not.toContain('習熟度');
});

test('075: 再確認の説明は答えを見た問題も含むと述べ、実際の問題数を出す', () => {
  const one = mount({ ...base, retryQuestionIds: ['p003-ku1'] });
  expect(one.textContent).toContain('答えを見た問題・正答にならなかった問題を、同じ出題内容で1問くりかえし練習します。');
  expect(one.textContent).not.toContain('同じ空欄');
  render(null, one); one.remove(); root = undefined;
  const three = mount({ ...base, retryQuestionIds: ['p003-ku1', 'p004-ku2', 'p005-ku3'] });
  expect(three.textContent).toContain('答えを見た問題・正答にならなかった問題を、同じ出題内容で3問くりかえし練習します。');
});

test('075: 再確認が0問でも同じ範囲の操作は詳細の前に残る', () => {
  const view = mount({ ...base, retryQuestionIds: [] });
  const [actions, details] = documentOrder(view, [actionsOf(view), detailsOf(view)]);
  expect(actions).toBeLessThan(details);
  expect(buttonNamed(view, '同じ範囲をもう一度')?.className).toContain('primary');
});

test('075: 常時表示部分に全体平均や達成段階を足さない', () => {
  const view = mount();
  const details = detailsOf(view);
  const always = Array.from(view.querySelectorAll('*')).filter((node) => !details.contains(node) && node !== details);
  // 葉の判定は element の子で見る。childNodes だと文字だけの <p> も 1 子となり、走査から漏れる。
  const text = always.map((node) => node.children.length === 0 ? node.textContent : '').join('');
  for (const banned of ['全体平均', '連続', '達成', '順位', 'ランク']) expect(text).not.toContain(banned);
});
// 得点規則は非開示（依頼者裁定・2026-09-09）。獲得点だけを出し、内訳も式も画面に書かない。
test('result: 今回のポイントを表示する', () => { const view = mount(); expect(view.textContent).toContain('今回のポイント'); expect(view.textContent).toContain('+137'); });
/**
 * 「規則を書かない」を語の禁止で調べると、走査対象が空でも緑になる。
 * ポイント欄そのものを取り出し、**中身が名札と数字だけ**であることを見る。
 */
test('result: ポイント欄に説明を書かない', () => {
  const points = mount().querySelector('.result-points');
  expect(points).not.toBeNull();
  expect(points?.textContent).toBe('今回のポイント+137');
});
test('result: ネコは装飾で、読み上げ木に出ない', () => {
  const view = mount();
  const cat = view.querySelector('img.cat-mascot');
  expect(cat).not.toBeNull();
  expect(cat?.getAttribute('alt')).toBe('');
  expect(cat?.getAttribute('aria-hidden')).toBe('true');
});

test('result: 次に確認する歌は、番号のあとに初句を出す', () => {
  // 番号だけでは、どの歌なのか思い出せない（依頼者・2026-09-16）。
  const view = mount({ ...noRetry, recommendation: { poemId: 'p001', tier: 1, reason: '前回から間隔が空いたため', percent: 40 } });
  expect(view.querySelector('.result-recommend')?.textContent).toContain('1番');
  expect(view.querySelector('.result-recommend')?.textContent).toContain('秋の田の…');
});

// ---- 記録一覧と同じ並べ方（依頼者・2026-09-22） ----

test('result: 歌ごとの状態は記録一覧と同じ升と段階で出す', () => {
  // **同じ部品を使う。** 二度書くと片方だけ直る。
  const details = detailsOf(mount());
  expect(details.querySelector('.history-head')?.textContent).toBe('番号うた習熟度作者');
  const rows = Array.from(details.querySelectorAll('li.history-entry:not(.history-head)'));
  expect(rows).toHaveLength(3);
  for (const row of rows) {
    expect(row.querySelector('[role="meter"]'), '帯が無い行がある').not.toBeNull();
    expect(row.querySelector('.author-stage'), '作者の升が無い行がある').not.toBeNull();
  }
});

test('result: 歌を渡せば行を押して歌と作者を出せる', () => {
  const view = mount();
  // 歌データがあるのは 4番 だけ。**歌の無い行は押せる行にしない**ので、押せるのは 1 つ。
  const openable = Array.from(view.querySelectorAll<HTMLButtonElement>('.history-entry__open'));
  expect(openable).toHaveLength(1);
  act(() => { openable[0]!.click(); });
  const overlay = view.querySelector('.poem-overlay')!;
  expect(overlay).not.toBeNull();
  expect(overlay.querySelector('.author')?.textContent).toBe('山部赤人');
  expect(Array.from(overlay.querySelectorAll('.poem span')).map((x) => x.textContent))
    .toEqual(['田子の浦に', 'うち出でて見れば', '白妙の', '富士の高嶺に', '雪は降りつつ']);
});

// --- 2026-10-01・依頼者：習熟度の増減を帯と ▲▼ で見せる（比較モックの案1） ---
test('result: 増えた歌は前の分を淡く・増えた分を濃く塗り、▲＋と「前 → 後」を添える', () => {
  const view = mount({ ...base, changes: [{ poemId: 'p003', before: 12, after: 21 }] });
  const row = view.querySelector<HTMLElement>('.result-change')!;
  expect(row.querySelector('.result-change__summary')?.textContent).toBe('3番 12%から21%、9増えました');
  expect(row.querySelector('.result-change__delta')?.textContent).toBe('▲ +9');
  expect(row.querySelector('small')?.textContent).toBe('12% → 21%');
  expect(row.querySelector<HTMLElement>('.result-change__before')!.style.width).toBe('12%');
  const gain = row.querySelector<HTMLElement>('.result-change__gain')!;
  expect([gain.style.left, gain.style.width]).toEqual(['12%', '9%']);
  // 帯の色は後の値の 5 色（21% は赤）。新しい色を作らない。
  expect(row.classList.contains('mastery-meter--red')).toBe(true);
});

test('result: 減った歌は失った幅を斜線で示し、▼−と赤字で出す', () => {
  const view = mount({ ...base, changes: [{ poemId: 'p005', before: 45, after: 38.4 }] });
  const row = view.querySelector<HTMLElement>('.result-change')!;
  expect(row.querySelector('.result-change__summary')?.textContent).toBe('5番 45%から38.4%、6.6減りました');
  expect(row.querySelector('.result-change__delta--down')?.textContent).toBe('▼ −6.6');
  const loss = row.querySelector<HTMLElement>('.result-change__loss')!;
  expect(loss.style.left).toBe('38.4%');
  expect(Number.parseFloat(loss.style.width)).toBeCloseTo(6.6);
  expect(row.querySelector('.result-change__gain')).toBeNull();
});

// --- 2026-10-01・依頼者：当日上限・要作者のバッジ。押すと行の下に説明が開く（比較モックの案A） ---
test('result: 当日上限のバッジを押すと、その行の下に説明が開く', async () => {
  const view = mount({ ...base, changes: [{ poemId: 'p008', before: 72, after: 72, notes: ['daily-cap'] }] });
  const row = view.querySelector<HTMLElement>('.result-change')!;
  expect(row.querySelector('.result-change__delta')?.textContent).toBe('±0');
  const badge = row.querySelector<HTMLButtonElement>('.next-step__button')!;
  expect(badge.textContent?.trim()).toBe('次の一歩');
  const note = row.querySelector<HTMLElement>(`#${badge.getAttribute('aria-controls')}`)!;
  expect(note.hidden).toBe(true);
  await act(() => { badge.click(); });
  expect(badge.getAttribute('aria-expanded')).toBe('true');
  expect(note.hidden).toBe(false);
  expect(note.querySelector('.next-step__heading')?.textContent).toBe('本文の当日上限達成');
  expect(note.querySelector('.next-step__action')?.textContent).toContain('別の日');
  await act(() => { badge.click(); });
  expect(note.hidden).toBe(true);
});

test('result: 要作者のバッジは作者の問題へ誘う', async () => {
  const view = mount({ ...base, changes: [{ poemId: 'p010', before: 72, after: 80, notes: ['author'] }] });
  const badge = view.querySelector<HTMLButtonElement>('.next-step__button')!;
  expect(badge.textContent?.trim()).toBe('次の一歩');
  await act(() => { badge.click(); });
  expect(view.querySelector('.next-step__heading')?.textContent).toBe('本文の習熟度100%');
  expect(view.querySelector('.next-step__action')?.textContent).toContain('「作者」');
});

test('result: 補足の無い行にはバッジを出さない', () => {
  const view = mount({ ...base, changes: [{ poemId: 'p003', before: 12, after: 21 }] });
  expect(view.querySelector('.next-step__button')).toBeNull();
  expect(view.querySelector('.next-step__bubble')).toBeNull();
});

// --- 2026-10-02・依頼者：結果画面の組み直し（比較モックの A＋C） ---
test('result: 内訳は正答・△・誤答・わからないの順に、色帯と凡例で出す', () => {
  const view = mount({ ...base, breakdown: { viewed: 2, correct: 5, partial: 1, needsReview: 4, incorrect: 0 } });
  const items = Array.from(view.querySelectorAll('.result-breakdown > div'));
  expect(items.map((item) => item.textContent)).toEqual(['正答5問', '△ 仮名遣い確認1問', '誤答0問', 'わからない2問']);
  expect(items.map((item) => item.className.split(' ')[0])).toEqual(['mastery-meter--green', 'mastery-meter--yellow', 'mastery-meter--red', 'mastery-meter--gray']);
  // 0 問の区分は凡例に淡く残すが、帯には出さない。帯は飾りで、読み上げに出さない。
  expect(items[2]?.classList.contains('is-zero')).toBe(true);
  const stack = view.querySelector('.result-stack')!;
  expect(stack.getAttribute('aria-hidden')).toBe('true');
  // 「要確認」（読み未確認）は表示しない区分なので、帯の割合にも入れない。
  expect(Array.from(stack.children).map((part) => (part as HTMLElement).style.flexGrow)).toEqual(['5', '1', '2']);
});

test('result: 全問正答の回は帯が正答の1色だけになり、わからないの凡例を出さない', () => {
  const view = mount({ ...noRetry, allCorrect: true, breakdown: { viewed: 0, correct: 4, partial: 0, needsReview: 0, incorrect: 0 } });
  expect(view.querySelectorAll('.result-stack__part')).toHaveLength(1);
  expect(view.querySelector('.result-breakdown')?.textContent).not.toContain('わからない');
});

test('result: 次に確認する歌は、今回まちがえた・答えを見た歌を一覧にし、今回の結果を添える', () => {
  const outcome = (cardNo: number, kind: SessionResult['poems'][number]['kind']) => ({ ...base.poems[2]!, poemId: `p00${cardNo}`, cardNo, kind });
  const view = mount({
    ...base,
    poems: [outcome(1, 'incorrect'), outcome(2, 'correct'), outcome(3, 'viewed'), outcome(4, 'partial'), outcome(5, null)],
    retryCardNumbers: [1, 3, 4],
  });
  const section = view.querySelector('.result-next')!;
  expect(section.querySelector('h2')?.textContent).toBe('次に確認する歌3首');
  const rows = Array.from(section.querySelectorAll('li.history-entry:not(.history-head)'));
  expect(rows.map((row) => row.querySelector('.history-entry__no')?.textContent)).toEqual(['1', '3', '4']);
  expect(rows.map((row) => row.querySelector('.result-next__tag')?.textContent)).toEqual(['今回 誤答', '今回 わからない', '今回 △ 仮名遣い']);
  expect(section.querySelector('.history-head')?.textContent).toBe('番号うた習熟度今回');
  // 一覧があるときは、おすすめ一首を重ねて出さない。
  expect(view.querySelector('.result-recommend')).toBeNull();
});

test('result: 次に確認する歌は、歌を渡せば行を押して歌を開ける', () => {
  const view = mount({ ...base, poems: [{ ...base.poems[0]!, poemId: 'p004', cardNo: 4, kind: 'incorrect' }], retryCardNumbers: [4] });
  const open = view.querySelector<HTMLButtonElement>('.result-next .history-entry__open')!;
  expect(open.getAttribute('aria-label')).toBe('4番「田子の浦に」、今回は誤答、を開く');
  act(() => { open.click(); });
  expect(view.querySelector('.poem-overlay .author')?.textContent).toBe('山部赤人');
});

test('result: 詳細の見出しは開けることを示す予告を持ち、文字は見出しのまま', () => {
  const summary = detailsOf(mount()).querySelector('summary')!;
  expect(summary.textContent).toBe('学習記録の詳細');
  expect(summary.dataset.hint).toBe('習熟度の変化 1首・歌ごとの状態 3首');
  render(null, root!); root!.remove(); root = undefined;
  expect(detailsOf(mount({ ...base, changes: [] })).querySelector('summary')?.dataset.hint).toBe('習熟度の変化なし・歌ごとの状態 3首');
});

test('result: 動かせない環境では、ポイントと内訳の数字は最初から最終の値で出る', () => {
  // jsdom は matchMedia も Web Animations も持たない。動きを減らす設定の端末と同じ扱いになる。
  const view = mount();
  expect(view.querySelector('.result-points__value')?.textContent).toBe('+137');
  expect(Array.from(view.querySelectorAll('[data-result-count]')).map((node) => node.textContent)).toEqual(['137', '1', '1', '1', '1']);
});
