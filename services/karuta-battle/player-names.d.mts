export type NameMaster = { schemaVersion: number; lexiconVersion: string | null; names: readonly { nameId: string; displayName: string; reading: string }[] };
export const NAME_ANIMALS: readonly string[];
export const NAME_RANKS: readonly string[];
export function playerName(code: unknown): string | null;
export function playerReading(code: unknown): string | null;
export function drawNameCode(): string;
export function nameBook(master: Pick<NameMaster, 'names'>): { playerName: typeof playerName; playerReading: typeof playerReading; drawNameCode: typeof drawNameCode };
