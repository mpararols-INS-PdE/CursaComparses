import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, COMPARSES, formatTime, getScale } from './race.js';

test('all 17 comparses have unique IDs', () => {
  assert.equal(COMPARSES.length, 17);
  assert.equal(new Set(COMPARSES.map(group => group.id)).size, 17);
});

test('switching turns commits elapsed time to the correct comparsa', () => {
  let now = 0;
  const race = new Race({}, () => now);
  race.select('tabaleres');
  now = 12500;
  race.select('drac');
  now = 20000;
  assert.equal(race.snapshot().tabaleres, 12500);
  assert.equal(race.snapshot().drac, 7500);
  race.pause();
  now = 30000;
  assert.equal(race.snapshot().drac, 7500);
  race.select('tabaleres');
  now = 31000;
  assert.equal(race.snapshot().tabaleres, 13500);
});

test('selecting the active comparsa pauses; invalid IDs do not change the turn', () => {
  let now = 100;
  const race = new Race({}, () => now);
  race.select('gegants');
  now = 2100;
  race.select('unknown');
  assert.equal(race.activeId, 'gegants');
  race.select('gegants');
  assert.equal(race.activeId, null);
  assert.equal(race.snapshot().gegants, 2000);
});

test('restored sessions start paused and reject invalid saved durations', () => {
  const race = new Race({ tabaleres: 32000, drac: -7, rem: 'bad', gegants: Infinity });
  assert.equal(race.activeId, null);
  assert.equal(race.snapshot().tabaleres, 32000);
  assert.equal(race.snapshot().drac, 0);
  assert.equal(race.snapshot().rem, 0);
  assert.equal(race.snapshot().gegants, 0);
});

test('reset clears all times and stops the clock', () => {
  let now = 0;
  const race = new Race({ drac: 9000 }, () => now);
  race.select('drac');
  now = 1000;
  race.reset();
  now = 100000;
  assert.equal(race.activeId, null);
  assert.ok(Object.values(race.snapshot()).every(time => time === 0));
});

test('delayed rendering does not lose time and snapshots do not double count', () => {
  let now = 0;
  const race = new Race({}, () => now);
  race.select('drac');
  now = 3600500;
  assert.equal(race.snapshot().drac, 3600500);
  assert.equal(race.snapshot().drac, 3600500);
  assert.equal(formatTime(race.snapshot().drac), '60:00');
});

test('track grows before a camel reaches its end', () => {
  assert.equal(getScale({ drac: 0 }), 180000);
  assert.equal(getScale({ drac: 154000 }), 360000);
  assert.ok(getScale({ drac: 10000000 }) > 10000000);
  assert.equal(formatTime(65999), '01:05');
});
