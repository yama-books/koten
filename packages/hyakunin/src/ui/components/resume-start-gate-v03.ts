/** Prepare assets/data first; apply only after the owner commits the new active practice. */
export type ResumeStartGateV03 = (prepare: () => Promise<() => void>) => Promise<void>;

import type { DraftV03 } from '../../domain/resume-v03.ts';
export type ResumeInterruptRequestV03 = { canResume: boolean; capture: () => DraftV03 | Promise<DraftV03>; endGuard: () => void | Promise<void>; cancel?: () => void; lossNote?: string };
export type ResumeInterruptV03 = (request: ResumeInterruptRequestV03) => boolean;
export type RegisterInterruptV03 = (handler: (() => void) | undefined) => void;
