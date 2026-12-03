import { useEffect, useState } from 'preact/hooks';

/**
 * 読み込みが長引いても画面を出すための待ち（学習者に時間制限を課すものではない）。
 * UI の中には時間で急かす仕組みを置かない決まり（tests/screen/no-pressure.test.tsx）があるので、ここに分ける。
 */
export function useLoadFallback(ms: number): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setElapsed(true), ms);
    return () => window.clearTimeout(timer);
  }, [ms]);
  return elapsed;
}
