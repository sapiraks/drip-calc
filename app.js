import { DRUGS, CARDS } from './drugs.js';
import { dose, concentration, needsWeight, parseNum, rangeStatus, format } from './calc.js';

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
  header('מחשבון טיפות', false);
  const row = (item, open, pending) => el('button', { type: 'button', className: 'item', onclick: () => open(item) },
    el('bdi', { dir: 'ltr' }, item.name), pending ? el('span', { className: 'tag' }, 'ממתין לאישור') : null);
  const byName = (a, b) => a.name.localeCompare(b.name);
  main.replaceChildren(
    el('div', { className: 'group' }, 'עירוי: חישוב מינון'),
    ...[...DRUGS].sort(byName).map((d) => row(d, calculator, d.pending)),
    el('div', { className: 'group' }, 'מידע בלבד'),
    ...[...CARDS].sort(byName).map((c) => row(c, card, false)),
  );
}

const dateLine = (item) => el('div', { className: 'note' }, item.date ? `פרוטוקול מיום ${item.date}` : 'בפרוטוקול לא מצוין תאריך');

function card(item) {
  history.pushState({}, '');
  header(item.name, true);
  main.replaceChildren(el('ul', { className: 'card' }, ...item.lines.map((l) => el('li', {}, ...mixed(l)))), dateLine(item));
}

function calculator(drug) {
  history.pushState({}, '');
  header(drug.name, true);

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

  function update() {
    const value = prep ? dose(drug, prep, rate.value, weight?.value) : null;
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
      el('div', { className: 'v num' }, format(value)),
      el('div', { className: 'u num' }, drug.unit),
      drug.unit === 'u/kg/h' ? el('div', { className: 'u num' }, `${format(value * kg)} u/h`) : null,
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
    ].filter(Boolean)),
    result,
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
