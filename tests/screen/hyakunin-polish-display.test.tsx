import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import poems from '../../packages/hyakunin/src/data/generated/poems.json';
import type { Poem } from '../../packages/hyakunin/src/data/schema.ts';
import { makeCards } from '../../packages/hyakunin/src/karuta/engine.ts';
import { ReadingConventionBubbleV02 } from '../../packages/hyakunin/src/karuta/StudyPresentationV02.tsx';
import * as recallRecords from '../../packages/hyakunin/src/karuta/records.ts';
import { Kimariji } from '../../packages/hyakunin/src/karuta/Kimariji.tsx';
import { MissionLaunch } from '../../packages/hyakunin/src/karuta/Tomofuda.tsx';
import * as missionRecords from '../../packages/hyakunin/src/karuta/tomofuda-records.ts';
import { MissionStatusBadge } from '../../packages/hyakunin/src/karuta/MissionStatusBadge.tsx';
import { StudyCountdown, AcquisitionClock } from '../../packages/hyakunin/src/karuta/TimingDisplay.tsx';
import { loadAcquisitionClock, saveAcquisitionClock } from '../../packages/hyakunin/src/karuta/timing-display.ts';
import { capturePagePosition, holdPagePosition, restorePagePosition } from '../../packages/hyakunin/src/ui/motion/page-position.ts';
import { MotionDisclosure } from '../../packages/hyakunin/src/ui/motion/MotionDisclosure.tsx';
import { useRef, useState } from 'preact/hooks';
import { useRouteArrival } from '../../packages/hyakunin/src/ui/motion/route-arrival.ts';

vi.mock('../../packages/hyakunin/src/karuta/cards.ts', () => ({
  imageCardsEnabled:true, cardImage:(card:{poem:{cardNo:number}})=>'/test/card-'+card.poem.cardNo+'.jpg',
}));
const cards = makeCards(poems as Poem[]);
let host: HTMLDivElement;
beforeEach(() => { host=document.createElement('div'); document.body.append(host); });
afterEach(() => { act(()=>render(null,host));host.remove();vi.restoreAllMocks();vi.unstubAllGlobals();localStorage.clear(); });
function mockScroll(y: number) {
  vi.stubGlobal('scrollY', y);
  const scroll = vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
  return scroll;
}
function mockDialogs() {
  vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener:()=>{},removeEventListener:()=>{}}));
  const proto=HTMLDialogElement.prototype;
  // Each dialog gets a deterministic close event, including environments
  // with incomplete native dialog APIs.
  for(const dialog of host.querySelectorAll('dialog')) {
    Object.defineProperty(dialog,'showModal',{configurable:true,value:()=>dialog.setAttribute('open','')});
    Object.defineProperty(dialog,'close',{configurable:true,value:()=>{dialog.removeAttribute('open');dialog.dispatchEvent(new Event('close'));}});
  }
  void proto;
}
test('position restoration works even without animation and yields to a new user gesture',()=>{
  const scroll=mockScroll(720);const saved=capturePagePosition();vi.stubGlobal('scrollY',0);
  restorePagePosition(saved);expect(scroll).toHaveBeenCalledWith({left:0,top:720,behavior:'instant'});
  scroll.mockClear();vi.stubGlobal('scrollY',640);
  const held=holdPagePosition();window.dispatchEvent(new Event('wheel'));vi.stubGlobal('scrollY',0);
  held.finish();expect(scroll).not.toHaveBeenCalled();
});
test('controlled disclosure preserves the page offset when collapsed by its own trigger',()=>{
  const scroll=mockScroll(620);
  function Fold(){const [open,setOpen]=useState(true);return <><button id="fold-trigger" onClick={()=>{vi.stubGlobal('scrollY',0);setOpen(false)}}>開閉</button><MotionDisclosure open={open} id="fold-panel" triggerId="fold-trigger">内容</MotionDisclosure></>}
  act(()=>render(<Fold/>,host));
  act(()=>host.querySelector('button')!.click());
  expect(host.querySelector('#fold-panel')?.getAttribute('data-open')).toBe('false');
  expect(scroll).toHaveBeenCalledWith({left:0,top:620,behavior:'instant'});
});
test('returning to a ready route restores its stored offset even with motion disabled',()=>{
  const scroll=mockScroll(0);
  function Route({route}:{route:string|null}){const root=useRef<HTMLElement>(null);useRouteArrival(root,route,'back',':scope > *',undefined,{x:0,y:920});return <section ref={root}>戻った画面</section>}
  act(()=>render(<Route route={null}/>,host));expect(scroll).not.toHaveBeenCalled();
  act(()=>render(<Route route="menu"/>,host));expect(scroll).toHaveBeenCalledWith({left:0,top:920,behavior:'instant'});
});
test('kimariji list opens one shared popup and compares actual friends; closing preserves the list',()=>{
  const onPractice=vi.fn();const scroll=mockScroll(840);
  act(()=>render(<Kimariji cards={cards} selected={[]} onPractice={onPractice}/>,host));mockDialogs();
  const row=host.querySelector<HTMLButtonElement>('.kimariji-poem-row')!;
  act(()=>row.click());
  const dialog=host.querySelector<HTMLDialogElement>('.kimariji-poem-dialog')!;
  expect(dialog.open).toBe(true);
  expect([...dialog.querySelectorAll('.kimariji-comparison-prefix')].map(el=>el.textContent)).toEqual(['あきの','あきか']);
  expect([...dialog.querySelectorAll('.kimariji-comparison-prefix mark')].map(el=>el.textContent)).toEqual(['の','か']);
  expect([...dialog.querySelectorAll('.kimariji-comparison-grid img')].map(el=>el.getAttribute('src'))).toEqual(['/test/card-1.jpg','/test/card-79.jpg']);
  expect(dialog.querySelector('.friend-kimariji-note dd')?.textContent).toBe('あきの');
  vi.stubGlobal('scrollY',0);
  act(()=>dialog.querySelector<HTMLButtonElement>('.karuta-review-dialog-header button')!.click());
  expect(dialog.open).toBe(false);expect(document.activeElement).toBe(row);
  expect(scroll).toHaveBeenCalledWith({left:0,top:840,behavior:'instant'});
  expect(host.querySelector('.kimariji-poem-row')).toBe(row);
  expect(host.querySelector('.karuta-compare')).toBeNull();
  act(()=>row.click());
  const practice=[...dialog.querySelectorAll('button')].find(button=>button.textContent==='この組で札を取る')!;
  act(()=>practice.click());
  expect(onPractice).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({poem:expect.objectContaining({cardNo:1})}),expect.objectContaining({poem:expect.objectContaining({cardNo:79})})]));
});
test('mission statuses have three distinct readable labels and inline SVG icons',()=>{
  act(()=>render(<><MissionStatusBadge complete={false} unlocked={false}/><MissionStatusBadge complete={false} unlocked/><MissionStatusBadge complete unlocked/></>,host));
  const badges=[...host.querySelectorAll('.friend-status-badge')];
  expect(badges.map(el=>el.textContent?.trim())).toEqual(['未解放','挑戦可','確認済み']);
  expect(badges.map(el=>el.getAttribute('data-status'))).toEqual(['locked','open','complete']);
  expect(badges.every(el=>el.querySelector('svg[aria-hidden="true"]'))).toBe(true);
});
test('clock preference is default-on, can be hidden and survives reloading',()=>{
  expect(loadAcquisitionClock()).toBe(true);
  expect(saveAcquisitionClock(false)).toBe(true);expect(loadAcquisitionClock()).toBe(false);
  expect(saveAcquisitionClock(true)).toBe(true);expect(loadAcquisitionClock()).toBe(true);
});
test('countdown advances fractionally and stops at zero; acquisition clock freezes the measured time',()=>{
  let next:FrameRequestCallback|undefined;
  vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{next=callback;return 1});
  vi.stubGlobal('cancelAnimationFrame',()=>{next=undefined});
  vi.spyOn(document,'hidden','get').mockReturnValue(false);
  vi.spyOn(performance,'now').mockReturnValue(1000);
  act(()=>render(<StudyCountdown deadline={11000} totalMs={10000}/>,host));
  expect(host.querySelector('.karuta-count-digit')?.textContent).toBe('10');
  act(()=>next!(1250));
  expect(host.querySelector<HTMLElement>('.karuta-smooth-meter > span')?.style.transform).toBe('scaleX(0.975)');
  expect(host.querySelector('.karuta-count-digit')?.textContent).toBe('10');
  act(()=>next!(2000));expect(host.querySelector('.karuta-count-digit')?.textContent).toBe('9');
  act(()=>next!(11000));expect(host.querySelector('.karuta-count-digit')?.textContent).toBe('0');
  act(()=>render(<AcquisitionClock started={1000} running elapsed={null} valid/>,host));
  act(()=>next!(2345));expect(host.querySelector('.karuta-acquisition-value')?.textContent).toBe('01.34');
  act(()=>render(<AcquisitionClock started={1000} running={false} elapsed={1499} valid/>,host));
  expect(host.querySelector('.karuta-acquisition-value')?.textContent).toBe('01.49');
  act(()=>render(<AcquisitionClock started={1000} running={false} elapsed={null} valid={false}/>,host));
  expect(host.querySelector('.karuta-acquisition-value')?.textContent).toBe('—');
});

test('reading convention is a non-interactive bubble, not a shaded paragraph',()=>{
  act(()=>render(<ReadingConventionBubbleV02 visible/>,host));
  const note=host.querySelector('.hy-reading-note-v02');
  expect(note?.tagName).toBe('SPAN');
  expect(note?.textContent).toBe('読み札は現代仮名遣いです');
  expect(host.querySelector('button, a, [role="button"], [tabindex]')).toBeNull();
});

test('recall previews the same group, retries one record, and keeps the previous repeat limit', async () => {
  const write = vi.spyOn(recallRecords, 'writeRecord').mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
  const click = (label: string) => act(() => [...host.querySelectorAll('button')].find(button => button.textContent === label)!.click());
  const save = async (label: string) => { await act(async () => { click(label); }); };
  act(() => render(<Kimariji cards={cards.slice(0, 6)} selected={[]} onPractice={vi.fn()} />, host));
  act(() => [...host.querySelectorAll<HTMLInputElement>('input[role="switch"]')].find(input => input.parentElement!.textContent!.includes('予習する'))!.click());
  click('暗記する');
  expect([...host.querySelectorAll('.hy-preview-v02-number')].map(heading => heading.textContent)).toEqual(['1番', '2番', '3番', '4番', '5番']);
  expect(write).not.toHaveBeenCalled();
  click('練習を始める');
  expect(host.querySelector('.hy-recall-v02-face img')).toBeNull();
  click('答えを見る');
  expect(host.querySelector('.hy-recall-v02-face img')?.getAttribute('src')).toBe('/test/card-1.jpg');
  const again = [...host.querySelectorAll('button')].find(button => button.textContent === 'もう一度')!;
  await act(async () => { again.click(); again.click(); });
  expect(write).toHaveBeenCalledTimes(1);
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('保存できません');
  await save('もう一度保存する');
  expect(write.mock.calls[1]).toEqual(write.mock.calls[0]);
  expect(host.querySelector('.hy-recall-v02-pulse')?.textContent).toContain('記録しました');
  for (let i = 1; i < 5; i++) { click('答えを見る'); await save('覚えた'); }
  expect(host.querySelector('.hy-recall-v02-count')?.textContent).toBe('復習 1 / 1首');
  click('答えを見る');
  await save('まだ覚えていない');
  expect(host.textContent).toContain('6回の自己評価を記録しました');
  click('次の組へ');
  expect(host.querySelector('.hy-preview-v02-number')?.textContent).toBe('6番');
  click('戻る');
  expect(write).toHaveBeenCalledTimes(7);
});

test('reverse recall starts directly and exposes the deciding characters only on request', () => {
  act(() => render(<Kimariji cards={cards.slice(0, 1)} selected={[]} onPractice={vi.fn()} />, host));
  const direction = [...host.querySelectorAll('label')].find(label => label.textContent?.startsWith('下の句 → 決まり字'))!;
  act(() => direction.querySelector('input')!.click());
  act(() => [...host.querySelectorAll('button')].find(button => button.textContent === '暗記する')!.click());
  expect(host.querySelector('.hy-recall-v02-face img')?.getAttribute('src')).toBe('/test/card-1.jpg');
  expect(host.querySelector('.hy-recall-v02-prefix')?.textContent).toBe('');
  act(() => [...host.querySelectorAll('button')].find(button => button.textContent === '答えを見る')!.click());
  expect(host.querySelector('.hy-recall-v02-prefix')?.textContent).toBe(cards[0].prefix);
});


test('mission launch keeps the secondary button in place while progress loads', async () => {
  let finish!: () => void;
  vi.spyOn(missionRecords, 'readMissionEvents').mockImplementation(() => new Promise(resolve => {
    finish = () => resolve([]);
  }));
  const open = vi.fn();
  act(() => render(<MissionLaunch cards={cards} onOpen={open} />, host));
  const button = host.querySelector<HTMLButtonElement>('.mission-launch__sub')!;
  expect(button.textContent).toBe('課題の一覧');
  expect(host.querySelector('button.primary')).toBeNull();
  expect(host.querySelector('[role="status"]')?.textContent).toBe('記録を読み込んでいます。');
  await act(async () => finish());
  await vi.waitFor(() => expect(host.querySelector('button.primary')?.textContent).toContain('はじめる'));
  expect(host.querySelector('.mission-launch__sub')).toBe(button);
  act(() => button.click());
  expect(open).toHaveBeenCalledWith(false);
});
