// Форматирование сумм и дат.

const NBSP = '\u00a0';

export function money(kop: number, opts: { sign?: boolean; cents?: boolean } = {}): string {
  const neg = kop < 0;
  const abs = Math.abs(kop);
  const rub = Math.floor(abs / 100);
  const k = abs % 100;
  const int = rub.toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  const showCents = opts.cents !== false && k !== 0;
  const body = showCents ? `${int},${k.toString().padStart(2, '0')}` : int;
  const sign = neg ? '−' : opts.sign && kop > 0 ? '+' : '';
  return `${sign}${body}${NBSP}₽`;
}

// Короткая запись для подписей на графиках: 67,8к
export function short(kop: number): string {
  const r = Math.abs(kop) / 100;
  if (r >= 1_000_000) return (r / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '') + 'м';
  if (r >= 1000) return Math.round(r / 1000) + 'к';
  return Math.round(r).toString();
}

// Разбор того, что ввёл человек: «1 250,50», «1250.5», «2к» → копейки
export function parseAmount(s: string): number | null {
  let t = s.replace(/\s|\u00a0/g, '').replace(',', '.').toLowerCase();
  let mult = 1;
  if (t.endsWith('к') || t.endsWith('k')) {
    mult = 1000;
    t = t.slice(0, -1);
  }
  if (!/^\d*\.?\d{0,2}$/.test(t) || t === '' || t === '.') return null;
  const v = Math.round(parseFloat(t) * mult * 100);
  return Number.isFinite(v) ? v : null;
}

export function amountInput(kop: number): string {
  if (!kop) return '';
  const r = kop / 100;
  return (Number.isInteger(r) ? r.toString() : r.toFixed(2)).replace('.', ',');
}

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

export function pad(n: number) {
  return n.toString().padStart(2, '0');
}

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function nowTime(): string {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function today(): string {
  return isoDate(new Date());
}

export function parseIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseIso(s);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

export function dayLabel(s: string): string {
  const t = today();
  const d = parseIso(s);
  const base = `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`;
  if (s === t) return `Сегодня, ${base}`;
  if (s === addDays(t, -1)) return `Вчера, ${base}`;
  if (s === addDays(t, 1)) return `Завтра, ${base}`;
  const y = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
  return base + y;
}

export function shortDate(s: string): string {
  const d = parseIso(s);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}.`;
}

// Учётный месяц: если месяц начинается не с 1-го (например, с зарплаты),
// дни до начала относятся к предыдущему месяцу.
export interface Period {
  y: number;
  m: number; // 0..11
}

export function periodOf(date: string, start: number): Period {
  const d = parseIso(date);
  let y = d.getFullYear();
  let m = d.getMonth();
  if (d.getDate() < start) {
    m -= 1;
    if (m < 0) {
      m = 11;
      y -= 1;
    }
  }
  return { y, m };
}

export function shiftPeriod(p: Period, n: number): Period {
  const t = p.y * 12 + p.m + n;
  return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
}

export function periodRange(p: Period, start: number): { from: string; to: string } {
  const from = new Date(p.y, p.m, start);
  const to = new Date(p.y, p.m + 1, start);
  to.setDate(to.getDate() - 1);
  return { from: isoDate(from), to: isoDate(to) };
}

export function inPeriod(date: string, p: Period, start: number): boolean {
  const q = periodOf(date, start);
  return q.y === p.y && q.m === p.m;
}

export function periodLabel(p: Period, withYear = true): string {
  return MONTHS[p.m] + (withYear ? ` ${p.y}` : '');
}

export function periodShort(p: Period): string {
  return MONTHS_SHORT[p.m];
}

export function samePeriod(a: Period, b: Period) {
  return a.y === b.y && a.m === b.m;
}

export function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

export { MONTHS, MONTHS_GEN };
