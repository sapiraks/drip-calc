// Expected values are copied from the protocol PDFs, not derived from calc.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRUGS } from './drugs.js';
import { dose, concentration, parseNum, rangeStatus, format, apttStep, heparinAdjust, heparinStart } from './calc.js';

const drug = (id) => DRUGS.find((d) => d.id === id);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);

test('esmolol: protocol conversion table (cc/h per weight)', () => {
  const d = drug('esmolol');
  const doses = [50, 100, 150, 200, 250, 300];
  const table = {
    40: [12, 24, 36, 48, 60, 72],
    55: [16.5, 33, 49.5, 66, 82.5, 99],
    70: [21, 42, 63, 84, 105, 126],
    95: [28.5, 57, 85.5, 114, 142.5, 171],
    120: [36, 72, 108, 144, 180, 216],
  };
  for (const [kg, rates] of Object.entries(table)) {
    rates.forEach((rate, i) => close(dose(d, d.preps[0], rate, kg), doses[i]));
  }
});

test('levosimendan: protocol rate table at 0.025 mg/ml (rounded cc/h)', () => {
  const d = drug('levosimendan');
  const table = {
    40: [5, 10, 19], 50: [6, 12, 24], 60: [7, 14, 29], 70: [8, 17, 34], 80: [10, 19, 38],
    90: [11, 22, 43], 100: [12, 24, 48], 110: [13, 26, 53], 120: [14, 29, 58],
  };
  for (const [kg, rates] of Object.entries(table)) {
    [0.05, 0.1, 0.2].forEach((target, i) => {
      const perCcPerHour = dose(d, d.preps[0], 1, kg);
      assert.equal(Math.round(target / perCcPerHour), rates[i], `${kg}kg ${target}`);
    });
  }
});

test('protocol statements', () => {
  close(concentration(drug('amiodarone'), drug('amiodarone').preps[0]), 1.8);
  close(dose(drug('labetalol'), drug('labetalol').preps[0], 120), 2);
  close(concentration(drug('procainamide'), drug('procainamide').preps[0]), 4);
  close(dose(drug('heparin'), drug('heparin').preps[0], 2.52, 70), 18);
});

test('user example: norepinephrine 8mg/50cc, 3cc/h, 70kg', () => {
  const d = { unit: 'mcg/kg/min' };
  assert.equal(format(dose(d, { amount: 8, ml: 50 }, 3, 70)), '0.114');
});

test('bad input never produces a number', () => {
  const d = drug('nitroprusside');
  for (const bad of ['', ' ', '0', '-3', 'abc', '1.2.3', '1e3', null, undefined]) {
    assert.equal(parseNum(bad), null, String(bad));
    assert.equal(dose(d, d.preps[0], bad, 70), null);
    assert.equal(dose(d, d.preps[0], 3, bad), null);
  }
  assert.equal(parseNum('2,5'), 2.5);
});

test('range status', () => {
  const d = drug('nitroprusside');
  assert.deepEqual([0.1, 1, 5, 11].map((v) => rangeStatus(d, v)), ['under', 'ok', 'high', 'over']);
});

test('every drug has a positive concentration and a unit', () => {
  for (const d of DRUGS) for (const p of d.preps) assert.ok(concentration(d, p) > 0 && d.unit, d.id);
});

// protocols/heparin.pdf, table 1 (aPTT). Each row checked on both of its edges.
test('heparin aPTT table 1: every row and boundary', () => {
  const rows = [[20, 80, 4, 0], [34, 80, 4, 0], [35, 40, 2, 0], [59, 40, 2, 0], [60, 0, 0, 0], [90, 0, 0, 0],
    [91, 0, -1, 0], [110, 0, -1, 0], [111, 0, -2, 0], [212, 0, -2, 0], [213, 0, -3, 60]];
  for (const [aptt, bolus, delta, stop] of rows) assert.deepEqual(apttStep(aptt), { bolus, delta, stop }, `aPTT ${aptt}`);
});

test('heparin new rate: 70kg, 25,000u/50cc, 2.52 cc/h (18 u/kg/h)', () => {
  const r = heparinAdjust(40, 18, 70, 500);
  assert.equal(r.newUkgh, 20);
  assert.equal(r.units, 1400);
  close(r.cc, 2.8);
  assert.equal(r.bolusUnits, 2800);
  assert.equal(r.capped, false);
});

test('heparin bolus is capped at 10,000 units, and rate never goes below zero', () => {
  assert.deepEqual([heparinAdjust(30, 18, 150, 500).bolusUnits, heparinAdjust(30, 18, 150, 500).capped], [10000, true]);
  assert.equal(heparinAdjust(300, 2, 70, 500).newUkgh, 0);
});

test('heparin: 80kg, 2cc/h, aPTT 53 gives exactly 1160 u/h before pump rounding', () => {
  const r = heparinAdjust(53, 12.5, 80, 500);
  close(r.units, 1160);
  close(r.cc, 2.32);
});

test('heparin start: 80 u/kg bolus capped at 10,000u, then 18 u/kg/h', () => {
  assert.deepEqual(heparinStart(80), { bolusUnits: 6400, unitsPerHour: 1440 });
  assert.equal(heparinStart(130).bolusUnits, 10000);
});
