import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { amountInput, dayLabel, money, parseAmount, today } from '../format';
import { uid, type DebtDirection, type Plan, type PlanKind } from '../model';
import { useNav } from '../nav';
import { creditSchedule, monthlyDate, remaining } from '../plans';
import { useStore } from '../store';
import { ProgressBar, Row, Section } from '../ui';
import { PlanPage } from './Plan';

const DIRECTIONS: Record<DebtDirection, string> = { owe: 'Я должен', owed: 'Мне должны', loan: 'Кредит' };
const BACK: Record<PlanKind, string> = {
  budget: 'Лимиты', template: 'Шаблоны', regular: 'Платежи', debt: 'Долги', goal: 'Цели', asset: 'Капитал',
};
const EDIT_TITLES: Record<PlanKind, string> = {
  budget: 'Лимит расходов', template: 'Шаблон расхода', regular: 'Регулярный платёж',
  debt: 'Долг или кредит', goal: 'Цель', asset: 'Внешний актив',
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function AmountField({ name = 'amount', label = 'Сумма, ₽', amount = 0, onChange }: {
  name?: string; label?: string; amount?: number; onChange?: (value: string) => void;
}) {
  return <Field label={label}>
    <input type="text" name={name} inputMode="decimal" defaultValue={amountInput(amount)} autoComplete="off" placeholder="0"
      onChange={onChange && ((event) => onChange(event.target.value))} required />
  </Field>;
}

function AccountOptions({ keep }: { keep?: string }) {
  const { accounts } = useStore();
  return [...accounts].filter((a) => !a.archived || a.id === keep).sort((a, b) => a.order - b.order).map((a) =>
    <option key={a.id} value={a.id} disabled={a.archived}>{a.name}{a.archived ? ' (архив)' : ''}</option>);
}

function CategoryOptions({ keep }: { keep?: string }) {
  const { categories, catById } = useStore();
  const expense = categories.filter((c) => c.kind === 'expense' && (!c.archived || c.id === keep));
  const label = (id: string) => {
    const category = catById.get(id)!;
    const parent = category.parentId && catById.get(category.parentId);
    return (parent ? parent.name + ' · ' : '') + category.name + (category.archived ? ' (архив)' : '');
  };
  return expense.sort((a, b) => label(a.id).localeCompare(label(b.id), 'ru')).map((c) =>
    <option key={c.id} value={c.id} disabled={c.archived}>{label(c.id)}</option>);
}

function usePlanAction() {
  const { pop, showToast } = useNav();
  const gate = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(action: () => Promise<void>, message: string, leave = true) {
    if (gate.current) return;
    gate.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
      if (leave) pop();
      showToast({ text: message });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить запись.');
    } finally {
      gate.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function readAmount(data: FormData, key = 'amount') {
  const number = parseAmount(String(data.get(key) ?? ''));
  if (!number || !Number.isSafeInteger(number) || number <= 0) throw new Error('Введите положительную сумму в рублях и копейках.');
  return number;
}

function PlanError({ error }: { error: string }) {
  return error ? <div className="card plan-danger" role="alert">{error}</div> : null;
}

function MissingPlan() {
  return <PlanPage title="План" back="Назад"><div className="card empty">Запись удалена или недоступна.</div></PlanPage>;
}

export function PlanEdit({ kind, id }: { kind: PlanKind; id?: string }) {
  const { settings, changePlan } = useStore();
  const [previous] = useState(() => settings.plans?.find((p) => p.id === id));
  const [newId] = useState(uid);
  const [direction, setDirection] = useState<DebtDirection>(previous?.direction ?? 'owe');
  const { busy, error, run } = usePlanAction();
  const isExpense = kind === 'template' || kind === 'regular';
  const isCredit = kind === 'debt' && direction === 'loan';
  if (id && !previous) return <MissingPlan />;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const get = (key: string) => String(data.get(key) ?? '').trim() || undefined;
    void run(async () => {
      const plan: Plan = {
        id: previous?.id ?? newId, kind, name: get('name') ?? '', amount: readAmount(data),
        categoryId: get('categoryId'), accountId: get('accountId'), date: get('date'),
        direction: kind === 'debt' ? direction : undefined,
        installment: isCredit ? readAmount(data, 'installment') : undefined, firstDue: get('firstDue'),
      };
      await changePlan({ action: 'save', plan, previous });
    }, 'Запись сохранена');
  }

  return <PlanPage title={EDIT_TITLES[kind]} back={BACK[kind]}>
    <form className="plan-form" onSubmit={submit}>
      <Section footer={kind === 'asset' ? 'Укажите стоимость имущества или средств вне учтённых счетов.'
        : kind === 'budget' ? 'Лимит верхней категории включает её подкатегории.'
        : kind === 'regular' ? 'Платёж повторяется ежемесячно. В коротком месяце используется последний день.' : undefined}>
        <Field label="Название"><input type="text" name="name" defaultValue={previous?.name} maxLength={100} required /></Field>
        <AmountField amount={previous?.amount} label={kind === 'goal' ? 'Целевая сумма, ₽' : kind === 'budget' ? 'Лимит, ₽' : kind === 'asset' ? 'Стоимость, ₽' : kind === 'debt' ? 'Основной долг, ₽' : 'Сумма, ₽'} />
        {isExpense && <Field label="Счёт">
          <select name="accountId" defaultValue={previous?.accountId ?? ''} required>
            <option value="" disabled>Выберите счёт</option><AccountOptions keep={previous?.accountId} />
          </select>
        </Field>}
        {(isExpense || kind === 'budget') && <Field label="Категория">
          <select name="categoryId" defaultValue={previous?.categoryId ?? ''} required={isExpense}>
            <option value="" disabled={isExpense}>{isExpense ? 'Выберите категорию' : 'Все расходы'}</option>
            <CategoryOptions keep={previous?.categoryId} />
          </select>
        </Field>}
        {kind === 'debt' && <Field label="Направление">
          <select name="direction" value={direction} onChange={(e) => setDirection(e.target.value as DebtDirection)}
            disabled={(previous?.progress ?? 0) > 0 && previous?.direction === 'owed'}>
            {Object.entries(DIRECTIONS).map(([key, title]) =>
              <option key={key} value={key} disabled={(previous?.progress ?? 0) > 0 && key === 'owed' && previous?.direction !== 'owed'}>{title}</option>)}
          </select>
        </Field>}
        {(kind === 'regular' || kind === 'debt' || kind === 'goal') && <Field label={kind === 'regular' ? 'Следующая дата' : 'Срок'}>
          <input type="date" name="date" defaultValue={previous?.date ?? (kind === 'regular' ? today() : '')} required={kind === 'regular'} />
        </Field>}
      </Section>
      {isCredit && <Section title="График основного долга" footer="Проценты и комиссии по договору можно записать отдельным расходом.">
        <AmountField name="installment" label="Взнос, ₽" amount={previous?.installment} />
        <Field label="Первый платёж"><input type="date" name="firstDue" defaultValue={previous?.firstDue} required /></Field>
      </Section>}
      <PlanError error={error} />
      <button className="btn" disabled={busy}>Сохранить</button>
    </form>
  </PlanPage>;
}

function ScheduleRows({ plan, from, length }: { plan: Plan; from: number; length: number }) {
  return <>{creditSchedule(plan, from, length).map(({ date, amount, paid }) =>
    <Row key={date} title={dayLabel(date)} amount={money(amount)} sub={paid === amount ? 'Погашен'
      : paid > 0 ? `Внесено ${money(paid)} · осталось ${money(amount - paid)}`
      : date < today() ? 'Просрочен' : 'Предстоит'} />)}</>;
}

export function PlanDetail({ id }: { id: string }) {
  const { settings, accById, catById, changePlan } = useStore();
  const { push } = useNav();
  const plan = settings.plans?.find((p) => p.id === id);
  const [confirm, setConfirm] = useState(false);
  const { busy, error, run } = usePlanAction();
  if (!plan) return <MissingPlan />;
  const progress = plan.progress ?? 0;
  const rest = remaining(plan);
  const isCredit = plan.kind === 'debt' && plan.direction === 'loan';
  const isProgress = plan.kind === 'goal' || plan.kind === 'debt';
  const scheduleCount = isCredit && plan.installment && plan.firstDue ? Math.ceil(plan.amount / plan.installment) : 0;
  const nextIndex = scheduleCount && plan.installment ? Math.floor(progress / plan.installment) : 0;
  const next = creditSchedule(plan, nextIndex, 1)[0];
  const previewStart = Math.max(0, Math.min(nextIndex, scheduleCount - 1) - 1);
  const edit = () => push({ name: 'planEdit', kind: plan.kind, id });
  const record = () => push({ name: 'planRecord', id });
  return <PlanPage title={plan.name} back={BACK[plan.kind]}>
    {isProgress ? <div className="card plan-card">
      <strong>Остаток {money(rest)}</strong>
      <span>{plan.kind === 'goal' ? 'Накоплено' : 'Погашено'} {money(progress)} из {money(plan.amount)}</span>
      <ProgressBar value={progress / plan.amount} />
      {plan.date && <small className={rest > 0 && plan.date < today() ? 'plan-danger' : undefined}>Срок {dayLabel(plan.date)}</small>}
      {next && rest > 0 && <small>Ближайший взнос {dayLabel(next.date)}</small>}
    </div> : <Section>
      <Row title={plan.kind === 'budget' ? 'Лимит' : 'Сумма'} amount={money(plan.amount)} />
      {plan.accountId && <Row title="Счёт" sub={accById.get(plan.accountId)?.name ?? 'Счёт недоступен'} />}
      {plan.categoryId && <Row title="Категория" sub={catById.get(plan.categoryId)?.name ?? 'Категория недоступна'} />}
      {plan.kind === 'regular' && plan.date && <Row title="Следующий платёж" sub={dayLabel(plan.date)} />}
    </Section>}
    {plan.kind === 'template' && <button className="btn" onClick={record}>Записать расход</button>}
    {plan.kind === 'regular' && <button className="btn" disabled={!plan.date || plan.date > today()} onClick={record}>Подтвердить платёж</button>}
    {isProgress && rest > 0 && <button className="btn" onClick={record}>
      {plan.kind === 'goal' ? 'Пополнить цель' : plan.direction === 'owed' ? 'Записать возврат' : 'Записать погашение'}
    </button>}
    {isCredit && (scheduleCount ? <Section title="График основного долга">
      <ScheduleRows plan={plan} from={previewStart} length={3} />
      <Row title="Весь график" chevron onClick={() => push({ name: 'planSchedule', id })} />
    </Section> : <div className="card empty">Укажите сумму взноса и дату первого платежа, чтобы построить график.</div>)}
    <button className="btn secondary" onClick={edit}>Изменить</button>
    {confirm ? <Section footer="Записанные движения по счетам останутся в истории.">
      <Row title="Удалить запись из плана?" />
      <Row className="danger" title="Удалить" onClick={busy ? undefined : () => void run(
        () => changePlan({ action: 'delete', previous: plan }), 'Запись удалена')} />
      <Row className="action" title="Отмена" onClick={() => setConfirm(false)} />
    </Section> : <button className="btn danger" onClick={() => setConfirm(true)}>Удалить запись</button>}
    <PlanError error={error} />
  </PlanPage>;
}

export function PlanRecord({ id }: { id: string }) {
  const { settings, accounts, catById, changePlan } = useStore();
  const [plan] = useState(() => settings.plans?.find((p) => p.id === id));
  const [operationId] = useState(uid);
  const { busy, error, run } = usePlanAction();
  const rest = plan ? remaining(plan) : 0;
  const defaultAmount = plan?.installment ? Math.min(plan.installment, rest) : 0;
  const [enteredAmount, setEnteredAmount] = useState(() => amountInput(defaultAmount));
  if (!plan) return <MissingPlan />;
  const active = accounts.filter((a) => !a.archived).sort((a, b) => a.order - b.order);
  const isRegular = plan.kind === 'regular';
  const isGoal = plan.kind === 'goal';
  const isMovement = isGoal || plan.kind === 'debt';
  const isOwed = plan.direction === 'owed';
  const parsed = parseAmount(enteredAmount) ?? 0;
  const validAmount = parsed > 0 && Number.isSafeInteger(parsed) && parsed <= rest;
  const canRecord = active.length >= (isGoal ? 2 : 1) && (!isRegular || !!plan.date && plan.date <= today());
  const first = plan.accountId ? active.find((a) => a.id === plan.accountId)?.id ?? '' : active[0]?.id ?? '';
  const destination = active.find((a) => a.type === 'savings' && a.id !== first)?.id ?? active.find((a) => a.id !== first)?.id ?? '';
  const title = isGoal ? 'Пополнение цели' : isRegular ? plan.name : isOwed ? 'Возврат долга' : isMovement ? 'Погашение долга' : plan.name;
  const label = isGoal ? 'Записать перевод' : isRegular ? 'Подтвердить платёж' : isOwed ? 'Записать возврат'
    : isMovement ? 'Записать погашение' : 'Записать расход';

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!plan || !canRecord) return;
    const data = new FormData(e.currentTarget);
    void run(async () => {
      await changePlan({
        action: 'record', previous: plan, operationId,
        accountId: String(data.get('accountId') ?? ''), toAccountId: String(data.get('toAccountId') ?? '') || undefined,
        amount: isMovement ? readAmount(data) : undefined,
      });
    }, 'Операция записана');
  }

  return <PlanPage title={title} back={BACK[plan.kind]}>
    <form className="plan-form" onSubmit={submit}>
      <Section title={isRegular ? 'Подтверждение платежа' : undefined} footer={isGoal
        ? 'Пополнение записывается как перевод между счетами.'
        : isMovement ? 'Основной долг изменяет баланс счёта и остаток долга. В статистику доходов и расходов он не входит.'
        : 'Запись появится в «Операциях» после подтверждения.'}>
        {isMovement ? <AmountField amount={defaultAmount} onChange={setEnteredAmount} /> : <Row title="Расход" amount={money(plan.amount)} />}
        <Field label={isGoal ? 'Со счёта' : 'Счёт'}><select name="accountId" defaultValue={first} required><option value="" disabled>Выберите счёт</option><AccountOptions /></select></Field>
        {isGoal && <Field label="На счёт"><select name="toAccountId" defaultValue={destination} required><AccountOptions /></select></Field>}
        {!isMovement && <Row title="Категория" sub={catById.get(plan.categoryId ?? '')?.name ?? 'Категория недоступна'} />}
        {isRegular && plan.date && <>
          <Row title="Дата операции" sub={dayLabel(plan.date)} />
          <Row title="Следующий платёж" sub={dayLabel(monthlyDate(plan.date, 1, plan.anchor))} />
        </>}
        {isMovement && <Row title={isGoal ? 'Будет накоплено' : 'Остаток после платежа'}
          amount={money(isGoal ? (plan.progress ?? 0) + (validAmount ? parsed : 0) : rest - (validAmount ? parsed : 0))} />}
      </Section>
      {!canRecord && <PlanError error={isGoal ? 'Для пополнения нужны два действующих счёта.' : !active.length
        ? 'Добавьте действующий счёт.' : 'Дата платежа ещё не наступила.'} />}
      <PlanError error={error} />
      <button className="btn" disabled={busy || !canRecord}>{label}</button>
    </form>
  </PlanPage>;
}

export function PlanSchedule({ id }: { id: string }) {
  const { settings } = useStore();
  const [page, setPage] = useState(0);
  const plan = settings.plans?.find((p) => p.id === id);
  if (!plan?.installment || !plan.firstDue) return <MissingPlan />;
  const count = Math.ceil(plan.amount / plan.installment);
  const pageSize = 24;
  const last = Math.ceil(count / pageSize) - 1;
  const current = Math.min(page, last);
  return <PlanPage title="График платежей" back="Кредит">
    <Section title="Основной долг" footer={plan.name}><ScheduleRows plan={plan} from={current * pageSize} length={pageSize} /></Section>
    {last > 0 && <div className="card plan-period">
      <button className="nav-btn" disabled={current === 0} onClick={() => setPage(current - 1)}>Назад</button>
      <span>{current + 1} из {last + 1}</span>
      <button className="nav-btn" disabled={current === last} onClick={() => setPage(current + 1)}>Далее</button>
    </div>}
  </PlanPage>;
}
