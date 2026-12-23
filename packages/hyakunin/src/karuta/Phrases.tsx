import { Fragment, toChildArray, type ComponentChildren } from 'preact';
import { splitName, splitPhrases } from './phrase-breaks.ts';

/** A phrase with a bracket or a space inside is one box, because browsers would still break there. */
const lines = (parts: readonly string[]) => parts.map((part, index) => {
  const text = part.trimEnd();
  return <Fragment key={index}>{index > 0 && <wbr />}{/[（「」） ]/.test(text) ? <span class="karuta-phrase">{text}</span> : text}{part.length > text.length && ' '}</Fragment>;
});

/** One sentence, or several that each start on a new line when they do not fit beside the last. */
function sentences(text: string) {
  const all = text.split(/(?<=[。？])(?=.)/u);
  return all.length === 1 ? lines(splitPhrases(text)) : all.map((sentence, index) => <Fragment key={index}>{index > 0 && <wbr />}<span class="karuta-phrase">{lines(splitPhrases(sentence))}</span></Fragment>);
}

/** Text whose lines end only between phrases, on every device. */
export function Phrases({ children }: { children: ComponentChildren }) {
  return <span class="karuta-phrases">{toChildArray(children).map((child) => typeof child === 'string' ? sentences(child) : child)}</span>;
}

/** A player's or CPU's name, which ends a line only after の or at one place in the middle. */
export function NameText({ children }: { children?: string | null }) {
  return <span class="karuta-phrases">{lines(splitName(children ?? ''))}</span>;
}
