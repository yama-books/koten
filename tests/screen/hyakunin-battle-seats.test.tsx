import { describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { nextSeat, seatCounts, seatSummary, SeatPicker, type SeatKind } from '../../packages/hyakunin/src/karuta/seat-picker.tsx';

// Four seats: the player, then seats that switch between a friend, a CPU and an empty seat (2026-12-21 利用者指示).
const oneFriend = (seats: readonly SeatKind[]) => { const { friends, cpus } = seatCounts(seats); return friends === 1 && cpus <= 2; };

describe('seat picker', () => {
  it('cycles a CPU game seat between CPU and empty, keeping at least one CPU', () => {
    const someCpu = (seats: readonly SeatKind[]) => seatCounts(seats).cpus > 0;
    expect(nextSeat(['cpu', 'empty', 'empty'], 1, ['cpu', 'empty'], someCpu)).toBe('cpu');
    expect(nextSeat(['cpu', 'empty', 'empty'], 0, ['cpu', 'empty'], someCpu)).toBeNull();
    expect(nextSeat(['cpu', 'cpu', 'empty'], 0, ['cpu', 'empty'], someCpu)).toBe('empty');
  });

  it('keeps the one friend a two-person room allows and lets the other seats take CPUs', () => {
    expect(nextSeat(['friend', 'empty', 'empty'], 0, ['friend', 'cpu', 'empty'], oneFriend)).toBeNull();
    expect(nextSeat(['friend', 'empty', 'empty'], 1, ['friend', 'cpu', 'empty'], oneFriend)).toBe('cpu');
    expect(nextSeat(['friend', 'cpu', 'empty'], 1, ['friend', 'cpu', 'empty'], oneFriend)).toBe('empty');
    expect(seatSummary(['friend', 'cpu', 'empty'])).toBe('友だち1人・CPU 1人と対戦');
  });

  it('switches a seat when pressed and leaves a fixed seat disabled', () => {
    const root = document.createElement('div');
    document.body.append(root);
    let seats: SeatKind[] = ['friend', 'empty', 'empty'];
    const draw = () => act(() => render(<SeatPicker seats={seats} kinds={['friend', 'cpu', 'empty']} valid={oneFriend}
      onChange={(next) => { seats = next; draw(); }} />, root));
    draw();
    const buttons = () => [...root.querySelectorAll<HTMLButtonElement>('button.karuta-seat')];
    expect(buttons()[0].disabled).toBe(true);
    act(() => buttons()[1].click());
    expect(seats).toEqual(['friend', 'cpu', 'empty']);
    expect(root.textContent).toContain('友だち1人・CPU 1人と対戦');
    act(() => render(null, root));
    root.remove();
  });
});
