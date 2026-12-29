import { useEffect, useRef, useState } from 'preact/hooks';
import type { Word } from '../../data/schema.ts';
import { diagnose, isCorrect, type Diagnosis } from '../../domain/diagnose.ts';
import { shouldGrade, type GradingAction } from '../../domain/normalization.ts';
import { hintStepsFor, type HintStep } from '../../domain/practice.ts';
import { REASON_TEXT, type WordState } from '../../domain/recommend.ts';
import { KeepNote } from '../components/KeepNote.tsx';
import { WordStage } from '../components/WordStage.tsx';
import { diagnosisText } from '../messages.ts';
import { KEEP_RULES, RULE_COPY, ruleLabel } from '../rule-copy.ts';

const maruUrl = new URL('../../../../../assets/feedback/correct-maru-cutout.webp', import.meta.url).href;
/** 答えた直後の二度押しで、答えの画面を飛ばさないための待ち時間。 */
const DOUBLE_TAP_MS = 400;

export type AnswerRecord = Readonly<{ word: Word; hintsUsed: number; repeat: boolean }>
  & (Readonly<{ result: 'correct' | 'viewed' }> | Readonly<{ result: 'incorrect'; diagnosis: Diagnosis }>);
type Props = Readonly<{
  queue: readonly WordState[]; firstTime: boolean;
  onAnswer: (record: AnswerRecord) => Promise<boolean>; onFinish: () => void; onQuit: () => void; onReport: (word: Word) => void;
}>;
type Phase = Readonly<{ kind: 'asking' }> | Readonly<{ kind: 'wrong'; diagnosis: Diagnosis }> | Readonly<{ kind: 'done'; result: 'correct' | 'viewed' }>;

const HINT_NAMES: Readonly<Record<HintStep, string>> = { gloss: '意味', kanji: '漢字', rule: '規則' };

export function Practice({ queue, firstTime, onAnswer, onFinish, onQuit, onReport }: Props) {
  const [index, setIndex] = useState(0);
  const [text, setText] = useState('');
  const [hintsUsed, setHintsUsed] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: 'asking' });
  const [saveFailed, setSaveFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  /** 変換中に「答える」が押されたとき、確定を待って採点する。 */
  const waiting = useRef(false);
  const submitRef = useRef<(action: GradingAction) => void>(() => {});
  const doneAt = useRef(0);
  const { word, reason } = queue[index]!;
  const hints = hintStepsFor(word);
  const done = phase.kind === 'done';
  // 直さずに残す規則は、一般的な説明ではなく、その語の理由（KeepNote）で示す。
  const changing = word.rules.filter((ruleId) => !KEEP_RULES.includes(ruleId));

  useEffect(() => {
    const field = input.current!;
    field.focus({ preventScroll: true });
    // Preact は onCompositionStart を「CompositionStart」という名前で登録し、合図が届かない。直接登録する。
    const onStart = () => { composing.current = true; };
    const onEnd = () => {
      composing.current = false;
      if (!waiting.current) return;
      waiting.current = false;
      submitRef.current('button');
    };
    field.addEventListener('compositionstart', onStart);
    field.addEventListener('compositionend', onEnd);
    return () => { field.removeEventListener('compositionstart', onStart); field.removeEventListener('compositionend', onEnd); };
  }, []);

  async function record(entry: AnswerRecord) { setSaveFailed(!await onAnswer(entry)); }

  function finishWord(result: 'correct' | 'viewed') {
    doneAt.current = Date.now();
    setPhase({ kind: 'done', result });
    setAttempts((count) => count + 1);
    void record({ word, hintsUsed, repeat: attempts > 0, result });
  }

  function submit(action: GradingAction) {
    if (done) { next(); return; }
    // 入力欄の値を直接読む。変換の確定直後は、画面の状態がまだ追いついていないことがある。
    const answer = input.current?.value ?? text;
    if (!shouldGrade(composing.current, action)) { waiting.current = composing.current && action === 'button'; return; }
    if (answer.trim() === '') { input.current?.focus(); return; }
    if (isCorrect(word, answer)) { finishWord('correct'); return; }
    const diagnosis = diagnose(word, answer);
    setPhase({ kind: 'wrong', diagnosis });
    setAttempts((count) => count + 1);
    void record({ word, hintsUsed, repeat: attempts > 0, result: 'incorrect', diagnosis });
    input.current?.focus();
  }

  submitRef.current = submit;

  function next() {
    if (Date.now() - doneAt.current < DOUBLE_TAP_MS) return;
    if (index + 1 >= queue.length) { onFinish(); return; }
    setIndex(index + 1); setText(''); setHintsUsed(0); setAttempts(0); setPhase({ kind: 'asking' }); setSaveFailed(false);
    input.current?.focus({ preventScroll: true });
  }

  function hint() {
    if (hintsUsed >= hints.length) { finishWord('viewed'); return; }
    setHintsUsed(hintsUsed + 1);
    input.current?.focus({ preventScroll: true });
  }

  function onKeyDown(event: KeyboardEvent) {
    // 変換を確定する Enter は送信に使わない。229 は、確定の直後に変換中の印を外すブラウザーのための確認である。
    if (event.key !== 'Enter' || event.repeat || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    submit('enter');
  }

  const opened = hints.slice(0, hintsUsed);
  const pointed = phase.kind === 'wrong' ? phase.diagnosis.rules : [];
  return <main class="page practice">
    <header class="practice__bar">
      <button type="button" class="icon-button" aria-label="練習をやめてホームへ戻る" onClick={onQuit}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      <ol class="dots" aria-hidden="true">{queue.map(({ word: item }, position) => <li key={item.id} class={position < index || (position === index && done) ? 'is-done' : position === index ? 'is-now' : undefined} />)}</ol>
      <p class="practice__count"><span class="visually-hidden">{queue.length}問中</span>{index + 1}<span class="visually-hidden">問目</span></p>
    </header>

    <section class={`stage stage--${phase.kind}`} aria-label="問題">
      <h1 class="stage__lead">{done ? REVEALED_LEAD[phase.result] : '現代仮名遣いに直しましょう'}</h1>
      <WordStage key={word.id} word={word} revealed={done} pointed={pointed} />
      {done && phase.result === 'correct' && <img class="stage__maru" src={maruUrl} alt="" aria-hidden="true" />}
    </section>

    <p class={`message message--${phase.kind}`} role="status" aria-live="polite">{phase.kind === 'wrong' ? diagnosisText(phase.diagnosis) : done ? '' : attempts === 0 && hintsUsed === 0 ? REASON_TEXT[reason] : ''}</p>

    <div class={done ? 'answer is-done' : 'answer'}>
      <label class="visually-hidden" for="answer">現代仮名遣いの答え</label>
      <input id="answer" ref={input} class="answer__input" type="text" lang="ja" inputMode="text" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellcheck={false}
        enterKeyHint={done ? 'next' : 'send'} placeholder={done ? '' : 'ひらがなで'} value={text} aria-invalid={phase.kind === 'wrong'}
        onInput={(event) => { if (done) event.currentTarget.value = text; else setText(event.currentTarget.value); }} onKeyDown={onKeyDown} />
      <div class="answer__buttons">
        {!done && <button type="button" class="button" onClick={hint}>{hintsUsed < hints.length ? `ヒント：${HINT_NAMES[hints[hintsUsed]!]}` : '答えを見る'}</button>}
        <button type="button" class="button button--primary" onClick={() => submit('button')}>{done ? (index + 1 < queue.length ? 'つぎへ' : '結果を見る') : '答える'}</button>
      </div>
      {firstTime && index === 0 && !done && <p class="tip">漢字に変換せず、ひらがなのまま送れます。</p>}
    </div>

    {!done && opened.length > 0 && <dl class="hints">{opened.map((step) => <div key={step}><dt>{HINT_NAMES[step]}</dt>
      <dd>{step === 'gloss' ? word.gloss : step === 'kanji' ? word.kanji : word.rules.map((ruleId) => <span key={ruleId} class="rule-chip">{ruleLabel(ruleId)}</span>)}</dd></div>)}</dl>}

    {done && <section class="explain" aria-label="解説">
      <p class="explain__gloss">{word.kanji && <b>{word.kanji}</b>}{word.gloss}</p>
      {changing.length > 0 && <ul>{changing.map((ruleId) => <li key={ruleId}>{RULE_COPY[ruleId]?.text}</li>)}</ul>}
      <KeepNote word={word} />
      <button type="button" class="link" onClick={() => onReport(word)}>気になる点を残す</button>
    </section>}
    {saveFailed && <p class="notice" role="alert">この答えを保存できませんでした。「記録」の画面から、これまでの記録を書き出しておくと安心です。</p>}
  </main>;
}

const REVEALED_LEAD = { correct: '正解です', viewed: '答えはこちらです' } as const;
