/**
 * 端末の空きが減ったときに記録を自動で消さないよう、ブラウザへ頼む（2026-12-31 利用者指示）。
 *
 * 守る記録ができてから、画面を開くたびに一度だけ頼む。聞き入れるかはブラウザが決め、断られても使い方は変わらない。
 * Firefox は確認の窓を出して解答を遮るので頼まない（iPhone の Firefox は WebKit で動き、窓を出さない）。
 */
export function keepStorage(): () => void {
  const storage = navigator.storage;
  if (!storage?.persist || /Firefox\//.test(navigator.userAgent)) return () => {};
  const names = ['koten:record-saved', 'koten:karuta-saved'];
  const stop = () => { for (const name of names) window.removeEventListener(name, ask); };
  function ask() {
    stop();
    void (async () => { if (!await storage.persisted()) await storage.persist(); })().catch(() => { /* 次に開いたときに頼む。 */ });
  }
  for (const name of names) window.addEventListener(name, ask);
  return stop;
}
