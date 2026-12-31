import { MotionDetails } from '../motion/MotionDetails.tsx';
import { AppsIcon } from './HeadingIcons.tsx';

/** 同じ公開ページにある別のアプリ。行き先は、確認用の置き場所から開いても公開版になるよう絶対 URL で書く。 */
export const SISTER_APPS = [
  { name: '古典文法活用ノート', hint: '活用表と見分け問題で練習できます', url: 'https://yama-books.github.io/koten/conj/', icon: new URL('./sister-icons/conj.webp', import.meta.url).href },
  { name: '変体仮名メーカー', hint: '今は失われたひらがなで遊べます', url: 'https://yama-books.github.io/koten/vintage-kana/', icon: new URL('./sister-icons/vintage-kana.webp', import.meta.url).href },
] as const;

/** ホームのいちばん下の「姉妹アプリ」。学習の入口を邪魔しないよう、閉じた 1 行で置く（2026-12-30 利用者指示）。
 * 開くと、角丸のアイコンの横に、太字の名前と 1 行の解説を出す（2026-12-31 利用者指示）。アイコンは各アプリのホーム画面用の絵を縮めたもの。 */
export function SisterApps() {
  return <MotionDetails class="sister-apps" summary={<span class="heading-with-icon"><AppsIcon />姉妹アプリ</span>}>
    <ul>
      {SISTER_APPS.map(app => <li key={app.url}>
        <a href={app.url} target="_blank" rel="noreferrer">
          <img class="sister-apps__icon" src={app.icon} alt="" width="52" height="52" loading="lazy" decoding="async" />
          <span class="sister-apps__text">
            <span class="sister-apps__name">{app.name}</span>
            <span class="sister-apps__hint">{app.hint}</span>
          </span>
        </a>
      </li>)}
    </ul>
  </MotionDetails>;
}
