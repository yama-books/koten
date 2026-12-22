import poemsJson from '../data/generated/poems.json' with { type: 'json' };
import { parsePoems } from '../data/schema.ts';
import { makeCards, type Card } from './engine.ts';
import { readRecords } from './records.ts';
import { battlePoints } from './battle-points.ts';
import { readMissionEvents } from './tomofuda-records.ts';
import { jstDay } from './tomofuda-model.ts';
import { computeSupport, supportEvidences, type Evidence, type SupportComputation } from './support-evidence.ts';

/**
 * 端末内のかるた系の記録を読み、補助習熟度を求める（APP-007）。
 * 読めない器は空として扱う。補助が読めなくても、暗記の表示は従来どおり出る。
 */
let deck: ReadonlyMap<number, Card> | undefined;
function cardsByNumber(): ReadonlyMap<number, Card> {
  return deck ??= new Map(makeCards(parsePoems(poemsJson)).map(card => [card.poem.cardNo, card]));
}

export function cardForPoem(poemId: string): Card | undefined {
  return cardsByNumber().get(Number(poemId.replace(/^\D+/, '')));
}

export async function loadSupportEvidenceSnapshot(): Promise<{ evidences: Evidence[]; complete: boolean }> {
  const [records, missions] = await Promise.allSettled([readRecords(), readMissionEvents()]);
  const evidences = supportEvidences({
    practice: records.status === 'fulfilled' ? records.value.practice : [],
    recall: records.status === 'fulfilled' ? records.value.recall : [],
    missions: missions.status === 'fulfilled' ? missions.value : [],
    cards: cardsByNumber(),
  });
  return { evidences, complete: records.status === 'fulfilled' && missions.status === 'fulfilled' };
}

export async function loadSupportEvidences(): Promise<Evidence[]> {
  return (await loadSupportEvidenceSnapshot()).evidences;
}

export const todayJst = () => jstDay(new Date().toISOString());

export async function loadSupport(masteredText?: Readonly<Record<string, number>>): Promise<SupportComputation> {
  const today = todayJst();
  const [evidences, battles] = await Promise.all([loadSupportEvidences(),
    readRecords().then(({ battle, room }) => battlePoints(battle, room, today), () => 0)]);
  const support = computeSupport({ evidences, today, masteredText });
  // 対戦の分はポイントにだけ足す。習熟度（byPoem）には入れない。
  return { ...support, points: support.points + battles };
}
