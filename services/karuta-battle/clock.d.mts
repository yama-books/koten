export function estimateClock(samples: readonly { c0: number; c1: number; s0: number; s1: number }[]):
  { offset: number; medianRtt: number; jitter: number; uncertainty: number; stable: boolean };
