import { useState } from 'react';
import { CaretLeft, CaretRight, CaretDown } from '@phosphor-icons/react';
import { useStore } from '../store';
import { money, periodLabel, periodOf, periodShort, samePeriod, shiftPeriod, short, today, type Period } from '../format';
import { byTopCategory, bySubCategory, opsIn, totals } from '../stats';
import { Segmented } from '../ui';

function Donut({ parts, total, label }: { parts: { color: string; value: number; name: string }[]; total: number; label: string }) {
  let acc = 0;
  const gap = parts.length > 1 ? 0.6 : 0;
  const desc = parts.map((p) => `${p.name} ${Math.round((p.value / total) * 100)}%`).join(', ');
  return (
    <div style={{ position: 'relative', width: 180, height: 180, margin: '0 auto' }}>
      <svg width="180" height="180" viewBox="0 0 42 42" role="img" aria-label={`Структура: ${desc}`}>
        <circle cx="21" cy="21" r="15.915" fill="none" stroke="var(--fill)" strokeWidth="5" />
        {total > 0 &&
          parts.map((p, i) => {
            const len = (p.value / total) * 100;
            const el = (
              <circle
                key={i}
                cx="21" cy="21" r="15.915" fill="none" stroke={p.color} strokeWidth="5"
                strokeDasharray={`${Math.max(0, len - gap)} ${100 - Math.max(0, len - gap)}`}
                strokeDashoffset={25 - acc}
              />
            );
            acc += len;
            return el;
          })}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontSize: 13, color: 'var(--text2)' }}>{label}</span>
        <span style={{ fontSize: 20, fontWeight: 700 }}>{money(total, { cents: false })}</span>
      </div>
    </div>
  );
}

export function Analytics() {
  const { operations, settings, catById } = useStore();
  const start = settings.monthStart;
  const current = periodOf(today(), start);
  const [p, setP] = useState<Period>(current);
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [cmp, setCmp] = useState<'prev' | 'year'>('prev');
  const [open, setOpen] = useState<string | null>(null);

  const ops = opsIn(operations, p, start);
  const tot = totals(ops);
  const saved = tot.income > 0 ? Math.round(((tot.income - tot.expense) / tot.income) * 100) : null;
  const other = cmp === 'prev' ? shiftPeriod(p, -1) : shiftPeriod(p, -12);
  const otherOps = opsIn(operations, other, start);

  const cur = byTopCategory(ops, kind, catById);
  const prev = byTopCategory(otherOps, kind, catById);
  const sum = kind === 'expense' ? tot.expense : tot.income;
  const otherSum = kind === 'expense' ? totals(otherOps).expense : totals(otherOps).income;
  const rows = [...cur.entries()].sort((a, b) => b[1] - a[1]).map(([id, v]) => {
    const c = catById.get(id);
    return { id, v, name: c?.name || 'Без категории', color: c?.color || '#8E8E93', d: v - (prev.get(id) || 0) };
  });
  // категории, которые были в периоде сравнения, но пропали
  for (const [id, v] of prev) {
    if (!cur.has(id)) {
      const c = catById.get(id);
      rows.push({ id, v: 0, name: c?.name || 'Без категории', color: c?.color || '#8E8E93', d: -v });
    }
  }
  const donutParts = rows.filter((r) => r.v > 0).map((r) => ({ color: r.color, value: r.v, name: r.name }));

  // динамика за 6 периодов
  const series = Array.from({ length: 6 }, (_, i) => {
    const q = shiftPeriod(p, i - 5);
    return { p: q, ...totals(opsIn(operations, q, start)) };
  });
  const maxBar = Math.max(1, ...series.map((s) => Math.max(s.income, s.expense)));
  const prevFive = series.slice(0, 5).filter((s) => s.expense > 0);
  const avg = prevFive.length ? Math.round(prevFive.reduce((t, s) => t + s.expense, 0) / prevFive.length) : 0;

  const delta = sum - otherSum;
  const otherName = cmp === 'prev' ? periodLabel(other, other.y !== p.y) : periodLabel(other);
  const insight =
    otherSum === 0
      ? `За ${otherName.toLowerCase()} данных для сравнения нет.`
      : `${kind === 'expense' ? 'Расходы' : 'Доходы'} ${delta >= 0 ? 'выше' : 'ниже'}, чем ${cmp === 'prev' ? 'в прошлом месяце' : 'год назад'}, на ${money(Math.abs(delta), { cents: false })} (${delta >= 0 ? '+' : '−'}${Math.abs(Math.round((delta / otherSum) * 100))}%).`;

  return (
    <main className="screen">
      <div className="navbar" />
      <h1 className="large-title">Аналитика</h1>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="nav-btn" aria-label="Предыдущий месяц" onClick={() => { setP(shiftPeriod(p, -1)); setOpen(null); }}><CaretLeft size={18} weight="bold" /></button>
        <span style={{ fontSize: 17, fontWeight: 600 }}>{periodLabel(p)}</span>
        <button className="nav-btn" aria-label="Следующий месяц" disabled={samePeriod(p, current)} onClick={() => { setP(shiftPeriod(p, 1)); setOpen(null); }}><CaretRight size={18} weight="bold" /></button>
      </div>

      <div className="grid3">
        <div className="tile"><span className="tile-label">Доходы</span><span className="tile-value" style={{ color: 'var(--income)', fontSize: 16 }}>{money(tot.income, { cents: false })}</span></div>
        <div className="tile"><span className="tile-label">Расходы</span><span className="tile-value" style={{ fontSize: 16 }}>{money(tot.expense, { cents: false })}</span></div>
        <div className="tile"><span className="tile-label">Отложено</span><span className="tile-value" style={{ fontSize: 16 }}>{saved === null ? '—' : saved + '%'}</span></div>
      </div>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Segmented label="Что показать" value={kind} onChange={(k) => { setKind(k); setOpen(null); }} options={[{ id: 'expense', label: 'Расходы' }, { id: 'income', label: 'Доходы' }]} />
        {sum === 0 && otherSum === 0 ? (
          <div className="empty">За этот месяц {kind === 'expense' ? 'расходов' : 'доходов'} нет</div>
        ) : (
          <>
            <Donut parts={donutParts} total={sum} label="всего" />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>Сравнить с</span>
              <div style={{ width: 210 }}>
                <Segmented label="Период сравнения" value={cmp} onChange={setCmp} options={[{ id: 'prev', label: periodLabel(shiftPeriod(p, -1), false) }, { id: 'year', label: `${periodShort(p)} ${p.y - 1}` }]} />
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {rows.map((r) => {
                const subs = r.id !== 'none' && open === r.id ? [...bySubCategory(ops, r.id, catById).entries()].sort((a, b) => b[1] - a[1]) : [];
                const hasSubs = r.id !== 'none' && [...catById.values()].some((c) => c.parentId === r.id);
                return (
                  <div key={r.id} style={{ borderBottom: '0.5px solid var(--sep)' }}>
                    <button
                      type="button"
                      onClick={() => hasSubs && setOpen(open === r.id ? null : r.id)}
                      aria-expanded={hasSubs ? open === r.id : undefined}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, width: '100%', border: 'none', background: 'none', padding: 0, color: 'var(--text)', textAlign: 'left', cursor: hasSubs ? 'pointer' : 'default' }}
                    >
                      <span style={{ width: 10, height: 10, borderRadius: 3, background: r.color, flex: 'none' }} />
                      <span style={{ flex: 1, fontSize: 15, display: 'flex', alignItems: 'center', gap: 4 }}>{r.name}{hasSubs && <CaretDown size={12} weight="bold" style={{ color: 'var(--text2)', transform: open === r.id ? 'rotate(180deg)' : 'none' }} />}</span>
                      <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: r.d > 0 ? (kind === 'expense' ? '#C4320A' : 'var(--income)') : r.d < 0 ? (kind === 'expense' ? 'var(--income)' : '#C4320A') : 'var(--text2)' }}>
                        {otherSum ? (r.d === 0 ? '0' : (r.d > 0 ? '+' : '−') + short(Math.abs(r.d))) : ''}
                      </span>
                      <span style={{ width: 92, textAlign: 'right', fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{money(r.v, { cents: false })}</span>
                    </button>
                    {subs.length > 0 && (
                      <div style={{ padding: '0 0 8px 20px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {subs.map(([sid, v]) => (
                          <div key={sid} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--text2)' }}>
                            <span>{sid === 'self' ? 'Без подкатегории' : catById.get(sid)?.name}</span><span>{money(v, { cents: false })}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--text2)' }}>{insight}</span>
          </>
        )}
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Динамика</h2>
          <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--text2)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#2A9D48' }} />Доходы</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#F59338' }} />Расходы</span>
          </div>
        </div>
        <div role="img" aria-label={series.map((s) => `${periodLabel(s.p)}: доходы ${money(s.income, { cents: false })}, расходы ${money(s.expense, { cents: false })}`).join('; ')}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8, alignItems: 'end', height: 140, borderBottom: '1px solid var(--sep)' }}>
          {series.map((s, i) => (
            <div key={i} style={{ display: 'flex', gap: 3, alignItems: 'flex-end', justifyContent: 'center', height: 140 }}>
              <div style={{ width: 12, height: Math.max(s.income ? 3 : 0, (s.income / maxBar) * 130), borderRadius: '4px 4px 0 0', background: '#2A9D48' }} />
              <div style={{ width: 12, height: Math.max(s.expense ? 3 : 0, (s.expense / maxBar) * 130), borderRadius: '4px 4px 0 0', background: i === 5 ? '#E86A00' : '#F59338' }} />
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8, fontSize: 12, color: 'var(--text2)', textAlign: 'center', marginTop: -6 }}>
          {series.map((s, i) => <span key={i} style={i === 5 ? { color: 'var(--text)', fontWeight: 700 } : undefined}>{periodShort(s.p)}</span>)}
        </div>
        {avg > 0 && (
          <span style={{ fontSize: 13, color: 'var(--text2)' }}>
            Средние расходы за прошлые месяцы — {money(avg, { cents: false })}. {tot.expense > avg * 1.1 ? 'Этот месяц выше среднего.' : tot.expense < avg * 0.9 ? 'Этот месяц ниже среднего.' : 'Этот месяц на уровне среднего.'}
          </span>
        )}
      </section>
    </main>
  );
}
