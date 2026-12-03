import { isLevel, levels, type Attempt, type Level } from './engine.ts';

const roundsNeeded = 2;
const poemsNeeded = 6;
const percentNeeded = 80;

function completedRounds(attempts: readonly Attempt[]) {
  const grouped = new Map<string, Attempt[]>();
  for (const attempt of attempts) {
    if (attempt.level === undefined || attempt.rated !== true || attempt.studySupport?.eligible === false) continue;
    const group = grouped.get(attempt.roundId);
    if (group) {
      if (!group.some(row => row.id === attempt.id)) group.push(attempt);
    }
    else grouped.set(attempt.roundId, [attempt]);
  }
  return [...grouped.values()].flatMap(group => {
    group.sort((a, b) => a.ordinal - b.ordinal);
    const size = group.length;
    const first = group[0];
    const level = first.level!;
    const protocol = first.studySupport?.version ?? 0;
    if (first.roundSize !== size || !group.every((attempt, ordinal) => attempt.ordinal === ordinal &&
      attempt.roundSize === size && attempt.outcome !== 'aborted' && attempt.level === level && (attempt.studySupport?.version ?? 0) === protocol &&
      attempt.remaining === size - ordinal)) return [];
    return [{ level, protocol, attempts: group, last: group[size - 1] }];
  }).sort((a, b) => a.last.date.localeCompare(b.last.date) || a.last.roundId.localeCompare(b.last.roundId));
}

function assess(rounds: ReturnType<typeof completedRounds>) {
  const firstByPoem = new Map<string, Attempt>();
  const previousPoems = new Set<string>();
  for (const round of rounds) {
    for (const attempt of round.attempts) {
      if (attempt.remaining === 1) continue;
      if (!firstByPoem.has(attempt.poemId)) firstByPoem.set(attempt.poemId, attempt);
      if (round === rounds.at(-1)) previousPoems.add(attempt.poemId);
    }
  }
  const poems = firstByPoem.size;
  const correct = [...firstByPoem.values()].filter(attempt => attempt.firstCorrect &&
    (attempt.acquiredAt === 'upper' || attempt.acquiredAt === 'waiting')).length;
  return { rounds: rounds.length, poems, correct, previousPoems, roundsNeeded, poemsNeeded, percentNeeded,
    roundIds: rounds.map(round => round.last.roundId),
    passed: rounds.length === roundsNeeded && poems >= poemsNeeded && correct * 100 >= percentNeeded * poems };
}

export function promotionProgress(attempts: readonly Attempt[], level: Level, selectedProtocol?: number) {
  const rounds = completedRounds(attempts).filter(round => round.level === level);
  const protocol = selectedProtocol ?? rounds.at(-1)?.protocol ?? 0;
  return assess(rounds.filter(round => round.protocol === protocol).slice(-roundsNeeded));
}

export function difficultyAccess(attempts: readonly Attempt[]) {
  const rounds = completedRounds(attempts);
  const cleared = new Set<Level>();
  const previous = new Map<string, (typeof rounds)[number]>();
  const earlierRounds = new Map<string, (typeof rounds)[number]>();
  for (const round of rounds) {
    const key = round.level + ':' + round.protocol;
    const prior = previous.get(key);
    if (!cleared.has(round.level)) {
      const witness = round.last.clearedWith ? earlierRounds.get(round.last.clearedWith) : undefined;
      const verifiedWitness = witness?.level === round.level && witness.protocol === round.protocol ? witness : undefined;
      if ((prior && assess([prior, round]).passed) || (verifiedWitness && assess([verifiedWitness, round]).passed)) cleared.add(round.level);
    }
    previous.set(key, round);
    earlierRounds.set(round.last.roundId, round);
  }
  const next = levels.find(level => !cleared.has(level)) ?? 10;
  const limit = Math.min(next + 2, 10);
  if (!isLevel(limit)) throw new Error('Invalid difficulty limit.');
  return { next, limit, cleared };
}

export function latestLevel(attempts: readonly Attempt[]): Level | undefined {
  const { limit } = difficultyAccess(attempts);
  return completedRounds(attempts).filter(round => round.level <= limit).at(-1)?.level;
}
