import type { Word } from '../../data/schema.ts';

/** 直しそうに見えるのに直さない字の理由。該当する語では必ず出す（KZ-20）。 */
export function KeepNote({ word }: Readonly<{ word: Word }>) {
  return word.keepNote && <p class="keep-note"><b>直さない理由</b>{word.keepNote}</p>;
}
