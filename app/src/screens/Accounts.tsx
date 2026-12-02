import { useState } from 'react';
import { Plus, Scales, Archive, Trash } from '@phosphor-icons/react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { type Account, type AccountType, SWATCHES, uid } from '../model';
import { amountInput, money, nowTime, parseAmount, today } from '../format';
import { ACCOUNT_ICONS } from '../icons';
import { IconSquare, NavBar, Row, Section, Segmented, Sheet, ToggleRow } from '../ui';

export function Accounts() {
  const { accounts, balances, total } = useStore();
  const { pop, push } = useNav();
  const active = accounts.filter((a) => !a.archived).sort((a, b) => a.order - b.order);
  const archived = accounts.filter((a) => a.archived);
  return (
    <main className="screen no-tabbar">
      <NavBar back={{ label: 'Настройки', onClick: pop }} right={<button className="nav-btn" aria-label="Добавить счёт" onClick={() => push({ name: 'account' })}><Plus size={22} weight="bold" /></button>} />
      <h1 className="large-title">Счета</h1>
      <div className="subtitle">Всего <strong>{money(total)}</strong></div>
      <Section footer="Нажми на счёт, чтобы изменить название, остаток или убрать его в архив.">
        {active.map((a) => (
          <Row key={a.id} icon={ACCOUNT_ICONS[a.type]} color={a.color} title={a.name} sub={a.inTotal ? undefined : 'не входит в общий баланс'} amount={money(balances.get(a.id) || 0)} chevron onClick={() => push({ name: 'account', id: a.id })} />
        ))}
        <Row className="action" icon={Plus} color="#8E8E93" title="Добавить счёт" onClick={() => push({ name: 'account' })} />
      </Section>
      {archived.length > 0 && (
        <Section title="Архив">
          {archived.map((a) => <Row key={a.id} icon={ACCOUNT_ICONS[a.type]} color="#8E8E93" title={a.name} amount={money(balances.get(a.id) || 0)} amountClass="muted" chevron onClick={() => push({ name: 'account', id: a.id })} />)}
        </Section>
      )}
    </main>
  );
}

export function AccountEdit({ id }: { id?: string }) {
  const { accounts, operations, balances, saveAccount } = useStore();
  const { pop, openSheet, showToast } = useNav();
  const existing = id ? accounts.find((a) => a.id === id) : undefined;
  const [name, setName] = useState(existing?.name || '');
  const [type, setType] = useState<AccountType>(existing?.type || 'card');
  const [color, setColor] = useState(existing?.color || SWATCHES[2]);
  const [initial, setInitial] = useState(existing ? amountInput(existing.initial) : '');
  const [inTotal, setInTotal] = useState(existing?.inTotal ?? true);
  const used = existing ? operations.some((o) => o.accountId === existing.id || o.toAccountId === existing.id) : false;

  const parsedInitial = initial.trim() === '' ? 0 : parseAmount(initial.replace('-', ''));
  const negative = initial.trim().startsWith('-') || initial.trim().startsWith('−');
  const valid = name.trim().length > 0 && parsedInitial !== null;

  const save = async () => {
    if (!valid) return;
    const a: Account = {
      id: existing?.id || uid(),
      name: name.trim(),
      type, color,
      initial: (negative ? -1 : 1) * (parsedInitial || 0),
      inTotal,
      archived: existing?.archived || false,
      order: existing?.order ?? accounts.length,
    };
    await saveAccount(a);
    pop();
  };

  const toggleArchive = async () => {
    if (!existing) return;
    await saveAccount({ ...existing, archived: !existing.archived });
    showToast({ text: existing.archived ? 'Счёт возвращён из архива' : 'Счёт перенесён в архив' });
    pop();
  };

  return (
    <main className="screen no-tabbar">
      <NavBar back={{ label: 'Счета', onClick: pop }} right={<button className="nav-btn strong" disabled={!valid} onClick={save}>Готово</button>} />
      <h1 className="large-title">{existing ? existing.name : 'Новый счёт'}</h1>
      {existing && <div className="subtitle">Сейчас на счёте <strong>{money(balances.get(existing.id) || 0)}</strong></div>}

      <div className="list">
        <div className="field">
          <label htmlFor="acc-name">Название</label>
          <input id="acc-name" placeholder="Например, Карта Сбера" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="acc-init">{used ? 'Начальный остаток' : 'Остаток сейчас'}</label>
          <input id="acc-init" inputMode="decimal" placeholder="0 ₽" value={initial} onChange={(e) => setInitial(e.target.value)} />
        </div>
      </div>
      {used && <div className="section-foot" style={{ marginTop: -8 }}>Остаток на момент начала учёта. Чтобы выровнять с банком, используй корректировку ниже.</div>}

      <Segmented label="Тип счёта" value={type} onChange={setType} options={[{ id: 'card', label: 'Карта' }, { id: 'cash', label: 'Наличные' }, { id: 'savings', label: 'Вклад' }, { id: 'other', label: 'Другое' }]} />

      <section className="section">
        <h2 className="section-title"><span>Цвет</span></h2>
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <IconSquare icon={ACCOUNT_ICONS[type]} color={color} size={44} />
          <div className="swatches" role="radiogroup" aria-label="Цвет счёта">
            {SWATCHES.map((c) => <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={c} className="swatch" style={{ background: c, width: 32, height: 32 }} onClick={() => setColor(c)} />)}
          </div>
        </div>
      </section>

      <div className="list">
        <ToggleRow id="acc-total" title="Учитывать в общем балансе" checked={inTotal} onChange={setInTotal} />
      </div>

      {existing && (
        <div className="list">
          <Row className="action" icon={Scales} color="#5856D6" title="Корректировать остаток" sub="если сумма разошлась с банком" onClick={() => openSheet({ kind: 'adjust', accountId: existing.id })} />
          <Row className="action" icon={Archive} color="#8E8E93" title={existing.archived ? 'Вернуть из архива' : 'Убрать в архив'} sub={existing.archived ? undefined : 'операции сохранятся'} onClick={toggleArchive} />
        </div>
      )}
      {existing && !used && (
        <button className="btn danger" onClick={async () => { await saveAccount({ ...existing, archived: true }); pop(); }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Trash size={18} />Скрыть счёт
        </button>
      )}
    </main>
  );
}

export function AdjustSheet({ accountId }: { accountId: string }) {
  const { accById, balances, saveOp } = useStore();
  const { closeSheet, showToast } = useNav();
  const acc = accById.get(accountId);
  const current = balances.get(accountId) || 0;
  const [value, setValue] = useState('');
  const parsed = parseAmount(value.replace(/^[-−]/, ''));
  const target = parsed === null ? null : (/^[-−]/.test(value.trim()) ? -parsed : parsed);
  const diff = target === null ? 0 : target - current;

  const save = async () => {
    if (target === null || diff === 0) return;
    const now = Date.now();
    await saveOp({ id: uid(), type: 'adjust', amount: diff, accountId, date: today(), time: nowTime(), note: '', excluded: true, createdAt: now, updatedAt: now });
    closeSheet();
    showToast({ text: `Остаток «${acc?.name}» обновлён` });
  };

  return (
    <Sheet onClose={closeSheet} label="Корректировка остатка">
      <NavBar left={<button className="nav-btn" style={{ paddingLeft: 0 }} onClick={closeSheet}>Отмена</button>} title="Корректировка" right={<button className="nav-btn strong" style={{ paddingRight: 0 }} disabled={target === null || diff === 0} onClick={save}>Готово</button>} />
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 15, color: 'var(--text2)' }}>{acc?.name} · в приложении</span>
        <span style={{ fontSize: 28, fontWeight: 700 }}>{money(current)}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <label htmlFor="adj" style={{ fontSize: 13, color: 'var(--text2)' }}>Реальный остаток в банке, ₽</label>
        <input id="adj" className="amount-input" inputMode="decimal" placeholder="0" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
      </div>
      {target !== null && diff !== 0 && (
        <div className="section-foot" style={{ textAlign: 'center' }}>
          Будет записана корректировка {money(diff, { sign: true })}. В доходы и расходы она не попадёт.
        </div>
      )}
      <button className="btn" disabled={target === null || diff === 0} onClick={save}>Сохранить</button>
    </Sheet>
  );
}
