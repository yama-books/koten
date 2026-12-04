/** Shared fixed-slot renderer. Unrevealed characters never enter the DOM. */
type ReadingLinesProps = {
  lines: readonly (readonly string[])[];
  shown: number;
  settled?: number;
  showAnswer?: boolean;
  emphasize?: (offset: number) => boolean;
  animate?: boolean;
};
export function ReadingLines({ lines, shown, settled = 0, showAnswer = false,
  emphasize, animate = false }: ReadingLinesProps) {
  let position = 0;
  return <>{lines.map((line, index) => <span class="karuta-reading-line" key={index}>
    {line.map((unit, within) => {
      const offset = position++;
      const visible = showAnswer || offset < shown;
      return <span class="karuta-reading-cell" key={within} aria-hidden={visible ? undefined : true}>
        {visible && <span class="karuta-reading-char" data-emphasized={emphasize?.(offset) || undefined}
          data-settled={!animate || showAnswer || offset < settled || undefined}>{unit}</span>}
      </span>;
    })}
  </span>)}</>;
}

export function ReadingPrefixHint({ prefix, shown }: { prefix: string; shown: boolean }) {
  return <div class="karuta-level-hint">
    {shown && <p>決まり字 <strong>{prefix}</strong></p>}
  </div>;
}
