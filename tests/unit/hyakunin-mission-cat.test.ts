import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { missions } from '../../packages/hyakunin/src/karuta/tomofuda-model.ts';
import { flowerCatCount, missionCat, missionCats } from '../../packages/hyakunin/src/karuta/mission-cat.ts';

test('every mission has its own flower cat, and the first 50 are all different', () => {
  for (const mission of missions) assert.ok(mission.id in missionCats, `猫のない課題: ${mission.id}`);
  const cats = missions.map((mission) => missionCat(mission.id));
  for (const cat of cats) assert.ok(Number.isInteger(cat) && cat >= 1 && cat <= flowerCatCount);
  assert.equal(new Set(cats.slice(0, flowerCatCount)).size, flowerCatCount);
  assert.deepEqual(Object.keys(missionCats).filter((id) => !missions.some((mission) => mission.id === id)), []);
});

test('every flower cat has its image', () => {
  for (let cat = 1; cat <= flowerCatCount; cat += 1) {
    assert.ok(existsSync(`assets/mascot/flower-cats/${String(cat).padStart(2, '0')}.webp`), `${cat}`);
  }
});
