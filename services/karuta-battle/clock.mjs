import { isStamp } from './protocol.mjs';

// The transport calls this immediately before sending the pong.
export function stampClockPong(pong, serverSendAt) {
  if (pong.type !== 'CLOCK_PONG' || !isStamp(serverSendAt) || serverSendAt < pong.payload.serverReceiveAt) {
    throw new RangeError('Invalid clock reply timestamp');
  }
  return { ...pong, payload: { ...pong.payload, serverSendAt } };
}

const ascending = (first, second) => first - second;

// c0 and c1 use the same client monotonic clock. s0 and s1 use server epoch ms.
export function estimateClock(samples) {
  if (!Array.isArray(samples) || samples.length < 5 || samples.length > 7) {
    throw new RangeError('Expected five to seven clock samples');
  }
  const measurements = Array.from(samples, ({ c0, c1, s0, s1 }) => {
    const rtt = (c1 - c0) - (s1 - s0);
    if (![c0, c1, s0, s1].every(isStamp) || c1 < c0 || s1 < s0 || rtt < 0) {
      throw new RangeError('Invalid clock sample');
    }
    return { rtt, offset: ((s0 - c0) + (s1 - c1)) / 2 };
  }).sort((first, second) => first.rtt - second.rtt);

  const best = measurements.slice(0, 3);
  const offset = best.map((sample) => sample.offset).sort(ascending)[1];
  const middle = Math.floor(measurements.length / 2);
  const medianRtt = (measurements[middle].rtt + measurements[Math.ceil(measurements.length / 2) - 1].rtt) / 2;
  // Nearest-rank P95 is the largest observation for these sample sizes.
  const jitter = measurements.at(-1).rtt - medianRtt;
  const uncertainty = Math.max(...best.map((sample) => sample.rtt / 2 + Math.abs(sample.offset - offset)));
  return { offset, medianRtt, jitter, uncertainty, stable: medianRtt <= 200 && jitter <= 100 && uncertainty <= 100 };
}
