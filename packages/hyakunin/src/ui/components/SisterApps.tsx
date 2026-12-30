import { MotionDetails } from '../motion/MotionDetails.tsx';

/** 同じ公開ページにある別のアプリ。行き先は、確認用の置き場所から開いても公開版になるよう絶対 URL で書く。 */
export const SISTER_APPS = [
  { name: '古典文法活用ノート', hint: '動詞や助動詞の活用を練習', url: 'https://yama-books.github.io/koten/conj/' },
  { name: '変体仮名メーカー', hint: '文字を変体仮名に変換', url: 'https://yama-books.github.io/koten/vintage-kana/' },
] as const;

/** ホームのいちばん下の「姉妹アプリ」。学習の入口を邪魔しないよう、閉じた 1 行で置く（2026-12-30 利用者指示）。 */
export function SisterApps() {
  return <MotionDetails class="sister-apps" summary="姉妹アプリ">
    <ul>
      {SISTER_APPS.map(app => <li key={app.url}>
        <a href={app.url} target="_blank" rel="noreferrer">
          <span class="sister-apps__name">{app.name}</span>
          <span class="sister-apps__hint">{app.hint}</span>
        </a>
      </li>)}
    </ul>
  </MotionDetails>;
}
