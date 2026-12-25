import { useEffect, useState } from 'preact/hooks';
import { ProfileCat } from './ProfileCat.tsx';

/** Marks the clue as used while memorizing: it shows every card's prefix until the reading starts. */
export const MEMORIZE_CLUE = -1;

/** 札の書き出しの上に出す決まり字の吹き出し。札の文字を隠さず、上から続けて読める（2026-12-22 利用者指示）。 */
export function CardClue({ text }: { text: string }) {
  return <small class="karuta-card-clue" data-long={text.length > 4 || undefined} aria-hidden="true">{text}</small>;
}

/**
 * 対戦で1回だけ、場の札の決まり字を見せる猫。読み札の箱のすみに重ねるので、ほかの配置は動かない（2026-12-23 利用者指示）。
 * 札を覚える時間から出し、その間は1回だけ使えることをフキダシで知らせる。読み始めたら「決まり字」だけにする（2026-12-24 利用者指示）。
 */
export function ClueCat({ cat, used, open, memorizing = false, onUse }: { cat: number; used: boolean; open: boolean; memorizing?: boolean; onUse: () => void }) {
  const intro = useIntro(open && !used, memorizing);
  const note = memorizing || intro === 'note' || intro === 'fading';
  return <button type="button" class="karuta-clue-cat" data-used={used || undefined} data-note={note || undefined} disabled={used || !open} onClick={onUse}
    aria-label={used ? '決まり字は使いました' : '決まり字を見る（1回だけ）'}>
    {!used && <span key={note ? 'note' : 'short'} data-fading={intro === 'fading' || undefined} aria-hidden="true">
      {note ? <><b>決まり字を1回だけ</b><b>見ることができます</b></> : '決まり字'}</span>}<ProfileCat cat={cat} />
  </button>;
}

/** How long the note stays, and how long it takes to fade, before the bubble comes back as 「決まり字」. */
export const CLUE_NOTE_MS = 2400;
export const CLUE_FADE_MS = 300;

/**
 * 札を覚える時間がない対戦では、最初に1回だけ「1回だけ見ることができます」を出し、消えてから「決まり字」の吹き出しにする（2026-12-26 利用者指示）。
 * 札を覚える時間があれば、その間に同じ知らせが出ているので繰り返さない。
 */
function useIntro(ready: boolean, memorizing: boolean): 'waiting' | 'note' | 'fading' | 'done' {
  const [intro, setIntro] = useState<'waiting' | 'note' | 'fading' | 'done'>(memorizing ? 'done' : 'waiting');
  useEffect(() => { if (memorizing) setIntro('done'); }, [memorizing]);
  useEffect(() => { if (intro === 'waiting' && ready && !memorizing) setIntro('note'); }, [intro, ready, memorizing]);
  useEffect(() => {
    if (intro !== 'note' && intro !== 'fading') return;
    const timer = setTimeout(() => setIntro(intro === 'note' ? 'fading' : 'done'), intro === 'note' ? CLUE_NOTE_MS : CLUE_FADE_MS);
    return () => clearTimeout(timer);
  }, [intro]);
  return intro;
}
