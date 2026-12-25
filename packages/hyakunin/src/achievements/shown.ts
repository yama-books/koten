import type { ShownTitle } from '../../../../services/karuta-battle/banzuke.mjs';
import type { PublishedQuestion } from '../data/question-schema.ts';
import type { ApplicationPort } from '../ui/adapters/indexeddb-port.ts';
import { loadAchievementSnapshot } from './load.ts';
import { earnedAchievements, parseMaster, type Tier } from './model.ts';
import masterJson from './master.generated.json' with { type: 'json' };

const master = parseMaster(masterJson);
const STEP: Record<Tier, number> = { none: 0, bronze: 1, silver: 2, gold: 3, goldPlus: 4 };

/**
 * The learning titles this device has earned, as [title id, step], for its row on the battle ranking (2026-12-26 利用者指示).
 * Only the title and its step leave the device: no count, mastery or point. Undefined when the questions are not loaded,
 * so a short list never replaces what was sent before.
 */
export async function shownTitles(port: Pick<ApplicationPort, 'listEvents'>, questions: readonly PublishedQuestion[], karutaEnabled: boolean): Promise<readonly ShownTitle[] | undefined> {
  if (!questions.length || !master.tags.length) return undefined;
  const { rows } = await loadAchievementSnapshot(port, questions, master, karutaEnabled);
  return earnedAchievements(rows).map(({ tagId, tier }) => [tagId, STEP[tier]] as const);
}
