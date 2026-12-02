import type { Category, Operation } from './model';
import { inPeriod, type Period } from './format';

export interface Totals {
  income: number;
  expense: number;
}

// Операции, которые идут в доходы/расходы: без переводов, корректировок и исключённых.
export function countable(o: Operation) {
  return (o.type === 'expense' || o.type === 'income') && !o.excluded;
}

export function opsIn(ops: Operation[], p: Period, start: number) {
  return ops.filter((o) => inPeriod(o.date, p, start));
}

export function totals(ops: Operation[]): Totals {
  let income = 0;
  let expense = 0;
  for (const o of ops) {
    if (!countable(o)) continue;
    if (o.type === 'income') income += o.amount;
    else expense += o.amount;
  }
  return { income, expense };
}

// Сумма по верхнеуровневым категориям (подкатегории сворачиваются в родителя).
export function byTopCategory(ops: Operation[], kind: 'expense' | 'income', catById: Map<string, Category>) {
  const m = new Map<string, number>();
  for (const o of ops) {
    if (!countable(o) || o.type !== kind) continue;
    const c = o.categoryId ? catById.get(o.categoryId) : undefined;
    const top = c ? (c.parentId ? c.parentId : c.id) : 'none';
    m.set(top, (m.get(top) || 0) + o.amount);
  }
  return m;
}

export function bySubCategory(ops: Operation[], topId: string, catById: Map<string, Category>) {
  const m = new Map<string, number>();
  for (const o of ops) {
    if (!countable(o) || !o.categoryId) continue;
    const c = catById.get(o.categoryId);
    if (!c) continue;
    if (c.id === topId) m.set('self', (m.get('self') || 0) + o.amount);
    else if (c.parentId === topId) m.set(c.id, (m.get(c.id) || 0) + o.amount);
  }
  return m;
}

export function sortOps(ops: Operation[]) {
  return [...ops].sort((a, b) => (a.date === b.date ? (a.time === b.time ? b.createdAt - a.createdAt : b.time.localeCompare(a.time)) : b.date.localeCompare(a.date)));
}
