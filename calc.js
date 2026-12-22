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
