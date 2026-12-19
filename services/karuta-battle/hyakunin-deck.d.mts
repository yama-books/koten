export const HYAKUNIN_POEM_IDS: readonly string[];
export const HYAKUNIN_READING_HASH: string;
export const HYAKUNIN_VERSION: string;
export const HYAKUNIN_DECK_SIZE: number;
export function drawHyakuninDeck(size?: number): string[];
export function admissionName(env: { HYAKUNIN_DECK?: string }): string;
export function passphraseJoins(env: { HYAKUNIN_DECK?: string }): boolean;
export const PASSPHRASE_MISSES: Readonly<{ burst: number; refillPerSecond: number }>;
