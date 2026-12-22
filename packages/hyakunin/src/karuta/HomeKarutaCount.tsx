import { useEffect, useState } from 'preact/hooks';
import { battleTakes, readRecords } from './records.ts';
import { score } from './engine.ts';

/** ホームのかるた練習に添える、これまでに取った札の累計（利用者・2026-12-02）。練習は engine.score、対戦は自分が取った札を足す（2026-12-22 利用者指示）。 */
export default function HomeKarutaCount({ onOpen }: { onOpen?: () => void }) {
  const [taken, setTaken] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void readRecords().then(records => { if (live) setTaken(score(records.practice).taken + battleTakes(records.battle, records.room).length); }, () => undefined);
    return () => { live = false; };
  }, []);
  if (taken === null) return null;
  const body = <>取った札 累計<strong>{taken}</strong>枚</>;
  return onOpen
    ? <button type="button" class="home-karuta-count" aria-label={`札一覧を見る（取った札 累計${taken}枚）`} onClick={onOpen}>{body}</button>
    : <small class="home-karuta-count">{body}</small>;
}
