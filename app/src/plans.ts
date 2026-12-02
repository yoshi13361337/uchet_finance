import { isoDate, parseIso } from './format';
import type { Category, Operation, Plan } from './model';
import { countable } from './stats';

export function monthlyDate(date: string, offset: number, anchor = Number(date.slice(-2))) {
  const d = parseIso(date);
  const last = new Date(d.getFullYear(), d.getMonth() + offset + 1, 0);
  return isoDate(new Date(last.getFullYear(), last.getMonth(), Math.min(anchor, last.getDate())));
}

export function remaining(plan: Plan) {
  return Math.max(0, plan.amount - (plan.progress ?? 0));
}

export function budgetSpent(plan: Plan, operations: Operation[], categories: Map<string, Category>) {
  return operations.reduce((sum, op) => {
    if (op.type !== 'expense' || !countable(op)) return sum;
    let id = op.categoryId;
    const visited = new Set<string>();
    while (id && id !== plan.categoryId && !visited.has(id)) {
      visited.add(id);
      id = categories.get(id)?.parentId ?? undefined;
    }
    return !plan.categoryId || id === plan.categoryId ? sum + op.amount : sum;
  }, 0);
}

export function creditSchedule(plan: Plan, from: number, length: number) {
  const { installment, firstDue } = plan;
  if (!installment || !firstDue) return [];
  const count = Math.ceil(plan.amount / installment);
  return Array.from({ length: Math.max(0, Math.min(count - from, length)) }, (_, i) => {
    const index = from + i;
    const before = index * installment;
    const amount = Math.min(installment, plan.amount - before);
    const paid = Math.min(amount, Math.max(0, (plan.progress ?? 0) - before));
    return { date: monthlyDate(firstDue, index), amount, paid };
  });
}

export function operationTags(operation: Operation) {
  return new Set((operation.note ?? '').normalize('NFC').toLocaleLowerCase('ru').match(/#[\p{L}\p{M}\p{N}_]+/gu) ?? []);
}
