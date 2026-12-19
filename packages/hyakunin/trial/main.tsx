import { render } from 'preact';
import type { Poem } from '../src/data/schema.ts';
import { Multiplayer } from '../src/karuta/Multiplayer.tsx';
import { takeBattleInvite } from '../src/karuta/multiplayer-local.ts';
import { DATASET } from '../../../services/karuta-battle/admission-policy.mjs';

const lines: Poem['ku'][] = [
  ['あさのかぜ', 'おかをこえて', 'そらひろく', 'はなのみちを', 'ゆっくりあるく'],
  ['つきのよる', 'みずのおとが', 'はしのした', 'こえをひそめて', 'ほしをかぞえる'],
  ['ゆきのもり', 'きのえだしろく', 'とりがとぶ', 'まどのむこうに', 'あかりがともる'],
];
const ids = ['a', 'b', 'c'];
const poems: Poem[] = lines.map((ku, index) => {
  const reading = { author: '', ku };
  return {
    poemId: ids[index], cardNo: index + 1, ku, text: ku.join(' '),
    kami: ku.slice(0, 3).join(' '), shimo: ku.slice(3).join(' '),
    author: { canonical: '', aliases: [], confirmed: false },
    dataVersion: 1, sourceRef: 'fiction-v1',
    reading: { modern: reading, historical: reading, status: 'review' },
  };
});

if (location.protocol === 'https:') {
  render(<Multiplayer endpoint={location.origin} poems={poems} roomCapacity={2} initialInvite={takeBattleInvite()}
    deck={{ ids, version: DATASET, cardIdForPrompt: (prompt) => prompt.replace(/^fiction-/, '') }} />, document.getElementById('app')!);
}
