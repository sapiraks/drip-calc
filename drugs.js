// Source of truth: PDFs in ../protocols/. Amounts are in the drug's base unit (mg or u).
// line: only where the protocol separates central / peripheral. short: button text when there are several bags.
// pending = open question for the unit pharmacist, see ../drugs-review.html
const prep = (label, amount, ml, extra = {}) => ({ label, amount, ml, ...extra });
const central = { line: 'central' };
const peripheral = (short) => ({ line: 'peripheral', short });
const bag = (short) => ({ short });

export const DRUGS = [
  { id: 'amiodarone', name: 'Amiodarone', date: '8/2024', unit: 'mg/h',
    rangeText: 'מומלץ 35 mg/h ל-24 שעות',
    preps: [prep('900mg ב-500cc D5W', 900, 500, central), prep('600mg ב-500cc D5W', 600, 500, peripheral())] },
  { id: 'nitroprusside', name: 'Nitroprusside', date: '12/2021', unit: 'mcg/kg/min', min: 0.2, max: 10, soft: 3,
    rangeText: 'טווח 0.2-10, מומלץ עד 3', pending: 'נפח סופי אחרי הוספת התרופה',
    preps: [prep('60mg ב-50cc D5W', 60, 50, central), prep('60mg ב-250cc D5W', 60, 250, peripheral('250cc')), prep('60mg ב-500cc D5W', 60, 500, peripheral('500cc'))] },
  { id: 'procainamide', name: 'Procainamide', date: null, unit: 'mg/min', min: 1, max: 4,
    rangeText: 'טווח 1-4\nכליות, CrCl 30-60: 0.7-3\nכליות, CrCl 15-30: 0.5-2',
    preps: [prep('1000mg ב-250cc NS', 1000, 250, bag('250cc')), prep('1000mg ב-500cc NS', 1000, 500, bag('500cc'))] },
  { id: 'heparin', name: 'Heparin', date: null, unit: 'u/kg/h',
    aptt: true, rangeText: 'יעד aPTT 60-90\nהתחלה 18 u/kg/h. לפי ACT אחרי הפרין קודם: 10', pending: 'סתירות בהנחיות ה-ACT בפרוטוקול',
    preps: [prep('25,000u ב-50cc NS', 25000, 50, bag('25,000u')), prep('12,500u ב-50cc NS', 12500, 50, bag('12,500u')), prep('6,250u ב-50cc NS', 6250, 50, bag('6,250u'))] },
  { id: 'esmolol', name: 'Esmolol', date: null, unit: 'mcg/kg/min', min: 50, max: 300, soft: 200,
    rangeText: 'טווח 50-200, עד 300. אחרי השגת קצב מטרה אפשר להוריד ל-25',
    preps: [prep('2500mg ב-250cc', 2500, 250)] },
  { id: 'isoprenaline', name: 'Isoprenaline', date: '4/2021', unit: 'mcg/min', min: 2, max: 30, soft: 20,
    rangeText: 'AV block: 2-10\nשוק ברדיקרדי: 2-20, עד 30', pending: 'נפח סופי של השקית',
    preps: [prep('2mg ב-200cc NS / D5W', 2, 200)] },
  { id: 'labetalol', name: 'Labetalol', date: '2/2021', unit: 'mg/min', max: 2,
    rangeText: 'מקסימום 2 mg/min', pending: 'נפח סופי של השקית',
    preps: [prep('200mg ב-200cc NS / D5W', 200, 200)] },
  { id: 'phenylephrine', name: 'Phenylephrine', date: '8/2021', unit: 'mcg/min',
    rangeText: 'אחזקה: 30-60\nהתחלה: 100-180, או 0.5 mcg/kg/min\nשוק קרדיוגני: עד 10 mcg/kg/min',
    pending: 'בפרוטוקול רק ריכוז מקסימלי, לא מהול קבוע',
    preps: [prep('20mg ב-50cc (ריכוז מקסימלי)', 20, 50, central), prep('2mg ב-50cc (ריכוז מקסימלי)', 2, 50, peripheral())] },
  { id: 'levosimendan', name: 'Levosimendan', date: '6/2020', unit: 'mcg/kg/min', min: 0.05, max: 0.2,
    rangeText: 'טווח 0.05-0.2, למשך 24 שעות',
    preps: [prep('12.5mg ב-500cc G5%', 12.5, 500, bag('12.5mg')), prep('25mg ב-500cc G5%', 25, 500, bag('25mg'))] },
];

export const CARDS = [
  { id: 'metoprolol', name: 'Metoprolol', date: '2/2021',
    lines: ['בולוס בלבד, ללא מיהול', 'MI חריף: 5mg כל 2 דקות, עד 3 מנות', 'SVT: 2.5-5mg במשך 2 דקות, כל 5 דקות, עד 3 מנות', 'אסור: לחץ סיסטולי מתחת ל-100, דופק מתחת ל-40, AV block דרגה 2-3'] },
  { id: 'protamine', name: 'Protamine', date: '6/2020',
    lines: ['בדרך כלל 1mg לכל 100 יחידות הפרין', 'עברו 30-60 דקות: 0.5-0.75mg לכל 100 יחידות', 'עברו שעתיים או יותר: 0.25-0.375mg לכל 100 יחידות', 'לתת במשך כ-10 דקות. מהיר מדי: ירידת לחץ דם ואנפילקסיס'] },
  { id: 'acetazolamide', name: 'Acetazolamide', date: '10/2023',
    lines: ['500mg: להמיס ב-5cc מים להזרקה', 'להוסיף ל-100cc NaCl 0.9%, לתת במשך 30 דקות', 'פעם ביום בבוקר, 3 ימים, רק בתוספת ל-Fusid', 'לבדוק התוויות נגד בפרוטוקול לפני מתן'] },
];
