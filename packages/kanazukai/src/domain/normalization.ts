export type GradingAction = 'button' | 'enter';

/** 採点用。歴史的表記の変換とは独立し、仕様表にある整形だけを行う。 */
export function normalizeForGrading(value: string): string {
  return toHiragana(value.normalize('NFC')).replace(/^[ \u3000]+|[ \u3000]+$/g, '');
}

/**
 * 変換中は、ボタンでも Enter でも採点を始めない。
 * 変換を確定する Enter は呼び出し側で除き、ここへは「変換中ではない Enter」だけを渡す（実装計画 §7.3 の再裁定）。
 */
export function shouldGrade(isComposing: boolean, action: GradingAction): boolean {
  return !isComposing && (action === 'button' || action === 'enter');
}

function toHiragana(value: string): string {
  return value.replace(/[ァ-ヶ]/g, (character) => String.fromCharCode(character.charCodeAt(0) - 0x60));
}
