import { useState, type ReactNode } from 'react';
import { CalendarDots, CaretLeft, CaretRight, ChartBar, CopySimple, Gauge, Handshake, Hash, Target, Wallet } from '@phosphor-icons/react';
import { addDays, dayLabel, money, periodLabel, periodOf, periodRange, shiftPeriod, today, type Period } from '../format';
import { type Operation, type Plan } from '../model';
import { type PlanSection, useNav } from '../nav';
import { OpRow } from '../OpRow';
import { budgetSpent, operationTags, remaining } from '../plans';
import { countable, opsIn, sortOps, totals } from '../stats';
import { useStore } from '../store';
import { NavBar, ProgressBar, Row, Section, Segmented } from '../ui';

const PLAN_SECTIONS = {
  budget: { title: 'Бюджет и лимиты', icon: Gauge, color: '#007AFF' },
  template: { title: 'Шаблоны трат', icon: CopySimple, color: '#5856D6' },
  regular: { title: 'Регулярные платежи', icon: CalendarDots, color: '#C25400' },
  debt: { title: 'Долги и кредиты', icon: Handshake, color: '#8944AB' },
  goal: { title: 'Цели и хотелки', icon: Target, color: '#1F8A3B' },
  asset: { title: 'Капитал', icon: Wallet, color: '#007AFF' },
  tags: { title: 'Теги', icon: Hash, color: '#17788A' },
  report: { title: 'Итоги', icon: ChartBar, color: '#5856D6' },
};

export function PlanPage({ title, back, add, children }: { title: string; back?: string; add?: () => void; children: ReactNode }) {
  const { pop } = useNav();
  return <main className={`screen plan-screen${back ? ' no-tabbar' : ''}`}>
    <NavBar back={back ? { label: back, onClick: pop } : undefined}
      right={add && <button className="nav-btn strong" onClick={add}>Добавить</button>} />
    <h1 className="large-title">{title}</h1>
    {children}
  </main>;
}

function capital(plans: Plan[], cash: number) {
  const external = plans.filter((p) => p.kind === 'asset').reduce((n, p) => n + p.amount, 0);
  const debts = plans.filter((p) => p.kind === 'debt');
  const receivable = debts.filter((p) => p.direction === 'owed').reduce((n, p) => n + remaining(p), 0);
  const payable = debts.filter((p) => p.direction !== 'owed').reduce((n, p) => n + remaining(p), 0);
  return { external, receivable, payable, net: cash + external + receivable - payable };
}

function tagsFor(operations: Operation[]) {
  const tags = new Map<string, { amount: number; count: number }>();
  for (const op of operations) {
    if (op.type !== 'expense' || !countable(op)) continue;
    for (const tag of operationTags(op)) {
      const current = tags.get(tag) ?? { amount: 0, count: 0 };
      tags.set(tag, { amount: current.amount + op.amount, count: current.count + 1 });
    }
  }
  return [...tags].sort((a, b) => b[1].amount - a[1].amount);
}

export function PlanOverview() {
  const { settings, total, operations, catById } = useStore();
  const { push } = useNav();
  const plans = settings.plans ?? [];
  const day = today();
  const monthOps = opsIn(operations.filter((o) => o.date <= day), periodOf(day, settings.monthStart), settings.monthStart);
  const overdue = plans.filter((p) => p.kind === 'regular' && p.date && p.date < day).length;
  const overBudget = plans.filter((p) => p.kind === 'budget' && budgetSpent(p, monthOps, catById) > p.amount).length;
  const goal = plans.find((p) => p.kind === 'goal' && remaining(p) > 0);
  const net = capital(plans, total);
  const tagCount = tagsFor(monthOps).length;
  const subtitles: Record<PlanSection, string | undefined> = {
    budget: overBudget ? `Превышено лимитов: ${overBudget}` : undefined,
    template: plans.some((p) => p.kind === 'template') ? `Шаблонов: ${plans.filter((p) => p.kind === 'template').length}` : undefined,
    regular: overdue ? `Просрочено: ${overdue}` : undefined,
    debt: net.payable ? `К погашению ${money(net.payable)}` : undefined,
    goal: goal ? `${goal.name} · ${Math.round((goal.progress ?? 0) / goal.amount * 100)}%` : undefined,
    asset: money(net.net),
    tags: tagCount ? `Тегов в этом месяце: ${tagCount}` : undefined,
    report: 'Доходы, расходы и разница',
  };
  const entry = (section: PlanSection) => <Row key={section} {...PLAN_SECTIONS[section]} sub={subtitles[section]}
    chevron onClick={() => push({ name: 'planSection', section })} />;
  return <PlanPage title="План">
    <Section title="Расходы">{(['budget', 'template', 'regular'] as const).map(entry)}</Section>
    <Section title="Деньги и обязательства">{(['debt', 'goal', 'asset'] as const).map(entry)}</Section>
    <Section title="Анализ">{(['tags', 'report'] as const).map(entry)}</Section>
  </PlanPage>;
}

function PeriodPicker({ period, start, change }: { period: Period; start: number; change: (p: Period) => void }) {
  const { from, to } = periodRange(period, start);
  return <div className="card plan-period">
    <button className="nav-btn" aria-label="Предыдущий месяц" onClick={() => change(shiftPeriod(period, -1))}><CaretLeft size={18} weight="bold" /></button>
    <span><strong>{periodLabel(period)}</strong><small>{dayLabel(from)} — {dayLabel(to)}</small></span>
    <button className="nav-btn" aria-label="Следующий месяц" onClick={() => change(shiftPeriod(period, 1))}><CaretRight size={18} weight="bold" /></button>
  </div>;
}

export function PlanList({ section }: { section: PlanSection }) {
  const { settings, operations, catById, accById, total } = useStore();
  const { push } = useNav();
  const plans = settings.plans ?? [];
  const entries = plans.filter((p) => p.kind === section);
  const day = today();
  const [period, setPeriod] = useState(() => periodOf(day, settings.monthStart));
  const month = periodRange(period, settings.monthStart);
  const monthOps = operations.filter((o) => o.date >= month.from && o.date <= month.to && o.date <= day);
  const picker = <PeriodPicker period={period} start={settings.monthStart} change={setPeriod} />;
  if (section === 'report') return <Report />;
  if (section === 'tags') {
    const tags = tagsFor(monthOps);
    return <PlanPage title="Теги" back="План">{picker}
      {tags.length ? <Section title="Расходы по тегам" footer="Добавьте #тег в заметку к операции.">
        {tags.map(([tag, data]) => <Row key={tag} title={tag} sub={`Операций: ${data.count}`} amount={money(data.amount)}
          chevron onClick={() => push({ name: 'planTag', tag, ...month, to: month.to < day ? month.to : day })} />)}
      </Section> : <div className="card empty">За этот период тегов нет. Добавьте #тег в заметку к расходу.</div>}
    </PlanPage>;
  }

  const open = (id: string) => push({ name: 'planDetail', id });
  const planRow = (plan: Plan, sub?: string, value = plan.amount) =>
    <Row key={plan.id} title={plan.name} sub={sub} amount={money(value)} chevron onClick={() => open(plan.id)} />;
  const { external, receivable, payable, net } = capital(plans, total);
  const due = entries.filter((p) => p.date && p.date <= day).sort((a, b) => a.date!.localeCompare(b.date!));
  const future = entries.filter((p) => !p.date || p.date > day).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const regularRow = (p: Plan) => planRow(p, [p.date && dayLabel(p.date), accById.get(p.accountId ?? '')?.name].filter(Boolean).join(' · '));
  const debtRow = (p: Plan) => planRow(p, remaining(p) === 0 ? 'Погашен' : [p.direction === 'loan' && 'Кредит', p.date && ('Срок ' + dayLabel(p.date))].filter(Boolean).join(' · '), remaining(p));
  return <PlanPage title={PLAN_SECTIONS[section].title} back="План" add={() => push({ name: 'planEdit', kind: section })}>
    {section === 'budget' && picker}
    {section === 'asset' && <>
      <div className="card plan-card"><small>Чистый капитал</small><strong className="plan-balance">{money(net)}</strong></div>
      <Section title="Состав капитала" footer="Накопления по целям уже входят в остатки соответствующих счетов.">
        <Row title="Счета в общем балансе" amount={money(total)} />
        <Row title="Внешние активы" amount={money(external)} />
        <Row title="Мне должны" amount={money(receivable, { sign: true })} />
        <Row title="Мои обязательства" amount={money(-payable)} />
      </Section>
    </>}
    {!entries.length && <div className="card empty">Записей пока нет.</div>}
    {section === 'budget' && entries.map((p) => {
      const spent = budgetSpent(p, monthOps, catById);
      const over = spent > p.amount;
      return <button className="card plan-card plan-card-button" key={p.id} onClick={() => open(p.id)}>
        <strong>{p.name}</strong>
        <span>Потрачено {money(spent)} из {money(p.amount)}</span>
        <ProgressBar value={spent / p.amount} color={over ? 'var(--danger)' : undefined} />
        <small className={over ? 'plan-danger' : undefined}>{over ? 'Превышение на ' : 'Осталось '}{money(Math.abs(p.amount - spent))}</small>
      </button>;
    })}
    {section === 'regular' && <>
      {due.some((p) => p.date! < day) && <Section title="Просрочено">{due.filter((p) => p.date! < day).map(regularRow)}</Section>}
      {due.some((p) => p.date === day) && <Section title="Сегодня">{due.filter((p) => p.date === day).map(regularRow)}</Section>}
      {!!future.length && <Section title="Предстоит">{future.map(regularRow)}</Section>}
    </>}
    {section === 'debt' && <>
      {entries.some((p) => p.direction !== 'owed') && <Section title="Я должен">{entries.filter((p) => p.direction !== 'owed').map(debtRow)}</Section>}
      {entries.some((p) => p.direction === 'owed') && <Section title="Мне должны">{entries.filter((p) => p.direction === 'owed').map(debtRow)}</Section>}
    </>}
    {section === 'template' && !!entries.length && <Section title="Шаблоны">{entries.map((p) => planRow(p,
      [accById.get(p.accountId ?? '')?.name, catById.get(p.categoryId ?? '')?.name].filter(Boolean).join(' · ')))}</Section>}
    {section === 'goal' && entries.map((p) => <div key={p.id} className="card plan-card">
      <strong>{p.name}</strong>
      <span>Накоплено {money(p.progress ?? 0)} из {money(p.amount)}</span>
      <ProgressBar value={(p.progress ?? 0) / p.amount} />
      <small>Осталось {money(remaining(p))}{p.date && ` · до ${dayLabel(p.date)}`}</small>
      <button className="link-btn" onClick={() => open(p.id)}>Открыть цель</button>
    </div>)}
    {section === 'asset' && !!entries.length && <Section title="Внешние активы">
      {entries.map((p) => planRow(p, 'Вне учтённых счетов'))}
    </Section>}
  </PlanPage>;
}

export function PlanTag({ tag, from, to }: { tag: string; from: string; to: string }) {
  const { operations } = useStore();
  const hits = sortOps(operations.filter((o) => o.type === 'expense' && countable(o) && o.date >= from && o.date <= to && operationTags(o).has(tag)));
  return <PlanPage title={tag} back="Теги">
    {hits.length ? <Section title="Операции">{hits.map((op) => <OpRow key={op.id} op={op} showDate={dayLabel(op.date)} />)}</Section>
      : <div className="card empty">Операций с этим тегом нет.</div>}
  </PlanPage>;
}

function Report() {
  const { operations, settings } = useStore();
  const day = today();
  const [mode, setMode] = useState<'month' | 'year' | 'custom'>('month');
  const [period, setPeriod] = useState(() => periodOf(day, settings.monthStart));
  const [year, setYear] = useState(() => Number(day.slice(0, 4)));
  const [from, setFrom] = useState(() => addDays(day, -30));
  const [to, setTo] = useState(day);
  const range = mode === 'month' ? periodRange(period, settings.monthStart) : mode === 'year'
    ? { from: `${year}-01-01`, to: `${year}-12-31` } : { from, to };
  const valid = !!range.from && !!range.to && range.from <= range.to;
  const result = totals(operations.filter((o) => o.date >= range.from && o.date <= range.to && o.date <= day));
  return <PlanPage title="Итоги" back="План">
    <Segmented label="Период отчёта" value={mode} onChange={setMode}
      options={[{ id: 'month', label: 'Месяц' }, { id: 'year', label: 'Год' }, { id: 'custom', label: 'Свой период' }]} />
    {mode === 'month' && <PeriodPicker period={period} start={settings.monthStart} change={setPeriod} />}
    {mode === 'year' && <div className="card plan-period">
      <button className="nav-btn" aria-label="Предыдущий год" onClick={() => setYear(year - 1)}><CaretLeft size={18} weight="bold" /></button>
      <strong>{year}</strong>
      <button className="nav-btn" aria-label="Следующий год" onClick={() => setYear(year + 1)}><CaretRight size={18} weight="bold" /></button>
    </div>}
    {mode === 'custom' && <Section>
      <label className="field"><span>С</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
      <label className="field"><span>По</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
    </Section>}
    {valid ? <Section>
      <Row title="Доходы" amount={money(result.income)} />
      <Row title="Расходы" amount={money(result.expense)} />
      <Row title="Разница" amount={money(result.income - result.expense, { sign: true })} />
    </Section> : <div className="card plan-danger" role="alert">Укажите начало и конец периода по порядку.</div>}
  </PlanPage>;
}
