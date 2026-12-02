import { useMemo, useState } from 'react';
import { MagnifyingGlass, X, CaretLeft, CaretRight } from '@phosphor-icons/react';
import { useStore } from '../store';
import { useNav } from '../nav';
import type { Operation } from '../model';
import { dayLabel, isoDate, money, MONTHS, MONTHS_GEN, parseIso, today } from '../format';
import { countable, sortOps } from '../stats';
import { Chips, Segmented } from '../ui';
import { OpRow } from '../OpRow';

type TypeFilter = 'all' | 'expense' | 'income' | 'transfer';

function dayTotal(ops: Operation[]) {
  let v = 0;
  for (const o of ops) {
    if (!countable(o)) continue;
    v += o.type === 'income' ? o.amount : -o.amount;
  }
  return v;
}

function DayGroups({ ops }: { ops: Operation[] }) {
  const groups: { date: string; items: Operation[] }[] = [];
  for (const o of ops) {
    const g = groups[groups.length - 1];
    if (g && g.date === o.date) g.items.push(o);
    else groups.push({ date: o.date, items: [o] });
  }
  return (
    <>
      {groups.map((g) => {
        const t = dayTotal(g.items);
        return (
          <section className="section" key={g.date}>
            <h2 className="section-title">
              <span>{dayLabel(g.date)}</span>
              <span>{t ? money(t, { sign: true, cents: false }) : ''}</span>
            </h2>
            <div className="list">{g.items.map((o) => <OpRow key={o.id} op={o} />)}</div>
          </section>
        );
      })}
    </>
  );
}

function Calendar({ ops }: { ops: Operation[] }) {
  const { openSheet } = useNav();
  const t = today();
  const [month, setMonth] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [sel, setSel] = useState(t);

  const first = new Date(month.y, month.m, 1);
  const days = new Date(month.y, month.m + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // понедельник — первый
  const spend = new Map<string, number>();
  const has = new Set<string>();
  for (const o of ops) {
    has.add(o.date);
    if (o.type === 'expense' && !o.excluded) spend.set(o.date, (spend.get(o.date) || 0) + o.amount);
  }
  const monthDates = Array.from({ length: days }, (_, i) => isoDate(new Date(month.y, month.m, i + 1)));
  const vals = monthDates.map((d) => spend.get(d) || 0).filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p: number) => vals[Math.min(vals.length - 1, Math.floor(vals.length * p))] || 0;
  const lv = (v: number) => (v <= 0 ? 0 : v <= q(0.25) ? 1 : v <= q(0.5) ? 2 : v <= q(0.8) ? 3 : 4);
  const monthSum = monthDates.reduce((s, d) => s + (spend.get(d) || 0), 0);
  const shift = (n: number) => setMonth((p) => { const x = p.y * 12 + p.m + n; return { y: Math.floor(x / 12), m: x % 12 }; });
  const selOps = sortOps(ops.filter((o) => o.date === sel));
  const sd = parseIso(sel);

  return (
    <>
      <section className="card" style={{ padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button className="nav-btn" aria-label="Предыдущий месяц" onClick={() => shift(-1)}><CaretLeft size={18} weight="bold" /></button>
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <strong style={{ fontWeight: 700 }}>{MONTHS[month.m]} {month.y}</strong>
            <span style={{ fontSize: 13, color: 'var(--text2)' }}>расходы {money(monthSum, { cents: false })}</span>
          </span>
          <button className="nav-btn" aria-label="Следующий месяц" onClick={() => shift(1)}><CaretRight size={18} weight="bold" /></button>
        </div>
        <div className="cal-grid">
          {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => <span key={d} className="cal-head">{d}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={'e' + i} />)}
          {monthDates.map((d, i) => {
            const future = d > t;
            const l = lv(spend.get(d) || 0);
            return (
              <button
                key={d}
                className={'cal-day' + (future ? ' future' : '')}
                aria-pressed={d === sel}
                aria-label={`${i + 1} ${MONTHS_GEN[month.m]}${spend.get(d) ? ', расходы ' + money(spend.get(d)!) : ''}`}
                onClick={() => setSel(d)}
                style={future ? undefined : { background: `var(--heat${l})`, color: l === 4 ? '#FFFFFF' : 'var(--text)' }}
              >
                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                  {i + 1}
                  <span style={{ width: 5, height: 5, borderRadius: 3, background: future && has.has(d) ? 'var(--accent)' : 'transparent' }} />
                </span>
              </button>
            );
          })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--text2)', padding: '2px 4px 0' }}>
          меньше
          {[0, 1, 2, 3, 4].map((l) => <span key={l} style={{ width: 13, height: 13, borderRadius: 4, background: `var(--heat${l})` }} />)}
          больше
        </div>
      </section>
      <section className="section">
        <h2 className="section-title"><span>{dayLabel(sel)}</span><span>{dayTotal(selOps) ? money(dayTotal(selOps), { sign: true, cents: false }) : ''}</span></h2>
        {selOps.length ? <div className="list">{selOps.map((o) => <OpRow key={o.id} op={o} />)}</div> : <div className="card empty">{sel > t ? 'Ничего не запланировано' : 'В этот день операций нет'}</div>}
        <button className="link-btn" style={{ alignSelf: 'flex-start', paddingLeft: 16 }} onClick={() => openSheet({ kind: 'op', date: sel })}>
          Добавить на {sd.getDate()} {MONTHS_GEN[sd.getMonth()]}
        </button>
      </section>
    </>
  );
}

export function Ops() {
  const { operations, catById, accById } = useStore();
  const { opsFilter, setOpsFilter } = useNav();
  const [view, setView] = useState<'list' | 'cal'>('list');
  const [type, setType] = useState<TypeFilter>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(150);

  const scoped = useMemo(
    () => operations.filter((o) => !opsFilter.accountId || o.accountId === opsFilter.accountId || o.toAccountId === opsFilter.accountId),
    [operations, opsFilter.accountId],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortOps(
      scoped.filter((o) => {
        if (type !== 'all' && o.type !== type && !(type === 'transfer' && o.type === 'adjust')) return false;
        if (!q) return true;
        const c = o.categoryId ? catById.get(o.categoryId) : undefined;
        const p = c?.parentId ? catById.get(c.parentId) : undefined;
        const hay = [o.note, c?.name, p?.name, accById.get(o.accountId)?.name, (o.amount / 100).toString()].join(' ').toLowerCase();
        return hay.includes(q);
      }),
    );
  }, [scoped, type, query, catById, accById]);

  const accFilter = opsFilter.accountId ? accById.get(opsFilter.accountId) : undefined;

  return (
    <main className="screen">
      <div className="navbar" />
      <h1 className="large-title">Операции</h1>
      {accFilter && (
        <button className="chip" aria-pressed="true" onClick={() => setOpsFilter({})} style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 6 }} aria-label={`Сбросить фильтр по счёту ${accFilter.name}`}>
          {accFilter.name}<X size={14} weight="bold" aria-hidden="true" />
        </button>
      )}
      <Segmented label="Вид" value={view} onChange={setView} options={[{ id: 'list', label: 'Список' }, { id: 'cal', label: 'Календарь' }]} />

      {view === 'cal' ? (
        <Calendar ops={scoped} />
      ) : (
        <>
          <label className="search">
            <MagnifyingGlass size={17} aria-hidden="true" />
            <input type="search" aria-label="Поиск" placeholder="Поиск: заметка, категория, сумма" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <Chips
            value={type}
            onChange={setType}
            options={[{ id: 'all', label: 'Все' }, { id: 'expense', label: 'Расходы' }, { id: 'income', label: 'Доходы' }, { id: 'transfer', label: 'Переводы' }]}
          />
          {filtered.length === 0 ? (
            <div className="card empty">{operations.length ? 'Ничего не нашлось' : 'Операций пока нет. Нажми «+», чтобы добавить первую.'}</div>
          ) : (
            <DayGroups ops={filtered.slice(0, limit)} />
          )}
          {filtered.length > limit && <button className="btn secondary" onClick={() => setLimit((l) => l + 150)}>Показать ещё</button>}
        </>
      )}
    </main>
  );
}
