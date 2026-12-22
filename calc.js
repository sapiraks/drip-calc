export const needsWeight = (unit) => unit.includes('/kg/');

// Accepts "2.5" or "2,5". Anything else, or <= 0, is null: never guess a number.
export function parseNum(text) {
  const s = String(text ?? '').trim().replace(',', '.');
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && Number.isFinite(n) ? n : null;
}

// Concentration per cc, in the unit the dose is expressed in (mcg, mg or u).
export function concentration(drug, prep) {
  const perMl = prep.amount / prep.ml;
  return drug.unit.startsWith('mcg') ? perMl * 1000 : perMl;
}

export function dose(drug, prep, rateText, weightText) {
  const rate = parseNum(rateText);
  if (rate === null) return null;
  let value = concentration(drug, prep) * rate;
  if (drug.unit.endsWith('/min')) value /= 60;
  if (needsWeight(drug.unit)) {
    const weight = parseNum(weightText);
    if (weight === null) return null;
    value /= weight;
  }
  return value;
}

export function rangeStatus(drug, value) {
  if (value === null) return null;
  const eps = 1e-9;
  if (drug.max !== undefined && value > drug.max + eps) return 'over';
  if (drug.min !== undefined && value < drug.min - eps) return 'under';
  if (drug.soft !== undefined && value > drug.soft + eps) return 'high';
  return 'ok';
}

export const format = (v) => (v === null ? '' : String(Number(v.toPrecision(3))));

// Heparin titration by aPTT: protocols/heparin.pdf, table 1. Not for ACT-guided patients (ECMO, Impella, RRT).
export function apttStep(aptt) {
  const row = (bolus, delta, stop = 0) => ({ bolus, delta, stop });
  if (aptt < 35) return row(80, 4);
  if (aptt < 60) return row(40, 2);
  if (aptt <= 90) return row(0, 0);
  if (aptt <= 110) return row(0, -1);
  if (aptt <= 212) return row(0, -2);
  return row(0, -3, 60);
}

// ukgh: the rate running now. conc: u per cc. The protocol's 10,000u maximum is written for the loading bolus.
export function heparinAdjust(aptt, ukgh, kg, conc) {
  const step = apttStep(aptt);
  const newUkgh = Math.max(0, ukgh + step.delta);
  const bolus = step.bolus * kg;
  return { ...step, newUkgh, units: newUkgh * kg, cc: (newUkgh * kg) / conc, bolusUnits: Math.min(bolus, 10000), capped: bolus > 10000 };
}

// protocols/heparin.pdf, start of treatment: 80 u/kg bolus (maximum 10,000u), then 18 u/kg/h.
export const heparinStart = (kg) => ({ bolusUnits: Math.min(80 * kg, 10000), unitsPerHour: 18 * kg });
