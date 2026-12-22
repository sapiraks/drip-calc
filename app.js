import { DRUGS } from './drugs.js';
import { loadIndex, savedKey, unlock, pageUrl } from './protocols.js';
import { dose, concentration, needsWeight, parseNum, rangeStatus, format, heparinAdjust, heparinStart } from './calc.js';

const INDEX = await loadIndex();
const main = document.getElementById('main');
const title = document.getElementById('title');
const back = document.getElementById('back');
const LINES = { central: 'מרכזי', peripheral: 'פריפרי' };
const STATUS = { ok: '✓ בטווח', high: '! מעל המומלץ', under: '! מתחת לטווח', over: '✕ מעל המקסימום' };

function badge(drug, status) {
  if (status !== 'ok') return STATUS[status];
  const top = drug.soft ?? drug.max;
  return drug.min === undefined ? `${STATUS.ok}: עד ${top}` : `${STATUS.ok} ${drug.min}-${top}`;
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key.includes('-')) node.setAttribute(key, value);
    else node[key] = value;
  }
  node.append(...children.filter((c) => c !== null));
  return node;
}

// Keeps Latin units and ranges readable inside Hebrew sentences.
function mixed(text) {
  return text.split(/([A-Za-z0-9][A-Za-z0-9.,%/&+ -]*[A-Za-z0-9%])/).map((part, i) => (i % 2 ? el('bdi', { dir: 'ltr' }, part) : part));
}

function header(text, showBack) {
  title.textContent = text;
  back.hidden = !showBack;
  window.scrollTo(0, 0);
}

function segmented(label, options, selected, onPick) {
  return el('div', {}, el('span', { className: 'lbl' }, label),
    el('div', { className: 'seg', role: 'group', 'aria-label': label },
      ...options.map(([value, text]) => el('button', { type: 'button', 'aria-pressed': String(value === selected), onclick: () => onPick(value) }, text))));
}

// A new patient must never inherit numbers: going back to the list discards them.
function home() {
  dropPages();
  header('CICU Drips', false);
  const row = (item, open, pending) => el('button', { type: 'button', className: 'item', onclick: () => open(item) },
    el('bdi', { dir: 'ltr' }, item.name), pending ? el('span', { className: 'tag' }, 'ממתין לאישור') : null);
  const byName = (a, b) => a.name.localeCompare(b.name);
  main.replaceChildren(
    el('div', { className: 'group' }, 'עירוי: חישוב מינון'),
    ...[...DRUGS].sort(byName).map((d) => row(d, calculator, d.pending)),
    el('div', { className: 'group' }, 'מידע בלבד'),
    ...(INDEX ? INDEX.docs.map((d) => row(d, protocol, false)) : [el('div', { className: 'note' }, 'לא נטען. נדרש אינטרנט בפעם הראשונה')]),
  );
}

const dateLine = (item) => el('div', { className: 'note' }, item.date ? `פרוטוקול מיום ${item.date}` : 'בפרוטוקול לא מצוין תאריך');

let view = 0; // bumps on every screen change, so a slow page never lands on another screen
function dropPages() {
  view += 1;
  main.querySelectorAll('img.page').forEach((img) => URL.revokeObjectURL(img.src));
}

async function protocol(doc) {
  history.pushState({}, '');
  header(doc.name, true);
  dropPages();
  const mine = view;
  const say = (text) => el('div', { className: 'note', role: 'status' }, text);
  main.replaceChildren(say('טוען...'));

  async function show(key) {
    main.replaceChildren(say('טוען...'));
    try {
      for (const [i, file] of doc.pages.entries()) {
        const src = await pageUrl(key, file);
        if (mine !== view) return URL.revokeObjectURL(src);
        if (i === 0) main.replaceChildren();
        main.append(el('img', { className: 'page', src, alt: `${doc.name} ${i + 1}` }));
      }
    } catch {
      if (mine === view) main.append(say('לא הצלחתי לטעון את הדף. בדוק אינטרנט ונסה שוב'));
    }
  }

  const key = await savedKey(INDEX);
  if (mine !== view) return;
  if (key) return show(key);

  const input = el('input', { type: 'password', autocomplete: 'current-password', autocapitalize: 'none', dir: 'ltr', 'aria-label': 'סיסמת היחידה' });
  const error = say('');
  const form = el('form', { className: 'lock' }, el('span', { className: 'lbl' }, 'סיסמת היחידה (פעם אחת בטלפון הזה)'), input,
    el('button', { type: 'submit' }, 'פתח'), error);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = 'בודק...';
    const opened = await unlock(INDEX, input.value);
    if (mine !== view) return;
    if (opened) return show(opened);
    error.textContent = 'סיסמה שגויה';
  });
  main.replaceChildren(form);
}

function calculator(drug) {
  history.pushState({}, '');
  header(drug.name, true);
  dropPages();

  // More than one bag: nothing is preselected, the nurse has to choose what actually hangs.
  const lines = [...new Set(drug.preps.map((p) => p.line).filter(Boolean))];
  let line = null;
  let prep = drug.preps.length === 1 ? drug.preps[0] : null;

  const result = el('div', { className: 'res', role: 'status' });
  const picker = el('div', { style: 'display:contents' });
  // Own keypad instead of the phone keyboard, so the result is never covered.
  let active = null;
  let fresh = false; // first key after tapping a field replaces its value, never appends to it
  const select = (input) => {
    active?.classList.remove('active');
    active = input;
    fresh = true;
    input.classList.add('active');
  };
  const press = (key) => {
    let value = fresh && key !== '⌫' ? '' : active.value;
    fresh = false;
    if (key === '⌫') value = value.slice(0, -1);
    else if (key === '.') value = value.includes('.') ? value : `${value || '0'}.`;
    else if (value.length < 6) value = value === '0' ? key : value + key;
    active.value = value;
    if (aptt && active !== aptt) aptt.value = '';
    update();
  };
  const field = (label, id) => {
    const input = el('input', { id, type: 'text', inputMode: 'none', readOnly: true, autocomplete: 'off', 'aria-label': label, oninput: update });
    input.addEventListener('click', () => select(input));
    input.addEventListener('keydown', (e) => {
      const key = e.key === 'Backspace' ? '⌫' : e.key === ',' ? '.' : e.key;
      if (!/^[0-9.⌫]$/.test(key)) return;
      e.preventDefault();
      if (active !== input) select(input);
      press(key);
    });
    return input;
  };
  const rate = field('קצב ב-cc לשעה', 'rate');
  const weight = needsWeight(drug.unit) ? field('משקל בק"ג', 'weight') : null;
  const aptt = drug.aptt ? field('aPTT חדש', 'aptt') : null;
  const advice = drug.aptt ? el('div', { className: 'advice', role: 'status' }) : null;
  const keypad = el('div', { className: 'keys', dir: 'ltr' },
    ...['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((key) =>
      el('button', { type: 'button', 'aria-label': key === '⌫' ? 'מחק' : key, onclick: () => press(key) }, key)));

  function pickLine(value) {
    line = value;
    const bags = drug.preps.filter((p) => p.line === value);
    prep = bags.length === 1 ? bags[0] : null;
    draw();
  }

  function draw() {
    const bags = lines.length ? drug.preps.filter((p) => p.line === line) : drug.preps;
    picker.replaceChildren(...[
      lines.length ? segmented('וריד', lines.map((l) => [l, LINES[l]]), line, pickLine) : null,
      bags.length > 1 ? segmented('מהול בשקית', bags.map((p) => [p, p.short]), prep, (p) => { prep = p; draw(); }) : null,
      prep ? el('div', { className: 'mix' }, el('b', {}, ...mixed(prep.label)),
        el('span', { className: 'num' }, `${format(concentration(drug, prep))} ${drug.unit.split('/')[0]}/cc`)) : null,
    ].filter(Boolean));
    update();
  }

  function missing() {
    if (!prep) return lines.length && !line ? 'בחר וריד' : 'בחר מהול';
    if (weight && parseNum(weight.value) === null) return 'הזן משקל';
    return 'הזן קצב';
  }

  // The protocol range lives inside the result box, visible before and after typing.
  const range = el('div', { className: 'range' }, ...mixed(drug.rangeText));

  const line2 = (text, cls) => el('div', { className: cls ?? '' }, ...mixed(text));
  const whole = (n) => Math.round(n).toLocaleString('en-US');

  function advise(value) {
    if (!advice) return;
    const lab = parseNum(aptt.value);
    advice.hidden = lab === null;
    if (lab === null) return;
    if (value === null) return advice.replaceChildren(line2('כדי לקבל הנחיה: בחר מהול, הזן משקל וקצב נוכחי'));
    if (lab < 10) return advice.replaceChildren(line2('בדוק את ערך ה-aPTT'));
    const r = heparinAdjust(lab, value, parseNum(weight.value), concentration(drug, prep));
    const cc = Math.round(r.cc * 100) / 100; // exact, not rounded to 0.1 (Sapir)
    const change = r.delta === 0 ? 'ללא שינוי' : `${r.delta > 0 ? 'העלה' : 'הורד'} ב-${Math.abs(r.delta)} u/kg/h`;
    advice.className = `advice ${r.delta === 0 ? 'ok' : r.stop ? 'over' : 'high'}`;
    advice.replaceChildren(...[
      r.stop ? line2(`עצור את העירוי ל-${r.stop} דקות, ואז:`, 'big') : null,
      r.bolus ? line2(`בולוס ${whole(r.bolusUnits)} u (${r.bolus} u/kg)`, 'big') : null,
      r.bolus ? line2(`בולוס בנפח: ${Math.round((r.bolusUnits / concentration(drug, prep)) * 100) / 100} cc מהמהול הזה`, 'big') : null,
      r.capped ? line2('הוגבל ל-10,000 u, המקסימום שהפרוטוקול קובע למנת ההתחלה') : null,
      line2(change, 'big'),
      r.delta === 0 ? null : line2(`קצב חדש: ${cc} cc/h`, 'big'),
      r.delta === 0 ? null : line2(`${whole(r.units)} u/h = ${format(r.newUkgh)} u/kg/h`),
      line2('aPTT חוזר כל 2-4 שעות עד 3 בדיקות יציבות, ואז פעם במשמרת'),
    ].filter(Boolean));
  }

  // Heparin: the starting bolus and rate, worked out as soon as there is a weight.
  function startText() {
    if (!drug.aptt) return;
    const kg = parseNum(weight.value);
    const two = (n) => Math.round(n * 100) / 100;
    let lines = ['התחלה: בולוס 80 u/kg (עד 10,000 u), ואז 18 u/kg/h'];
    if (kg !== null) {
      const s = heparinStart(kg);
      const cc = (units, unit) => (prep ? `, שהם ${two(units / concentration(drug, prep))} ${unit}` : '');
      lines = ['התחלה:', `בולוס ${whole(s.bolusUnits)} u${cc(s.bolusUnits, 'cc')} (80 u/kg)`,
        `ואז ${whole(s.unitsPerHour)} u/h${cc(s.unitsPerHour, 'cc/h')} (18 u/kg/h)`];
    }
    range.replaceChildren(...mixed([drug.rangeText, ...lines, 'בולוס התחלתי לפי החלטת רופא'].join('\n')));
  }

  function update() {
    startText();
    const value = prep ? dose(drug, prep, rate.value, weight?.value) : null;
    advise(value);
    if (value === null) {
      result.className = 'res';
      result.replaceChildren(el('div', { className: 'hint' }, missing()), el('div', { className: 'u num' }, drug.unit), range);
      return;
    }
    const ranged = drug.min !== undefined || drug.max !== undefined;
    const status = ranged ? rangeStatus(drug, value) : null;
    const kg = weight ? parseNum(weight.value) : null;
    result.className = `res ${status ?? ''}`;
    result.replaceChildren(...[
      ...(drug.aptt ? [[format(value), drug.unit], [whole(value * kg), 'u/h']].map(([v, u]) =>
        el('div', { className: 'pair num' }, el('b', {}, v), el('span', {}, u)))
        : [el('div', { className: 'v num' }, format(value)), el('div', { className: 'u num' }, drug.unit)]),
      status ? el('div', { className: 'badge' }, ...mixed(badge(drug, status))) : null,
      kg !== null && (kg < 30 || kg > 200) ? el('div', { className: 'badge' }, 'בדוק את המשקל') : null,
      range,
    ].filter(Boolean));
  }

  main.replaceChildren(...[
    picker,
    el('div', { className: 'fields' }, ...[
      weight ? el('label', {}, el('span', { className: 'lbl' }, 'משקל (ק"ג)'), weight) : null,
      el('label', {}, el('span', { className: 'lbl' }, ...mixed('קצב (cc/h)')), rate),
      aptt ? el('label', {}, el('span', { className: 'lbl' }, ...mixed('aPTT חדש')), aptt) : null,
    ].filter(Boolean)),
    result,
    advice,
    advice ? line2('ההנחיה לפי aPTT בלבד. באקמו, אימפלה או RRT מטטרים לפי ACT', 'note') : null,
    keypad,
    dateLine(drug),
    drug.pending ? el('div', { className: 'warn' }, ...mixed(`ממתין לאישור רוקח: ${drug.pending}`)) : null,
  ].filter(Boolean));
  select(weight ?? rate);
  draw();
}

back.addEventListener('click', () => history.back());
window.addEventListener('popstate', home);
home();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
