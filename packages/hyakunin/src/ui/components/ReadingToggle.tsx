import type { UserSettings } from '@koten/shared/domain/event';
import { useState } from 'preact/hooks';

type Props = { value: UserSettings['reading']; onChange: (value: UserSettings['reading']) => void; showState?: boolean; compact?: boolean; firstHint?: boolean };

/** 初めての人にだけ「タップで表記を変更できます」の吹き出しを出す。一度押すか吹き出しを押したら、この端末では出さない。 */
const HINT_KEY = 'hyakunin:hint-reading-toggle';
function hintSeen() { try { return window.localStorage?.getItem(HINT_KEY) === '1'; } catch { return true; } }
function rememberHint() { try { window.localStorage?.setItem(HINT_KEY, '1'); } catch { /* 覚えられなくても続ける */ } }

/**
 * `showState` は**原文のときも状態行を出す**指定（発注076 §3）。行が消えると切替ボタンが
 * 上の罫線へ寄り、押す場所が表示ごとに動く。既定は false のままで、ホームの見え方は変えない。
 */
export function ReadingToggle({ value, onChange, showState = false, compact = false, firstHint = false }: Props) {
  const [hint, setHint] = useState(() => compact && firstHint && !hintSeen());
  const dismiss = () => { if (hint) { setHint(false); rememberHint(); } };
  // 押すたびに a / b を入れ替えて、ぷよぷよの動きを毎回始めから流す。
  const [puyo, setPuyo] = useState<'a' | 'b' | undefined>(undefined);
  const next = value === 'no-ruby' ? 'historical' : value === 'historical' ? 'modern' : 'no-ruby';
  const label = value === 'no-ruby' ? '読みを確認する' : value === 'historical' ? '現代仮名遣いで見る' : '原文に戻す';
  const current = value === 'historical' ? '歴史的仮名遣いを表示中' : value === 'modern' ? '現代仮名遣いを表示中' : showState ? '原文を表示中' : '';
  /** 暗記画面用の小型表示（2026-12-01 採用候補）。「表記」の横に今の表示を出し、押すと 原文→歴史的仮名遣い→現代仮名遣い の順に替わる。 */
  if (compact) {
    const now = value === 'historical' ? '歴史的仮名遣い' : value === 'modern' ? '現代仮名遣い' : '原文';
    return <span class="reading-control"><small class="reading-state" aria-live="polite">{current}</small><button class="reading-toggle chip-toggle" type="button" aria-label={`表記を切り替える（今は${now}）`} data-state={value} data-puyo={puyo} onClick={() => { dismiss(); setPuyo(old => old === 'a' ? 'b' : 'a'); onChange(next); }}>{/* 「表記」の語は今の書き方に合わせて替える（2026-12-03 利用者指示）。 */}<span class="chip-toggle__kind">{value === 'no-ruby' ? '漢字かな' : 'かな'}</span><span class="chip-toggle__state">{now}
      {/* 案内は「原文」などの札の真上に出し、吹き出しの口を札の中央に向ける（2026-12-03 利用者指示）。 */}
      {hint && <span class="reading-hint" aria-hidden="true"><span>タップで表記を変更できます</span></span>}</span></button></span>;
  }
  return <span class="reading-control">{current && <small class="reading-state" aria-live="polite">{current}</small>}<button class="reading-toggle" type="button" onClick={() => onChange(next)}>{label}</button></span>;
}
