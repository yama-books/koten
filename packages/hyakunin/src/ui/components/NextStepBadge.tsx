import { useId, useState } from 'preact/hooks';
import { nextStepCopy, type NextStepInput, type NextStepCopy } from './next-step.ts';
import './next-step.css';

/** Shared compact disclosure for both result surfaces. No navigation or writes. */
export function NextStepBadge({ input, copy: explicitCopy, className = '' }: { input?: NextStepInput; copy?: NextStepCopy; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const copy = explicitCopy ?? nextStepCopy(input ?? {});
  if (!copy) return null;
  return <span class={`next-step${className ? ' ' + className : ''}`}>
    <button type="button" class="next-step__button" aria-expanded={open} aria-controls={id}
      onClick={() => setOpen(value => !value)}>
      <span class="next-step__pill">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 19h5v-5h5V9h5V5" /></svg>
        次の一歩
      </span>
    </button>
    <span id={id} class="next-step__bubble" hidden={!open}>
      <strong class="next-step__heading">{copy.heading}</strong>
      <span class="next-step__action">{copy.action}</span>
    </span>
  </span>;
}
