import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');
const home = () => source('packages/hyakunin/src/ui/screens/Home.tsx');
const session = () => source('packages/hyakunin/src/ui/screens/Session.tsx');
const styles = () => source('packages/hyakunin/src/styles.css');
const overflow = () => source('tools/overflow-check/index.ts');

test('073-1: 縦書きの器を中央に置き、広幅を走査する', () => {
  expect(styles()).toContain('.poem-sheet--vertical { width: min(100%, 30rem); margin-inline: auto; }');
  expect(overflow()).toContain('const widths = [320, 375, 414, 768, 1024, 1440];');
  expect(overflow()).toContain("'verticalSheetCentered'");
});
test('073-2: ヘッダは歌番号だけで、メーターは進みを繰り返さない', () => {
  expect(session()).toContain('{Number(question.poemId.slice(1))}番</');
  expect(session()).not.toContain('text={`進み');
  expect(home()).not.toContain('進み ${restorable');
});
test('073-3: フィードバックは白い箱を出さず答え欄の左端に置く', () => {
  expect(styles()).toContain('.feedback-mark img, .perfect-mark img { mix-blend-mode: darken; }');
  expect(styles()).toContain('.answer-retained .feedback-mark { grid-column: 1;');
});
// 学年は3日目のアンケートへ移した（2026-12-24 利用者指示）。統計の説明も、初回ではなくこのアンケートで出す（2026-12-30 利用者指示）。
test('073-4a: アンケートのDOM順は統計説明、学年、答える。統計説明はほかの場所に出さない', () => {
  const value = home();
  const notice = value.indexOf('<StatsNotice');
  const grade = value.indexOf('<GradePicker value={pendingGrade}');
  expect(notice).toBeGreaterThanOrEqual(0);
  expect(value.indexOf('class="onboarding grade-survey"')).toBeLessThan(notice);
  expect(value.lastIndexOf('<StatsNotice')).toBe(notice);
  expect(notice).toBeLessThan(grade);
  expect(value.indexOf('>答える</button>')).toBeGreaterThan(grade);
});
test('073-5: standaloneの表示判定はJSだけにある', () => {
  expect(styles()).not.toContain('display-mode: standalone');
  expect(home()).toContain('isStandaloneLaunch');
});
test('073-6: 中断文は文節で折り返せる', () => expect(styles()).toContain('word-break: auto-phrase'));
test('073-7: ホームに100首収録を出さない', () => expect(home()).not.toContain('100首収録'));
test('073-8: 復元カードは回目やセット目を名乗らない', () => {
  const value = home();
  expect(value).not.toContain('回目');
  expect(value).not.toContain('セット目');
  // v0.3a RES-02: 小型の案内。範囲と残りの首数だけを出し、進みのメーターを重ねない。
  expect(value).toContain('あと${restorable.plan.remainingInRange}首');
});
test('073-9: ホームのまとまり説明は全◯回や交互にを使わない', () => {
  const value = home();
  expect(value).not.toMatch(/全\$?\{?plannedChunkCount\}?回/);
  expect(value).not.toContain('交互に');
  expect(value).toContain('穴埋め・作者の問題を');
});
