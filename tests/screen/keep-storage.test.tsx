import { afterEach, expect, test, vi } from 'vitest';
import { keepStorage } from '../../packages/hyakunin/src/domain/keep-storage.ts';

const saved = () => window.dispatchEvent(new Event('koten:record-saved'));
let stop = () => {};
function browser(persisted: boolean, userAgent = 'Mozilla/5.0 (iPhone) Safari/605.1') {
  const persist = vi.fn(async () => true);
  vi.stubGlobal('navigator', { userAgent, storage: { persisted: async () => persisted, persist } });
  return persist;
}
afterEach(() => { stop(); vi.unstubAllGlobals(); });

test('記録を保存するまでは頼まず、保存したら1度だけ、消さないようブラウザへ頼む', async () => {
  const persist = browser(false);
  stop = keepStorage();
  await new Promise((done) => setTimeout(done, 10));
  expect(persist).not.toHaveBeenCalled();
  saved(); saved();
  window.dispatchEvent(new Event('koten:karuta-saved'));
  await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
  await new Promise((done) => setTimeout(done, 10));
  expect(persist).toHaveBeenCalledTimes(1);
});

test('すでに守られている端末と、確認の窓が出る Firefox では頼まない', async () => {
  for (const persist of [browser(true), browser(false, 'Mozilla/5.0 Gecko/20100101 Firefox/140.0')]) {
    stop = keepStorage();
    saved();
    await new Promise((done) => setTimeout(done, 10));
    expect(persist).not.toHaveBeenCalled();
    stop();
  }
});

test('頼めないブラウザや、断るブラウザでも止まらない', async () => {
  vi.stubGlobal('navigator', { userAgent: 'x' });
  expect(() => { stop = keepStorage(); saved(); }).not.toThrow();
  const persist = browser(false);
  persist.mockRejectedValue(new Error('denied'));
  stop = keepStorage(); saved();
  await vi.waitFor(() => expect(persist).toHaveBeenCalled());
});
