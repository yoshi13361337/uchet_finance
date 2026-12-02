import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { type Operation, type OpType, uid } from '../model';
import { amountInput, money, nowTime, parseAmount, today } from '../format';
import { catIcon } from '../icons';
import { IconSquare, NavBar, Segmented, Sheet, ToggleRow } from '../ui';

const LAST_KEY = 'uchet:last';

function readLast(): { expense?: string; income?: string; account?: string } {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) || '{}');
  } catch {
    return {};
  }
}
function writeLast(v: { expense?: string; income?: string; account?: string }) {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ ...readLast(), ...v }));
  } catch {
    /* хранилище недоступно — не страшно */
  }
}

function PlanOperation({ op }: { op: Operation }) {
  const { closeSheet, showToast } = useNav();
  const { accById, saveOpNote, deleteOp, restoreOp } = useStore();
  const [note, setNote] = useState(op.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const gate = useRef(false);
  const title = op.planLink?.kind === 'regular' ? 'Регулярный платёж'
    : op.planLink?.kind === 'goal' ? 'Пополнение цели' : 'Погашение долга';
  async function run(remove: boolean) {
    if (gate.current) return;
    gate.current = true;
    setBusy(true);
    setError('');
    try {
      if (remove) {
        const removed = await deleteOp(op.id);
        closeSheet();
        if (removed) showToast({ text: 'Операция удалена', undo: () => void restoreOp(removed).catch((e: Error) =>
          showToast({ text: e.message })) });
      } else {
        await saveOpNote(op.id, note.trim());
        closeSheet();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить изменение.');
    } finally {
      gate.current = false;
      setBusy(false);
    }
  }
  return (
    <Sheet onClose={closeSheet} label={title}>
      <NavBar left={<button className="nav-btn" onClick={closeSheet}>Отмена</button>} title={title}
        right={<button className="nav-btn strong" disabled={busy || note === op.note} onClick={() => void run(false)}>Готово</button>} />
      <div className="card plan-card">
        <strong>{money(op.amount)} · {op.date}</strong>
        <span>{accById.get(op.accountId)?.name}{op.toAccountId ? ' → ' + accById.get(op.toAccountId)?.name : ''}</span>
        <small>Операция связана с записью в «Плане».</small>
      </div>
      <div className="list">
        <label className="field"><span>Заметка</span><input type="text" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      </div>
      {error && <div className="card" role="alert">{error}</div>}
      <button className="btn danger" disabled={busy} onClick={() => void run(true)}>Удалить операцию</button>
    </Sheet>
  );
}

export function OpSheet(props: { id?: string; type?: OpType; accountId?: string; date?: string }) {
  const { operations } = useStore();
  const existing = props.id ? operations.find((op) => op.id === props.id) : undefined;
  if (existing?.planLink) return <PlanOperation op={existing} />;
  return <EditableOpSheet {...props} />;
}

function EditableOpSheet({ id, type: presetType, accountId: presetAcc, date: presetDate }: { id?: string; type?: OpType; accountId?: string; date?: string }) {
  const { operations, categories, accounts, catById, saveOp, deleteOp, restoreOp } = useStore();
  const { closeSheet, showToast } = useNav();
  const existing = id ? operations.find((o) => o.id === id) : undefined;
  const last = useMemo(readLast, []);
  const activeAccounts = accounts.filter((a) => !a.archived || a.id === existing?.accountId || a.id === existing?.toAccountId).sort((a, b) => a.order - b.order);
  const firstAcc = presetAcc || (last.account && activeAccounts.some((a) => a.id === last.account) ? last.account : activeAccounts[0]?.id) || '';

  const [type, setType] = useState<OpType>(existing?.type || presetType || 'expense');
  const [amount, setAmount] = useState(existing ? amountInput(Math.abs(existing.amount)) : '');
  const [catId, setCatId] = useState<string | undefined>(existing?.categoryId ?? (presetType === 'income' ? last.income : last.expense));
  const [accountId, setAccountId] = useState(existing?.accountId || firstAcc);
  const [toAccountId, setToAccountId] = useState(existing?.toAccountId || activeAccounts.find((a) => a.id !== firstAcc)?.id || '');
  const [fee, setFee] = useState(existing?.fee ? amountInput(existing.fee) : '');
  const [date, setDate] = useState(existing?.date || presetDate || today());
  const [time, setTime] = useState(existing?.time || nowTime());
  const [note, setNote] = useState(existing?.note || '');
  const [excluded, setExcluded] = useState(existing?.excluded || false);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!existing) setTimeout(() => amountRef.current?.focus(), 250);
  }, [existing]);

  const kind = type === 'income' ? 'income' : 'expense';
  const tops = categories.filter((c) => c.kind === kind && !c.parentId && !c.archived).sort((a, b) => a.order - b.order);
  const selected = catId ? catById.get(catId) : undefined;
  const selectedTop = selected ? (selected.parentId ? catById.get(selected.parentId) : selected) : undefined;
  const validCat = selectedTop && selectedTop.kind === kind ? selectedTop : undefined;
  const subs = validCat ? categories.filter((c) => c.parentId === validCat.id && !c.archived).sort((a, b) => a.order - b.order) : [];

  const parsed = parseAmount(amount);
  const parsedFee = fee ? parseAmount(fee) : 0;
  const isAdjust = type === 'adjust';
  const valid =
    isAdjust ||
    (parsed !== null && parsed > 0 && !!accountId && (type === 'transfer' ? !!toAccountId && toAccountId !== accountId && parsedFee !== null : !!validCat));

  const changeType = (t: OpType) => {
    setType(t);
    if (t === 'expense' || t === 'income') {
      const remembered = t === 'income' ? last.income : last.expense;
      const c = remembered ? catById.get(remembered) : undefined;
      setCatId(c && c.kind === t && !c.archived ? c.id : undefined);
    }
  };

  const save = async () => {
    if (!valid) return;
    const now = Date.now();
    const op: Operation = {
      id: existing?.id || uid(),
      type,
      amount: isAdjust ? existing!.amount : parsed!,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      fee: type === 'transfer' && parsedFee ? parsedFee : undefined,
      categoryId: type === 'expense' || type === 'income' ? catId && catById.get(catId)?.kind === kind ? catId : validCat?.id : undefined,
      date, time, note: note.trim(),
      excluded: type === 'transfer' || isAdjust ? true : excluded,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    await saveOp(op);
    if (type === 'expense' || type === 'income') writeLast({ [type]: op.categoryId, account: accountId });
    else writeLast({ account: accountId });
    closeSheet();
  };

  const remove = async () => {
    if (!existing) return;
    const removed = await deleteOp(existing.id);
    closeSheet();
    if (removed) showToast({ text: 'Операция удалена', undo: () => void restoreOp(removed).catch((e: Error) => showToast({ text: e.message })) });
  };

  const title = existing ? (isAdjust ? 'Корректировка' : 'Операция') : 'Новая операция';

  return (
    <Sheet onClose={closeSheet} label={title}>
      <NavBar
        left={<button className="nav-btn" onClick={closeSheet} style={{ paddingLeft: 0 }}>Отмена</button>}
        title={title}
        right={<button className="nav-btn strong" onClick={save} disabled={!valid} style={{ paddingRight: 0 }}>Готово</button>}
      />

      {!isAdjust && (
        <Segmented
          label="Тип операции"
          value={type}
          onChange={changeType}
          options={[{ id: 'expense', label: 'Расход' }, { id: 'income', label: 'Доход' }, { id: 'transfer', label: 'Перевод' }]}
        />
      )}

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '6px 0' }}>
        <label htmlFor="op-amount" style={{ fontSize: 13, color: 'var(--text2)' }}>Сумма, ₽</label>
        {isAdjust ? (
          <div className="amount-input" style={{ color: existing!.amount < 0 ? 'var(--text)' : 'var(--income)' }}>{money(existing!.amount, { sign: true })}</div>
        ) : (
          <input
            id="op-amount"
            ref={amountRef}
            className="amount-input"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,\sкk]/gi, ''))}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            style={{ color: type === 'income' ? 'var(--income)' : 'var(--text)' }}
          />
        )}
        {isAdjust && <span style={{ fontSize: 13, color: 'var(--text2)', textAlign: 'center' }}>Выравнивание остатка с банком. В статистике не учитывается.</span>}
      </div>

      {(type === 'expense' || type === 'income') && (
        <>
          <div className="cat-grid" role="radiogroup" aria-label="Категория">
            {tops.map((c) => {
              const on = validCat?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-pressed={on}
                  className="cat-btn"
                  onClick={() => setCatId(c.id)}
                >
                  <span style={{ borderRadius: 13, boxShadow: on ? `0 0 0 3px var(--card), 0 0 0 5px ${c.color}` : 'none' }}>
                    <IconSquare icon={catIcon(c.icon)} color={c.color} size={50} />
                  </span>
                  <span className="lbl">{c.name}</span>
                </button>
              );
            })}
          </div>
          {subs.length > 0 && validCat && (
            <div className="chips" aria-label="Подкатегория">
              <button type="button" className="chip" aria-pressed={catId === validCat.id} onClick={() => setCatId(validCat.id)}>Без подкатегории</button>
              {subs.map((s) => (
                <button key={s.id} type="button" className="chip" aria-pressed={catId === s.id} onClick={() => setCatId(s.id)}>{s.name}</button>
              ))}
            </div>
          )}
        </>
      )}

      <div className="list">
        {type === 'transfer' ? (
          <>
            <div className="field">
              <label htmlFor="op-from">Откуда</label>
              <select id="op-from" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="op-to">Куда</label>
              <select id="op-to" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                {activeAccounts.filter((a) => a.id !== accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="op-fee">Комиссия</label>
              <input id="op-fee" inputMode="decimal" placeholder="0 ₽" value={fee} onChange={(e) => setFee(e.target.value)} />
            </div>
          </>
        ) : (
          !isAdjust && (
            <div className="field">
              <label htmlFor="op-acc">Счёт</label>
              <select id="op-acc" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          )
        )}
        <div className="field">
          <label htmlFor="op-date">Дата</label>
          <span style={{ display: 'flex', gap: 6 }}>
            <input id="op-date" type="date" className="pill" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            <input aria-label="Время" type="time" className="pill" value={time} onChange={(e) => setTime(e.target.value)} />
          </span>
        </div>
        <div className="field">
          <label htmlFor="op-note">Заметка</label>
          <input id="op-note" placeholder="Необязательно" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>

      {(type === 'expense' || type === 'income') && (
        <div className="list">
          <ToggleRow id="op-excl" title="Не учитывать в статистике" sub="Например, крупный разовый возврат" checked={excluded} onChange={setExcluded} />
        </div>
      )}

      {type === 'transfer' && <div className="section-foot">Переводы между своими счетами не попадают в доходы и расходы.</div>}

      <button className="btn" onClick={save} disabled={!valid}>{existing ? 'Сохранить' : 'Добавить'}</button>
      {existing && <button className="btn danger" onClick={remove}>Удалить операцию</button>}
    </Sheet>
  );
}
