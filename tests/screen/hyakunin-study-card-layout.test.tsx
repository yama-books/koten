import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import poems from '../../packages/hyakunin/src/data/generated/poems.json';
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import { Comparison, StudyQuestion } from '../../packages/hyakunin/src/karuta/TomofudaQuestion.tsx';
import { StudyCardDialog, MemorizeControls } from '../../packages/hyakunin/src/karuta/StudyCardDialog.tsx';
import { MissionStudyPreview } from '../../packages/hyakunin/src/karuta/MissionStudyPreview.tsx';
import { PoemMasteryContext } from '../../packages/hyakunin/src/karuta/poem-mastery.tsx';
import { summarizeHistory } from '../../packages/hyakunin/src/domain/history.ts';

vi.mock('../../packages/hyakunin/src/karuta/cards.ts', () => ({
  imageCardsEnabled: true,
  cardImage: (card: { poem: { cardNo: number } }) => '/test/card-' + card.poem.cardNo + '.jpg',
  prepareCards: vi.fn(),
}));
const cards = makeCards(poems as Poem[]);
const board = [22, 70, 87].map(no => cards.find(card => card.poem.cardNo === no)!);
const target = board[1];
let root: HTMLDivElement;
beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(() => {
  act(() => render(null, root));
  root.remove();
  vi.restoreAllMocks();
});

describe('friend-card study UI', () => {
  it('uses existing card faces, keeps the target hidden, and submits the original match facts', () => {
    const submit = vi.fn();
    act(() => render(<StudyQuestion target={target} board={board} stage="match" submit={submit} />, root));
    const choices = [...root.querySelectorAll<HTMLButtonElement>('button.friend-study-card')];
    expect(choices).toHaveLength(3);
    expect(choices.map(button => button.querySelector('img')?.getAttribute('src'))).toEqual(['/test/card-22.jpg', '/test/card-70.jpg', '/test/card-87.jpg']);
    expect(choices.every(button => !!button.getAttribute('aria-label') && !button.hasAttribute('data-marked'))).toBe(true);
    act(() => choices[0].click());
    expect(submit).not.toHaveBeenCalled();
    expect(choices[0].dataset.marked).toBe('wrong');
    act(() => choices[1].click());
    expect(choices[1].dataset.marked).toBe('correct');
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0][0]).toMatchObject({ picks: [70], errors: 1, outcome: 'correct', early: 0, interrupted: false });
    expect(choices.every(button => button.disabled)).toBe(true);
  });
  it('preserves text choices when the task is reverse recall', () => {
    act(() => render(<StudyQuestion target={target} board={board} stage="reverse" submit={vi.fn()} />, root));
    expect(root.querySelectorAll('.friend-study-card')).toHaveLength(0);
    expect([...root.querySelectorAll('.karuta-actions button')].map(button => button.textContent)).toEqual(board.map(card => card.prefix));
  });
  it('opens the canonical five-line poem in a dialog without expanding horizontal prose', () => {
    act(() => render(<Comparison cards={board} />, root));
    expect(root.querySelectorAll('details')).toHaveLength(0);
    const dialog = root.querySelector('dialog')!;
    // jsdom has no reliable native modal rendering; model open/close on this element.
    Object.defineProperty(dialog, 'showModal', { configurable: true, value: () => dialog.setAttribute('open', '') });
    Object.defineProperty(dialog, 'close', { configurable: true, value: () => {
      dialog.removeAttribute('open'); dialog.dispatchEvent(new Event('close'));
    } });
    const trigger = [...root.querySelectorAll<HTMLButtonElement>('.friend-compare-detail')][1];
    expect(trigger.querySelector('.friend-compare-hint')?.textContent).toBe('タップで詳細');
    expect(trigger.getAttribute('aria-label')).toBe('70番の歌を詳しく見る');
    expect(trigger.closest('article')?.querySelector('.friend-compare-number')?.textContent).toBe('70番');
    expect(trigger.closest('article')?.querySelectorAll('.tomofuda-pair > *')).toHaveLength(2);
    act(() => trigger.querySelector<HTMLElement>('.tomofuda-sample')!.click());
    expect(dialog.open).toBe(true);
    expect([...dialog.querySelectorAll('.friend-poem-upper > span, .friend-poem-lower > span')].map(line => {
      const copy = line.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('rt').forEach(rt => rt.remove());
      return copy.textContent;
    })).toEqual(target.poem.ku);
    expect(dialog.querySelector('figcaption')?.textContent).toBe(target.poem.author.canonical);
    act(() => dialog.querySelector<HTMLButtonElement>('button')!.click());
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });
});

describe('friend annotation in poem details', () => {
  it('shows the closest card even outside the current board and toggles it without another dialog', () => {
    act(() => render(<Comparison cards={[cards[0], cards[17]]} />, root));
    const dialog = root.querySelector('dialog')!;
    Object.defineProperty(dialog, 'showModal', { configurable: true, value: () => dialog.setAttribute('open', '') });
    Object.defineProperty(dialog, 'close', { configurable: true, value: () => { dialog.removeAttribute('open'); dialog.dispatchEvent(new Event('close')); } });
    const triggers = [...root.querySelectorAll<HTMLButtonElement>('.friend-compare-detail')];
    act(() => triggers[0].click());
    expect(dialog.querySelector('.friend-kimariji-note dd')?.textContent).toBe('あきの');
    expect(dialog.querySelector('.friend-poem-upper ruby rt mark')?.textContent).toBe('あきの');
    expect(dialog.querySelector('.friend-poem-upper .friend-kimariji-base')?.textContent).toBe('秋の');
    expect(dialog.querySelector('.friend-kimariji-bubble')).not.toBeNull();
    const toggle = dialog.querySelector<HTMLButtonElement>('.friend-rivals-toggle')!;
    const friends = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(toggle.textContent).toBe('友札を見る（1枚）');
    expect(friends.hasAttribute('inert')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    act(() => toggle.click());
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toBe('友札を閉じる（1枚）');
    expect(friends.hasAttribute('inert')).toBe(false);
    expect(dialog.querySelector('.friend-rivals-list strong')?.textContent).toBe('あきか');
    expect(dialog.querySelector('.friend-rivals-list img')?.getAttribute('src')).toBe('/test/card-79.jpg');
    expect(root.querySelectorAll('dialog')).toHaveLength(1);
    act(() => toggle.click());
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(friends.hasAttribute('inert')).toBe(true);
    act(() => dialog.querySelector<HTMLButtonElement>('button')!.click());
    act(() => triggers[1].click());
    expect(dialog.querySelector('.friend-no-rivals')?.textContent).toBe('友札なし');
    expect(dialog.querySelector('.friend-rivals-toggle')).toBeNull();
  });
});

it('marks reverse choices with accessible feedback without changing submission facts', () => {
  const submit = vi.fn();
  act(() => render(<StudyQuestion target={target} board={board} stage="reverse" submit={submit} />, root));
  const choices = [...root.querySelectorAll<HTMLButtonElement>('.friend-study-choice')];
  expect(choices).toHaveLength(3);
  act(() => choices[0].click());
  expect(choices[0].dataset.marked).toBe('wrong');
  expect(choices[0].querySelector('.friend-study-choice-mark')?.textContent).toBe('×');
  expect(submit).not.toHaveBeenCalled();
  act(() => choices[1].click());
  expect(choices[1].dataset.marked).toBe('correct');
  expect(choices[1].querySelector('.friend-study-choice-mark')?.textContent).toBe('✓');
  expect(choices.every(button => button.disabled)).toBe(true);
  expect(submit.mock.calls[0][0]).toMatchObject({picks:[70],errors:1,outcome:'correct'});
});

describe('memorization and preview boundaries', () => {
  const snapshot = new Map(summarizeHistory({events:[],poemIds:board.map(card=>card.poem.poemId)}).entries.map(entry=>[entry.poemId,entry]));
  it('lower-only DOM exposes neither author, upper verse, deciding prefix nor mastery; explicit reveal switches to full', () => {
    const onReveal = vi.fn(), onClose = vi.fn();
    const draw = (card: typeof target | null, full: boolean, canReveal: boolean) => act(() => render(
      <PoemMasteryContext.Provider value={snapshot}><StudyCardDialog card={card} full={full} canReveal={canReveal} images={true}
        onReveal={onReveal} onClose={onClose}/></PoemMasteryContext.Provider>,root));
    draw(null,false,false);
    const dialog = root.querySelector('dialog')!;
    Object.defineProperty(dialog,'showModal',{configurable:true,value:()=>dialog.setAttribute('open','')});
    Object.defineProperty(dialog,'close',{configurable:true,value:()=>{dialog.removeAttribute('open');dialog.dispatchEvent(new Event('close'));}});
    draw(target,false,false);
    expect(dialog.open).toBe(true);
    expect([...dialog.querySelectorAll('.friend-poem-lower span')].map(el=>el.textContent)).toEqual(target.poem.ku.slice(3));
    expect(dialog.querySelector('.friend-poem-upper, .friend-kimariji-note, figcaption, [role="meter"], .friend-rivals')).toBeNull();
    expect(dialog.textContent).not.toContain(target.poem.author.canonical);
    expect(dialog.querySelectorAll('button')).toHaveLength(1);
    draw(target,false,true);
    const reveal=[...dialog.querySelectorAll('button')].find(b=>b.textContent?.includes('上の句を見る'))!;
    expect(reveal).toBeTruthy();
    act(()=>reveal.click()); expect(onReveal).toHaveBeenCalledTimes(1);
    expect(dialog.querySelector('.friend-poem-upper')).toBeNull();
    draw(target,true,false);
    expect(dialog.querySelector('.friend-poem-upper')).not.toBeNull();
    expect(dialog.querySelector('figcaption')?.textContent).toBe(target.poem.author.canonical);
    expect(dialog.querySelector('.friend-kimariji-note dd')?.textContent).toBe(target.prefix);
    expect(dialog.querySelector('[role="meter"]')?.getAttribute('aria-valuetext')).toBe('未着手');
    expect(dialog.querySelector('.friend-rivals, .friend-no-rivals')).toBeNull();
    act(()=>dialog.querySelector<HTMLButtonElement>('button')!.click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('preview lists only the provided targets once and uses the existing mastery snapshot without opening a timed question', () => {
    const onNext=vi.fn(), onBack=vi.fn();
    act(()=>render(<PoemMasteryContext.Provider value={snapshot}><MissionStudyPreview
      targets={[board[0],board[1],board[0]]} newNos={[70]} boardCount={3} onNext={onNext} onBack={onBack}/></PoemMasteryContext.Provider>,root));
    const items=[...root.querySelectorAll('.hy-preview-v02-entry')];
    expect(items).toHaveLength(2);
    expect(items[0].querySelector('.hy-preview-v02-number')?.textContent).toContain('22番');
    expect(items[1].querySelector('.hy-preview-v02-number')?.textContent).toContain('70番');
    expect(items[0].querySelector('.hy-preview-v02-marker > small')).toBeNull();
    expect(items[1].querySelector('.hy-preview-v02-marker > small')?.textContent).toBe('初めての歌');
    expect(root.querySelectorAll('[role="meter"]')).toHaveLength(2);
    expect(root.querySelectorAll('.friend-kimariji-note')).toHaveLength(0);
    act(()=>items[0].querySelector<HTMLButtonElement>('.hy-preview-v02-toggle')!.click());
    expect(items[0].querySelector('.friend-kimariji-note dd')?.textContent).toBe(board[0].prefix);
    act(()=>items[1].querySelector<HTMLButtonElement>('.hy-preview-v02-toggle')!.click());
    expect(items[0].querySelector('.friend-kimariji-note')).toBeNull();
    expect(items[1].querySelector('.friend-kimariji-note dd')?.textContent).toBe(board[1].prefix);
    expect(root.querySelector('.friend-study-preview-count')?.textContent).toBe('2首・取り札3枚');
    expect(root.querySelector('.karuta-board, .karuta-memorize-inline, dialog')).toBeNull();
    const buttons=[...root.querySelectorAll<HTMLButtonElement>('button')];
    act(()=>buttons.find(b=>b.textContent==='戻る')!.click());expect(onBack).toHaveBeenCalledTimes(1);expect(onNext).not.toHaveBeenCalled();
    act(()=>buttons.find(b=>b.textContent==='札を並べる')!.click());expect(onNext).toHaveBeenCalledTimes(1);
  });
  it('preparation controls respect disabled state and extension availability', () => {
    const onStart=vi.fn(), onExtend=vi.fn();
    const draw=(canExtend:boolean,disabled:boolean)=>act(()=>render(<MemorizeControls onStart={onStart} onExtend={onExtend} canExtend={canExtend} extensions={1} disabled={disabled}/>,root));
    draw(true,true);
    expect([...root.querySelectorAll('button')].every(b=>b.disabled)).toBe(true);
    draw(true,false);
    const buttons=[...root.querySelectorAll('button')];
    act(()=>buttons.find(b=>b.textContent==='＋10秒')!.click());expect(onExtend).toHaveBeenCalledTimes(1);expect(onStart).not.toHaveBeenCalled();
    act(()=>buttons.find(b=>b.textContent==='始める')!.click());expect(onStart).toHaveBeenCalledTimes(1);
    draw(false,false);expect(root.querySelectorAll('button')).toHaveLength(1);
    expect(root.textContent).toContain('延長 1回（＋10秒）');
  });
});

// Comparison is a single acknowledgement, not a second identical page.
it('acknowledges a comparison once and hides the completed comparison', () => {
  const submit = vi.fn();
  act(() => render(<StudyQuestion target={target} board={board} stage="compare" submit={submit} />, root));
  const confirm = [...root.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === '確認した')!;
  expect(confirm).toBeTruthy();
  act(() => confirm.click());
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit.mock.calls[0][0]).toMatchObject({ outcome: 'viewed', interrupted: false });
  expect(root.querySelector('.friend-compare-detail')).toBeNull();
  expect(root.textContent).toContain('札の違いを確認しました');
});

it('mission flow uses the same card stage without exposing the prefix before acknowledgement', () => {
  const submit = vi.fn();
  act(() => render(<StudyQuestion target={target} board={board} stage="flow" submit={submit}/>,root));
  expect(root.querySelector('.hy-recall-v02-face img')?.getAttribute('src')).toBe('/test/card-70.jpg');
  expect(root.querySelector('.hy-recall-v02-prefix')?.textContent).toBe('');
  expect(submit).not.toHaveBeenCalled();
  act(() => [...root.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === '決まり字を見る')!.click());
  expect(root.querySelector('.hy-recall-v02-prefix')?.textContent).toContain(target.prefix);
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit.mock.calls[0][0]).toMatchObject({ outcome: 'viewed', revealed: true, interrupted: false });
});
