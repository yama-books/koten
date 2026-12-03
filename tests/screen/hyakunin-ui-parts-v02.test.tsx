import { render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { HomeRangePickerV02 } from '../../packages/hyakunin/src/ui/components/HomeRangePickerV02.tsx';
import { PoemRangeSlider } from '../../packages/hyakunin/src/ui/components/PoemRangeSlider.tsx';
import { RecallStudyPanelV02, ReadingConventionBubbleV02, useFirstReadingNoticeV02, MemorizeActionsV02 } from '../../packages/hyakunin/src/karuta/StudyPresentationV02.tsx';

let host: HTMLDivElement;
beforeEach(() => { host = document.createElement('div'); document.body.append(host); });
afterEach(() => { act(() => render(null, host)); host.remove(); localStorage.clear(); vi.useRealTimers(); });

test('range count is immediately above start, left of reset, and never duplicated', () => {
  function Harness() {
    const [range, setRange] = useState({ from: 20, to: 29 });
    return <HomeRangePickerV02 {...range} onChange={setRange} help={<p>出題の説明</p>}>
      <button type="button" class="primary">とりあえず始める</button>
    </HomeRangePickerV02>;
  }
  act(() => render(<Harness/>, host));
  const count = host.querySelector('output')!;
  expect(host.querySelectorAll('output')).toHaveLength(1);
  expect(count.textContent).toBe('10首');
  expect(count.closest('.hy-range-v02-fields')).not.toBeNull();
  expect(host.querySelector('.hy-range-v02-heading .hy-range-v02-reset')).not.toBeNull();
  expect(host.querySelector('.hy-range-v02-start')?.textContent).toBe('とりあえず始める');
  expect(host.querySelector('.poem-range-summary')).toBeNull();
  const first = host.querySelector<HTMLInputElement>('input[aria-label="最初の番"]')!;
  act(() => { first.value = '25'; first.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(count.textContent).toBe('5首');
  act(() => host.querySelector<HTMLButtonElement>('.hy-range-v02-reset')!.click());
  expect(count.textContent).toBe('100首');
  expect(first.value).toBe('1');
  expect(host.querySelector<HTMLInputElement>('input[aria-label="最後の番"]')!.value).toBe('100');
});

test('existing slider callers keep their summary by default', () => {
  act(() => render(<PoemRangeSlider value={{ from: 1, to: 20 }} onChange={() => {}}/>, host));
  expect(host.querySelector('.poem-range-summary output')?.textContent).toBe('1〜20番（20首）');
});

test('reading notice waits for eligible reading, disappears, and does not repeat within the scope', () => {
  function Harness({ eligible, encounter }: { eligible: boolean; encounter: string }) {
    const notice = useFirstReadingNoticeV02('test:chapter:notice', encounter, eligible);
    return <ReadingConventionBubbleV02 {...notice}/>;
  }
  act(() => render(<Harness eligible={false} encounter="a"/>, host));
  expect(host.querySelector('[role="status"]')).toBeNull();
  expect(host.querySelector('.hy-reading-note-v02-slot')?.hasAttribute('data-invisible')).toBe(true);
  expect(localStorage.getItem('hyakunin:reader-convention:v2:test:chapter:notice')).toBeNull();
  act(() => render(<Harness eligible encounter="a"/>, host));
  expect(host.querySelector('[role="status"]')?.textContent).toBe('読み札は現代仮名遣いです');
  act(() => render(<Harness eligible={false} encounter="a"/>, host));
  expect(host.querySelector('[role="status"]')).toBeNull();
  expect(host.querySelector('.hy-reading-note-v02-slot')).not.toBeNull();
  act(() => render(<Harness eligible encounter="a"/>, host));
  expect(host.querySelector('[role="status"]')).toBeNull();
  act(() => render(<Harness eligible encounter="b"/>, host));
  expect(host.querySelector('[role="status"]')).toBeNull();
  expect(localStorage.getItem('hyakunin:reader-convention:v2:test:chapter:notice')).toBe('1');
});

const baseRecall = {
  direction: 'prefix' as const, prefix: 'あきの', face: <span data-answer-face>札の答え</span>,
  revealed: false, position: 1, count: 5, repeating: false, canRepeat: true,
  state: 'idle' as const, savedCount: 0,
  onReveal: () => {}, onRate: () => {}, onRetry: () => {}, onExit: () => {},
};
test('recall does not put the hidden answer in the DOM in either direction', () => {
  act(() => render(<RecallStudyPanelV02 {...baseRecall}/>, host));
  expect(host.querySelector('[data-answer-face]')).toBeNull();
  expect(host.querySelector('.hy-recall-v02-prefix')?.textContent).toBe('あきの');
  act(() => render(<RecallStudyPanelV02 {...baseRecall} direction="shimo"/>, host));
  expect(host.querySelector('[data-answer-face]')).not.toBeNull();
  expect(host.querySelector('.hy-recall-v02-prefix')?.textContent).toBe('');
  act(() => render(<RecallStudyPanelV02 {...baseRecall} direction="shimo" revealed/>, host));
  expect(host.querySelector('.hy-recall-v02-prefix')?.textContent).toBe('あきの');
});
test('ratings preserve existing values and saving/error do not offer another rating', () => {
  const onRate = vi.fn(), onRetry = vi.fn();
  act(() => render(<RecallStudyPanelV02 {...baseRecall} revealed onRate={onRate}/>, host));
  const buttons = [...host.querySelectorAll<HTMLButtonElement>('.hy-recall-v02-ratings button')];
  act(() => buttons.forEach(button => button.click()));
  expect(onRate.mock.calls).toEqual([['again'], ['hard'], ['known']]);
  act(() => render(<RecallStudyPanelV02 {...baseRecall} revealed state="saving"/>, host));
  expect(host.querySelector('.hy-recall-v02-ratings')).toBeNull();
  expect(host.querySelector<HTMLButtonElement>('.hy-recall-v02-back')?.disabled).toBe(true);
  act(() => render(<RecallStudyPanelV02 {...baseRecall} revealed state="error" onRetry={onRetry}/>, host));
  act(() => host.querySelector<HTMLButtonElement>('.hy-recall-v02-error button')!.click());
  expect(onRetry).toHaveBeenCalledOnce();
});
test('save feedback is transient and is not displayed on initial mount', () => {
  vi.useFakeTimers();
  act(() => render(<RecallStudyPanelV02 {...baseRecall}/>, host));
  expect(host.querySelector('.hy-recall-v02-pulse')?.textContent).toBe('');
  act(() => render(<RecallStudyPanelV02 {...baseRecall} savedCount={1} position={2}/>, host));
  expect(host.querySelector('.hy-recall-v02-pulse')?.textContent).toBe('自己評価を記録しました');
  act(() => { vi.advanceTimersByTime(700); });
  expect(host.querySelector('.hy-recall-v02-pulse')?.textContent).toBe('');
});
test('extension button is absent when the existing policy prohibits it', () => {
  const onExtend = vi.fn();
  act(() => render(<MemorizeActionsV02 canExtend={false} onStart={() => {}} onExtend={onExtend}/>, host));
  expect(host.querySelectorAll('button')).toHaveLength(1);
  expect(host.querySelector('button')?.textContent).toBe('始める');
  act(() => render(<MemorizeActionsV02 canExtend onStart={() => {}} onExtend={onExtend}/>, host));
  act(() => host.querySelector<HTMLButtonElement>('button')!.click());
  expect(onExtend).toHaveBeenCalledOnce();
});
