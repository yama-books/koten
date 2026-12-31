import type { Word } from '../../data/schema.ts';

/** 直さない字の理由（KZ-20）と、小さい「っ」に直す理由（KZ-22）。該当する語では必ず出す。 */
export function KeepNote({ word }: Readonly<{ word: Word }>) {
  return <>
    {word.sokuonNote && <p class="keep-note"><b>小さい「っ」に直す理由</b>{word.sokuonNote}</p>}
    {word.keepNote && <p class="keep-note"><b>直さない理由</b>{word.keepNote}</p>}
  </>;
}
