import { useId } from 'preact/hooks';
import type { studyConditions } from './learning-policy.ts';
import './learning-milestone.css';

/** UI-only candidate, receives the owner's existing callbacks. */
export function ExamEntry({ remaining, onExam, onPractice }: {
  remaining: number; onExam: () => void; onPractice: () => void;
}) {
  const id = useId();
  if (remaining < 1) return null;
  return <section class="learning-milestone" aria-labelledby={id}>
    <h3 id={id}>仕上げの試験</h3>
    <p>合格まであと{remaining}首（条件を満たす取り方）</p>
    <ul class="learning-condition-list"><li>札の確認なし</li><li>暗記延長なし</li></ul>
    <button class="primary" type="button" onClick={onExam}>試験を受ける</button>
    <button type="button" onClick={onPractice}>練習する</button>
  </section>;
}

/** Conditions describe this attempt, not cumulative achievement. Unknown
 * legacy support facts are omitted. Clear/pass is supplied by the evaluator. */
export function LearningConditions({ conditions }: { conditions: ReturnType<typeof studyConditions> }) {
  const rows = [
    { label: '札の確認なし', met: conditions.noReview },
    { label: '暗記延長なし', met: conditions.noExtension },
  ].filter(row => row.met !== null);
  if (!rows.length) return null;
  return <ul class="learning-condition-list" aria-label="今回の確認条件">
    {rows.map(row => <li key={row.label} data-met={row.met || undefined}>
      <span aria-label={row.met ? '達成' : '未達成'}>{row.met ? '✓' : '○'}</span>{row.label}
    </li>)}
  </ul>;
}
