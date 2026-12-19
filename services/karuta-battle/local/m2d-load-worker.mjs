import fixture, { RoomDO as FixtureRoom } from './worker.mjs';

export default fixture;

export class RoomDO extends FixtureRoom {
  start = Date.now();

  now() { return this.start + this.clockOffset; }

  // Only this fixture advances deadlines through POST step, independent of machine speed.
  alarmTime(due) { return due + 900_000; }
}
