import { useState } from 'preact/hooks';
import { masteryDisplay } from '@koten/shared/domain/mastery/color';
import type { Word } from '../../data/schema.ts';
import type { WordState } from '../../domain/recommend.ts';
import { Header } from '../components/Header.tsx';
import { KeepNote } from '../components/KeepNote.tsx';
import { WordStage } from '../components/WordStage.tsx';

type Props = Readonly<{ states: readonly WordState[]; onReport: (word: Word) => void; onBack: () => void }>;

export function Words({ states, onReport, onBack }: Props) {
  const [openId, setOpenId] = useState<string>();
  return <main class="page">
    <Header title="語の一覧" onBack={onBack} />
    <p class="muted">語を押すと、直し方が開きます。</p>
    <ul class="word-grid">{states.map(({ word, score, seen }) => {
      const display = masteryDisplay(score);
      const open = openId === word.id;
      return <li key={word.id} class={open ? 'is-open' : undefined}>
        <button type="button" class={`word-tile word-tile--${display.color}`} aria-expanded={open} onClick={() => setOpenId(open ? undefined : word.id)}>
          <span class="word-tile__word">{word.historical}</span>
          <span class="word-tile__score">{seen ? <><span class="visually-hidden">習熟度</span>{display.percent}%</> : <><span aria-hidden="true">—</span><span class="visually-hidden">まだ練習していません</span></>}</span>
          <span class="word-tile__bar" aria-hidden="true"><span style={{ width: `${display.percent}%` }} /></span>
        </button>
        {open && <div class="word-detail"><WordStage word={word} revealed /><p>{word.kanji && <b>{word.kanji}</b>} {word.gloss}</p>
          <KeepNote word={word} />
          <button type="button" class="link" onClick={() => onReport(word)}>気になる点を残す</button></div>}
      </li>;
    })}</ul>
  </main>;
}
