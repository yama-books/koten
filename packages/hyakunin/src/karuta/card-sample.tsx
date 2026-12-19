import type { Card, Orientation } from './engine.ts';
import { cardImage } from './cards.ts';

export const orientationLabels: Record<Orientation, string> = { upright: '正位置', opposite: '上下', quarter: '四方向', free: 'バラバラ' };
export const roomOrientationLabels: Record<Orientation | 'random', string> = { ...orientationLabels, random: 'ランダム' };

export const sampleAngles: Record<Orientation, number[]> = {
  upright: [0, 0, 0], opposite: [0, 180, 0], quarter: [0, 90, 180], free: [-29, 51, 147],
};
/** The picture for 'random' mixes the other four. */
export const randomSampleAngles = [180, -29, 90];

/** A few small cards, turned or stacked, used as the picture of a setting. */
export function CardSample({ cards, images, angles, stack = false }: {
  cards: Card[]; images: boolean; angles: number[]; stack?: boolean;
}) {
  return <span class={stack ? 'karuta-card-sample karuta-card-sample--stack' : 'karuta-card-sample'} aria-hidden="true">
    {angles.map((angle, index) => {
      const card = cards[index];
      return <span class="karuta-sample-tile" key={index}
        style={{ '--angle': `${angle}deg`, '--layer': index }} data-fallback={!images || !card}>
        {images && card && <img src={cardImage(card)} alt="" loading="lazy" onError={event => {
          event.currentTarget.parentElement?.setAttribute('data-fallback', 'true');
        }} />}
      </span>;
    })}
  </span>;
}
