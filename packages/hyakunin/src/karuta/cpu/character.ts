import type { Card } from '../engine.ts';
import rawCharacters from './characters.json' with { type: 'json' };
import rawTags from './tags.json' with { type: 'json' };
import { clampLevel, cpuLevels, cpuWaits, type CpuLevel, type Wait } from './strength.ts';

/**
 * CPU personalities for APP-007. A character only shapes *how* the CPU plays (when it is quick, when it
 * slips, which cards it likes); its overall strength is set by the chosen step and kept there by
 * calibrating each game against a plain opponent of the same step. Card groups here are rough
 * tendencies for play only; they are never shown as teaching facts.
 */
export type Band = 'low' | 'mid' | 'high' | 'all';
export type Traits = {
  /** Reaction-time factor (<1 quicker). */ sp?: number;
  /** Factor on letting a card pass. */ ms?: number;
  /** Factor on touching a wrong card. */ fs?: number;
  /** Spread of reaction times (0.25 is plain). */ va?: number;
  /** Quicker after each card it takes. */ mo?: number;
  /** Slower after its own slip or the player's take (negative: it steadies instead). */ ti?: number;
  /** Slower in the first third (negative: quicker). */ wa?: number;
  /** Slower in the second half. */ fa?: number;
  /** Quicker on the last cards. */ la?: number;
  /** Quicker when behind. */ cl?: number;
  /** Slower when ahead (negative: quicker). */ ea?: number;
  /** Quicker in a close finish (negative: stiffens). */ cs?: number;
  /** Follows the player's pace. */ mi?: number;
  /** Time of day it likes. */ ch?: 'morning' | 'night' | 'dusk' | 'midnight';
  /** Day-to-day mood swing, and its lean. */ md?: number; mb?: number;
  /** Chance of a correct early read. */ an?: number;
  /** Chance of a sudden very quick take. */ bu?: number;
  /** Chance of going blank for a few cards. */ bo?: number;
  /** Prefers cards near where it last looked. */ sc?: number;
  /** How much the memorizing time helps. */ me?: number;
};
export type CpuCharacter = {
  id: string; n: string; w: string; b: Band; r: 0 | 1 | 2 | 3;
  t?: Traits; l?: [string, number][]; c?: string; o?: 1;
  /** The strongest of all: its strength is not evened out against its step. */ x?: 1;
};
export const characters = rawCharacters as CpuCharacter[];
export const CHARACTER_VERSION = 1;
const tagTable = rawTags as Record<string, string[]>;
const tagged = new Map(Object.entries(tagTable).map(([tag, ids]) => [tag, new Set(ids)]));
export const characterById = new Map(characters.map(c => [c.id, c]));

// ---- randomness -----------------------------------------------------------------------------
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (text: string) => { let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619); return h >>> 0; };

// ---- choosing who plays -------------------------------------------------------------------------
export const bandOf = (level: number): Exclude<Band, 'all'> => level <= 3 ? 'low' : level <= 6 ? 'mid' : 'high';
const rarityShare = [70, 22, 7, 1];
export type Intrusion = 'up' | 'down';
export type ChoiceContext = {
  level: CpuLevel; random: () => number; intrusions: boolean;
  /** Characters met in the last few games. */ recent?: readonly string[];
  /** Card numbers in play when the player narrowed the range; undefined for all 100. */ range?: readonly number[];
  /** A theme the player chose (tag name), when there is one. */ theme?: string;
  hasRecords?: boolean;
};
export type Choice = { character: CpuCharacter; level: CpuLevel; intrusion?: Intrusion };

function conditionMet(cond: string, ctx: ChoiceContext, level: number, intrusion?: Intrusion): boolean {
  if (cond === 'intrude:up') return intrusion === 'up';
  if (cond === 'intrude:down') return intrusion === 'down';
  if (cond === 'level:10') return level === 10;
  if (cond === 'level:8-10') return level >= 8;
  if (cond === 'records') return ctx.hasRecords === true;
  if (cond === 'range') return ctx.range !== undefined;
  const span = cond.match(/^range:(\d+)-(\d+)$/);
  if (span) return ctx.range !== undefined && ctx.range.some(n => n >= Number(span[1]) && n <= Number(span[2]));
  if (cond.startsWith('theme:')) return ctx.theme === cond.slice(6);
  return false;
}

/** Weights for every character that may appear; the conditioned ones share about a tenth when they qualify. */
export function characterWeights(ctx: ChoiceContext, level: number, intrusion?: Intrusion): Map<CpuCharacter, number> {
  const band = bandOf(level);
  const open = characters.filter(c => (c.b === band || c.b === 'all') && !c.c);
  const special = characters.filter(c => c.c && conditionMet(c.c, ctx, level, intrusion) && (c.b === band || c.b === 'all' || c.c.startsWith('intrude:')));
  const counts = [0, 0, 0, 0];
  for (const c of open) counts[c.r]++;
  const weights = new Map<CpuCharacter, number>();
  const recent = new Set(ctx.recent ?? []);
  for (const c of open) weights.set(c, (rarityShare[c.r] / counts[c.r]) * (recent.has(c.id) ? 0.2 : 1));
  const total = [...weights.values()].reduce((a, b) => a + b, 0);
  if (special.length) {
    const share = total * (intrusion ? 0.3 : 0.1) / (intrusion ? 0.7 : 0.9);
    const sum = special.reduce((a, c) => a + rarityShare[c.r], 0);
    for (const c of special) weights.set(c, share * rarityShare[c.r] / sum * (recent.has(c.id) ? 0.2 : 1));
  }
  // No one takes more than a fifth of the draws, so randomness always remains.
  const all = [...weights.values()].reduce((a, b) => a + b, 0);
  for (const [c, w] of weights) if (w > all * 0.2) weights.set(c, all * 0.2);
  return weights;
}

export function chooseCharacter(ctx: ChoiceContext): Choice {
  const { random } = ctx;
  let level: CpuLevel = ctx.level;
  let intrusion: Intrusion | undefined;
  if (ctx.intrusions) {
    const roll = random();
    if (roll < 0.03 && ctx.level < 10) { intrusion = 'up'; level = clampLevel(ctx.level + 2 + Math.floor(random() * 2)); }
    else if (roll < 0.05 && ctx.level > 1) { intrusion = 'down'; level = clampLevel(ctx.level - 2 - Math.floor(random() * 2)); }
  }
  const weights = characterWeights(ctx, level, intrusion);
  let pick = random() * [...weights.values()].reduce((a, b) => a + b, 0);
  for (const [character, w] of weights) { pick -= w; if (pick <= 0) return { character, level, ...(intrusion && { intrusion }) }; }
  return { character: [...weights.keys()][0], level, ...(intrusion && { intrusion }) };
}

// ---- how a character plays one card ----------------------------------------------------------
export type MindOptions = {
  unitMs: number; memorize: number; hour: number; day: string;
  /** Cards the player is good at, from the records (for characters that go after them). */
  playerStrong?: ReadonlySet<string>;
  restricted?: boolean;
  /** Set when the lower verse is read as well: the pause before it. Easy steps then wait for it. */
  lowerPauseMs?: number;
  /** CPUs at the table. The quickest takes the card, so each goes early less often to keep the table at the step's share. */
  seats?: number;
};
const upperShare = (wait: Wait, seats = 1) => 1 - Math.pow(1 - wait.upper, 1 / seats);
/** The slowest a waiting CPU takes a card once the whole poem has been read. */
export const AFTER_POEM_MS = 2000;
/** When the lower verse starts and ends, from the start of the reading. */
export const lowerSpan = (card: Card, unitMs: number, pauseMs: number) => {
  const start = card.lines.flat().length * unitMs + pauseMs;
  return { start, end: start + card.lowerLength * unitMs };
};
/** The moment a waiting CPU takes a card: within the lower verse, or after it. `m` is its pace (1 is plain). */
function waitedTake(wait: Wait, card: Card, opts: MindOptions, late: boolean, m: number, roll: number): number {
  const { start, end } = lowerSpan(card, opts.unitMs, opts.lowerPauseMs!);
  if (late) return end + Math.min(AFTER_POEM_MS, (300 + 1200 * roll) * m);
  const at = Math.min(1, (wait.from + (wait.to - wait.from) * roll) * m);
  return Math.max(start + opts.unitMs, start + (end - start) * at);
}
export type CardTurn = { index: number; total: number; mine: number; theirs: number };
export type CardPlan = { takeAt: number | null; faultAt: number | null };

export function matchesTag(tag: string, card: Card, slot: number, board: readonly Card[], oshi: ReadonlySet<string>, opts: MindOptions): boolean {
  const id = card.poem.poemId;
  if (tag.startsWith('text:')) return card.poem.text.includes(tag.slice(5));
  if (tag.startsWith('kima:')) return card.length === Number(tag.slice(5));
  if (tag.startsWith('no:')) { const [a, b] = tag.slice(3).split('-').map(Number); return card.poem.cardNo >= a && card.poem.cardNo <= b; }
  if (tag === 'aux' || tag === 'ret') return [...tagged].some(([name, ids]) => name.startsWith(tag + '.') && ids.has(id));
  if (tag === 'author.hoshi') return card.poem.author.canonical.includes('法師');
  if (tag === 'tomo') return board.some(other => other !== card && other.reading[0] === card.reading[0]);
  if (tag === 'oshi') return oshi.has(id);
  if (tag === 'player.strong') return opts.playerStrong?.has(id) ?? false;
  if (tag === 'range') return opts.restricted === true;
  if (tag === 'pos:far') return slot < board.length / 3;
  if (tag === 'pos:near') return slot >= board.length * 2 / 3;
  if (tag === 'pos:edge') return slot % 5 === 0 || slot % 5 === 4;
  return tagged.get(tag)?.has(id) ?? false;
}

const chronoFactor = (kind: Traits['ch'], hour: number) => {
  if (!kind) return 1;
  const inside = kind === 'morning' ? hour >= 5 && hour < 11 : kind === 'night' ? hour >= 21 || hour < 4
    : kind === 'dusk' ? hour >= 16 && hour < 19 : hour >= 0 && hour < 4;
  return inside ? 0.92 : 1.04;
};

/** One game's CPU: state moves with each card. `k` scales its reaction time to the step's strength. */
export class CpuMind {
  readonly traits: Traits;
  private readonly likes: Map<string, number>;
  private readonly random: () => number;
  private streak = 0;
  private tilt = 0;
  private blank = 0;
  private lastOpponent: number | null = null;
  private readonly mood: number;
  readonly character: CpuCharacter;
  readonly level: CpuLevel;
  readonly opts: MindOptions;
  readonly k: number;
  constructor(character: CpuCharacter, level: CpuLevel, board: readonly Card[], seed: number, opts: MindOptions, k = 1) {
    this.character = character; this.level = level; this.opts = opts; this.k = k;
    this.traits = character.t ?? {};
    this.random = seeded(seed);
    const pick = seeded(seed ^ 0x9e3779b9);
    const oshi = new Set([...board].sort(() => pick() - 0.5).slice(0, 3).map(c => c.poem.poemId));
    this.likes = new Map(board.map((card, slot) => {
      let m = 1;
      for (const [tag, factor] of character.l ?? []) if (matchesTag(tag, card, slot, board, oshi, opts)) m *= factor;
      return [card.poem.poemId, m];
    }));
    const t = this.traits;
    const dayRoll = seeded(hash(opts.day + character.id))();
    this.mood = 1 + (t.md ?? 0) * (dayRoll - 0.5) * 2 + (t.mb ?? 0);
  }

  plan(card: Card, turn: CardTurn): CardPlan {
    const t = this.traits, r = this.random, params = cpuLevels[this.level], unit = this.opts.unitMs;
    const like = this.likes.get(card.poem.poemId) ?? 1;
    const read = card.length * unit;
    // Going blank for a few cards.
    if (this.blank > 0) { this.blank--; r(); r(); r(); return { takeAt: null, faultAt: null }; }
    if (t.bo && r() < t.bo) { this.blank = 2; r(); r(); return { takeAt: null, faultAt: null }; }
    // Touching a wrong card first: this card is then out of the CPU's reach.
    const faultRoll = r();
    if (faultRoll < params.faultRate * (t.fs ?? 1) * (like > 1 ? like : 1)) {
      return { takeAt: null, faultAt: Math.max(unit, read - unit + r() * params.delayMs * 0.4) };
    }
    if (r() < Math.min(0.95, params.missRate * (t.ms ?? 1) * (like > 1 ? like : 1))) return { takeAt: null, faultAt: null };
    const p = turn.total > 1 ? turn.index / (turn.total - 1) : 0;
    const remaining = turn.total - turn.index;
    let m = this.k * (t.sp ?? 1) * like * this.mood * chronoFactor(t.ch, this.opts.hour);
    m *= Math.pow(1 - (t.mo ?? 0), Math.min(this.streak, 3));
    m *= 1 + (t.ti ?? 0) * this.tilt;
    if (t.wa) m *= 1 + t.wa * Math.max(0, 1 - p * 3);
    if (t.fa) m *= 1 + t.fa * Math.max(0, (p - 0.5) * 2);
    if (t.la && remaining <= 4) m *= 1 - t.la;
    if (turn.theirs < turn.mine && t.cl) m *= 1 - t.cl;
    if (turn.theirs > turn.mine && t.ea) m *= 1 + t.ea;
    if (t.cs && p > 0.5 && Math.abs(turn.mine - turn.theirs) <= 1) m *= 1 - t.cs;
    if (t.me) m *= 1 - t.me * Math.max(-1, Math.min(1, (this.opts.memorize - 15) / 45));
    const spread = t.va ?? 0.25;
    let delay = params.delayMs * m * Math.max(0.15, 1 - spread + 2 * spread * r());
    const wait = this.opts.lowerPauseMs === undefined ? undefined : cpuWaits[this.level];
    if (wait) {
      const part = r();
      if (part >= upperShare(wait, this.opts.seats)) return { takeAt: waitedTake(wait, card, this.opts, part >= 1 - wait.end, m, r()), faultAt: null };
    }
    if (t.mi && this.lastOpponent !== null) delay = delay * (1 - t.mi) + this.lastOpponent * t.mi;
    if (t.bu && r() < t.bu) delay *= 0.3;
    if (t.an && r() < t.an) return { takeAt: Math.max(unit, read - unit * 0.5), faultAt: null };
    return { takeAt: read + Math.max(60, delay), faultAt: null };
  }

  /** What happened on the card: who took it, whether the CPU slipped, and how long after the deciding syllable the player took. */
  observe(winner: 'cpu' | 'me' | 'none', cpuFault: boolean, playerAfterMs: number | null) {
    if (winner === 'cpu') { this.streak++; this.tilt *= 0.5; }
    else { this.streak = 0; this.tilt = winner === 'me' || cpuFault ? 1 : this.tilt * 0.5; }
    if (playerAfterMs !== null) this.lastOpponent = Math.max(0, playerAfterMs);
  }
}

// ---- keeping the step's strength --------------------------------------------------------------
const PLAIN: CpuCharacter = { id: 'plain', n: '', w: '', b: 'all', r: 0 };

/** Plays quick simulated games against a reference player of the same step and returns the CPU's share of cards. */
export function simulatedShare(character: CpuCharacter, level: CpuLevel, board: readonly Card[], opts: MindOptions, k: number, games = 160, seed = 7): number {
  const ref = cpuLevels[level], refWait = opts.lowerPauseMs === undefined ? undefined : cpuWaits[level];
  let cpu = 0, total = 0;
  for (let g = 0; g < games; g++) {
    const mind = new CpuMind(character, level, board, seed + g * 7919, opts, k);
    const player = seeded(seed * 31 + g);
    let mine = 0, theirs = 0;
    for (let i = 0; i < board.length; i++) {
      const card = board[i];
      const plan = mind.plan(card, { index: i, total: board.length, mine: theirs, theirs: mine });
      const read = card.length * opts.unitMs;
      let playerAt = player() < ref.missRate ? null : read + ref.delayMs * (0.75 + player() * 0.5);
      if (playerAt !== null && refWait) {
        const part = player();
        if (part >= upperShare(refWait, opts.seats)) playerAt = waitedTake(refWait, card, opts, part >= 1 - refWait.end, 1, player());
      }
      const cpuAt = plan.takeAt;
      let winner: 'cpu' | 'me' | 'none' = 'none';
      if (cpuAt !== null && (playerAt === null || cpuAt < playerAt)) winner = 'cpu';
      else if (playerAt !== null) winner = 'me';
      if (winner === 'cpu') mine++; else if (winner === 'me') theirs++;
      mind.observe(winner, plan.faultAt !== null, playerAt === null ? null : playerAt - read);
    }
    cpu += mine; total += mine + theirs;
  }
  return total ? cpu / total : 0.5;
}

/** The reaction-time scale that makes this character as strong as a plain CPU of the step, for this board. */
export function calibrate(character: CpuCharacter, level: CpuLevel, board: readonly Card[], opts: MindOptions): number {
  if (character.x || (!character.t && !character.l)) return 1;
  const target = simulatedShare(PLAIN, level, board, opts, 1);
  let lo = Math.log(0.25), hi = Math.log(4);
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (simulatedShare(character, level, board, opts, Math.exp(mid)) > target) lo = mid; else hi = mid;
  }
  return Math.exp((lo + hi) / 2);
}
