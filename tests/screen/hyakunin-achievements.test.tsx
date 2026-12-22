import { render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { summarizeHistory } from '../../packages/hyakunin/src/domain/history.ts';
import { createMemoryPort } from '../../packages/hyakunin/src/domain/ports.ts';
import questions from '../../packages/hyakunin/src/data/generated/questions.blank.json';
import type { PublishedQuestion } from '../../packages/hyakunin/src/data/question-schema.ts';
import type { ApplicationPort } from '../../packages/hyakunin/src/ui/adapters/indexeddb-port.ts';
import type { Event } from '../../packages/shared/src/domain/event.ts';

// The title book and assigned names with readings, before and after a person approves any data.
const catalogue = ((questions as { questions?: unknown }).questions ?? questions) as PublishedQuestion[];
const question = catalogue.find((q) => q.poemId === 'p005' && q.skill === 'text' && q.type === 'blank')!;
const events = Array.from({ length: 10 }, (_, i): Event => ({
  eventId: `e${i}`, product: 'hyakunin', poemId: 'p005', questionId: question.questionId, sessionId: `s${i}`, itemKey: 'p005:text',
  kind: 'answer', method: 'free-input', outcome: 'correct', hintUsed: false, effectiveMethod: 'free-input', delta: 9, rung: question.rung,
  localDate: `2026-07-0${1 + i % 9}`, sameSessionRepeat: false, appVersion: 'x', dataVersion: 1, masteryRulesVersion: 1,
}));
const summary = summarizeHistory({ events, poemIds: ['p005'] });
const port = { ...createMemoryPort(), listEvents: () => Promise.resolve(events) } as unknown as ApplicationPort;

// Each test loads the screens afresh to swap a master, which is slow on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let root: HTMLDivElement;
beforeEach(() => { vi.resetModules(); root = document.createElement('div'); document.body.append(root); });
afterEach(() => { render(null, root); root.remove(); vi.doUnmock('../../packages/hyakunin/src/achievements/master.generated.json'); vi.doUnmock('../../services/karuta-battle/name-master.json'); });
async function show(node: ComponentChild) {
  await act(async () => { render(node, root); });
  for (let i = 0; i < 5; i++) await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
}
async function openLearning() {
  const { History } = await import('../../packages/hyakunin/src/ui/screens/History.tsx');
  await show(<History summary={summary} onHome={() => {}} port={port} questions={catalogue} initialTab="学習記録" />);
}

test('称号: 公開中の名簿で、鹿の歌に10回正解すると「鹿」のメダルが並ぶ', async () => {
  await openLearning();
  expect([...root.querySelectorAll('.ha-medal')].map((medal) => medal.textContent)).toEqual(['鹿', '秋', '山', '2字']);
  expect(root.querySelector('.ha-panel')!.textContent).not.toContain('表記');
});

test('称号: 承認済みの分類がないあいだは、学習記録に何も増えない', async () => {
  vi.doMock('../../packages/hyakunin/src/achievements/master.generated.json', () => ({ default: { schemaVersion: 1, rulesVersion: 1, tags: [] } }));
  await openLearning();
  expect(root.textContent).toContain('暗唱の記録');
  expect(root.querySelector('.ha-panel')).toBeNull();
  expect(root.textContent).not.toContain('称号');
});

test('称号: 承認済みの分類があれば、実際の回答から獲得した称号だけが出る', async () => {
  vi.doMock('../../packages/hyakunin/src/achievements/master.generated.json', () => ({ default: { schemaVersion: 1, rulesVersion: 1, tags: [
    { tagId: 'test.earned', label: '見本（本文表記）', category: '文学・作者', poemIds: ['p005'] },
    { tagId: 'test.other', label: '別（本文表記）', category: '文学・作者', poemIds: ['p006'] }] } }));
  await openLearning();
  const panel = root.querySelector('.ha-panel')!;
  expect([...panel.querySelectorAll('.ha-medal')].map((medal) => medal.textContent)).toEqual(['見本']);
  expect(panel.textContent).toBe('称号帳歌のことば見本');
  const medal = panel.querySelector('button')!;
  expect(medal.getAttribute('aria-label')).toBe('見本の歌、3段のうち1段');
  await act(async () => { medal.click(); });
  expect(panel.querySelector('.ha-detail')!.textContent).toBe('見本の歌1 / 1首10回正解');
  await act(async () => { medal.click(); });
  expect(panel.querySelector('.ha-detail')!.textContent).toBe('');
});

test('名前: 読みのある名前は押すと読みが出て、もう一度押すか Escape で閉じる', async () => {
  vi.doMock('../../services/karuta-battle/name-master.json', () => ({ default: { schemaVersion: 1, lexiconVersion: 'test',
    names: [{ nameId: 'kfb1:test-001:test-002', displayName: '見本の名前', reading: 'みほんのなまえ' }] } }));
  const { PlayerName } = await import('../../packages/hyakunin/src/karuta/PlayerName.tsx');
  await show(<PlayerName code="kfb1:test-001:test-002" />);
  const button = root.querySelector('button')!;
  expect(root.textContent).toBe('見本の名前');
  await act(async () => { button.click(); });
  expect(root.textContent).toContain('みほんのなまえ');
  expect(button.getAttribute('aria-expanded')).toBe('true');
  await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  expect(root.textContent).toBe('見本の名前');
  await show(<PlayerName code="0000" />);
  expect(root.textContent).toBe('猫の少将');
  expect(root.querySelector('button')).toBeNull();
});
