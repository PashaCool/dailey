const test = require('node:test');
const assert = require('node:assert');
const Cycle = require('../lib/cycle.js');

test('addDays and diffDays work across month boundaries', function () {
  assert.equal(Cycle.addDays('2026-12-03', 1), '2026-12-04');
  assert.equal(Cycle.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(Cycle.diffDays('2026-12-03', '2026-12-31'), 28);
});

test('computeCycleLength averages valid gaps and falls back when unsure', function () {
  assert.equal(Cycle.computeCycleLength(['2026-10-08', '2026-11-05', '2026-12-03'], 30), 28);
  assert.equal(Cycle.computeCycleLength(['2026-12-03'], 30), 30);
  assert.equal(Cycle.computeCycleLength([], 27), 27);
});

test('28-day cycle maps period, ovulation and luteal phases', function () {
  const model = Cycle.buildModel({ starts: ['2026-12-03'], cycleLength: 28, periodLength: 5 });
  assert.equal(model.cycleLength, 28);
  const map = Cycle.buildDayMap(model, '2026-12-01', '2027-01-05');
  assert.equal(map['2026-12-03'], 'period');
  assert.equal(map['2026-12-07'], 'period');
  assert.equal(map['2026-12-08'], undefined);
  assert.equal(map['2026-12-16'], 'ovulation');
  assert.equal(map['2026-12-17'], 'ovulation');
  assert.equal(map['2026-12-18'], 'ovulation');
  assert.equal(map['2026-12-19'], 'luteal');
  assert.equal(map['2026-12-30'], 'luteal');
  assert.equal(map['2026-12-31'], 'period');
});

test('empty data produces an empty map', function () {
  const model = Cycle.buildModel({ starts: [] });
  const map = Cycle.buildDayMap(model, '2026-12-01', '2026-12-31');
  assert.deepEqual(map, {});
});

test('manual spans override auto phases and custom phases resolve', function () {
  const model = Cycle.buildModel({ starts: ['2026-12-03'], cycleLength: 28, periodLength: 5 });
  const auto = Cycle.buildDayMap(model, '2026-12-01', '2027-01-05');
  const spans = [
    { type: 'period', start: '2026-12-03', end: null },
    { type: 'custom', start: '2026-12-10', end: '2026-12-12' },
    { type: 'luteal', start: '2026-12-17', end: '2026-12-18' }
  ];
  assert.equal(Cycle.resolvePhase('2026-12-03', spans, auto), 'period');
  assert.equal(Cycle.resolvePhase('2026-12-05', spans, auto), 'period');
  assert.equal(Cycle.resolvePhase('2026-12-11', spans, auto), 'custom');
  assert.equal(Cycle.resolvePhase('2026-12-13', spans, auto), null);
  assert.equal(Cycle.resolvePhase('2026-12-17', spans, auto), 'luteal');
  assert.equal(Cycle.resolvePhase('2026-12-19', spans, auto), 'luteal');
});

test('upcoming finds next period and ovulation', function () {
  const model = Cycle.buildModel({ starts: ['2026-12-03'], cycleLength: 28, periodLength: 5 });
  const up = Cycle.upcoming(model, '2026-12-10');
  assert.equal(up.nextPeriod, '2026-12-31');
  assert.equal(up.daysToPeriod, 21);
  assert.equal(up.ovulation, '2026-12-17');
});
