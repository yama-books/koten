import { useMemo } from 'preact/hooks';
import type { Poem } from '../data/schema.ts';
import { makeCards } from './engine.ts';
import { MissionLaunch } from './Tomofuda.tsx';
import './karuta.css';

/** ホームの「決まり字を習得する」（v0.3a 入口の裁定 #9・#2）。ミッションを始める入口はここ 1 か所。 */
export default function HomeMission({ poems, onOpen, onFree, onList, onFlow, onAlbum }: { poems: Poem[]; onOpen: (start: boolean) => void; onFree?: () => void; onList?: () => void; onFlow?: () => void; onAlbum?: () => void }) {
  const cards = useMemo(() => makeCards(poems), [poems]);
  return <MissionLaunch cards={cards} onOpen={onOpen} onFree={onFree} onList={onList} onFlow={onFlow} onAlbum={onAlbum} />;
}
