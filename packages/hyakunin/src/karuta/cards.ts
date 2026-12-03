import type { Card, Round } from './engine.ts';

export const imageCardsEnabled = import.meta.env?.VITE_HYAKUNIN_KARUTA_IMAGES === '1';
export const imageSource = 'https://100poem.blog.fc2.com/blog-entry-10.html';

export function cardImage(card: Card): string {
  return `${import.meta.env.BASE_URL}karuta/f1s1_${String(card.poem.cardNo).padStart(3, '0')}.jpg`;
}

function loadImage(url: string): Promise<void> {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => {
    if (image.naturalWidth !== 195 || image.naturalHeight !== 265) throw new Error('Invalid card size.');
  });
}

export function prepareCards(round: Round, useImages: boolean): Promise<void> {
  return prepareCardSet(round.slots.map(({ card }) => card), useImages);
}

/** 札の組を盤より前に読み込む（ミッションの開始・再開で、再開情報を置き換える前に使う）。 */
export async function prepareCardSet(cards: readonly Card[], useImages: boolean): Promise<void> {
  let timer = 0;
  const displayedText = cards.flatMap(card =>
    useImages ? card.lines.flat() : [...card.lines.flat(), ...card.fudaLines]).join('');
  const fontsReady = document.fonts?.load('600 1em "Klee One"', displayedText);
  try {
    await Promise.race([
      Promise.all([
        fontsReady,
        ...(useImages ? cards.map(card => loadImage(cardImage(card))) : []),
      ]),
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('The card board took too long to load.')), 8000);
      }),
    ]);
  } finally { clearTimeout(timer); }
}
