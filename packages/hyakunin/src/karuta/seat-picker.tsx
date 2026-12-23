// Four seats in a row: the player first, then three seats that switch between a friend, a CPU and an empty seat
import { Phrases } from './Phrases.tsx';
// (2026-12-21 利用者指示「4つの席で作ってOK」).
export type SeatKind = 'friend' | 'cpu' | 'empty';

const seatNames: Record<SeatKind, string> = { friend: '友だち', cpu: 'CPU', empty: '空き' };
const order: readonly SeatKind[] = ['friend', 'cpu', 'empty'];

export function seatCounts(seats: readonly SeatKind[]) {
  return { friends: seats.filter((kind) => kind === 'friend').length, cpus: seats.filter((kind) => kind === 'cpu').length };
}

/** The next kind a seat takes when pressed, skipping kinds that are not offered or that break the rule. */
export function nextSeat(seats: readonly SeatKind[], index: number, kinds: readonly SeatKind[], valid: (seats: readonly SeatKind[]) => boolean): SeatKind | null {
  const offered = order.filter((kind) => kinds.includes(kind));
  const start = offered.indexOf(seats[index]);
  for (let step = 1; step < offered.length; step++) {
    const kind = offered[(start + step) % offered.length];
    const trial = seats.map((item, i) => i === index ? kind : item);
    if (valid(trial)) return kind;
  }
  return null;
}

export function seatSummary(seats: readonly SeatKind[]): string {
  const { friends, cpus } = seatCounts(seats);
  return [friends && `友だち${friends}人`, cpus && `CPU ${cpus}人`].filter(Boolean).join('・') + 'と対戦';
}

function SeatIcon({ kind }: { kind: SeatKind | 'me' }) {
  if (kind === 'empty') return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" /></svg>;
  if (kind === 'cpu') return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="7" width="14" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.8" />
    <path d="M12 3.5v3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /><circle cx="9.5" cy="12.5" r="1.4" fill="currentColor" /><circle cx="14.5" cy="12.5" r="1.4" fill="currentColor" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.8" />
    <path d="M5 20c.8-3.8 3.6-5.8 7-5.8s6.2 2 7 5.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>;
}

export function SeatPicker({ seats, kinds, valid, note, onChange }: {
  seats: readonly SeatKind[]; kinds: readonly SeatKind[]; valid: (seats: readonly SeatKind[]) => boolean;
  note?: string; onChange: (seats: SeatKind[]) => void;
}) {
  return <section class="karuta-seats" aria-labelledby="karuta-seats-title">
    <h2 id="karuta-seats-title"><Phrases>一緒に遊ぶ人</Phrases></h2>
    <ol class="karuta-seats__row">
      <li><span class="karuta-seat" data-kind="me"><SeatIcon kind="me" /><b>あなた</b></span></li>
      {seats.map((kind, index) => {
        const next = nextSeat(seats, index, kinds, valid);
        return <li key={index}>
          <button type="button" class="karuta-seat" data-kind={kind} disabled={!next}
            aria-label={`${index + 2}番目の席、${seatNames[kind]}${next ? `。押すと${seatNames[next]}にします` : ''}`}
            onClick={() => next && onChange(seats.map((item, i) => i === index ? next : item))}>
            <SeatIcon kind={kind} /><b>{seatNames[kind]}</b>
          </button>
        </li>;
      })}
    </ol>
    <p class="karuta-seats__summary" role="status">{seatSummary(seats)}</p>
    <p class="karuta-level-note karuta-level-note--center"><Phrases>{note ?? '席を押すと、入る人が替わります。'}</Phrases></p>
  </section>;
}
