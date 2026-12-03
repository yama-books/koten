import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, test } from 'vitest';
import { NextStepBadge } from '../../packages/hyakunin/src/ui/components/NextStepBadge.tsx';
import type { NextStepInput } from '../../packages/hyakunin/src/ui/components/next-step.ts';
let host: HTMLDivElement | undefined;
afterEach(() => { if (host) { act(() => render(null, host!)); host.remove(); host = undefined; } });
function mount(inputs: NextStepInput[]) {
  host = document.createElement('div'); document.body.append(host);
  act(() => render(<>{inputs.map((input, i) => <NextStepBadge key={i} input={input} />)}</>, host!));
  return host;
}
test('single consistent badge with two-line disclosure and accessible control', () => {
  const root = mount([{ support: { K: 21, guidance: 'daily' } }, { support: { K: 70, guidance: 'ceiling', ceilingClass: 'board' } }]);
  const buttons = [...root.querySelectorAll('button')];
  expect(buttons.map(b => b.textContent?.trim())).toEqual(['次の一歩', '次の一歩']);
  const ids = buttons.map(b => b.getAttribute('aria-controls')!);
  expect(new Set(ids).size).toBe(2);
  const first = document.getElementById(ids[0]!)!;
  const second = document.getElementById(ids[1]!)!;
  expect(first.hidden).toBe(true);
  act(() => buttons[0]!.click());
  expect(first.hidden).toBe(false);
  expect(second.hidden).toBe(true);
  expect(first.querySelector('.next-step__heading')?.textContent).toBe('かるたの当日上限達成');
  expect(first.querySelector('.next-step__action')?.textContent).toContain('別の日');
  expect(buttons[0]!.getAttribute('aria-expanded')).toBe('true');
  act(() => buttons[0]!.click());
  expect(first.hidden).toBe(true);
});
test('no unnecessary controls', () => {
  expect(mount([{ support: { K: 12, guidance: null } }, { memory: { text: 100, author: 100, textDaily: false, authorDaily: false }, support: { K: 100, guidance: 'memorized' } }]).querySelector('button')).toBeNull();
});
