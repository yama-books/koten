import { useRef } from 'preact/hooks';
import { MotionDetails } from '../motion/MotionDetails.tsx';

/*
 * How to add the page to the home screen, step by step, with the place to press circled.
 * The pictures are the owner's iPhone Chrome screens, shared with something-cat (2026-12-26 利用者指示).
 */
type Shot = { src: string; width: number; height: number; alt: string; large?: string };
const picture = (name: string) => new URL(`./install-steps/${name}.webp`, import.meta.url).href;
const SHARE_BAR: Shot = { src: picture('home-share'), width: 780, height: 115, alt: '画面の左上、アドレスの左にある共有ボタンに丸がついた画像' };
const SHARE_ICON: Shot = { src: picture('home-share-icon'), width: 128, height: 128, alt: '共有ボタンの絵。四角から上向きの矢印が出ている' };
const SHARE_MORE: Shot = { src: picture('home-more'), width: 1100, height: 370, alt: '右端にある「表示を増やす」に丸がついた画像', large: picture('home-more') };
const SHARE_LIST: Shot = { src: picture('home-ios'), width: 780, height: 272, alt: '一覧の下のほうにある「ホーム画面に追加」に丸がついた画像', large: picture('home-ios-large') };
const MORE = '出てきた画面で「表示を増やす」を押します。';
const LIST = '下へ動かして、「ホーム画面に追加」を押します。';
const ADD = '「追加」を押します。「Webアプリとして開く」が出ているときは、オンのままにします。';

type Step = [text: string, shot?: Shot];
export type InstallPlatform = 'ios' | 'ios-chrome' | 'android' | 'other';
const STEPS: Record<Exclude<InstallPlatform, 'other'>, Step[]> = {
  'ios-chrome': [['左上の共有ボタンを押します。', SHARE_BAR], [MORE, SHARE_MORE], [LIST, SHARE_LIST], [ADD]],
  ios: [['このボタンを押します。見えないときは、「…」を押すと「共有」があります。', SHARE_ICON], [MORE, SHARE_MORE], [LIST, SHARE_LIST], [ADD]],
  android: [['Chrome の右上の「︙」を押します。'], ['「ホーム画面に追加」を押します。'], ['「インストール」か「追加」を押します。']],
};

/** iPadOS Safari calls itself a Mac, so a touch screen tells them apart. */
export function installPlatform(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): InstallPlatform {
  const ua = nav.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)) return /CriOS\//.test(ua) ? 'ios-chrome' : 'ios';
  return /Android/.test(ua) ? 'android' : 'other';
}

function ShotImage({ shot }: { shot: Shot }) {
  const viewer = useRef<HTMLDialogElement>(null);
  const image = <img src={shot.src} width={shot.width} height={shot.height} alt={shot.alt} loading="lazy" decoding="async" />;
  if (!shot.large) return <span class={shot.width < 200 ? 'install-steps__icon' : 'install-steps__shot'}>{image}</span>;
  return <>
    <button type="button" class="install-steps__shot" onClick={() => viewer.current?.showModal?.()}>{image}<span>押すと大きくなります</span></button>
    <dialog ref={viewer} class="install-steps__viewer" onClick={() => viewer.current?.close()}>
      <button type="button" aria-label="大きい画像を閉じる"><img src={shot.large} alt={shot.alt} /></button>
    </dialog>
  </>;
}

/** The numbered steps for this browser, folded under one line; nothing where no steps fit. */
export function InstallSteps({ platform = installPlatform(), summary = 'やり方を見る' }: { platform?: InstallPlatform; summary?: string }) {
  if (platform === 'other') return null;
  return <MotionDetails class="install-steps" summary={summary}>
    <ol>{STEPS[platform].map(([text, shot]) => <li key={text}>{text}{shot && <ShotImage shot={shot} />}</li>)}</ol>
  </MotionDetails>;
}
