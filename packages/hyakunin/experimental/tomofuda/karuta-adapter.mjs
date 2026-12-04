import { makeCards } from '../../src/karuta/engine.ts';
import { buildCatalog } from './core.mjs';

export const READING_VERSION = 'karuta-comparison-1';

/** Feed the mission catalog the exact display and comparison units used by karuta. */
export function buildKarutaCatalog(poems) {
  const cards = makeCards(poems);
  const catalog = buildCatalog(cards.map(card => {
    const displayTokens = card.lines.flat();
    return {
      id: card.poem.poemId,
      no: card.poem.cardNo,
      reading: displayTokens.join(''),
      displayTokens,
      comparisonTokens: card.reading,
      kimariji: card.prefix,
    };
  }), { readingVersion: READING_VERSION });
  for (const card of cards) {
    if (catalog.byId.get(card.poem.poemId).fixedLength !== card.length) {
      throw new Error(`Karuta and mission lengths differ: ${card.poem.poemId}`);
    }
  }
  return catalog;
}
