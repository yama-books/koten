import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, test } from 'vitest';
import { MissionStatusBadge } from '../../packages/hyakunin/src/karuta/MissionStatusBadge.tsx';
import { ExamEntry } from '../../packages/hyakunin/src/karuta/LearningMilestone.tsx';

/* 採点の再裁定 段D（T8）。旧クリアは「クリア」「確認済み」、試験の合格だけを「合格」と出す。 */
let root: HTMLDivElement | undefined;
afterEach(() => { if (root) { render(null, root); root.remove(); root = undefined; } });
const mount = (node: preact.ComponentChild) => { root = document.createElement('div'); document.body.append(root); act(() => { render(node, root!); }); return root; };

test('T8 状態バッジ：合格は試験の合格だけ。旧クリアは合格と表示しない', () => {
  expect(mount(<MissionStatusBadge complete unlocked />).textContent).toBe('確認済み');
  act(() => { render(<MissionStatusBadge complete unlocked chapter />, root!); });
  expect(root!.textContent).toBe('クリア');
  act(() => { render(<MissionStatusBadge complete unlocked passed />, root!); });
  expect(root!.textContent).toBe('合格');
  expect(root!.querySelector('[data-status="passed"]')).not.toBeNull();
});

test('T8 試験の入口：条件の文言と 2 つの分岐を出す', () => {
  let chosen = '';
  const view = mount(<ExamEntry remaining={7} onExam={() => { chosen = 'exam'; }} onPractice={() => { chosen = 'practice'; }} />);
  expect(view.textContent).toContain('札の確認なし');
  expect(view.textContent).toContain('暗記延長なし');
  expect(view.textContent).toContain('あと7首');
  const buttons = Array.from(view.querySelectorAll('button'));
  expect(buttons.map(b => b.textContent)).toEqual(['試験を受ける', '練習する']);
  act(() => { buttons[1]!.click(); });
  expect(chosen).toBe('practice');
  act(() => { buttons[0]!.click(); });
  expect(chosen).toBe('exam');
});
