import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Event } from '@koten/shared/domain/event';
import words from '../../../packages/kanazukai/src/data/generated/words.json';
import type { Word } from '../../../packages/kanazukai/src/data/schema.ts';
import { createMemoryStore, type RecordStore } from '../../../packages/kanazukai/src/storage/records.ts';
import { App } from '../../../packages/kanazukai/src/ui/App.tsx';

// 同期先の確認だけを偽物にし、Firebase へはつながない。
vi.mock('@koten/shared/sync/group-client', () => ({
  verifyGroup: async () => true,
  joinGroup: async () => {},
  createGroup: async () => {},
  groupHyakuninEvents: async () => [],
  appRemote: async () => ({ list: async () => [], put: async () => {} }),
}));

const WORDS = words as unknown as readonly Word[];
let container: HTMLDivElement;
let now = 0;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  HTMLDialogElement.prototype.close = function close() { this.open = false; this.dispatchEvent(new Event_('close')); };
  window.history.replaceState(null, '');
  now = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => { render(null, container); container.remove(); vi.restoreAllMocks(); });
const Event_ = window.Event;

async function open(store: RecordStore = createMemoryStore(), search = '', items: readonly Word[] = WORDS) {
  container = document.createElement('div');
  document.body.append(container);
  await act(async () => { render(<App store={store} words={items} dataVersion={1} search={search} random={() => 0.5} today={() => '2026-12-26'} />, container); await tick(); });
  await act(tick);
  return store;
}
const tick = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });
const text = () => container.textContent ?? '';
const button = (name: string) => [...container.querySelectorAll('button')].find((item) => (item.getAttribute('aria-label') ?? item.textContent ?? '').startsWith(name));
const click = async (name: string) => { const target = button(name); expect(target, `「${name}」が無い`).toBeTruthy(); await act(async () => { target!.click(); await tick(); }); };
/** ブラウザーの「戻る」は非同期なので、ホームが出るまで待つ。 */
const backHome = async (name: string) => {
  await click(name);
  for (let wait = 0; wait < 200 && !container.querySelector('main.home'); wait += 1) await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 10); }); });
  expect(container.querySelector('main.home')).toBeTruthy();
};
const input = () => container.querySelector<HTMLInputElement>('#answer')!;
const type = async (value: string) => { await act(async () => { input().value = value; input().dispatchEvent(new Event_('input', { bubbles: true })); }); };
const enter = async (init: KeyboardEventInit & { keyCode?: number } = {}) => {
  const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init });
  if (init.keyCode) Object.defineProperty(event, 'keyCode', { value: init.keyCode });
  await act(async () => { input().dispatchEvent(event); });
};
const current = () => WORDS.find(({ historical }) => historical === container.querySelector('.stage__word')?.getAttribute('aria-label'))!;
const next = async () => { now += 1000; await act(async () => { container.querySelector<HTMLButtonElement>('.answer__buttons .button--primary')!.click(); }); };

test('ホーム: 最初の操作は練習の開始で、照合前の語があるときだけ、そのことを示す', async () => {
  await open();
  const primary = [...container.querySelectorAll('.button--primary')];
  expect(primary.map((item) => item.textContent)).toEqual(['とりあえず始める']);
  expect(text()).toContain('試験版');
  expect(text()).not.toContain('照合がまだ終わっていない');
  const cat = container.querySelector('.cat')!;
  expect([cat.getAttribute('alt'), cat.getAttribute('aria-hidden')]).toEqual(['', 'true']);
  render(null, container); container.remove();
  await open(createMemoryStore(), '', WORDS.map((word, index) => (index === 0 ? { ...word, status: '未確認' } : word)));
  expect(text()).toContain('照合がまだ終わっていない');
});

const notesOf = (word: (typeof WORDS)[number]) => [word.sokuonNote && `小さい「っ」に直す理由${word.sokuonNote}`, word.keepNote && `直さない理由${word.keepNote}`].filter(Boolean);
const shownNotes = () => [...container.querySelectorAll('.keep-note')].map(({ textContent }) => textContent);

test('解説: 読み替えない字か小さい「っ」に直す字がある語では、答えの画面と語の一覧に、その語の理由を必ず出す', async () => {
  const kept = WORDS.filter(({ keepNote }) => keepNote);
  expect(kept).toHaveLength(19);
  const sokuon = WORDS.filter(({ sokuonNote }) => sokuonNote);
  expect(sokuon).toHaveLength(2);
  for (const word of [...kept, ...sokuon, WORDS.find(({ historical }) => historical === 'まへ')!]) {
    for (const viewed of [false, true]) {
      await open(createMemoryStore(), '', [word]);
      await click('とりあえず始める');
      expect(container.querySelector('.keep-note')).toBeNull();
      if (viewed) { while (button('ヒント')) await click('ヒント'); await click('答えを見る'); } else { await type(word.modern); await click('答える'); }
      expect(shownNotes(), word.historical).toEqual(notesOf(word));
      render(null, container); container.remove();
    }
  }
  await open();
  await click('語の一覧');
  for (const tile of [...container.querySelectorAll<HTMLButtonElement>('.word-tile')]) {
    await act(async () => { tile.click(); });
    const word = WORDS.find(({ historical }) => historical === tile.querySelector('.word-tile__word')!.textContent)!;
    expect(shownNotes(), word.historical).toEqual(notesOf(word));
  }
});

test('通し練習: 10問を解くと結果が出て、記録・ポイント・ホームの数がそろう', async () => {
  const store = await open();
  await click('とりあえず始める');
  expect(text()).toContain('ひらがなのまま送れます');
  for (let index = 0; index < 10; index += 1) {
    await type(current().modern);
    await click('答える');
    expect(text()).toContain('正解です');
    await next();
  }
  expect(text()).toContain('全問、一度で書けました');
  const events = await store.listEvents();
  expect(events).toHaveLength(10);
  expect(new Set(events.map(({ eventId }) => eventId)).size).toBe(10);
  expect(events.every((event: Event) => event.delta === 9 && event.product === 'kanazukai')).toBe(true);
  const exported = JSON.parse((await store.exportRecords('2026-12-26'))!.text);
  expect(exported.sessions).toMatchObject([{ entry: 'quick', completed: true, questionCount: 10 }]);
  await backHome('ホームへ戻る');
  expect(container.querySelector('.summary')!.textContent).toContain('10 / 60語');
});

test('Enter: 変換中と変換の確定では送らず、変換していないときだけ送る', async () => {
  const store = await open();
  await click('とりあえず始める');
  await type(current().modern);
  await enter({ isComposing: true });
  await enter({ keyCode: 229 });
  await enter({ repeat: true });
  expect(await store.listEvents()).toHaveLength(0);
  await act(async () => { input().dispatchEvent(new Event_('compositionstart', { bubbles: true })); });
  await click('答える');
  expect(await store.listEvents()).toHaveLength(0);
  // 変換中に押した「答える」は、確定を待って1回だけ採点する。
  await act(async () => { input().dispatchEvent(new Event_('compositionend', { bubbles: true })); });
  expect(await store.listEvents()).toHaveLength(1);
  // 直後の Enter では、答えの画面を飛ばさない。
  await enter();
  expect(text()).toContain('正解です');
  now += 1000;
  await enter();
  expect(text()).toContain('現代仮名遣いに直しましょう');
  await type(current().modern);
  await enter();
  expect(await store.listEvents()).toHaveLength(2);
});

test('誤答: 理由を文で示し、同じ語に答え直せて、空の答えは記録しない', async () => {
  const store = await open(createMemoryStore(), '?rule=W1');
  await click('答える');
  expect(await store.listEvents()).toHaveLength(0);
  const word = current();
  await type(word.historical);
  await click('答える');
  expect(container.querySelector('[role="status"]')!.textContent).toContain('まだもとの表記のままです');
  expect(input().getAttribute('aria-invalid')).toBe('true');
  await type(word.modern);
  await click('答える');
  expect(text()).toContain('正解です');
  expect((await store.listEvents()).map(({ outcome, sameSessionRepeat }) => [outcome, sameSessionRepeat])).toEqual([['incorrect', false], ['correct', true]]);
});

test('ヒント: 意味から順に開き、最後に答えを見ると正解としては記録しない', async () => {
  const store = await open();
  await click('とりあえず始める');
  const word = current();
  expect(text()).not.toContain(word.gloss);
  await click('ヒント：意味');
  expect(text()).toContain(word.gloss);
  while (button('ヒント')) await click('ヒント');
  await click('答えを見る');
  expect(text()).toContain('答えはこちらです');
  expect((await store.listEvents()).map(({ outcome, kind }) => [outcome, kind])).toEqual([['viewed', 'view']]);
});

test('リンク: ?rule と ?set はその練習から始まり、知らない値はホームを出す', async () => {
  await open(createMemoryStore(), '?rule=L3');
  expect(current().rules).toContain('L3');
  render(null, container); container.remove();
  await open(createMemoryStore(), '?set=日常語');
  expect(current().category).toBe('日常語');
  render(null, container); container.remove();
  await open(createMemoryStore(), '?rule=ZZ');
  expect(button('とりあえず始める')).toBeTruthy();
});

test('規則を選ぶ: 仮名の札で12の規則が並び、選んだ規則だけが出る', async () => {
  await open();
  await click('規則を選ぶ');
  // 「ゐ・ゑ」と「を」は1つにまとめるので、語に使う13の規則が12の札になる。
  expect(container.querySelectorAll('.rule-list li')).toHaveLength(12);
  expect([...container.querySelectorAll('.rule-list__label')].map((item) => item.textContent).slice(0, 4)).toEqual(['ハ行→ワ行', '語の頭はそのまま', 'ゐ・ゑ・を（ワ行）→い・え・お', 'ぢ・づ→じ・ず']);
  expect([...container.querySelectorAll('.rule-group h2')].map((item) => item.textContent)).toEqual(['まず覚える規則', 'つぎに覚える規則', 'のばす音', 'さいごに覚える規則']);
  expect(text()).not.toMatch(/[āīūēō]/);
  await click('えう→よう');
  expect(current().rules).toContain('L3');
});

test('気になる点: 語・語の版・アプリの版を付けて保存し、名前を書かないように示す', async () => {
  const store = await open();
  await click('語の一覧');
  expect(container.querySelectorAll('.word-tile')).toHaveLength(60);
  await act(async () => { container.querySelector<HTMLButtonElement>('.word-tile')!.click(); });
  await click('気になる点を残す');
  expect(text()).toContain('名前や連絡先は書かないでください');
  await click('保存する');
  const [report] = await store.listReports();
  expect(report).toMatchObject({ product: 'kanazukai', kind: 'other' });
  expect(report!.comment).toMatch(/^\[k\d{4} .+／語の版 1／アプリの版 \d+\.\d+\.\d+\]$/);
});

test('記録: 件数を示して確かめたあとにだけ消し、保存できない端末では消えることを知らせる', async () => {
  const store = await open(createMemoryStore(), '?rule=W2');
  await type(current().modern); await click('答える');
  await backHome('練習をやめて');
  expect(text()).toContain('画面を閉じると、今回の記録は消えます');
  await click('記録');
  await click('消す記録を確かめる');
  expect(text()).toContain('解答 1件');
  expect(await store.listEvents()).toHaveLength(1);
  await click('すべて消す');
  expect(await store.listEvents()).toHaveLength(0);
});

test('保存に失敗したときは、その場で知らせる', async () => {
  await open({ ...createMemoryStore(), appendEvent: async () => false });
  await click('とりあえず始める');
  await type(current().modern); await click('答える');
  expect(container.querySelector('[role="alert"]')!.textContent).toContain('保存できませんでした');
});

test('記録: 端末間同期の接続操作と、消しても戻る注意を示す', async () => {
  localStorage.clear();
  await open();
  await click('記録');
  expect(text()).toContain('端末間同期');
  expect(text()).toContain('送るのは解答だけです。気になる点は送りません。');
  expect(text()).toContain('クラウドの記録は消せません。端末で消しても、同期すると戻ります。');
  expect(text()).toContain('接続していません。');
  expect(button('新しい同期グループを作る')).toBeTruthy();
  expect(button('同期先を確認')).toBeTruthy();
  expect(text()).toContain('この端末の記録を消す');
  expect(text()).toContain('次に同期すると戻ります');
});

test('記録: 接続中に別のグループの招待を開くと確認を出し、「やめる」後は再び出さない', async () => {
  localStorage.clear();
  localStorage.setItem('koten:sync-app:kanazukai:v1', 'abcdefghjkmnpqrs');
  await open(createMemoryStore(), '?join=tuvwxyz23456789a');
  for (let wait = 0; wait < 100 && !text().includes('今と異なる同期先です。この端末の解答を追加します。'); wait += 1) await act(async () => { await tick(); });
  expect(text()).toContain('今と異なる同期先です。この端末の解答を追加します。');
  expect(button('確認して参加する')).toBeTruthy();
  await click('やめる');
  expect(text()).not.toContain('今と異なる同期先です');
  await backHome('ホームへ戻る');
  await click('記録');
  for (let wait = 0; wait < 20; wait += 1) await act(async () => { await tick(); });
  expect(text()).not.toContain('今と異なる同期先です');
  localStorage.clear();
});

test('記録: 別のタブで同期先が変わったら同期を止めて知らせ、開き直すと新しい同期先を使う', async () => {
  localStorage.clear();
  localStorage.setItem('koten:sync-app:kanazukai:v1', 'abcdefghjkmnpqrs');
  localStorage.setItem('koten:shared-group:v1', JSON.stringify({ version: 1, code: 'abcdefghjkmnpqrs' }));
  await open();
  await click('記録');
  expect(text()).toContain('接続しています。共有コードの末尾は pqrs です。');
  // 別のタブで切り替えた状態を作り、storage イベントを送る。共有グループも一緒に変わる。
  localStorage.setItem('koten:sync-app:kanazukai:v1', 'tuvwxyz23456789a');
  localStorage.setItem('koten:shared-group:v1', JSON.stringify({ version: 1, code: 'tuvwxyz23456789a' }));
  await act(async () => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'koten:sync-app:kanazukai:v1' }));
    await tick();
  });
  expect(text()).toContain('別の画面で同期先が変わりました。誤送信を避けるため同期を止めました。画面を開き直して確認してください。');
  expect(text()).not.toContain('端末間同期が有効です。');
  expect(button('今すぐ同期する')).toBeFalsy();
  // 「見つかった同期グループを使う」は古い末尾のまま残らず、今のグループを示す。
  expect(button('見つかった同期グループを使う（末尾 789a）')).toBeTruthy();
  expect(text()).not.toContain('見つかった同期グループを使う（末尾 pqrs）');
  // 開き直すと、新しい同期先で接続している表示になる。
  await backHome('ホームへ戻る');
  await click('記録');
  expect(text()).toContain('接続しています。共有コードの末尾は 789a です。');
  localStorage.clear();
});

test('記録: 別タブの変更を検知したら「新しい同期グループを作る」の確認欄を閉じる', async () => {
  localStorage.clear();
  localStorage.setItem('koten:shared-group:v1', JSON.stringify({ version: 1, code: 'abcdefghjkmnpqrs' }));
  await open();
  await click('記録');
  expect(button('見つかった同期グループを使う（末尾 pqrs）')).toBeTruthy();
  await click('新しい同期グループを作る');
  expect(text()).toContain('今とは別の同期先を作ります。この端末の解答を追加します。');
  // 別のタブで同期先が設定された状態を作り、storage イベントを送る。
  localStorage.setItem('koten:sync-app:kanazukai:v1', 'cdefghjkmnpqrstu');
  localStorage.setItem('koten:shared-group:v1', JSON.stringify({ version: 1, code: 'cdefghjkmnpqrstu' }));
  await act(async () => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'koten:sync-app:kanazukai:v1' }));
    await tick();
  });
  expect(text()).toContain('別の画面で同期先が変わりました。');
  expect(text()).not.toContain('今とは別の同期先を作ります。');
  expect(button('見つかった同期グループを使う（末尾 rstu）')).toBeTruthy();
  localStorage.clear();
});
