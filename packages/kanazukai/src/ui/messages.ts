import type { Diagnosis } from '../domain/diagnose.ts';
import { ruleLabel } from './rule-copy.ts';

/** 誤答の理由を、次にすることが分かる短い文にする。理由が決まらないときは、憶測を書かない。 */
export function diagnosisText({ kind, rules }: Diagnosis): string {
  switch (kind) {
    case 'untouched': return 'まだもとの表記のままです。色の付いた字を直しましょう。';
    case 'remaining': return `あと少しです。${rules.map((ruleId) => `「${ruleLabel(ruleId)}」`).join('と')}が残っています。`;
    case 'small-kana': return 'あと少しです。小さく書く字があります。';
    case 'long-mark': return '読み方は合っています。「ー」を使わずに書きましょう。';
    case 'long-o': return 'あと少しです。のばす音を「う」ではなく「お」と書きます。';
    case 'over-du': return 'この語の「ぢ・づ」は、直さずに残します。';
    case 'over-ha': return rules.includes('H1-b') ? '2つの語が合わさった語です。後ろの語の頭は残します。' : '語の頭の「は・ひ・ふ・へ・ほ」は残します。';
    case 'unknown': return 'ちがいます。ヒントも使えます。';
  }
}
