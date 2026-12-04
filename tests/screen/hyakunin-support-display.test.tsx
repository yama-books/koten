import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, test } from 'vitest';
import { History } from '../../packages/hyakunin/src/ui/screens/History.tsx';
import { summarizeHistory } from '../../packages/hyakunin/src/domain/history.ts';
import { MasteryMeter } from '../../packages/shared/src/ui/components/MasteryMeter.tsx';
import { SupportBadge, supportCopy } from '../../packages/hyakunin/src/karuta/SupportBadge.tsx';
import type { Event } from '../../packages/shared/src/domain/event.ts';

/*
 * APP-007 習熟度相互加点の表示（2026-11-29、裁定文書 §12・§13）。
 * かるたの分は帯・輪・全体のバーの淡い層で見せ、案内はバッジと一文の吹き出しだけにする。
 */
const poemIds = Array.from({ length: 100 }, (_, index) => `p${String(index + 1).padStart(3, '0')}`);
const correct: Event = {
  eventId: 'e1', product: 'hyakunin', poemId: 'p001', questionId: 'q1', sessionId: 's1', itemKey: 'p001:text', kind: 'answer',
  method: 'free-input', outcome: 'correct', hintUsed: false, effectiveMethod: 'free-input', delta: 9, rung: 3,
  localDate: '2026-11-29', sameSessionRepeat: false, appVersion: 'x', dataVersion: 1, masteryRulesVersion: 1,
};
let host: HTMLDivElement | null = null;
afterEach(() => { if (host) render(null, host); host?.remove(); host = null; });
function mount(node: preact.ComponentChild) {
  host = document.createElement('div');
  document.body.append(host);
  act(() => render(node, host!));
  return host;
}

test('かるたの分がない一覧は従来どおり 1 層で、凡例を出さない', () => {
  const summary = summarizeHistory({ events: [correct], poemIds });
  const view = mount(<History summary={summary} onHome={() => {}} />);
  expect(view.querySelector('.history-legend')).toBeNull();
  expect(view.querySelector('.mastery-meter__fill--support, .ring-meter__fill--support, .history-overall__fill--support')).toBeNull();
});

test('かるたの分がある一覧は、全体のバーと輪に淡い層を重ね、1 行の凡例を出す', () => {
  const summary = summarizeHistory({ events: [correct], poemIds, support: { byPoem: new Map(poemIds.slice(0, 10).map(id => [id, { K: 100 }])), points: 30 } });
  const view = mount(<History summary={summary} onHome={() => {}} />);
  expect(view.querySelector('.history-legend')?.textContent).toBe('暗唱かるた');
  expect(view.querySelector('.history-overall__fill--support')).not.toBeNull();
  const ring = view.querySelector('.history-group .ring-meter');
  expect(ring?.querySelector('.ring-meter__fill--support')).not.toBeNull();
  expect(ring?.getAttribute('aria-valuetext')).toContain('うちかるたの分');
});

test('帯は総合の数字を 1 つだけ出し、淡い部分を読み上げに添える', () => {
  const view = mount(<MasteryMeter percent={52} color="yellow" label="3番" text="52%" support={20} />);
  const fills = view.querySelectorAll<HTMLElement>('.mastery-meter__fill');
  expect([...fills].map(fill => fill.style.width)).toEqual(['32%', '20%']);
  expect(view.querySelector('[role="meter"]')?.getAttribute('aria-valuetext')).toBe('52%、うちかるたの分 20%');
  expect(view.textContent).toBe('52%');
  const plain = mount(<MasteryMeter percent={64} color="blue" label="1番" />);
  expect(plain.querySelectorAll('.mastery-meter__fill')).toHaveLength(1);
});

test('案内のバッジは短い言葉だけを出し、押すと一文の吹き出しが開く', () => {
  const view = mount(<SupportBadge support={{ K: 21, guidance: 'daily', strongerToday: false }} />);
  const badge = view.querySelector('button')!;
  expect(badge.textContent).toBe('また明日');
  const bubble = view.querySelector<HTMLElement>('.support-bubble')!;
  expect(bubble.hidden).toBe(true);
  act(() => badge.click());
  expect(bubble.hidden).toBe(false);
  expect(badge.getAttribute('aria-expanded')).toBe('true');
  expect(bubble.textContent).toBe('今日の分はもう入りました。また明日取ると伸びます。');
});

test('伸びる余地がある歌には案内を出さない。5 種の案内は言葉で区別できる', () => {
  expect(mount(<SupportBadge support={{ K: 12, guidance: null }} />).innerHTML).toBe('');
  const labels = (['daily', 'ceiling', 'spaced', 'full', 'memorized'] as const)
    .map(guidance => supportCopy({ K: 50, guidance, ceilingClass: 'board' })!.label);
  expect(new Set(labels).size).toBe(5);
});
