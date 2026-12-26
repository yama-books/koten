const catUrl = new URL('../../../../../assets/mascot/cat-mascot.webp', import.meta.url).href;

/** 百人一首練習帳と同じネコ。飾りなので、読み上げからは外す。 */
export function Cat({ place }: { place: 'home' | 'result' }) {
  return <img class={`cat cat--${place}`} src={catUrl} alt="" aria-hidden="true" width={256} height={256} />;
}
