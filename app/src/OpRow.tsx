import { ArrowsLeftRight, Scales } from '@phosphor-icons/react';
import { useStore } from './store';
import { useNav } from './nav';
import type { Operation } from './model';
import { money } from './format';
import { catIcon } from './icons';
import { Row } from './ui';

export function OpRow({ op, showDate }: { op: Operation; showDate?: string }) {
  const { catById, accById } = useStore();
  const { openSheet } = useNav();
  const acc = accById.get(op.accountId);
  let icon = catIcon(undefined);
  let color = '#8E8E93';
  let title = '';
  let amountClass = '';
  let amount = '';
  const parts: string[] = [];

  if (op.type === 'transfer') {
    icon = ArrowsLeftRight;
    title = 'Перевод';
    parts.push(`${acc?.name || '?'} → ${accById.get(op.toAccountId || '')?.name || '?'}`);
    amount = money(op.amount);
    amountClass = 'muted';
  } else if (op.type === 'adjust') {
    icon = Scales;
    title = 'Корректировка баланса';
    parts.push(acc?.name || '');
    amount = money(op.amount, { sign: true });
    amountClass = 'muted';
  } else {
    const c = op.categoryId ? catById.get(op.categoryId) : undefined;
    const top = c?.parentId ? catById.get(c.parentId) : c;
    icon = catIcon(top?.icon);
    color = top?.color || color;
    title = c ? (c.parentId ? `${top?.name} · ${c.name}` : c.name) : 'Без категории';
    parts.push(acc?.name || '');
    amount = op.type === 'income' ? money(op.amount, { sign: true }) : money(-op.amount);
    amountClass = op.type === 'income' ? 'income' : '';
    if (op.excluded) parts.push('не в статистике');
  }
  if (showDate) parts.push(showDate);
  else if (op.time) parts.push(op.time);
  if (op.note) parts.push(op.note);

  return (
    <Row
      icon={icon}
      color={color}
      iconSize={36}
      title={title}
      sub={parts.filter(Boolean).join(' · ')}
      amount={amount}
      amountClass={amountClass}
      onClick={() => openSheet({ kind: 'op', id: op.id })}
      label={`${title}, ${amount}. ${op.planLink ? 'Подробнее' : 'Изменить'}`}
    />
  );
}
