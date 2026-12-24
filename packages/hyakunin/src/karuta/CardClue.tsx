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
  return <button type="button" class="karuta-clue-cat" data-used={used || undefined} data-memorizing={memorizing || undefined} disabled={used || !open} onClick={onUse}
    aria-label={used ? '決まり字は使いました' : '決まり字を見る（1回だけ）'}>
    {!used && <span aria-hidden="true">{memorizing ? <><b>決まり字を1回だけ</b><b>見ることができます</b></> : '決まり字'}</span>}<ProfileCat cat={cat} />
  </button>;
}
